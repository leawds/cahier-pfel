export type ChatMessage = { role: "user" | "assistant"; content: string };

export type AssistantMode = "tutor" | "quiz" | "summary";

export type AssistantEngine = "deepseek" | "ollama";

export type AssistantSource = {
  ref: string;
  resourceId: string;
  resourceTitle: string;
  chapterTitle: string;
  page?: number;
  excerpt: string;
  score: number;
};

export type QuizItem = {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  sourceRef?: string;
};

export type AssistantContext = {
  label: string;
  pages?: number[];
  courseScope?: boolean;
  chunksIndexed?: number;
  sources?: AssistantSource[];
};

export type AssistantReply = {
  answer: string;
  mode: AssistantMode;
  engine: AssistantEngine;
  model: string;
  fallback?: boolean;
  context?: AssistantContext;
  quiz?: QuizItem[];
};

export type AssistantStatus = {
  primaryEngine: AssistantEngine;
  model: string;
  hasDeepSeek: boolean;
  ollamaModel: string;
};

export const QUESTION_LIMIT = 800;
export const HISTORY_LIMIT = 6;
