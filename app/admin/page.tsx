import { BookOpen, GraduationCap, Users } from "lucide-react";
import { changeAccount, createAccount, moderateCourse } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Field, Hidden } from "@/components/fields";
import { Dashboard, Empty, PageTitle } from "@/components/shell";
import { CourseBadge } from "@/components/status";
import { requireRole } from "@/lib/access";
import { accounts, adminCourses, roleLabel } from "@/lib/data";

export const metadata={title:"Administration"};
export default async function AdminPage() {
  const u=await requireRole("ADMIN"), users=accounts(), courses=adminCourses();
  return <Dashboard user={u}><PageTitle eyebrow="Administration" title="Vue d’ensemble" description="Gère les comptes et la visibilité des cours dans le catalogue."/>
    <div className="metrics"><div><Users size={20}/><strong>{users.filter(r=>r.role==="STUDENT").length}</strong><span>Comptes étudiants</span></div><div><GraduationCap size={20}/><strong>{users.filter(r=>r.role==="TEACHER").length}</strong><span>Comptes enseignants</span></div><div><BookOpen size={20}/><strong>{courses.length}</strong><span>Cours créés</span></div></div>
    <section className="block" id="comptes"><div className="section-title"><h2>Comptes</h2></div>
      <details className="panel folded account-form"><summary>Créer un compte enseignant ou étudiant</summary><ActionForm action={createAccount} label="Créer le compte"><div className="field-grid"><Field name="name" label="Nom complet" min={2} max={100}/><Field name="email" label="Adresse e-mail" type="email" max={180}/><Field name="password" label="Mot de passe initial" type="password" min={8} max={128} autoComplete="new-password"/><label className="field"><span>Rôle</span><select name="role" defaultValue="TEACHER"><option value="TEACHER">Enseignant</option><option value="STUDENT">Étudiant</option></select></label></div></ActionForm></details>
      <div className="table-wrap"><table><caption className="sr-only">Comptes de la plateforme</caption><thead><tr><th>Compte</th><th>Rôle</th><th>État</th><th>Gestion</th></tr></thead><tbody>{users.map(r=><tr key={r.id}><td><strong>{r.name}</strong><small>{r.email}</small></td><td>{roleLabel[r.role]}</td><td><span className={"badge "+(r.disabled?"rejected":"approved")}>{r.disabled?"Suspendu":"Actif"}</span></td><td>{r.role!=="ADMIN"?<ActionForm action={changeAccount} variant="secondary" size="sm" label={r.disabled?"Réactiver":"Suspendre"}><Hidden name="userId" value={r.id}/><Hidden name="disabled" value={r.disabled?"0":"1"}/></ActionForm>:<span className="muted">Compte protégé</span>}</td></tr>)}</tbody></table></div>
    </section>
    <section className="block" id="cours"><div className="section-title"><h2>Cours</h2></div>
    {courses.length?<div className="table-wrap"><table><caption className="sr-only">Cours de la plateforme</caption><thead><tr><th>Titre</th><th>Enseignant</th><th>Publication</th><th>Visibilité</th></tr></thead><tbody>{courses.map(c=><tr key={c.id}><td><strong>{c.title}</strong><small>{c.category}</small></td><td>{c.teacherName}</td><td><CourseBadge course={c}/></td><td><ActionForm action={moderateCourse} variant="secondary" size="sm" label={c.blocked?"Réautoriser":"Masquer"}><Hidden name="courseId" value={c.id}/><Hidden name="blocked" value={c.blocked?"0":"1"}/></ActionForm></td></tr>)}</tbody></table></div>:<Empty title="Aucun cours" description="Les cours des enseignants apparaîtront ici."/>}
    </section>
  </Dashboard>;
}
