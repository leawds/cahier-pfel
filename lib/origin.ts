const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

function parseOrigin(raw: string | undefined): URL | null {
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function allowedOrigins(): string[] {
  const configured = parseOrigin(process.env.BETTER_AUTH_URL || "http://127.0.0.1:3072");
  if (!configured) return ["http://127.0.0.1:3072", "http://localhost:3072"];
  const set = new Set<string>([configured.origin]);
  if (LOOPBACK.has(configured.hostname)) {
    const port = configured.port ? `:${configured.port}` : "";
    set.add(`${configured.protocol}//127.0.0.1${port}`);
    set.add(`${configured.protocol}//localhost${port}`);
  }
  return [...set];
}

export function isAllowedOrigin(request: Request): boolean {
  const header = request.headers.get("origin");
  if (!header) return false;
  const parsed = parseOrigin(header);
  if (!parsed) return false;
  if (allowedOrigins().includes(parsed.origin)) return true;
  const reqUrl = parseOrigin(request.url);
  return Boolean(reqUrl && LOOPBACK.has(reqUrl.hostname) && reqUrl.origin === parsed.origin);
}
