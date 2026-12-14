import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { getCurrentUser } from "@/lib/access";
import { canReadCourse, resourceAccess } from "@/lib/data";
import { byteRange, mediaPath } from "@/lib/media";

async function serve(request: Request, context: { params: Promise<{ id: string }> }, head = false) {
  const user = await getCurrentUser();
  const { id } = await context.params;
  const row = user ? resourceAccess(id) : null;
  const path = row?.storageKey ? mediaPath(row.storageKey) : null;
  if (!user || !row || !path || !row.mime || !canReadCourse(user, { ...row, id: row.courseId }, row.teacherDisabled)) {
    return new Response(null, { status: 404 });
  }

  const file = await stat(path).catch(() => null);
  if (!file?.isFile()) return new Response(null, { status: 404 });

  const rawName = (row.fileName || "ressource").toWellFormed();
  const asciiFallback = rawName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\;]/g, "_") || "ressource";
  const encodedName = encodeURIComponent(rawName).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  const disposition = new URL(request.url).searchParams.has("download") ? "attachment" : "inline";

  const h = new Headers({
    "Content-Type": row.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; object-src 'self'; frame-ancestors 'self'",
    "Content-Disposition": `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`,
  });

  const requested = request.headers.get("range");
  const isMultiRange = Boolean(requested && requested.includes(","));
  const range = requested && !isMultiRange ? byteRange(requested, file.size) : null;
  if (requested && !isMultiRange && !range) {
    h.set("Content-Range", "bytes */" + file.size);
    return new Response(null, { status: 416, headers: h });
  }
  if (range) h.set("Content-Range", "bytes " + range.start + "-" + range.end + "/" + file.size);
  h.set("Content-Length", String(range ? range.end - range.start + 1 : file.size));

  let content: BodyInit | null = null;
  if (!head) {
    const stream = createReadStream(path, range ?? {});
    request.signal.addEventListener("abort", () => stream.destroy(), { once: true });
    content = Readable.toWeb(stream) as unknown as BodyInit;
  }
  return new Response(content, { status: range ? 206 : 200, headers: h });
}

export const GET = (request: Request, ctx: { params: Promise<{ id: string }> }) => serve(request, ctx);
export const HEAD = (request: Request, ctx: { params: Promise<{ id: string }> }) => serve(request, ctx, true);
