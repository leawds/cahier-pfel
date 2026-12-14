import Link from "next/link";
import { getCurrentUser } from "@/lib/access";
import { catalog } from "@/lib/data";
import { CourseCard } from "@/components/course-card";
import { Empty, Footer, PublicNav } from "@/components/shell";

export const metadata = { title: "Catalogue" };

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const q = (typeof params.q === "string" ? params.q : "").trim().slice(0, 100);
  const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const courses = catalog().filter((c) =>
    normalize(c.title + " " + c.category + " " + c.teacherName).includes(normalize(q)),
  );

  return (
    <>
      <PublicNav user={user} />
      <main id="principal" className="wrap public-section catalogue">
        <p className="eyebrow"><span className="label-rule" /> À découvrir</p>
        <h1>Le catalogue des cours.</h1>
        <p className="lede">Consulte les programmes et demande ton inscription.</p>
        <form className="search-form" action="/catalogue">
          <label className="sr-only" htmlFor="q">Rechercher un cours</label>
          <input
            key={q}
            id="q"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Titre, discipline ou enseignant…"
          />
          <button className="primary-link" type="submit">Rechercher</button>
          {q && (
            <Link className="secondary-link" href="/catalogue">Effacer</Link>
          )}
        </form>
        <p className="results-count">
          {courses.length} {courses.length === 1 ? "cours disponible" : "cours disponibles"}
        </p>
        {courses.length ? (
          <div className="course-grid">
            {courses.map((c) => <CourseCard key={c.id} course={c} />)}
          </div>
        ) : (
          <Empty
            title="Aucun cours trouvé"
            description={q ? "Essaie un autre mot-clé." : "Les enseignants n’ont pas encore publié de cours."}
          />
        )}
      </main>
      <Footer />
    </>
  );
}
