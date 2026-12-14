import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { requestEnrollment } from "@/app/actions";
import { getCurrentUser } from "@/lib/access";
import { outline, publicCourse, statusOf } from "@/lib/data";
import { ActionForm } from "@/components/action-form";
import { Hidden } from "@/components/fields";
import { CourseArt } from "@/components/course-card";
import { Footer, PublicNav } from "@/components/shell";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const course = publicCourse(slug);
  return { title: course ? course.title : "Cours introuvable" };
}

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = publicCourse(slug);
  if (!course) notFound();
  const user = await getCurrentUser();
  const status = user?.role === "STUDENT" ? statusOf(user.id, course.id) : null;
  const chapters = outline(course.id);
  const nextParam = encodeURIComponent("/catalogue/" + course.slug);

  return (
    <>
      <PublicNav user={user} />
      <main id="principal" className="wrap public-section course-detail">
        <Link className="back" href="/catalogue"><ArrowLeft size={16} /> Catalogue</Link>
        <section className="detail-lead">
          <div>
            <p className="eyebrow"><span className="label-rule" /> {course.category}</p>
            <h1>{course.title}</h1>
            <p className="lede">{course.summary}</p>
            <p className="detail-byline">
              <BookOpen size={17} />
              {course.teacherName} <span>·</span> {course.chapterCount}{" "}
              {course.chapterCount === 1 ? "chapitre" : "chapitres"}
            </p>
          </div>
          <CourseArt course={course} />
        </section>
        <section className="detail-body">
          <div>
            <h2>Programme</h2>
            <ol className="outline">
              {chapters.map((ch, i) => (
                <li key={ch.id}>
                  <span className="row-number">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <strong>{ch.title}</strong>
                    {ch.description && <p>{ch.description}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <aside className="panel join-card">
            <h3>Rejoindre le cours</h3>
            {status === "APPROVED" ? (
              <>
                <p>Ton inscription a été acceptée.</p>
                <Link className="primary-link" href={"/etudiant/cours/" + course.slug}>
                  Ouvrir le cours <ArrowRight size={16} />
                </Link>
              </>
            ) : status === "PENDING" ? (
              <>
                <span className="badge pending">En attente</span>
                <p>L’enseignant doit encore traiter ta demande. Retrouve son statut dans ton espace.</p>
                <Link className="text-link" href="/etudiant">
                  Voir mon espace <ArrowRight size={16} />
                </Link>
              </>
            ) : user?.role === "STUDENT" ? (
              <>
                <p>
                  {status === "REJECTED"
                    ? "Ta demande précédente a été refusée. Tu peux en envoyer une nouvelle."
                    : "L’enseignant valide les demandes avant de donner accès aux supports."}
                </p>
                <ActionForm
                  action={requestEnrollment}
                  label={status === "REJECTED" ? "Demander à nouveau" : "Demander l’inscription"}
                >
                  <Hidden name="slug" value={course.slug} />
                </ActionForm>
              </>
            ) : !user ? (
              <>
                <p>Connecte-toi avec un compte étudiant pour demander l’accès.</p>
                <Link className="primary-link" href={"/connexion?next=" + nextParam}>
                  Se connecter <ArrowRight size={16} />
                </Link>
                <Link className="text-link" href={"/inscription?next=" + nextParam}>
                  Créer un compte étudiant
                </Link>
              </>
            ) : (
              <>
                <p>Les inscriptions sont ouvertes aux comptes étudiants.</p>
                {user.id === course.teacherId && (
                  <Link className="text-link" href={"/enseignant/cours/" + course.id}>
                    Gérer ce cours <ArrowRight size={16} />
                  </Link>
                )}
              </>
            )}
          </aside>
        </section>
      </main>
      <Footer />
    </>
  );
}
