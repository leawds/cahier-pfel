import { readFile } from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";
import { DOMMatrix2D } from "./ppe-dom-matrix-2d.mjs";

// Même chargement sous Node que le worker d’extraction PPE.
globalThis.DOMMatrix ??= DOMMatrix2D;
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
globalThis.pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");

const bytes = await readFile(workerData.path);
const task = pdfjs.getDocument({
  data: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
  isEvalSupported: false,
  useSystemFonts: false,
  verbosity: 0,
});
let pages = [];
try {
  const document = await task.promise;
  let remaining = 40_000;
  for (let number = 1; number <= Math.min(document.numPages, 30) && remaining > 0; number++) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();
    const text = content.items.flatMap(item => "str" in item
      ? [item.str + (item.hasEOL ? "\n" : " ")] : []).join("").trim().slice(0, remaining);
    if (text) pages.push({ number, text });
    remaining -= text.length;
    page.cleanup();
  }
} finally {
  await task.destroy();
}
parentPort.postMessage(pages);
