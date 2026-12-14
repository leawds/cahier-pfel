import { AuthPage } from "@/components/auth-page";

export const metadata = { title: "Inscription" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthPage signup next={typeof next === "string" ? next : undefined} />;
}
