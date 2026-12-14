import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { unlink } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { getCurrentUser } from "@/lib/access";
import { one, run } from "@/lib/db";
import { MAX_PDF, MAX_UPLOAD, mediaPath, uploadedFormat } from "@/lib/media";
import { isAllowedOrigin } from "@/lib/origin";
import { parseYouTubeUrl, type YouTubeParseFailure } from "@/lib/youtube/parse";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

const youtubeErrorMessages: Record<YouTubeParseFailure, string> = {
  EMPTY: "Colle un lien vidéo YouTube.",
  NOT_YOUTUBE: "Ce lien ne pointe pas vers YouTube (ex. https://youtu.be/…).",
  PLAYLIST_ONLY: "Colle le lien d’une vidéo précise plutôt qu’une playlist.",
  CHANNEL_URL: "Colle le lien d’une vidéo plutôt que celui d’une chaîne YouTube.",
  NO_VIDEO_ID: "Impossible de repérer l’identifiant de la vidéo dans ce lien.",
  INVALID_VIDEO_ID: "L’identifiant vidéo YouTube semble incomplet ou invalide.",
};

export async function POST(req: Request) {
  if (!isAllowedOrigin(req)) return fail("Origine non autorisée.", 403);
  const u = await getCurrentUser();
  if (!u) return fail("Connexion requise.", 401);
  if (u.role !== "TEACHER") return fail("Accès non autorisé.", 403);

  const rawLength = req.headers.get("content-length");
  if (rawLength !== null) {
    const declared = Number(rawLength);
    if (!Number.isSafeInteger(declared) || declared < 0) return fail("Taille de requête invalide.", 400);
    if (declared > MAX_UPLOAD + 65536) return fail("Le fichier dépasse 100 Mo.", 413);
  }

  const header = req.headers.get("content-type") || "";
  if (!/^(multipart\/form-data;|application\/x-www-form-urlencoded)/i.test(header)) {
    return fail("Format de formulaire invalide.");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Formulaire illisible.");
  }

  const input = z.object({
    chapterId: z.uuid(),
    title: z.string().trim().min(3).max(100),
    kind: z.enum(["TEXT", "PDF", "VIDEO", "YOUTUBE"]),
  }).safeParse({
    chapterId: form.get("chapterId"),
    title: form.get("title"),
    kind: form.get("kind"),
  });
  if (!input.success) return fail("Renseigne un titre (3 à 100 caractères) et un format valide.");

  const { chapterId, title, kind } = input.data;
  if (!one("SELECT 1 FROM chapter ch JOIN course c ON c.id=ch.courseId WHERE ch.id=? AND c.teacherId=?", chapterId, u.id)) {
    return fail("Chapitre introuvable.", 404);
  }

  let body = "";
  let key: string | null = null;
  let mime: string | null = null;
  let name: string | null = null;
  let path: string | null = null;

  if (kind === "TEXT" || kind === "YOUTUBE") {
    const source = typeof form.get("body") === "string" ? String(form.get("body")).trim() : "";
    if (kind === "TEXT") {
      if (source.length < 2 || source.length > 15000) {
        return fail("Le texte doit contenir entre 2 et 15 000 caractères.");
      }
      body = source;
    } else {
      if (source.length >= 1000) return fail("Le lien YouTube est trop long.");
      const parsed = parseYouTubeUrl(source);
      if (!parsed.ok) return fail(youtubeErrorMessages[parsed.reason]);
      body = JSON.stringify({ videoId: parsed.videoId, startSec: parsed.startSec });
    }
  } else {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return fail("Sélectionne un fichier.");
    if (file.size > (kind === "PDF" ? MAX_PDF : MAX_UPLOAD)) {
      return fail(kind === "PDF" ? "Le PDF dépasse 25 Mo." : "La vidéo dépasse 100 Mo.", 413);
    }
    const format = uploadedFormat(file.name, new Uint8Array(await file.slice(0, 12).arrayBuffer()), kind);
    if (!format) return fail(kind === "PDF" ? "Le fichier doit être un PDF valide." : "Utilise une vidéo MP4 ou WebM valide.");
    key = randomUUID() + format.ext;
    path = mediaPath(key);
    if (!path) return fail("Le fichier n’a pas pu être enregistré.", 500);
    mime = format.mime;
    name = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, "").slice(0, 140) || "ressource" + format.ext;
    try {
      const sourceStream = Readable.fromWeb(file.stream() as unknown as Parameters<typeof Readable.fromWeb>[0]);
      await pipeline(sourceStream, createWriteStream(path, { flags: "wx" }));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code !== "EEXIST") await unlink(path).catch(() => {});
      return fail("Écriture du fichier impossible.", 500);
    }
  }

  try {
    run(
      "INSERT INTO resource(id,chapterId,title,kind,body,storageKey,fileName,mime,position) " +
        "SELECT ?,?,?,?,?,?,?,?,coalesce(max(position),-1)+1 FROM resource WHERE chapterId=?",
      randomUUID(),
      chapterId,
      title,
      kind,
      body,
      key,
      name,
      mime,
      chapterId,
    );
  } catch {
    if (path) await unlink(path).catch(() => {});
    return fail("La ressource n’a pas pu être enregistrée.", 500);
  }
  return Response.json({ ok: true }, { status: 201 });
}
