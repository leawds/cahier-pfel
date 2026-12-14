import Link from "next/link";
import { ArrowUpRight, Binary, BookOpen, Boxes, Shapes } from "lucide-react";
import type { Course } from "@/lib/data";

const Icons = {blue:Shapes,sage:Binary,gold:Boxes};
export function CourseArt({course}:{course:Pick<Course,"tone"|"category">}) {
  const Icon=Icons[course.tone];
  return <div className={"course-art "+course.tone}><span>{course.category}</span><Icon className="art-icon" size={94} strokeWidth={0.9} aria-hidden/></div>;
}
export function CourseCard({course}: {course:Course}) {
  return <article className="course-card">
    <CourseArt course={course}/>
    <div className="course-copy">
      <p className="mini-meta"><BookOpen size={15}/> {course.chapterCount} {course.chapterCount===1?"chapitre":"chapitres"}</p>
      <h3><Link href={"/catalogue/"+course.slug}>{course.title}<ArrowUpRight size={19}/></Link></h3>
      <p>{course.summary}</p>
      <span className="course-author">{course.teacherName}</span>
    </div>
  </article>;
}
