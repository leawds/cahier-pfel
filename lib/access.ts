import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { one } from "@/lib/db";
import type { Role, User } from "@/lib/data";

export const getSession = cache(async () => auth.api.getSession({
  headers: await headers(), query: { disableCookieCache: true, disableRefresh: true },
}));

export const getCurrentUser = cache(async () => {
  const session = await getSession();
  if (!session) return null;
  return one<User>("SELECT id,name,email,role,disabled FROM user WHERE id=? AND disabled=0", session.user.id) ?? null;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  return user;
}

export async function requireRole(...roles: Role[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) notFound();
  return user;
}
