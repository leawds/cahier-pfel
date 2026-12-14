"use client";

import { useState } from "react";
import { ArrowUpRight, FileText, Play } from "lucide-react";
import { isValidVideoId } from "@/lib/youtube/parse";
import { youtubeEmbedUrl, youtubeThumbnailUrl, youtubeWatchUrl } from "@/lib/youtube/urls";
import type { Resource } from "@/lib/data";

function parseYouTubeBody(raw: string): { videoId: string; startSec: number | null } | null {
  try {
    const parsed = JSON.parse(raw) as { videoId?: unknown; startSec?: unknown } | null;
    if (!parsed || typeof parsed.videoId !== "string" || !isValidVideoId(parsed.videoId)) {
      return null;
    }
    const startSec =
      typeof parsed.startSec === "number" && Number.isSafeInteger(parsed.startSec) && parsed.startSec > 0
        ? parsed.startSec
        : null;
    return { videoId: parsed.videoId, startSec };
  } catch {
    return null;
  }
}

export function MediaView({ resource }: { resource: Pick<Resource, "id" | "title" | "kind" | "body"> }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [thumbFallback, setThumbFallback] = useState(false);
  const url = "/api/media/" + resource.id;

  if (resource.kind === "TEXT") {
    return <div className="reading-text">{resource.body}</div>;
  }

  if (resource.kind === "VIDEO") {
    return (
      <div className="media-view">
        <video
          controls
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
          src={url}
          aria-label={resource.title}
        />
        {failed && <p role="alert" className="feedback error">Lecture impossible avec ce navigateur.</p>}
        <a className="text-link" href={url + "?download=1"}>
          Télécharger la vidéo <ArrowUpRight size={16} />
        </a>
      </div>
    );
  }

  if (resource.kind === "PDF") {
    return (
      <div className="media-view">
        <div className="media-links">
          <a className="text-link" href={url} target="_blank" rel="noreferrer">
            Ouvrir le PDF <ArrowUpRight size={16} />
          </a>
          <a href={url + "?download=1"}>Télécharger</a>
        </div>
        {loaded ? (
          <iframe src={url} title={"PDF : " + resource.title} className="pdf-frame" />
        ) : (
          <button className="media-facade pdf" type="button" onClick={() => setLoaded(true)}>
            <FileText size={30} /> Afficher le PDF ici
          </button>
        )}
      </div>
    );
  }

  const yt = parseYouTubeBody(resource.body);
  if (!yt) {
    return (
      <p role="alert" className="feedback error">
        Cette ressource YouTube est invalide ou incomplète. L’enseignant peut la corriger dans l’atelier.
      </p>
    );
  }

  const { videoId, startSec } = yt;
  return (
    <div className="media-view">
      {loaded ? (
        <iframe
          className="video-frame"
          src={youtubeEmbedUrl(videoId, { startSec, autoplay: true })}
          title={resource.title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button
          className="media-facade youtube-card"
          type="button"
          onClick={() => setLoaded(true)}
          aria-label="Lire la vidéo YouTube"
        >
          {!thumbFallback && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={youtubeThumbnailUrl(videoId, "hqdefault")}
              alt=""
              className="youtube-thumb"
              loading="lazy"
              onError={() => setThumbFallback(true)}
            />
          )}
          <span className="youtube-play-badge">
            <Play size={22} fill="currentColor" aria-hidden /> Lire la vidéo YouTube
          </span>
        </button>
      )}
      <div className="media-links">
        <a className="text-link" href={youtubeWatchUrl(videoId, startSec)} target="_blank" rel="noreferrer">
          Ouvrir sur YouTube <ArrowUpRight size={16} />
        </a>
        <span className="muted" style={{ fontSize: ".82rem" }}>
          Si l’auteur bloque l’intégration externe, utilise le lien direct.
        </span>
      </div>
    </div>
  );
}
