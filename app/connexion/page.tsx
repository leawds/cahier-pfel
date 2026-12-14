import { AuthPage } from "@/components/auth-page";

export const metadata = { title: "Connexion" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthPage next={typeof next === "string" ? next : undefined} />;
}
