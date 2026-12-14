import { statusLabel, type Course, type Status } from "@/lib/data";
export function EnrollmentBadge({status}:{status:Status}) {
  return <span className={"badge "+(status==="PENDING"?"pending":status==="APPROVED"?"approved":"rejected")}>{statusLabel[status]}</span>;
}
export function CourseBadge({course}:{course:Pick<Course,"blocked"|"published">}) {
  return <span className={"badge "+(course.blocked?"rejected":course.published?"approved":"")}>{course.blocked?"Masqué":course.published?"Publié":"Brouillon"}</span>;
}
