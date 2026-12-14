import { z } from "zod";
import { getCurrentUser } from "@/lib/access";
import { canReadCourse, publicCourse } from "@/lib/data";
import { isAllowedOrigin } from "@/lib/origin";
import { buildAssistantContext, findAssistantLesson } from "@/lib/assistant/context";
import { AssistantError } from "@/lib/assistant/ollama";
import { generateAssistantResponse, getAssistantStatus } from "@/lib/assistant/provider";
import { HISTORY_LIMIT, QUESTION_LIMIT, type AssistantReply } from "@/lib/assistant/types";

const requestSchema = z.object({
  slug: z.string().min(1).max(100).optional(),
  resourceId: z.uuid().optional(),
  mode: z.enum(["tutor", "quiz", "summary"]).default("tutor"),
  stream: z.boolean().optional(),
  question: z.string().trim().min(2).max(QUESTION_LIMIT),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(1100),
  })).max(HISTORY_LIMIT).default([]),
}).refine((input) => Boolean(input.slug) === Boolean(input.resourceId));

const MAX_REQUEST_BYTES = 32 * 1024;
const COOLDOWN_MS = 1_500;
const cooldownStore = globalThis as typeof globalThis & { pfelAssistantCooldown?: Map<string, number> };
const cooldowns = (cooldownStore.pfelAssistantCooldown ??= new Map<string, number>());

function fail(error: string, status: number, extraHeaders?: Record<string, string>) {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store", ...extraHeaders } },
  );
}

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const decoder = new TextDecoder();
  let size = 0;
  let json = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => {});
        throw new AssistantError("La question ou l’historique est trop long.", 413);
      }
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail("Connexion requise.", 401);
  if (user.role !== "STUDENT") return fail("Réservé aux comptes étudiants.", 403);
  return Response.json(getAssistantStatus(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return fail("Origine non autorisée.", 403);
  }

  const student = await getCurrentUser();
  if (!student) return fail("Connecte-toi avec un compte étudiant.", 401);
  if (student.role !== "STUDENT") return fail("Connecte-toi avec un compte étudiant.", 403);

  const now = Date.now();
  const last = cooldowns.get(student.id) ?? 0;
  if (now - last < COOLDOWN_MS) {
    return fail("Patiente un instant avant d’envoyer une nouvelle question.", 429, { "Retry-After": "2" });
  }
  if (cooldowns.size > 500) cooldowns.clear();
  cooldowns.set(student.id, now);

  let body: unknown;
  try {
    body = await readBody(request);
  } catch (error) {
    return error instanceof AssistantError
      ? fail(error.message, error.status)
      : fail("La question est illisible.", 400);
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("Saisis une question valide entre 2 et " + QUESTION_LIMIT + " caractères.", 400);
  }
  const { slug, resourceId, mode, stream, question, history } = parsed.data;
  const course = slug ? publicCourse(slug) : undefined;
  if (slug && (!course || !canReadCourse(student, course))) return fail("Cours indisponible.", 404);
  const lesson = course && resourceId ? findAssistantLesson(course.id, resourceId) : undefined;
  if (resourceId && !lesson) return fail("Support indisponible.", 404);

  const recentQuestions = history.filter((m) => m.role === "user").slice(-2);
  const contextQuestion = [...recentQuestions.map((m) => m.content), question].join(" ");
  const source = course && lesson
    ? await buildAssistantContext(course, lesson, contextQuestion, mode, request.signal).catch((err) => {
        if (request.signal.aborted) throw err;
        console.error("[assistant-context]", err);
        return undefined;
      })
    : undefined;

  if (stream && mode !== "quiz") {
    const encoder = new TextEncoder();
    const sse = new ReadableStream({
      async start(controller) {
        const send = (event: string, payload: unknown) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
        };
        try {
          const result = await generateAssistantResponse({
            mode,
            question,
            history,
            courseContext: source?.text,
            signal: request.signal,
            onEngineSelected: (meta) => {
              send("meta", {
                mode,
                engine: meta.engine,
                model: meta.model,
                fallback: meta.fallback,
                context: source?.context,
              });
            },
            onDelta: (delta) => send("delta", { delta }),
          });
          const reply: AssistantReply = {
            answer: result.answer,
            mode,
            engine: result.engine,
            model: result.model,
            fallback: result.fallback,
            context: source?.context,
          };
          send("done", reply);
        } catch (error) {
          if (!request.signal.aborted) {
            const message = error instanceof AssistantError
              ? error.message
              : "L’assistant n’a pas pu répondre. Réessaie dans un instant.";
            send("error", { error: message });
          }
        } finally {
          try {
            controller.close();
          } catch {
            // Stream already closed.
          }
        }
      },
    });
    return new Response(sse, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  try {
    const result = await generateAssistantResponse({
      mode,
      question,
      history,
      courseContext: source?.text,
      signal: request.signal,
    });
    const reply: AssistantReply = {
      answer: result.answer,
      mode,
      engine: result.engine,
      model: result.model,
      fallback: result.fallback,
      context: source?.context,
      quiz: result.quiz,
    };
    return Response.json(reply, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AssistantError) {
      return fail(error.message, error.status, error.status === 429 ? { "Retry-After": "5" } : undefined);
    }
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return fail("L’assistant n’a pas pu répondre. Réessaie dans un instant.", 502);
  }
}
