import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, Clock } from "lucide-react";
import { requireRole } from "@/lib/access";
import { studentCourses } from "@/lib/data";
import { CourseArt } from "@/components/course-card";
import { Dashboard, Empty, PageTitle } from "@/components/shell";
import { EnrollmentBadge } from "@/components/status";
export const metadata={title:"Espace étudiant"};
export default async function StudentPage() {
  const u=await requireRole("STUDENT"), courses=studentCourses(u.id), active=courses.filter(c=>c.status==="APPROVED"), other=courses.filter(c=>c.status!=="APPROVED");
  return <Dashboard user={u}><PageTitle eyebrow="Espace étudiant" title={"Bonjour, "+u.name.split(/\s+/)[0]+"."} description="Retrouve tes cours, ton avancement et le suivi de tes demandes." action={<Link className="primary-link" href="/catalogue">Explorer le catalogue <ArrowRight size={17}/></Link>}/>
    <div className="metrics"><div><BookOpen size={20}/><strong>{active.length}</strong><span>Cours accessibles</span></div><div><CheckCircle2 size={20}/><strong>{active.reduce((n,c)=>n+c.done,0)}</strong><span>Ressources terminées</span></div><div><Clock size={20}/><strong>{other.filter(c=>c.status==="PENDING").length}</strong><span>Demandes en attente</span></div></div>
    <section className="block"><div className="section-title"><h2>Mes cours</h2></div>{active.length?<ul className="course-rows student-rows">{active.map(c=><li key={c.id}><CourseArt course={c}/><div><h3><Link href={"/etudiant/cours/"+c.slug}>{c.title}</Link></h3><p>{c.teacherName}</p></div><div className="progress-cell"><progress max={Math.max(1,c.resourceCount)} value={c.done} aria-label={"Progression : "+c.title}/><small>{c.done} / {c.resourceCount} terminées</small></div><Link className="text-link" href={"/etudiant/cours/"+c.slug}>Ouvrir <ArrowRight size={17}/><span className="sr-only"> : {c.title}</span></Link></li>)}</ul>:<Empty title="Aucun cours accessible pour l’instant" description="Choisis un cours dans le catalogue. Il apparaîtra ici dès que l’enseignant aura accepté ta demande." action={<Link href="/catalogue" className="text-link">Voir le catalogue <ArrowRight size={16}/></Link>}/>}</section>
    <section className="block"><div className="section-title"><h2>Mes demandes</h2></div>{other.length?<ul className="request-list">{other.map(c=><li key={c.id}><Link href={"/catalogue/"+c.slug}>{c.title}</Link><EnrollmentBadge status={c.status}/></li>)}</ul>:<p className="muted">Aucune demande en attente ou refusée.</p>}</section>
  </Dashboard>;
}
