import { auth } from "@/lib/auth";
const post = new Set(["sign-in/email", "sign-up/email", "sign-out"]);
const get = new Set(["get-session"]);
function handle(request: Request, allow: Set<string>) {
  const endpoint = new URL(request.url).pathname.replace(/^\/api\/auth\//, "");
  return allow.has(endpoint) ? auth.handler(request) : new Response(null, { status: 404 });
}
export const GET = (request: Request) => handle(request, get);
export const POST = (request: Request) => handle(request, post);
