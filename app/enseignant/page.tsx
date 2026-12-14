import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardList, Plus, Users } from "lucide-react";
import { requireRole } from "@/lib/access";
import { applications, teacherCourses } from "@/lib/data";
import { CourseArt } from "@/components/course-card";
import { Dashboard, Empty, PageTitle } from "@/components/shell";
import { CourseBadge } from "@/components/status";
export const metadata={title:"Espace enseignant"};
export default async function TeacherPage() {
  const u=await requireRole("TEACHER"), courses=teacherCourses(u.id), rows=applications(u.id);
  const pending=rows.filter(a=>a.status==="PENDING").length, students=new Set(rows.filter(a=>a.status==="APPROVED"&&!a.disabled).map(a=>a.studentId)).size;
  return <Dashboard user={u}><PageTitle eyebrow="Espace enseignant" title="Mes cours" description="Prépare tes chapitres, publie tes supports et suis les inscriptions." action={<Link href="/enseignant/cours/nouveau" className="primary-link"><Plus size={18}/> Créer un cours</Link>}/>
    <div className="metrics"><div><BookOpen size={20}/><strong>{courses.filter(c=>c.published&&!c.blocked).length}</strong><span>Cours publiés</span></div><Link href="/enseignant/inscriptions"><ClipboardList size={20}/><strong>{pending}</strong><span>Demandes en attente <ArrowRight size={14}/></span></Link><div><Users size={20}/><strong>{students}</strong><span>Étudiants acceptés</span></div></div>
    <section className="block"><div className="section-title"><h2>Bibliothèque de cours</h2><span className="muted">{courses.length} {courses.length===1?"cours créé":"cours créés"}</span></div>
      {courses.length?<ul className="course-rows">{courses.map(c=><li key={c.id}><CourseArt course={c}/><div><h3><Link href={"/enseignant/cours/"+c.id}>{c.title}</Link></h3><p>{c.chapterCount} {c.chapterCount===1?"chapitre":"chapitres"} · {c.resourceCount} {c.resourceCount===1?"ressource":"ressources"}</p></div><CourseBadge course={c}/><Link href={"/enseignant/cours/"+c.id} className="text-link">Gérer <ArrowRight size={17}/><span className="sr-only"> : {c.title}</span></Link></li>)}</ul>:<Empty title="Ton premier cours" description="Crée un brouillon pour commencer à organiser tes supports." action={<Link href="/enseignant/cours/nouveau" className="text-link">Créer un cours <ArrowRight size={16}/></Link>}/>}
    </section></Dashboard>;
}
