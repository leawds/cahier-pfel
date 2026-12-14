const EMBED_HOST = "https://www.youtube-nocookie.com";

export const THUMBNAIL_QUALITIES = ["maxresdefault", "hqdefault", "mqdefault"] as const;
export type ThumbnailQuality = (typeof THUMBNAIL_QUALITIES)[number];

export function youtubeThumbnailUrl(videoId: string, quality: ThumbnailQuality = "hqdefault") {
  return `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;
}

export function youtubeWatchUrl(videoId: string, startSec?: number | null) {
  const base = `https://www.youtube.com/watch?v=${videoId}`;
  return startSec && startSec > 0 ? `${base}&t=${startSec}` : base;
}

/**
 * URL d'intégration YouTube sans `enablejsapi=1` (qui exige un paramètre `origin`
 * exact et déclenche sinon l'erreur 153) ni `modestbranding` (déprécié).
 */
export function youtubeEmbedUrl(
  videoId: string,
  { startSec, autoplay = false }: { startSec?: number | null; autoplay?: boolean } = {},
) {
  const params = new URLSearchParams({
    rel: "0",
    playsinline: "1",
  });
  if (autoplay) params.set("autoplay", "1");
  if (startSec && Number.isSafeInteger(startSec) && startSec > 0) {
    params.set("start", String(startSec));
  }
  return `${EMBED_HOST}/embed/${videoId}?${params.toString()}`;
}
