import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Check, FileText, Play } from "lucide-react";
import { setProgress } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Discussion } from "@/components/discussion";
import { Hidden } from "@/components/fields";
import { MediaView } from "@/components/media-view";
import { AssistantLesson } from "@/components/study-assistant";
import { Dashboard, Empty, PageTitle } from "@/components/shell";
import { requireRole } from "@/lib/access";
import { canReadCourse, curriculum, kindLabel, progressIds, publicCourse } from "@/lib/data";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const course = publicCourse(slug);
  return { title: course ? course.title : "Cours" };
}

export default async function LearnPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ r?: string }>;
}) {
  const u = await requireRole("STUDENT");
  const { slug } = await params;
  const { r } = await searchParams;
  const c = publicCourse(slug);
  if (!c || !canReadCourse(u, c)) notFound();

  const chapters = curriculum(c.id);
  const all = chapters.flatMap((ch) => ch.resources);
  const done = progressIds(c.id, u.id);
  const chosen = all.find((x) => x.id === r) ?? all.find((x) => !done.has(x.id)) ?? all[0];
  const chosenIndex = chosen ? all.findIndex((x) => x.id === chosen.id) : -1;
  const prevResource = chosenIndex > 0 ? all[chosenIndex - 1] : null;
  const nextResource = chosenIndex >= 0 && chosenIndex < all.length - 1 ? all[chosenIndex + 1] : null;

  return (
    <Dashboard user={u}>
      <Link className="back" href="/etudiant"><ArrowLeft size={16} /> Mes cours</Link>
      <PageTitle eyebrow={c.category} title={c.title} description={"Cours de " + c.teacherName} />
      <div className="learn-grid">
        <nav className="panel learn-nav" aria-label="Chapitre et ressources">
          <h2>Programme</h2>
          <progress max={Math.max(1, all.length)} value={done.size} aria-label="Progression du cours" />
          <p className="muted progress-label">
            {done.size} / {all.length} ressources terminées
          </p>
          {chapters.map((ch, i) => (
            <div className="learn-chapter" key={ch.id}>
              <h3><span>{String(i + 1).padStart(2, "0")}</span> {ch.title}</h3>
              {ch.resources.length ? (
                <ul>
                  {ch.resources.map((x) => (
                    <li key={x.id}>
                      <Link
                        href={"/etudiant/cours/" + slug + "?r=" + x.id}
                        aria-current={chosen?.id === x.id ? "page" : undefined}
                      >
                        {done.has(x.id) ? (
                          <Check size={17} aria-label="Terminée" />
                        ) : x.kind === "VIDEO" || x.kind === "YOUTUBE" ? (
                          <Play size={16} />
                        ) : x.kind === "PDF" ? (
                          <FileText size={16} />
                        ) : (
                          <BookOpen size={16} />
                        )}
                        <span>{x.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Aucun support.</p>
              )}
            </div>
          ))}
        </nav>

        <div className="learn-content">
          {chosen ? (
            <section className="panel lesson">
              <span className="badge">{kindLabel[chosen.kind]}</span>
              <h2>{chosen.title}</h2>
              <MediaView
                key={chosen.id}
                resource={{ id: chosen.id, title: chosen.title, kind: chosen.kind, body: chosen.body }}
              />
              <div className="lesson-footer">
                <ActionForm
                  key={chosen.id + String(done.has(chosen.id))}
                  action={setProgress}
                  label={done.has(chosen.id) ? "Annuler la validation" : "Marquer comme terminée"}
                  icon={<Check size={16} />}
                  variant={done.has(chosen.id) ? "secondary" : "primary"}
                >
                  <Hidden name="resourceId" value={chosen.id} />
                  <Hidden name="completed" value={done.has(chosen.id) ? "0" : "1"} />
                </ActionForm>
                {(prevResource || nextResource) && (
                  <div className="lesson-pager">
                    {prevResource && (
                      <Link className="secondary-link" href={"/etudiant/cours/" + slug + "?r=" + prevResource.id}>
                        <ArrowLeft size={15} /> Précédent
                      </Link>
                    )}
                    {nextResource && (
                      <Link className="secondary-link" href={"/etudiant/cours/" + slug + "?r=" + nextResource.id}>
                        Suivant <ArrowRight size={15} />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </section>
          ) : (
            <Empty title="Aucune ressource" description="L’enseignant n’a pas encore ajouté de support." />
          )}
          {chosen && (
            <AssistantLesson slug={c.slug} resourceId={chosen.id} title={chosen.title} kind={chosen.kind} />
          )}
          <Discussion courseId={c.id} />
        </div>
      </div>
    </Dashboard>
  );
}
