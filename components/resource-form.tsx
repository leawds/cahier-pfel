"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Area, Field, Hidden } from "@/components/fields";
import { Button } from "@/components/ui/button";
import type { Kind } from "@/lib/data";

const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export function ResourceForm({ chapterId }: { chapterId: string }) {
  const [kind, setKind] = useState<Kind>("TEXT");
  const [feedback, setFeedback] = useState<{ error?: string; ok?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  return (
    <form
      className="action-form upload-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        if (kind === "PDF" || kind === "VIDEO") {
          const file = data.get("file");
          const limit = kind === "PDF" ? MAX_PDF_BYTES : MAX_VIDEO_BYTES;
          if (file instanceof File && file.size > limit) {
            setFeedback({
              error: kind === "PDF" ? "Le PDF dépasse 25 Mo." : "La vidéo dépasse 100 Mo.",
            });
            return;
          }
        }
        setBusy(true);
        setFeedback({});
        try {
          const response = await fetch("/api/ressources", { method: "POST", body: data });
          const result = (await response.json().catch(() => null)) as { error?: string } | null;
          if (!response.ok) {
            throw new Error(result?.error || "L’ajout a échoué (HTTP " + response.status + ").");
          }
          form.reset();
          setKind("TEXT");
          setFeedback({ ok: true });
          router.refresh();
        } catch (error) {
          setFeedback({ error: error instanceof Error ? error.message : "L’ajout a échoué." });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Hidden name="chapterId" value={chapterId} />
      <div className="field-grid">
        <Field label="Titre de la ressource" name="title" min={3} max={100} />
        <label className="field">
          <span>Format</span>
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Kind);
              setFeedback({});
            }}
          >
            <option value="TEXT">Texte</option>
            <option value="PDF">Fichier PDF</option>
            <option value="VIDEO">Vidéo à déposer</option>
            <option value="YOUTUBE">Lien YouTube</option>
          </select>
        </label>
      </div>
      {kind === "TEXT" && <Area label="Contenu" name="body" min={2} max={15000} />}
      {kind === "YOUTUBE" && (
        <Field label="Lien de la vidéo YouTube" name="body" max={999} placeholder="https://youtu.be/…" />
      )}
      {(kind === "PDF" || kind === "VIDEO") && (
        <label className="field">
          <span>{kind === "PDF" ? "Fichier PDF" : "Fichier vidéo"}</span>
          <input
            name="file"
            type="file"
            required
            accept={kind === "PDF" ? ".pdf,application/pdf" : ".mp4,.webm,video/mp4,video/webm"}
          />
          <small>
            {kind === "PDF" ? "PDF, 25 Mo maximum." : "MP4 (H.264 recommandé) ou WebM, 100 Mo maximum."}
          </small>
        </label>
      )}
      <Button type="submit" disabled={busy}>
        <Upload size={16} />
        {busy ? "Ajout en cours…" : "Enregistrer la ressource"}
      </Button>
      {feedback.error && <p className="feedback error" role="alert">{feedback.error}</p>}
      {feedback.ok && <p className="feedback success" role="status">Ressource ajoutée.</p>}
    </form>
  );
}
