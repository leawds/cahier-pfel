import { betterAuth } from "better-auth";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { rejectAuthSecret } from "@/lib/auth-secret";
import { db, one, run } from "@/lib/db";
import { allowedOrigins } from "@/lib/origin";

const secret = process.env.BETTER_AUTH_SECRET;
if (rejectAuthSecret(secret)) {
  throw new Error("Définis BETTER_AUTH_SECRET dans .env.local (32 caractères minimum).");
}

export const auth = betterAuth({
  appName: "Cahier",
  baseURL: process.env.BETTER_AUTH_URL || "http://127.0.0.1:3072",
  trustedOrigins: allowedOrigins(),
  secret,
  database: db,
  logger: { level: "warn" },
  advanced: { cookiePrefix: "cahier" },
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
  session: { cookieCache: { enabled: false }, expiresIn: 60 * 60 * 24 * 7 },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 75,
    customRules: {
      "/sign-in/email": { window: 60, max: 25 },
      "/sign-up/email": { window: 60, max: 20 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email" && typeof ctx.body?.email === "string") {
        run("DELETE FROM session WHERE expiresAt < datetime('now')");
        const user = one<{ disabled: number }>(
          "SELECT disabled FROM user WHERE email = ?",
          ctx.body.email.trim().toLowerCase(),
        );
        if (user?.disabled) {
          throw new APIError("UNAUTHORIZED", { message: "Connexion indisponible." });
        }
      }
      if (ctx.path === "/sign-up/email" && ctx.body && typeof ctx.body === "object") {
        const body = ctx.body as Record<string, unknown>;
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        if (name.length < 2 || name.length > 100) {
          throw new APIError("BAD_REQUEST", { message: "Le nom doit contenir entre 2 et 100 caractères." });
        }
        if (!email || email.length > 180) {
          throw new APIError("BAD_REQUEST", { message: "Adresse e-mail invalide." });
        }
        body.name = name;
        body.email = email;
        delete body.image;
      }
    }),
  },
});
