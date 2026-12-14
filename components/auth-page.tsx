import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/access";
import { PublicNav } from "@/components/shell";
import { AuthForm } from "@/components/auth-form";

export async function AuthPage({ signup = false, next }: { signup?: boolean; next?: string }) {
  if (await getCurrentUser()) redirect("/espace");
  const nextQuery = next && next.startsWith("/") && !next.startsWith("//")
    ? `?next=${encodeURIComponent(next)}`
    : "";
  return (
    <>
      <PublicNav user={null} />
      <main id="principal" className="wrap auth-page">
        <div className="auth-copy">
          <p className="eyebrow"><span className="label-rule" /> {signup ? "Compte étudiant" : "Espace personnel"}</p>
          <h1>{signup ? "Créer un compte" : "Se connecter"}</h1>
          <p className="lede">
            {signup
              ? "Crée ton compte étudiant pour demander à rejoindre un cours."
              : "Connecte-toi pour retrouver les cours et les outils de ton espace."}
          </p>
          <AuthForm mode={signup ? "signup" : "login"} next={next} />
          <p className="auth-switch">
            {signup ? "Déjà un compte ?" : "Première visite ?"}{" "}
            <Link className="text-link" href={(signup ? "/connexion" : "/inscription") + nextQuery}>
              {signup ? "Se connecter" : "Créer un compte étudiant"}
            </Link>
          </p>
        </div>
        <div className="auth-image">
          <Image src="/hero.webp" fill sizes="50vw" alt="" priority />
        </div>
      </main>
    </>
  );
}
