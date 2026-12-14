"use client";

import { useState } from "react";
import { ArrowRight, LogOut } from "lucide-react";
import { signIn, signOut, signUp } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/fields";

function safeNext(next?: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/espace";
  return next;
}

export function AuthForm({ mode, next }: { mode: "signup" | "login"; next?: string }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const signup = mode === "signup";
  const destination = safeNext(next);

  return (
    <form
      className="action-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const fd = new FormData(event.currentTarget);
        const email = String(fd.get("email")).trim().toLowerCase();
        const password = String(fd.get("password"));
        setError("");
        setPending(true);
        try {
          const result = signup
            ? await signUp.email({ email, password, name: String(fd.get("name")).trim() })
            : await signIn.email({ email, password });
          if (result.error?.status === 429) {
            setError("Trop de tentatives. Patiente quelques secondes avant de réessayer.");
          } else if (result.error) {
            setError(
              signup
                ? "Inscription impossible. Vérifie l’adresse et essaie un autre mot de passe, ou connecte-toi si tu as déjà un compte."
                : "Adresse ou mot de passe incorrect, ou compte indisponible.",
            );
          } else {
            window.location.assign(destination);
            return;
          }
        } catch {
          setError("Le serveur est indisponible. Réessaie dans un instant.");
        }
        setPending(false);
      }}
    >
      {signup && <Field name="name" label="Nom complet" autoComplete="name" min={2} max={100} />}
      <Field name="email" label="Adresse e-mail" type="email" autoComplete="email" max={180} />
      <Field
        name="password"
        label={signup ? "Mot de passe (8 caractères minimum)" : "Mot de passe"}
        type="password"
        autoComplete={signup ? "new-password" : "current-password"}
        min={signup ? 8 : undefined}
        max={128}
      />
      {error && <p role="alert" className="feedback error">{error}</p>}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Patiente…" : signup ? "Créer mon compte" : "Se connecter"}
        <ArrowRight size={16} />
      </Button>
    </form>
  );
}

export function Logout() {
  const [state, setState] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div>
      <button
        disabled={pending}
        type="button"
        className="logout"
        onClick={async () => {
          setPending(true);
          setState("");
          try {
            const result = await signOut();
            if (result.error) throw new Error("signout");
            window.location.assign("/");
          } catch {
            setState("Déconnexion impossible.");
            setPending(false);
          }
        }}
      >
        <LogOut size={17} /> {pending ? "Déconnexion…" : "Se déconnecter"}
      </button>
      {state && <p role="alert" className="feedback error">{state}</p>}
    </div>
  );
}
