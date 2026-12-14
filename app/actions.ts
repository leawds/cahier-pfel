"use server";

import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, requireUser } from "@/lib/access";
import { invalidateResourceChunks } from "@/lib/assistant/context";
import { auth } from "@/lib/auth";
import { canReadCourse, courseById, publicCourse, resourceAccess, teacherCourse } from "@/lib/data";
import { all, one, run, transaction } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { mediaPath } from "@/lib/media";
import { slugFromLabels } from "@/lib/slug";
import { parseYouTubeUrl } from "@/lib/youtube/parse";

class UserError extends Error {}
const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const id = (form: FormData, name: string) => z.string().uuid().parse(value(form, name));
const text = (form: FormData, name: string, min: number, max: number, label = "Ce champ") => {
  const input = value(form, name);
  if (input.length < min) {
    throw new UserError(`${label} doit contenir au moins ${min} caractères.`);
  }
  if (input.length > max) {
    throw new UserError(`${label} ne peut pas dépasser ${max} caractères.`);
  }
  return input;
};
const state = (success: string, href?: string): FormState => ({ success, href });

async function execute(fn: () => Promise<FormState>) {
  try {
    const result = await fn();
    revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: "Les données envoyées ne sont pas valides." };
    throw error;
  }
}

function ownCourse(courseId: string, teacherId: string) {
  const course = teacherCourse(courseId, teacherId);
  if (!course) throw new UserError("Cours introuvable.");
  return course;
}

function courseFields(form: FormData) {
  return [
    text(form, "title", 3, 100, "Le titre"),
    text(form, "category", 2, 50, "La discipline"),
    text(form, "summary", 12, 1200, "La description"),
    z.enum(["blue", "sage", "gold"]).parse(value(form, "tone")),
  ] as const;
}

export async function createCourse(_: FormState, form: FormData) {
  return execute(async () => {
    const user = await requireRole("TEACHER");
    const fields = courseFields(form);
    const courseId = randomUUID();
    const slug = slugFromLabels({ fr: fields[0] }, "cours") + "-" + courseId.slice(0, 8);
    run(
      "INSERT INTO course(id,teacherId,slug,title,category,summary,tone) VALUES(?,?,?,?,?,?,?)",
      courseId,
      user.id,
      slug,
      ...fields,
    );
    return state("Cours créé.", "/enseignant/cours/" + courseId);
  });
}

export async function editCourse(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const course = ownCourse(id(form, "courseId"), u.id);
    run(
      "UPDATE course SET title=?,category=?,summary=?,tone=? WHERE id=? AND teacherId=?",
      ...courseFields(form),
      course.id,
      u.id,
    );
    return state("Cours mis à jour.");
  });
}

export async function publishCourse(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const c = ownCourse(id(form, "courseId"), u.id);
    const publish = z.enum(["0", "1"]).parse(value(form, "publish")) === "1";
    if (publish && !c.resourceCount) throw new UserError("Ajoute au moins une ressource avant de publier.");
    if (publish && c.blocked) throw new UserError("Ce cours a été masqué par l’administration.");
    run("UPDATE course SET published=? WHERE id=? AND teacherId=?", +publish, c.id, u.id);
    return state(publish ? "Cours publié dans le catalogue." : "Cours remis en brouillon.");
  });
}

export async function saveChapter(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const c = ownCourse(id(form, "courseId"), u.id);
    const title = text(form, "title", 3, 100, "Le titre du chapitre");
    const description = text(form, "description", 0, 1000, "La description");
    if (value(form, "chapterId")) {
      const result = run(
        "UPDATE chapter SET title=?,description=? WHERE id=? AND courseId=?",
        title,
        description,
        id(form, "chapterId"),
        c.id,
      );
      if (!result.changes) throw new UserError("Chapitre introuvable.");
      return state("Chapitre mis à jour.");
    }
    run(
      "INSERT INTO chapter(id,courseId,title,description,position) SELECT ?,?,?,?,coalesce(max(position),-1)+1 FROM chapter WHERE courseId=?",
      randomUUID(),
      c.id,
      title,
      description,
      c.id,
    );
    return state("Chapitre ajouté.");
  });
}

export async function moveChapter(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const c = ownCourse(id(form, "courseId"), u.id);
    const chapterId = id(form, "chapterId");
    const direction = z.enum(["up", "down"]).parse(value(form, "direction"));
    transaction(() => {
      const rows = all<{ id: string; position: number }>(
        "SELECT id,position FROM chapter WHERE courseId=? ORDER BY position,id",
        c.id,
      );
      const index = rows.findIndex((row) => row.id === chapterId);
      const target = index + (direction === "up" ? -1 : 1);
      if (index < 0 || target < 0 || target >= rows.length) {
        throw new UserError("Impossible de déplacer ce chapitre.");
      }
      const [moved] = rows.splice(index, 1);
      rows.splice(target, 0, moved);
      rows.forEach((row, pos) => {
        run("UPDATE chapter SET position=? WHERE id=?", pos, row.id);
      });
    });
    return {};
  });
}

export async function renameResource(_: FormState, form: FormData) {
  return updateResource(_, form);
}

export async function updateResource(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const resource = resourceAccess(id(form, "resourceId"));
    if (!resource || resource.teacherId !== u.id) throw new UserError("Ressource introuvable.");
    const title = text(form, "title", 3, 100, "Le titre de la ressource");

    if (resource.kind === "TEXT" && form.has("body")) {
      const body = text(form, "body", 2, 15000, "Le contenu");
      run("UPDATE resource SET title=?, body=? WHERE id=?", title, body, resource.id);
      invalidateResourceChunks(resource.id);
      return state("Ressource mise à jour.");
    }

    if (resource.kind === "YOUTUBE" && form.has("body")) {
      const rawUrl = value(form, "body");
      const parsed = rawUrl.length < 1000 ? parseYouTubeUrl(rawUrl) : null;
      if (!parsed?.ok) throw new UserError("Indique un lien vidéo YouTube valide.");
      const body = JSON.stringify({ videoId: parsed.videoId, startSec: parsed.startSec });
      run("UPDATE resource SET title=?, body=? WHERE id=?", title, body, resource.id);
      return state("Ressource YouTube mise à jour.");
    }

    run("UPDATE resource SET title=? WHERE id=?", title, resource.id);
    invalidateResourceChunks(resource.id);
    return state("Ressource renommée.");
  });
}

export async function deleteResource(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const resource = resourceAccess(id(form, "resourceId"));
    if (!resource || resource.teacherId !== u.id) throw new UserError("Ressource introuvable.");

    let unpublished = false;
    transaction(() => {
      run("DELETE FROM resource WHERE id=?", resource.id);
      const remaining = one<{ count: number }>(
        "SELECT count(*) AS count FROM resource r JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=?",
        resource.courseId,
      )?.count ?? 0;
      if (remaining === 0 && resource.published === 1) {
        run("UPDATE course SET published=0 WHERE id=?", resource.courseId);
        unpublished = true;
      }
    });

    if (resource.storageKey) {
      const file = mediaPath(resource.storageKey);
      if (file) await unlink(file).catch(() => {});
    }

    return state(
      unpublished
        ? "Ressource supprimée. Le cours est repassé en brouillon (aucune ressource restante)."
        : "Ressource supprimée.",
    );
  });
}

export async function requestEnrollment(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("STUDENT");
    const c = publicCourse(text(form, "slug", 1, 100, "Le cours"));
    if (!c) throw new UserError("Ce cours n’est plus disponible.");
    const result = run(
      "INSERT INTO enrollment(courseId,studentId,status) VALUES(?,?,'PENDING') ON CONFLICT(courseId,studentId) DO UPDATE SET status='PENDING',requestedAt=CURRENT_TIMESTAMP,decidedAt=NULL WHERE status='REJECTED'",
      c.id,
      u.id,
    );
    return state(result.changes ? "Demande envoyée à l’enseignant." : "Tu as déjà une inscription à ce cours.");
  });
}

export async function decideEnrollment(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("TEACHER");
    const c = ownCourse(id(form, "courseId"), u.id);
    const student = z.string().min(1).max(80).parse(value(form, "studentId"));
    const status = z.enum(["APPROVED", "REJECTED"]).parse(value(form, "status"));
    const result = run(
      "UPDATE enrollment SET status=?,decidedAt=CURRENT_TIMESTAMP WHERE courseId=? AND studentId=? AND status<>? AND EXISTS(SELECT 1 FROM user WHERE id=? AND disabled=0 AND role='STUDENT')",
      status,
      c.id,
      student,
      status,
      student,
    );
    if (!result.changes) throw new UserError("Cette inscription n’est plus modifiable.");
    return state(status === "APPROVED" ? "Inscription acceptée." : "Accès refusé.");
  });
}

export async function setProgress(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireRole("STUDENT");
    const r = resourceAccess(id(form, "resourceId"));
    if (!r || !canReadCourse(u, { ...r, id: r.courseId }, r.teacherDisabled)) {
      throw new UserError("Ressource indisponible.");
    }
    if (value(form, "completed") === "1") {
      run("INSERT OR IGNORE INTO progress(studentId,resourceId) VALUES (?,?)", u.id, r.id);
    } else {
      run("DELETE FROM progress WHERE studentId=? AND resourceId=?", u.id, r.id);
    }
    return {};
  });
}

export async function sendMessage(_: FormState, form: FormData) {
  return execute(async () => {
    const u = await requireUser();
    const c = courseById(id(form, "courseId"));
    const owner = c && one<{ disabled: number }>("SELECT disabled FROM user WHERE id=?", c.teacherId);
    if (!c || u.role === "ADMIN" || !canReadCourse(u, c, owner?.disabled)) {
      throw new UserError("Discussion indisponible.");
    }
    run(
      "INSERT INTO message(id,courseId,authorId,body) VALUES(?,?,?,?)",
      randomUUID(),
      c.id,
      u.id,
      text(form, "body", 2, 2000, "Le message"),
    );
    return state("Message publié.");
  });
}

export async function createAccount(_: FormState, form: FormData) {
  return execute(async () => {
    await requireRole("ADMIN");
    const role = z.enum(["TEACHER", "STUDENT"]).parse(value(form, "role"));
    const email = z.email().max(180).parse(value(form, "email").toLowerCase());
    const name = text(form, "name", 2, 100, "Le nom complet");
    const password = String(form.get("password") ?? "");
    if (password.length < 8 || password.length > 128) {
      throw new UserError("Le mot de passe doit contenir entre 8 et 128 caractères.");
    }
    if (one("SELECT 1 FROM user WHERE email=?", email)) {
      throw new UserError("Un compte utilise déjà cette adresse.");
    }
    let userId: string;
    try {
      const { user } = await auth.api.signUpEmail({ body: { name, email, password } });
      userId = user.id;
    } catch {
      throw new UserError("Le compte n’a pas pu être créé.");
    }
    transaction(() => {
      run("UPDATE user SET role=? WHERE id=?", role, userId);
      run("DELETE FROM session WHERE userId=?", userId);
    });
    return state("Compte créé.");
  });
}

export async function changeAccount(_: FormState, form: FormData) {
  return execute(async () => {
    await requireRole("ADMIN");
    const uid = z.string().min(1).max(80).parse(value(form, "userId"));
    const disabled = value(form, "disabled") === "1";
    const updated = transaction(() => {
      const result = run("UPDATE user SET disabled=? WHERE id=? AND role<>'ADMIN'", +disabled, uid);
      if (disabled && result.changes) run("DELETE FROM session WHERE userId=?", uid);
      return result.changes;
    });
    if (!updated) throw new UserError("Compte introuvable ou protégé.");
    return state(disabled ? "Compte suspendu." : "Compte réactivé.");
  });
}

export async function moderateCourse(_: FormState, form: FormData) {
  return execute(async () => {
    await requireRole("ADMIN");
    const blocked = value(form, "blocked") === "1";
    if (!run("UPDATE course SET blocked=? WHERE id=?", +blocked, id(form, "courseId")).changes) {
      throw new UserError("Cours introuvable.");
    }
    return state(blocked ? "Cours masqué." : "Cours réautorisé.");
  });
}
