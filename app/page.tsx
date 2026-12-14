import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardCheck, MessageSquare, PanelTop, Play } from "lucide-react";
import { getCurrentUser } from "@/lib/access";
import { catalog } from "@/lib/data";
import { CourseCard } from "@/components/course-card";
import { Empty, Footer, PublicNav } from "@/components/shell";
export default async function Home() {
  const user=await getCurrentUser();
  const courses=catalog().slice(0,3);
  return <><PublicNav user={user}/><main id="principal">
    <section className="wrap hero">
      <div className="hero-copy"><p className="eyebrow"><span className="label-rule"/> Plateforme pédagogique</p>
        <h1>Les cours, <em>à portée de page.</em></h1>
        <p className="hero-description">Retrouve les supports de tes enseignants, avance chapitre après chapitre et pose tes questions au fil du cours.</p>
        <div className="hero-actions"><Link href="/catalogue" className="primary-link">Explorer les cours <ArrowRight size={19}/></Link><Link href={user?"/espace":"/inscription"} className="text-link">{user?"Ouvrir mon espace":"Créer un compte"}</Link></div>
      </div>
      <div className="hero-media"><Image src="/hero.webp" priority fill sizes="(max-width: 760px) 100vw, 45vw" alt="Cahier ouvert sur une table bleu encre, éclairé par le soleil"/></div>
    </section>
    <div className="feature-strip"><div className="wrap strip-inner"><span><BookOpen size={20}/> Cours par chapitres</span><span><Play size={20}/> Vidéos et supports PDF</span><span><ClipboardCheck size={20}/> Progression personnelle</span></div></div>
    <section className="wrap public-section" id="cours">
      <p className="eyebrow"><span className="label-rule"/> Le catalogue</p>
      <h2>Choisis ton prochain cours.</h2>
      <p className="lede">Découvre les programmes, puis demande à rejoindre un cours auprès de l’enseignant.</p>
      {courses.length?<div className="course-grid">{courses.map(course=><CourseCard key={course.id} course={course}/>)}</div>:<Empty title="Aucun cours publié" description="Les premiers cours apparaîtront ici après leur publication."/>}
      <Link href="/catalogue" className="text-link section-link">Voir le catalogue complet <ArrowRight size={18}/></Link>
    </section>
    <section className="wrap public-section how"><div><p className="eyebrow"><span className="label-rule"/> Trois espaces, un même cours</p><h2>Chacun a son rôle.</h2></div><dl>
      <div><BookOpen size={22}/><div><dt>Étudiants</dt><dd>Demande une place, ouvre tes supports et retrouve ta progression.</dd></div></div>
      <div><MessageSquare size={22}/><div><dt>Enseignants</dt><dd>Compose tes chapitres, publie tes ressources et réponds à tes étudiants.</dd></div></div>
      <div><PanelTop size={22}/><div><dt>Administration</dt><dd>Gère les comptes et la visibilité des cours dans le catalogue.</dd></div></div>
    </dl></section>
  </main><Footer/></>;
}
