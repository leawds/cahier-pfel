import Link from "next/link";
import { decideEnrollment } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Hidden } from "@/components/fields";
import { Dashboard, Empty, PageTitle } from "@/components/shell";
import { EnrollmentBadge } from "@/components/status";
import { requireRole } from "@/lib/access";
import { applications, teacherCourses } from "@/lib/data";

export const metadata={title:"Inscriptions"};
export default async function Enrollments({searchParams}:{searchParams:Promise<{cours?:string}>}) {
  const u=await requireRole("TEACHER"), filters=await searchParams;
  const courses=teacherCourses(u.id), picked=courses.find(c=>c.id===filters.cours);
  const rows=applications(u.id,picked?.id);
  return <Dashboard user={u} active="/enseignant/inscriptions"><PageTitle eyebrow="Espace enseignant" title="Inscriptions" description="Accepte ou refuse les demandes pour tes cours et consulte la progression des étudiants."/>
    <div className="filter-bar"><Link href="/enseignant/inscriptions" aria-current={!picked?"page":undefined}>Tous les cours</Link>{courses.map(c=><Link key={c.id} aria-current={picked?.id===c.id?"page":undefined} href={"/enseignant/inscriptions?cours="+c.id}>{c.title}</Link>)}</div>
    {rows.length?<div className="table-wrap"><table><caption className="sr-only">Demandes d’inscription</caption><thead><tr><th>Étudiant</th><th>Cours</th><th>Statut</th><th>Progression</th><th>Décision</th></tr></thead><tbody>
      {rows.map(row=><tr key={row.courseId+row.studentId}><td><strong>{row.name}</strong><small>{row.email}</small></td><td><Link className="table-link" href={"/enseignant/cours/"+row.courseId}>{row.title}</Link></td><td><EnrollmentBadge status={row.status}/></td><td>{row.status==="APPROVED"?row.done+" / "+row.total:"—"}</td><td><div className="row-actions">
      {row.disabled?<span className="muted">Compte suspendu</span>:(["APPROVED","REJECTED"] as const).filter(s=>s!==row.status).map(s=><ActionForm key={s} action={decideEnrollment} label={s==="APPROVED"?"Accepter":row.status==="APPROVED"?"Retirer l’accès":"Refuser"} variant={s==="APPROVED"?"primary":"secondary"} size="sm"><Hidden name="courseId" value={row.courseId}/><Hidden name="studentId" value={row.studentId}/><Hidden name="status" value={s}/></ActionForm>)}
      </div></td></tr>)}
    </tbody></table></div>:<Empty title="Aucune demande" description="Les demandes de tes étudiants s’afficheront ici."/>}
  </Dashboard>;
}
