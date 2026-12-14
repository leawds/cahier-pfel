import { MessageSquare } from "lucide-react";
import { sendMessage } from "@/app/actions";
import { readMessages } from "@/lib/data";
import { ActionForm } from "@/components/action-form";
import { Area, Hidden } from "@/components/fields";

const date = new Intl.DateTimeFormat("fr-DZ",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Algiers"});
export function Discussion({courseId}:{courseId:string}) {
  const messages=readMessages(courseId);
  return <section className="panel discussion" id="discussion">
    <h2><MessageSquare size={21}/> Discussion du cours</h2>
    <p className="muted">Les messages sont visibles par l’enseignant et les étudiants inscrits à ce cours.</p>
    {messages.length ? <ol className="message-list">{messages.map(m=><li key={m.id}><div><strong>{m.name}</strong>{m.role==="TEACHER" && <span className="badge">Enseignant</span>}<time dateTime={m.createdAt.replace(" ","T")+"Z"}>{date.format(new Date(m.createdAt.replace(" ","T")+"Z"))}</time></div><p>{m.body}</p></li>)}</ol> : <p className="discussion-empty">Aucun message pour le moment.</p>}
    <ActionForm action={sendMessage} label="Publier le message"><Hidden name="courseId" value={courseId}/><Area name="body" label="Ton message" max={2000} rows={3} placeholder="Pose une question ou partage une précision…"/></ActionForm>
  </section>;
}
