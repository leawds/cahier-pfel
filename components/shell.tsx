import Link from "next/link";
import { ArrowUpRight, BookOpen, FolderOpen, GraduationCap, LayoutDashboard, Library, Users } from "lucide-react";
import { Brand } from "@/components/brand";
import { Logout } from "@/components/auth-form";
import { roleLabel, type User } from "@/lib/data";
export const homeFor = {ADMIN:"/admin",TEACHER:"/enseignant",STUDENT:"/etudiant"};

export function PublicNav({user}: {user:User|null}) {
  return <header className="site-header"><div className="wrap nav-inner"><Brand/><nav aria-label="Navigation principale"><Link className="nav-link" href="/catalogue">Catalogue</Link>{user?<Link className="public-sign" href="/espace">Mon espace <ArrowUpRight size={16}/></Link>:<Link className="public-sign" href="/connexion">Connexion <ArrowUpRight size={16}/></Link>}</nav></div></header>;
}
export function Footer() {
  return <footer className="site-footer"><div className="wrap"><Brand/><p>Plateforme pédagogique · Projet PFEL</p><Link href="/catalogue">Voir le catalogue <ArrowUpRight size={14}/></Link></div></footer>;
}
const navigation = {
  ADMIN:[{label:"Vue d’ensemble",href:"/admin",icon:LayoutDashboard},{label:"Comptes",href:"/admin#comptes",icon:Users},{label:"Cours",href:"/admin#cours",icon:Library}],
  TEACHER:[{label:"Mes cours",href:"/enseignant",icon:FolderOpen},{label:"Inscriptions",href:"/enseignant/inscriptions",icon:Users}],
  STUDENT:[{label:"Mon espace",href:"/etudiant",icon:LayoutDashboard},{label:"Catalogue",href:"/catalogue",icon:Library}],
};
export function Dashboard({user,active,children}: {user:User;active?:string;children:React.ReactNode}) {
  const initials=user.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join("");
  return <div className="workspace"><a className="skip" href="#principal">Aller au contenu</a><aside className="sidebar">
    <div className="side-top"><Brand/><p className="side-role"><GraduationCap size={15}/>{roleLabel[user.role]}</p></div>
    <nav aria-label="Espace personnel">{navigation[user.role].map(({href,label,icon:Icon},i)=><Link href={href} key={href} aria-current={(active||navigation[user.role][0].href)===href?"page":undefined}><Icon size={18}/>{label}</Link>)}</nav>
    <div className="side-bottom"><Link className="logout" href={user.role==="STUDENT"?"/":"/catalogue"}><BookOpen size={17}/> {user.role==="STUDENT"?"Accueil":"Catalogue public"}</Link><Logout/></div>
  </aside>
  <div className="work-main"><header className="work-top"><span>Plateforme pédagogique</span><span className="user-chip"><span className="avatar" aria-hidden>{initials}</span><span>{user.name}</span></span></header>
  <main className="work-content" id="principal">{children}</main></div></div>;
}
export function PageTitle({eyebrow,title,description,action}: {eyebrow?:string;title:string;description?:string;action?:React.ReactNode}) {
  return <div className="page-title"><div>{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description&&<p className="lede">{description}</p>}</div>{action}</div>;
}
export function Empty({title,description,action}: {title:string;description:string;action?:React.ReactNode}) {
  return <div className="empty"><BookOpen size={24}/><h3>{title}</h3><p>{description}</p>{action}</div>;
}
