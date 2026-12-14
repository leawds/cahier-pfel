import path from "node:path";
import { Worker } from "node:worker_threads";

export type PdfPage = { number: number; text: string };
const cachedPages = new Map<string, PdfPage[]>();
const CACHE_SIZE = 16;

export async function readPdfPages(file: string, signal: AbortSignal): Promise<PdfPage[]> {
  if (signal.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
  const cached = cachedPages.get(file);
  if (cached) {
    cachedPages.delete(file);
    cachedPages.set(file, cached);
    return cached;
  }

  const pages = await new Promise<PdfPage[] | null>((resolve) => {
    if (signal.aborted) return resolve(null);
    const worker = new Worker(path.join(process.cwd(), "scripts", "assistant-pdf-worker.mjs"), {
      workerData: { path: file },
      resourceLimits: { maxOldGenerationSizeMb: 160 },
    });

    let settled = false;
    function finish(result: PdfPage[] | null, err?: unknown) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      if (err) console.error("[assistant-pdf-worker]", err);
      void worker.terminate().catch(() => {});
      resolve(result);
    }

    const abort = () => finish(null);
    const timer = setTimeout(abort, 12_000);
    signal.addEventListener("abort", abort, { once: true });
    worker.once("message", (result: PdfPage[]) => finish(result));
    worker.once("error", (err) => finish(null, err));
    worker.once("exit", (code) => {
      if (code !== 0) finish(null, new Error("Worker exited with code " + code));
      else finish(null);
    });
  });

  if (signal.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
  if (!pages) return [];
  if (cachedPages.size >= CACHE_SIZE) {
    const key = cachedPages.keys().next().value;
    if (key !== undefined) cachedPages.delete(key);
  }
  cachedPages.set(file, pages);
  return pages;
}
