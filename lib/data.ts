import { all, one } from "@/lib/db";

export type Role = "ADMIN" | "TEACHER" | "STUDENT";
export type User = { id: string; name: string; email: string; role: Role; disabled: number };
export type Course = {
  id: string; slug: string; teacherId: string; teacherName: string; title: string; category: string;
  summary: string; tone: "blue" | "sage" | "gold"; published: number; blocked: number;
  chapterCount: number; resourceCount: number; createdAt: string;
};
export type Chapter = { id: string; courseId: string; title: string; description: string; position: number };
export type Kind = "TEXT" | "PDF" | "VIDEO" | "YOUTUBE";
export type Resource = {
  id: string; chapterId: string; title: string; kind: Kind; body: string;
  storageKey: string | null; fileName: string | null; mime: string | null; position: number;
};
export type Status = "PENDING" | "APPROVED" | "REJECTED";
export type Application = {
  courseId: string; studentId: string; name: string; email: string; title: string; status: Status;
  requestedAt: string; done: number; total: number; disabled: number;
};
export type Message = { id: string; name: string; role: Role; body: string; createdAt: string };
export const roleLabel = { ADMIN: "Administration", TEACHER: "Enseignant", STUDENT: "Étudiant" };
export const kindLabel = { TEXT: "Texte", PDF: "PDF", VIDEO: "Vidéo", YOUTUBE: "YouTube" };
export const statusLabel = { PENDING: "En attente", APPROVED: "Acceptée", REJECTED: "Refusée" };

const courseSelect = "SELECT c.*,u.name AS teacherName, (SELECT count(*) FROM chapter WHERE courseId=c.id) AS chapterCount, (SELECT count(*) FROM resource r JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=c.id) AS resourceCount FROM course c JOIN user u ON u.id=c.teacherId ";
const publiclyVisible = "c.published=1 AND c.blocked=0 AND u.disabled=0";
export const catalog = () => all<Course>(courseSelect + "WHERE " + publiclyVisible + " ORDER BY c.createdAt,c.title");
export const publicCourse = (slug: string) => one<Course>(courseSelect + "WHERE c.slug=? AND " + publiclyVisible, slug);
export const teacherCourses = (teacherId: string) => all<Course>(courseSelect + "WHERE c.teacherId=? ORDER BY c.createdAt DESC,c.title", teacherId);
export const adminCourses = () => all<Course>(courseSelect + "ORDER BY c.createdAt DESC,c.title");
export const courseById = (id: string) => one<Course>(courseSelect + "WHERE c.id=?", id);
export const teacherCourse = (id: string, teacherId: string) => one<Course>(courseSelect + "WHERE c.id=? AND c.teacherId=?", id, teacherId);
export const outline = (courseId: string) => all<Chapter>("SELECT * FROM chapter WHERE courseId=? ORDER BY position,id", courseId);
export function curriculum(courseId: string) {
  const media = all<Resource>("SELECT r.* FROM resource r JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=? ORDER BY r.position,r.id", courseId);
  const grouped = new Map<string, Resource[]>();
  for (const item of media) {
    const group = grouped.get(item.chapterId) ?? [];
    group.push(item);
    grouped.set(item.chapterId, group);
  }
  return outline(courseId).map((chapter) => ({ ...chapter, resources: grouped.get(chapter.id) ?? [] }));
}
export const statusOf = (studentId: string, courseId: string) =>
  one<{ status: Status }>("SELECT status FROM enrollment WHERE studentId=? AND courseId=?", studentId, courseId)?.status;
export const readMessages = (courseId: string) => all<Message>("SELECT m.id,u.name,u.role,m.body,m.createdAt FROM message m JOIN user u ON u.id=m.authorId WHERE m.courseId=? ORDER BY m.createdAt,m.rowid", courseId);

export const progressIds = (courseId: string, studentId: string) =>
  new Set(all<{resourceId: string}>("SELECT p.resourceId FROM progress p JOIN resource r ON r.id=p.resourceId JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=? AND p.studentId=?", courseId, studentId).map((row) => row.resourceId));
export const studentCourses = (studentId: string) =>
  all<Course & {status:Status; done: number}>(courseSelect.replace("SELECT c.*,", "SELECT c.*,e.status,(SELECT count(*) FROM progress p JOIN resource r ON r.id=p.resourceId JOIN chapter ch ON ch.id=r.chapterId WHERE p.studentId=e.studentId AND ch.courseId=c.id) AS done,") +
    "JOIN enrollment e ON e.courseId=c.id WHERE e.studentId=? AND " + publiclyVisible + " ORDER BY e.requestedAt DESC", studentId);
export const applications = (teacherId: string, courseId?: string) =>
  all<Application>("SELECT e.*,u.name,u.email,u.disabled,c.title,(SELECT count(*) FROM resource r JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=c.id) AS total,(SELECT count(*) FROM progress p JOIN resource r ON r.id=p.resourceId JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=c.id AND p.studentId=e.studentId) AS done FROM enrollment e JOIN course c ON c.id=e.courseId JOIN user u ON u.id=e.studentId WHERE c.teacherId=? " +
    (courseId ? "AND c.id=? " : "") + "ORDER BY CASE e.status WHEN 'PENDING' THEN 0 ELSE 1 END,e.requestedAt DESC", ...(courseId ? [teacherId,courseId] : [teacherId]));
export const accounts = () => all<User>("SELECT id,name,email,role,disabled FROM user ORDER BY disabled,role,name");

export function canReadCourse(user: User, course: Pick<Course, "id"|"teacherId"|"published"|"blocked">, teacherDisabled = 0) {
  if (user.role === "ADMIN" || (user.role === "TEACHER" && course.teacherId === user.id)) return true;
  return user.role === "STUDENT" && course.published === 1 && course.blocked === 0 && teacherDisabled === 0 && statusOf(user.id, course.id) === "APPROVED";
}
export function resourceAccess(id: string) {
  return one<Resource & {courseId: string; teacherId: string; teacherDisabled: number; published: number; blocked: number}>(
    "SELECT r.*,c.id AS courseId,c.teacherId,c.published,c.blocked,u.disabled AS teacherDisabled FROM resource r JOIN chapter ch ON ch.id=r.chapterId JOIN course c ON c.id=ch.courseId JOIN user u ON u.id=c.teacherId WHERE r.id=?", id);
}
