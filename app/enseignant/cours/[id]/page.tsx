import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import {
  deleteResource,
  editCourse,
  moveChapter,
  publishCourse,
  saveChapter,
  updateResource,
} from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Area, CourseFields, Field, Hidden } from "@/components/fields";
import { Discussion } from "@/components/discussion";
import { MediaView } from "@/components/media-view";
import { ResourceForm } from "@/components/resource-form";
import { Dashboard, Empty, PageTitle } from "@/components/shell";
import { CourseBadge } from "@/components/status";
import { requireRole } from "@/lib/access";
import { courseById, curriculum, kindLabel, teacherCourse } from "@/lib/data";
import { youtubeWatchUrl } from "@/lib/youtube/urls";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const course = courseById(id);
  return { title: course ? `Atelier · ${course.title}` : "Atelier du cours" };
}

function youtubeInitialValue(body: string): string {
  try {
    const parsed = JSON.parse(body) as { videoId?: string; startSec?: number | null };
    if (parsed.videoId) return youtubeWatchUrl(parsed.videoId, parsed.startSec);
  } catch {
    // Fallback to raw body if malformed.
  }
  return body;
}

export default async function CourseEditor({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireRole("TEACHER");
  const { id } = await params;
  const c = teacherCourse(id, u.id);
  if (!c) notFound();
  const chapters = curriculum(id);

  return (
    <Dashboard user={u}>
      <Link className="back" href="/enseignant"><ArrowLeft size={16} /> Mes cours</Link>
      <PageTitle
        eyebrow="Atelier du cours"
        title={c.title}
        description={c.summary}
        action={<CourseBadge course={c} />}
      />
      {c.blocked === 1 && (
        <p role="status" className="feedback error" style={{ marginBottom: 14 }}>
          Ce cours a été masqué par l’administration. Il reste éditable ici mais n’est plus visible par les étudiants.
        </p>
      )}
      <div className="editor-tools">
        <ActionForm
          key={`pub-${c.published}-${c.blocked}-${c.resourceCount}`}
          action={publishCourse}
          label={c.published ? "Repasser en brouillon" : "Publier le cours"}
          variant={c.published ? "secondary" : "primary"}
        >
          <Hidden name="courseId" value={id} />
          <Hidden name="publish" value={c.published ? "0" : "1"} />
        </ActionForm>
        <Link className="secondary-link" href={"/enseignant/inscriptions?cours=" + id}>
          Inscriptions du cours
        </Link>
        {c.published === 1 && !c.blocked && (
          <Link className="text-link" href={"/catalogue/" + c.slug}>
            Voir dans le catalogue <ExternalLink size={15} />
          </Link>
        )}
      </div>

      <details className="panel folded">
        <summary>Modifier les informations du cours</summary>
        <ActionForm
          key={`course-${c.title}-${c.category}-${c.tone}-${c.summary.length}`}
          action={editCourse}
          label="Enregistrer les modifications"
        >
          <Hidden name="courseId" value={id} />
          <CourseFields course={c} />
        </ActionForm>
      </details>

      <section className="block" id="programme">
        <div className="section-title">
          <h2>Programme</h2>
          <span className="muted">
            {chapters.length} {chapters.length === 1 ? "chapitre" : "chapitres"}
          </span>
        </div>
        {!chapters.length && (
          <Empty title="Aucun chapitre" description="Ajoute un chapitre, puis dépose ton premier support." />
        )}
        {chapters.map((chapter, index) => (
          <article className="panel module" key={chapter.id}>
            <div className="module-title">
              <span className="row-number">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3>{chapter.title}</h3>
                {chapter.description && <p className="muted">{chapter.description}</p>}
              </div>
              <div className="move-buttons">
                {(["up", "down"] as const).map((direction) => (
                  <ActionForm
                    key={direction}
                    action={moveChapter}
                    label={direction === "up" ? "Monter" : "Descendre"}
                    size="sm"
                    variant="ghost"
                    icon={direction === "up" ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
                    disabled={direction === "up" ? index === 0 : index === chapters.length - 1}
                  >
                    <Hidden name="courseId" value={id} />
                    <Hidden name="chapterId" value={chapter.id} />
                    <Hidden name="direction" value={direction} />
                  </ActionForm>
                ))}
              </div>
            </div>

            <details className="folded inline-fold">
              <summary>Modifier le chapitre</summary>
              <ActionForm
                key={`ch-${chapter.id}-${chapter.title}-${chapter.description.length}`}
                action={saveChapter}
                label="Enregistrer le chapitre"
              >
                <Hidden name="courseId" value={id} />
                <Hidden name="chapterId" value={chapter.id} />
                <Field label="Titre du chapitre" name="title" value={chapter.title} min={3} max={100} />
                <Area
                  label="Description (facultative)"
                  name="description"
                  value={chapter.description}
                  required={false}
                  max={1000}
                  rows={2}
                />
              </ActionForm>
            </details>

            {chapter.resources.length ? (
              <div className="chapter-resources">
                {chapter.resources.map((r) => (
                  <details key={r.id} className="folded inline-fold resource-detail">
                    <summary>
                      <span className="badge">{kindLabel[r.kind]}</span>
                      {r.title}
                    </summary>
                    <div className="resource-preview">
                      <MediaView resource={{ id: r.id, title: r.title, kind: r.kind, body: r.body }} />
                      <div className="resource-manage">
                        <ActionForm
                          key={`res-${r.id}-${r.title}-${r.body.length}`}
                          action={updateResource}
                          variant="secondary"
                          size="sm"
                          label={r.kind === "TEXT" || r.kind === "YOUTUBE" ? "Enregistrer la ressource" : "Renommer la ressource"}
                        >
                          <Hidden name="resourceId" value={r.id} />
                          <Field label="Titre de la ressource" name="title" min={3} max={100} value={r.title} />
                          {r.kind === "TEXT" && (
                            <Area label="Contenu" name="body" min={2} max={15000} value={r.body} rows={5} />
                          )}
                          {r.kind === "YOUTUBE" && (
                            <Field
                              label="Lien de la vidéo YouTube"
                              name="body"
                              max={999}
                              value={youtubeInitialValue(r.body)}
                              placeholder="https://youtu.be/…"
                            />
                          )}
                        </ActionForm>
                        <ActionForm
                          action={deleteResource}
                          variant="ghost"
                          size="sm"
                          className="action-form delete-resource-form"
                          icon={<Trash2 size={15} />}
                          label="Supprimer cette ressource"
                        >
                          <Hidden name="resourceId" value={r.id} />
                        </ActionForm>
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <p className="module-empty">Aucune ressource dans ce chapitre.</p>
            )}

            <details className="folded inline-fold add-resource">
              <summary><Plus size={17} /> Ajouter une ressource</summary>
              <ResourceForm chapterId={chapter.id} />
            </details>
          </article>
        ))}

        <details className="panel folded new-chapter">
          <summary><Plus size={19} /> Ajouter un chapitre</summary>
          <ActionForm action={saveChapter} label="Ajouter le chapitre">
            <Hidden name="courseId" value={id} />
            <Field label="Titre du chapitre" name="title" min={3} max={100} />
            <Area label="Description (facultative)" name="description" required={false} max={1000} rows={2} />
          </ActionForm>
        </details>
      </section>
      <Discussion courseId={id} />
    </Dashboard>
  );
}
