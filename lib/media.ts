import { extname, join } from "node:path";
import { mediaDir } from "@/db/connection.mjs";

export const MAX_UPLOAD = 100 * 1024 * 1024;
export const MAX_PDF = 25 * 1024 * 1024;
const extensionMime = { ".pdf": "application/pdf", ".mp4": "video/mp4", ".webm": "video/webm" } as const;
type Extension = keyof typeof extensionMime;

export function uploadedFormat(fileName: string, bytes: Uint8Array, kind: "PDF" | "VIDEO") {
  const ext = extname(fileName).toLowerCase() as Extension;
  const matches =
    ext === ".pdf"
      ? Buffer.from(bytes.subarray(0, 5)).toString() === "%PDF-"
      : ext === ".mp4"
        ? Buffer.from(bytes.subarray(4, 8)).toString() === "ftyp"
        : ext === ".webm"
          ? Buffer.from(bytes.subarray(0, 4)).toString("hex") === "1a45dfa3"
          : false;
  if (!matches || (kind === "PDF") !== (ext === ".pdf")) return null;
  return { ext, mime: extensionMime[ext] };
}

export function mediaPath(key: string) {
  if (!/^[a-z0-9-]+\.(?:pdf|mp4|webm)$/.test(key)) return null;
  return join(mediaDir, key);
}

export function byteRange(header: string, size: number) {
  const trimmed = header.trim();
  const match = /^bytes=(\d*)-(\d*)$/i.exec(trimmed);
  if (!match || (!match[1] && !match[2]) || size < 1) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!Number.isSafeInteger(start) || start < 0 || start >= size || end < start) return null;
  return { start, end };
}
