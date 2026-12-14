"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="not-found">
      <div className="panel">
        <p className="eyebrow"><span className="label-rule" /> Incident technique</p>
        <h1>Une erreur est survenue.</h1>
        <p className="muted">
          L’opération n’a pas pu aboutir. Tu peux réessayer ou revenir à l’accueil.
        </p>
        <div className="error-actions">
          <Button type="button" onClick={reset}>
            <RotateCcw size={16} aria-hidden /> Réessayer
          </Button>
          <Link className="secondary-link" href="/">Retour à l’accueil</Link>
        </div>
      </div>
    </main>
  );
}
