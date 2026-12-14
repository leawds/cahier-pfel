import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createCourse } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { CourseFields } from "@/components/fields";
import { Dashboard, PageTitle } from "@/components/shell";
import { requireRole } from "@/lib/access";
export default async function NewCourse() {
  const u=await requireRole("TEACHER");
  return <Dashboard user={u}><Link className="back" href="/enseignant"><ArrowLeft size={16}/> Mes cours</Link><PageTitle eyebrow="Atelier du cours" title="Créer un cours" description="Le cours reste en brouillon tant que tu ne le publies pas."/><section className="panel form-panel"><ActionForm action={createCourse} label="Créer le brouillon"><CourseFields/></ActionForm></section></Dashboard>;
}
