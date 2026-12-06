// Compatibility view of the curriculum registry (learn/curriculum.ts) in the R1 shape that
// CurriculumMap and the AutonomousEV routes use. Only "available" lessons are linked; every
// other lesson is labelled planned.
import { CHAPTERS } from "./learn/curriculum";

export interface LessonEntry { n: number; title: string; status: "available" | "planned"; slug?: string; release?: string }
export interface Chapter { n: number; title: string; lessons: LessonEntry[] }

export const CURRICULUM: Chapter[] = CHAPTERS.map((c) => ({
  n: c.n,
  title: c.title,
  lessons: c.lessons.map((l) => (l.status === "available" ? { n: l.n, title: l.title, status: "available" as const, slug: l.slug } : { n: l.n, title: l.title, status: "planned" as const, release: "R2–R6" })),
}));

if (CURRICULUM.length !== 12 || CURRICULUM.flatMap((c) => c.lessons).length !== 36) throw new Error("The curriculum map must list 12 chapters and 36 lessons.");
