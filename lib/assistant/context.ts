import { createHash, randomUUID } from "node:crypto";
import type { Course, Kind } from "@/lib/data";
import { all, one, run, transaction } from "@/lib/db";
import { mediaPath } from "@/lib/media";
import { readPdfPages } from "./pdf";
import type { AssistantContext, AssistantMode, AssistantSource } from "./types";

type Lesson = {
  id: string;
  title: string;
  kind: Kind;
  body: string;
  storageKey: string | null;
  chapterId: string;
  chapterTitle: string;
  description: string;
};

type CourseResourceRow = {
  id: string;
  chapterId: string;
  chapterTitle: string;
  chapterDescription: string;
  chapterPosition: number;
  title: string;
  kind: Kind;
  body: string;
  storageKey: string | null;
  position: number;
};

type StoredChunk = {
  id: string;
  resourceId: string;
  chunkIndex: number;
  page: number | null;
  contentHash: string;
  content: string;
};

type IndexedChunk = {
  resourceId: string;
  chapterId: string;
  chapterTitle: string;
  resourceTitle: string;
  page?: number;
  text: string;
  chunkIndex: number;
  resourceOrder: number;
};

const SHORT_TECH_TERMS = new Set([
  "ai", "ia", "bd", "db", "pk", "fk", "er", "ml", "dl", "id", "ui", "ux",
  "io", "ip", "os", "js", "ts", "go", "py", "nf", "c", "r",
]);

const STOP_WORDS = new Set([
  "alors", "apres", "aussi", "autre", "avant", "avec", "avoir", "cette", "ceux",
  "chez", "comme", "comment", "cours", "dans", "depuis", "des", "doit", "donc",
  "donne", "elle", "elles", "entre", "est", "etre", "explique", "faire", "fais",
  "fait", "faut", "ici", "ils", "les", "leur", "leurs", "mais", "meme", "mes",
  "moi", "mon", "nos", "notre", "notion", "nous", "par", "pas", "peut", "peux",
  "plus", "pour", "pourquoi", "quand", "que", "quel", "quelle", "quelles",
  "quels", "qui", "quoi", "sans", "ses", "sont", "sur", "tes", "ton", "tous",
  "tout", "toute", "toutes", "tres", "une", "vos", "votre", "vous",
]);

export function findAssistantLesson(courseId: string, resourceId: string) {
  return one<Lesson>(
    "SELECT r.*, ch.title AS chapterTitle, ch.description FROM resource r " +
      "JOIN chapter ch ON ch.id=r.chapterId WHERE ch.courseId=? AND r.id=?",
    courseId,
    resourceId,
  );
}

export function invalidateResourceChunks(resourceId: string) {
  run("DELETE FROM resource_chunk WHERE resourceId=?", resourceId);
}

function tokenize(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
  const raw = normalized.match(/[a-z0-9]+/g) ?? [];
  return raw.filter((token) => {
    if (STOP_WORDS.has(token)) return false;
    if (token.length >= 3) return true;
    return SHORT_TECH_TERMS.has(token);
  });
}

function chunkText(text: string, size = 620, overlap = 120): string[] {
  const clean = text.trim().replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n");
  if (!clean) return [];
  if (clean.length <= size) return [clean];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + size);
    if (end < clean.length) {
      const breakAt = Math.max(
        clean.lastIndexOf("\n", end),
        clean.lastIndexOf(". ", end),
        clean.lastIndexOf(" ", end),
      );
      if (breakAt > start + Math.floor(size * 0.5)) {
        end = breakAt + (clean[breakAt] === "." ? 1 : 0);
      }
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

function sanitizeExcerpt(text: string): string {
  return text
    .replace(/FIN DU CONTEXTE/gi, "[fin-extrait]")
    .replace(/CONTEXTE DU COURS/gi, "[extrait]")
    .replace(/QUESTION DE L[’']ÉTUDIANT/gi, "[question]");
}

function resourceHash(row: CourseResourceRow): string {
  const seed = row.kind === "PDF"
    ? `${row.kind}:${row.storageKey ?? ""}:${row.title}`
    : `${row.kind}:${row.title}:${row.body}`;
  return createHash("sha256").update(seed).digest("hex").slice(0, 16);
}

async function ensureCourseIndex(
  courseId: string,
  signal: AbortSignal,
): Promise<IndexedChunk[]> {
  const rows = all<CourseResourceRow>(
    "SELECT r.id, r.chapterId, ch.title AS chapterTitle, ch.description AS chapterDescription, " +
      "ch.position AS chapterPosition, r.title, r.kind, r.body, r.storageKey, r.position " +
      "FROM resource r JOIN chapter ch ON ch.id=r.chapterId " +
      "WHERE ch.courseId=? ORDER BY ch.position, ch.id, r.position, r.id",
    courseId,
  );

  const cachedRows = all<StoredChunk>(
    "SELECT id, resourceId, chunkIndex, page, contentHash, content " +
      "FROM resource_chunk WHERE courseId=? ORDER BY resourceId, chunkIndex",
    courseId,
  );
  const byResource = new Map<string, StoredChunk[]>();
  for (const row of cachedRows) {
    const list = byResource.get(row.resourceId) ?? [];
    list.push(row);
    byResource.set(row.resourceId, list);
  }

  const indexed: IndexedChunk[] = [];
  for (let order = 0; order < rows.length; order++) {
    const row = rows[order];
    if (row.kind !== "TEXT" && row.kind !== "PDF") continue;

    const hash = resourceHash(row);
    const existing = byResource.get(row.id);
    if (existing?.length && existing[0].contentHash === hash) {
      for (const chunk of existing) {
        indexed.push({
          resourceId: row.id,
          chapterId: row.chapterId,
          chapterTitle: row.chapterTitle,
          resourceTitle: row.title,
          page: chunk.page ?? undefined,
          text: chunk.content,
          chunkIndex: chunk.chunkIndex,
          resourceOrder: order,
        });
      }
      continue;
    }

    const fresh: { page?: number; text: string }[] = [];
    if (row.kind === "TEXT") {
      for (const piece of chunkText(row.body)) fresh.push({ text: piece });
    } else if (row.kind === "PDF" && row.storageKey) {
      const file = mediaPath(row.storageKey);
      if (file) {
        const pages = await readPdfPages(file, signal).catch((err) => {
          if (signal.aborted) throw err;
          console.error("[rag-pdf]", err);
          return [];
        });
        for (const page of pages) {
          for (const piece of chunkText(page.text)) {
            fresh.push({ page: page.number, text: piece });
          }
        }
      }
    }

    if (fresh.length) {
      transaction(() => {
        run("DELETE FROM resource_chunk WHERE resourceId=?", row.id);
        fresh.forEach((chunk, chunkIndex) => {
          run(
            "INSERT INTO resource_chunk(id, resourceId, courseId, chunkIndex, page, contentHash, content) " +
              "VALUES(?,?,?,?,?,?,?)",
            randomUUID(),
            row.id,
            courseId,
            chunkIndex,
            chunk.page ?? null,
            hash,
            chunk.text,
          );
        });
      });
      fresh.forEach((chunk, chunkIndex) => {
        indexed.push({
          resourceId: row.id,
          chapterId: row.chapterId,
          chapterTitle: row.chapterTitle,
          resourceTitle: row.title,
          page: chunk.page,
          text: chunk.text,
          chunkIndex,
          resourceOrder: order,
        });
      });
    }
  }

  return indexed;
}

function rankBM25(
  chunks: IndexedChunk[],
  query: string,
  lesson: Lesson,
  mode: AssistantMode,
  topK: number,
): Array<{ chunk: IndexedChunk; score: number }> {
  if (!chunks.length) return [];

  const queryTerms = [...new Set(tokenize(query))];
  const docTokens = chunks.map((chunk) =>
    tokenize(`${chunk.chapterTitle} ${chunk.resourceTitle} ${chunk.text}`),
  );
  const N = chunks.length;
  const avgLen =
    docTokens.reduce((sum, tokens) => sum + tokens.length, 0) / Math.max(1, N);

  const df = new Map<string, number>();
  for (const tokens of docTokens) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const k1 = 1.5;
  const b = 0.75;

  const scored = chunks.map((chunk, idx) => {
    const tokens = docTokens[idx];
    const tf = new Map<string, number>();
    for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);

    let bm25 = 0;
    for (const term of queryTerms) {
      const freq = tf.get(term) ?? 0;
      if (!freq) continue;
      const docFreq = df.get(term) ?? 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      bm25 += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (tokens.length / Math.max(1, avgLen)))));
    }

    const sameResource = chunk.resourceId === lesson.id;
    const sameChapter = chunk.chapterId === lesson.chapterId;
    const boost = sameResource ? 1.55 : sameChapter ? 1.22 : 1.0;

    // For quiz/summary modes or queries with no lexical match, give a baseline priority
    // to the opened lesson and its chapter so generation stays tightly grounded.
    const modeBias = mode === "tutor"
      ? (sameResource ? 0.12 : sameChapter ? 0.05 : 0)
      : (sameResource ? 2.4 : sameChapter ? 1.1 : 0.25);

    const score = bm25 * boost + modeBias;
    return { chunk, score };
  });

  scored.sort((a, bItem) =>
    bItem.score - a.score ||
    a.chunk.resourceOrder - bItem.chunk.resourceOrder ||
    a.chunk.chunkIndex - bItem.chunk.chunkIndex,
  );

  return scored.slice(0, topK);
}

export async function buildAssistantContext(
  course: Pick<Course, "id" | "title" | "summary">,
  lesson: Lesson,
  question: string,
  mode: AssistantMode,
  signal: AbortSignal,
): Promise<{ text: string; context: AssistantContext }> {
  const heading = [
    "Cours : " + course.title,
    "Présentation : " + course.summary.slice(0, 420),
    "Chapitre ouvert : " + lesson.chapterTitle,
    ...(lesson.description ? ["Objectifs du chapitre : " + lesson.description.slice(0, 420)] : []),
    "Support actuellement ouvert : " + lesson.title + " (" + lesson.kind + ")",
  ];

  if (lesson.kind === "VIDEO" || lesson.kind === "YOUTUBE") {
    heading.push(
      "Note : la piste audio de la vidéo n’est pas transcrite ; les passages ci-dessous proviennent des textes et PDF indexés du cours.",
    );
  }

  const allChunks = await ensureCourseIndex(course.id, signal);
  const topK = mode === "tutor" ? 5 : 6;
  const ranked = rankBM25(allChunks, question, lesson, mode, topK);

  const sources: AssistantSource[] = ranked.map(({ chunk, score }, index) => ({
    ref: `S${index + 1}`,
    resourceId: chunk.resourceId,
    resourceTitle: chunk.resourceTitle,
    chapterTitle: chunk.chapterTitle,
    page: chunk.page,
    excerpt: chunk.text.slice(0, 170) + (chunk.text.length > 170 ? "…" : ""),
    score: Math.round(score * 100) / 100,
  }));

  const pages = [
    ...new Set(
      sources
        .filter((s) => s.resourceId === lesson.id && typeof s.page === "number")
        .map((s) => s.page as number),
    ),
  ].sort((a, b) => a - b);

  const fromMultipleResources = new Set(sources.map((s) => s.resourceId)).size > 1;
  const context: AssistantContext = {
    label: fromMultipleResources
      ? `${lesson.title} (+ corpus du cours)`
      : sources.length
        ? lesson.title
        : "Informations du chapitre",
    pages: pages.length ? pages : undefined,
    courseScope: fromMultipleResources,
    chunksIndexed: allChunks.length,
    sources,
  };

  if (!ranked.length && lesson.kind === "PDF") {
    heading.push("Aucun texte exploitable n’a pu être extrait de ce PDF (PDF scanné ?).");
  }

  const excerpts = ranked.map(({ chunk }, index) => {
    const ref = `S${index + 1}`;
    const location = chunk.page
      ? `${chunk.chapterTitle} · ${chunk.resourceTitle} · p. ${chunk.page}`
      : `${chunk.chapterTitle} · ${chunk.resourceTitle}`;
    return `[${ref}] (${location})\n${sanitizeExcerpt(chunk.text)}`;
  });

  return {
    text: [...heading, "", ...excerpts].join("\n"),
    context,
  };
}
