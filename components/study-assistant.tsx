"use client";

import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  FileText,
  HelpCircle,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { Kind } from "@/lib/data";
import {
  HISTORY_LIMIT,
  QUESTION_LIMIT,
  type AssistantContext,
  type AssistantEngine,
  type AssistantMode,
  type AssistantReply,
  type AssistantStatus,
  type ChatMessage,
  type QuizItem,
} from "@/lib/assistant/types";

type Lesson = { slug: string; resourceId: string; title: string; kind: Kind };
type Message = ChatMessage & {
  mode?: AssistantMode;
  engine?: AssistantEngine;
  model?: string;
  fallback?: boolean;
  context?: AssistantContext;
  quiz?: QuizItem[];
};

const LessonContext = createContext<((lesson: Lesson | null) => void) | null>(null);
const emptyChat: Message[] = [];

const contextDescription: Record<Kind, string> = {
  TEXT: "RAG actif sur ce texte et les supports indexés du cours.",
  PDF: "RAG actif sur les pages extractibles de ce PDF et du cours.",
  VIDEO: "RAG actif sur les notes, textes et PDF du chapitre et du cours.",
  YOUTUBE: "RAG actif sur les notes, textes et PDF du chapitre et du cours.",
};

const modeMeta: Record<AssistantMode, { label: string; placeholder: string; quickPrompt: string; quickLabel: string }> = {
  tutor: {
    label: "Tuteur",
    placeholder: "Pose une question sur le cours ou demande un indice…",
    quickPrompt: "Explique-moi la notion principale de ce support avec un exemple concret.",
    quickLabel: "Expliquer ce support",
  },
  quiz: {
    label: "Quiz QCM",
    placeholder: "Thème précis du quiz (ou clique sur le raccourci)…",
    quickPrompt: "Génère un quiz de 3 questions pour tester ma compréhension de ce support.",
    quickLabel: "Lancer un QCM (3 questions)",
  },
  summary: {
    label: "Fiche",
    placeholder: "Point précis à résumer (ou clique sur le raccourci)…",
    quickPrompt: "Fais-moi une fiche de révision structurée avec les points clés et les pièges à éviter.",
    quickLabel: "Générer la fiche de révision",
  },
};

function QuizBlock({ items }: { items: QuizItem[] }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const answeredCount = Object.keys(answers).length;
  const correctCount = items.reduce(
    (sum, item, idx) => sum + (answers[idx] === item.answerIndex ? 1 : 0),
    0,
  );

  return (
    <div className="quiz-block">
      {items.map((item, qIdx) => {
        const picked = answers[qIdx];
        const locked = picked !== undefined;
        return (
          <div className="quiz-question" key={qIdx}>
            <p className="quiz-q-title">
              <span>Q{qIdx + 1}.</span> {item.question}
            </p>
            <div className="quiz-options">
              {item.options.map((opt, optIdx) => {
                const isSelected = picked === optIdx;
                const isRight = optIdx === item.answerIndex;
                let cls = "quiz-opt";
                if (locked && isRight) cls += " is-correct";
                else if (locked && isSelected && !isRight) cls += " is-wrong";
                return (
                  <button
                    key={optIdx}
                    type="button"
                    className={cls}
                    disabled={locked}
                    onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                  >
                    <span className="quiz-letter">{String.fromCharCode(65 + optIdx)}</span>
                    <span>{opt}</span>
                    {locked && isRight && <CheckCircle2 size={15} aria-hidden />}
                    {locked && isSelected && !isRight && <XCircle size={15} aria-hidden />}
                  </button>
                );
              })}
            </div>
            {locked && (
              <p className="quiz-explain">
                {item.explanation}
                {item.sourceRef ? ` [${item.sourceRef}]` : ""}
              </p>
            )}
          </div>
        );
      })}
      {answeredCount === items.length && (
        <p className="quiz-score">
          Score : <strong>{correctCount} / {items.length}</strong>
        </p>
      )}
    </div>
  );
}

export function AssistantLesson({ slug, resourceId, title, kind }: Lesson) {
  const setLesson = useContext(LessonContext);
  useEffect(() => {
    if (!setLesson) return;
    setLesson({ slug, resourceId, title, kind });
    return () => setLesson(null);
  }, [setLesson, slug, resourceId, title, kind]);
  return null;
}

export function StudyAssistant({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [selected, setSelected] = useState<Lesson | null>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AssistantMode>("tutor");
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [conversations, setConversations] = useState<Record<string, Message[]>>({});
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [streamingMeta, setStreamingMeta] = useState<{
    engine?: AssistantEngine;
    model?: string;
    fallback?: boolean;
    context?: AssistantContext;
  } | null>(null);
  const [error, setError] = useState("");

  const request = useRef<AbortController | null>(null);
  const launcher = useRef<HTMLButtonElement | null>(null);
  const close = useRef<HTMLButtonElement | null>(null);
  const log = useRef<HTMLOListElement | null>(null);

  const visibleLesson = lesson && pathname === "/etudiant/cours/" + lesson.slug ? lesson : null;
  const conversationKey = selected?.resourceId ?? "general";
  const messages = conversations[conversationKey] ?? emptyChat;

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => {
    if (!open || status) return;
    let active = true;
    fetch("/api/assistant")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AssistantStatus | null) => {
        if (active && data) setStatus(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [open, status]);

  useEffect(() => {
    if (window.location.hash !== "#assistant-qwen") return;
    setOpen(true);
    if (visibleLesson && !request.current) setSelected(visibleLesson);
  }, [pathname, visibleLesson]);

  useEffect(() => {
    if (!open) return;
    close.current?.focus({ preventScroll: true });
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, streamingText, pending, open]);

  function selectLesson(next: Lesson | null) {
    if (request.current || next?.resourceId === selected?.resourceId) return;
    setSelected(next);
    setQuestion("");
    setError("");
  }

  function showPanel() {
    if (visibleLesson && !question.trim()) selectLesson(visibleLesson);
    setOpen(true);
  }

  function closePanel() {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true }));
  }

  function clearConversation() {
    if (pending) return;
    setConversations((prev) => ({ ...prev, [conversationKey]: [] }));
    setError("");
  }

  async function sendPrompt(rawText: string, activeMode: AssistantMode) {
    const text = rawText.trim();
    if (text.length < 2 || request.current) return;

    const controller = new AbortController();
    request.current = controller;
    const targetKey = conversationKey;
    const historySnapshot = (conversations[targetKey] ?? emptyChat)
      .slice(-HISTORY_LIMIT)
      .map(({ role, content }) => ({ role, content: content.slice(0, 1100) }));

    setPending(true);
    setPendingPrompt(text);
    setStreamingText("");
    setStreamingMeta(null);
    setError("");

    const wantStream = activeMode !== "quiz";

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...(selected ? { slug: selected.slug, resourceId: selected.resourceId } : {}),
          mode: activeMode,
          stream: wantStream,
          question: text,
          history: historySnapshot,
        }),
      });

      const contentType = response.headers.get("content-type") || "";

      if (wantStream && response.ok && contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finalReply: AssistantReply | null = null;
        let accumulated = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            let eventName = "message";
            let dataLine = "";
            for (const line of frame.split("\n")) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;
            const parsed = JSON.parse(dataLine);
            if (eventName === "meta") {
              setStreamingMeta(parsed);
            } else if (eventName === "delta" && typeof parsed.delta === "string") {
              accumulated += parsed.delta;
              setStreamingText(accumulated);
            } else if (eventName === "done") {
              finalReply = parsed as AssistantReply;
            } else if (eventName === "error") {
              throw new Error(parsed.error || "L’assistant n’a pas pu répondre.");
            }
          }
        }

        const answerText = finalReply?.answer || accumulated.trim();
        if (!answerText) throw new Error("L’assistant a renvoyé une réponse vide.");

        const exchange: Message[] = [
          { role: "user", content: text, mode: activeMode },
          {
            role: "assistant",
            content: answerText,
            mode: activeMode,
            engine: finalReply?.engine ?? streamingMeta?.engine,
            model: finalReply?.model ?? streamingMeta?.model,
            fallback: finalReply?.fallback ?? streamingMeta?.fallback,
            context: finalReply?.context ?? streamingMeta?.context,
          },
        ];
        setConversations((previous) => ({
          ...previous,
          [targetKey]: [...(previous[targetKey] ?? emptyChat), ...exchange].slice(-20),
        }));
        setQuestion("");
        return;
      }

      const result = (await response.json().catch(() => null)) as AssistantReply | { error: string } | null;
      if (!result) throw new Error("Réponse invalide du serveur.");
      if ("error" in result) throw new Error(result.error);
      if (!response.ok) throw new Error("L’assistant est indisponible.");

      const exchange: Message[] = [
        { role: "user", content: text, mode: activeMode },
        {
          role: "assistant",
          content: result.answer,
          mode: result.mode,
          engine: result.engine,
          model: result.model,
          fallback: result.fallback,
          context: result.context,
          quiz: result.quiz,
        },
      ];
      setConversations((previous) => ({
        ...previous,
        [targetKey]: [...(previous[targetKey] ?? emptyChat), ...exchange].slice(-20),
      }));
      setQuestion("");
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Impossible de joindre l’assistant.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
        setPendingPrompt("");
        setStreamingText("");
        setStreamingMeta(null);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendPrompt(question, mode);
  }

  function onTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!pending && question.trim().length >= 2) {
        void sendPrompt(question, mode);
      }
    }
  }

  const engineLabel = status?.hasDeepSeek ? "DeepSeek · RAG" : "Qwen · Local";

  return (
    <LessonContext value={setLesson}>
      {children}
      <button
        ref={launcher}
        type="button"
        className="qwen-launcher"
        aria-label="Ouvrir l’assistant IA du cours"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? "assistant-qwen" : undefined}
        onClick={showPanel}
        hidden={open}
      >
        <Sparkles size={20} aria-hidden />
        <span>Assistant IA</span>
      </button>

      {open && (
        <aside
          className="qwen-drawer"
          id="assistant-qwen"
          role="dialog"
          aria-labelledby="assistant-title"
        >
          <header className="qwen-drawer-header">
            <span className="qwen-mark" aria-hidden><Sparkles size={19} /></span>
            <div className="qwen-title-wrap">
              <h2 id="assistant-title">Assistant IA</h2>
              <span className={"engine-pill " + (status?.hasDeepSeek ? "is-cloud" : "is-local")}>
                {engineLabel}
              </span>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                className="qwen-icon-btn"
                aria-label="Effacer la conversation"
                title="Effacer la conversation"
                disabled={pending}
                onClick={clearConversation}
              >
                <Trash2 size={17} aria-hidden />
              </button>
            )}
            <button
              ref={close}
              type="button"
              className="qwen-close"
              aria-label="Fermer l’assistant IA"
              onClick={closePanel}
            >
              <X size={21} aria-hidden />
            </button>
          </header>

          <div className="qwen-context">
            <div className="qwen-modes" role="tablist" aria-label="Mode pédagogique">
              {(["tutor", "quiz", "summary"] as const).map((key) => {
                const Icon = key === "tutor" ? BookOpen : key === "quiz" ? HelpCircle : FileText;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={mode === key}
                    className={"mode-tab" + (mode === key ? " is-active" : "")}
                    disabled={pending}
                    onClick={() => { setMode(key); setError(""); }}
                  >
                    <Icon size={14} aria-hidden />
                    {modeMeta[key].label}
                  </button>
                );
              })}
            </div>

            <strong>{selected?.title ?? "Aide générale"}</strong>
            <p>
              {selected
                ? contextDescription[selected.kind]
                : "Pose une question libre ou ouvre un cours pour activer le RAG multi-supports."}
            </p>
            <div className="qwen-context-actions">
              {selected && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void sendPrompt(modeMeta[mode].quickPrompt, mode)}
                >
                  ✦ {modeMeta[mode].quickLabel}
                </button>
              )}
              {visibleLesson && visibleLesson.resourceId !== selected?.resourceId && (
                <button type="button" disabled={pending} onClick={() => selectLesson(visibleLesson)}>
                  Utiliser le support ouvert
                </button>
              )}
              {selected && (
                <button type="button" disabled={pending} onClick={() => selectLesson(null)}>
                  Aide générale
                </button>
              )}
            </div>
          </div>

          <ol ref={log} className="assistant-chat" aria-label="Conversation avec l’assistant IA" aria-live="polite">
            {messages.length === 0 && !pending && (
              <li className="assistant-welcome">
                <strong>Architecture RAG Hybride</strong>
                <p>
                  L’assistant indexe tous les textes et PDF du cours via BM25, cite ses sources{" "}
                  <code>[S1]</code> et bascule automatiquement entre DeepSeek et Qwen local.
                </p>
              </li>
            )}
            {messages.map((msg, index) => (
              <li data-role={msg.role} key={index}>
                <div className="msg-head">
                  <strong>
                    {msg.role === "user"
                      ? "Toi"
                      : msg.engine === "deepseek"
                        ? "DeepSeek"
                        : "Qwen local"}
                  </strong>
                  {msg.role === "assistant" && msg.fallback && (
                    <span className="msg-tag">Repli local</span>
                  )}
                  {msg.role === "assistant" && msg.mode && msg.mode !== "tutor" && (
                    <span className="msg-tag">{modeMeta[msg.mode].label}</span>
                  )}
                </div>
                <p>{msg.content}</p>
                {msg.quiz && msg.quiz.length > 0 && <QuizBlock items={msg.quiz} />}
                {msg.context?.sources && msg.context.sources.length > 0 && selected && (
                  <div className="source-chips" aria-label="Sources citées">
                    {msg.context.sources.slice(0, 4).map((src) => (
                      <Link
                        key={src.ref + src.resourceId + (src.page ?? "")}
                        className="source-chip"
                        href={`/etudiant/cours/${selected.slug}?r=${src.resourceId}`}
                        title={`${src.chapterTitle} — ${src.excerpt}`}
                      >
                        <span>[{src.ref}]</span> {src.resourceTitle}
                        {src.page ? ` · p.${src.page}` : ""}
                      </Link>
                    ))}
                  </div>
                )}
              </li>
            ))}

            {pending && (
              <>
                <li data-role="user">
                  <div className="msg-head"><strong>Toi</strong></div>
                  <p>{pendingPrompt}</p>
                </li>
                {streamingText && (
                  <li data-role="assistant">
                    <div className="msg-head">
                      <strong>{streamingMeta?.engine === "ollama" ? "Qwen local" : "DeepSeek"}</strong>
                      <span className="msg-tag">En direct…</span>
                    </div>
                    <p>{streamingText}</p>
                  </li>
                )}
              </>
            )}
          </ol>

          <form className="assistant-form" onSubmit={submit}>
            {pending && (
              <p className="assistant-status" role="status">
                {streamingText
                  ? "Rédaction en cours…"
                  : mode === "quiz"
                    ? "Génération du QCM sourcé…"
                    : "Recherche RAG et génération…"}
              </p>
            )}
            {error && <p className="feedback error" role="alert">{error}</p>}
            <label className="field">
              <span>{mode === "tutor" ? "Ta question" : mode === "quiz" ? "Sujet du quiz" : "Point à synthétiser"}</span>
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={onTextareaKeyDown}
                placeholder={modeMeta[mode].placeholder}
                rows={2}
                required
                minLength={2}
                maxLength={QUESTION_LIMIT}
                disabled={pending}
              />
            </label>
            <div className="assistant-actions">
              <Button type="submit" disabled={pending || question.trim().length < 2}>
                <Send size={16} aria-hidden /> {mode === "quiz" ? "Générer le quiz" : mode === "summary" ? "Créer la fiche" : "Envoyer"}
              </Button>
              {pending && (
                <Button type="button" variant="secondary" onClick={() => request.current?.abort()}>
                  Annuler
                </Button>
              )}
            </div>
          </form>
        </aside>
      )}
    </LessonContext>
  );
}
