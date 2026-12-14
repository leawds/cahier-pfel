/**
 * Normalisation des URL YouTube collées par l'administrateur.
 *
 * Règle absolue : `Asset.youtubeId` ne contient JAMAIS une URL, uniquement
 * l'identifiant de 11 caractères. Un index est posé dessus pour détecter les
 * doublons du catalogue — si deux écritures de la même vidéo (`youtu.be/X` et
 * `watch?v=X`) produisaient deux valeurs différentes, l'index ne détecterait
 * plus rien.
 *
 * Ce module est PUR : aucun appel réseau, aucune clé d'API. Il répond à
 * « cette chaîne désigne-t-elle syntaxiquement une vidéo YouTube ? », pas à
 * « cette vidéo existe-t-elle et est-elle intégrable ? » — c'est le rôle de
 * `lib/youtube/api.ts`. Cette séparation permet de couvrir tout le parsing par
 * des tests déterministes, sans clé, sans réseau et sans consommer de quota ;
 * et elle garantit qu'aucune chaîne mal formée n'atteint l'API, où elle
 * gaspillerait une place dans un lot de 50.
 */

/**
 * Un identifiant YouTube fait exactement 11 caractères dans l'alphabet
 * base64url. C'est cette validation — et non la reconnaissance de l'URL — qui
 * garantit qu'une valeur aberrante n'atteint jamais la base.
 */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Hôtes acceptés, sans le `www.` qui est retiré avant comparaison.
 *
 * La comparaison est stricte et par égalité : un simple `endsWith("youtube.com")`
 * accepterait `youtube.com.exemple-malveillant.fr`.
 */
const HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
]);

/** Segments de tête qui désignent une chaîne et non une vidéo. */
const CHANNEL_SEGMENTS = new Set(["c", "channel", "user"]);

/**
 * Segments de tête suivis directement de l'identifiant :
 * `/shorts/X`, `/embed/X`, `/live/X`, et les formes héritées `/v/X` et `/e/X`.
 */
const ID_IN_PATH_SEGMENTS = new Set(["shorts", "embed", "live", "v", "e"]);

export type YouTubeParseFailure =
  /** Saisie vide ou uniquement des espaces. */
  | "EMPTY"
  /** L'URL est valide mais ne pointe pas vers un domaine YouTube. */
  | "NOT_YOUTUBE"
  /** URL de playlist sans vidéo courante (`/playlist?list=…`). */
  | "PLAYLIST_ONLY"
  /** URL de chaîne (`/@handle`, `/channel/…`) et non de vidéo. */
  | "CHANNEL_URL"
  /** Domaine YouTube reconnu, mais aucun identifiant trouvé dans l'URL. */
  | "NO_VIDEO_ID"
  /** Un identifiant a été trouvé mais ne respecte pas le format attendu. */
  | "INVALID_VIDEO_ID";

export type YouTubeParseResult =
  | { ok: true; videoId: string; startSec: number | null }
  | { ok: false; reason: YouTubeParseFailure };

export function isValidVideoId(value: string): boolean {
  return VIDEO_ID.test(value);
}

/**
 * Convertit un paramètre de temps YouTube en secondes.
 *
 * YouTube accepte plusieurs écritures selon l'endroit où le lien a été copié :
 * `t=42`, `t=42s`, `t=1m30s`, `t=1h2m3s`. Le lecteur, lui, ne comprend que des
 * secondes.
 *
 * `0` est ramené à `null` : démarrer à zéro et ne pas préciser de départ sont la
 * même chose, autant ne pas écrire de valeur en base pour ça.
 */
function parseTimeParam(raw: string | null): number | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (!value) return null;

  let seconds: number;

  if (/^\d+$/.test(value)) {
    seconds = Number.parseInt(value, 10);
  } else {
    const match = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    // Sans au moins un groupe renseigné, la regex accepterait la chaîne vide.
    if (!match || !(match[1] || match[2] || match[3])) return null;
    seconds =
      Number.parseInt(match[1] ?? "0", 10) * 3600 +
      Number.parseInt(match[2] ?? "0", 10) * 60 +
      Number.parseInt(match[3] ?? "0", 10);
  }

  return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86_400 ? seconds : null;
}

/** Cherche l'offset de départ, quelle que soit la forme du lien copié. */
function extractStartSec(url: URL): number | null {
  // `t` sur une URL de partage, `start` sur une URL d'intégration.
  const fromQuery = parseTimeParam(url.searchParams.get("t") || url.searchParams.get("start"));
  if (fromQuery !== null) return fromQuery;

  // Forme héritée `#t=42`, encore produite par d'anciens lecteurs.
  const hash = url.hash.startsWith("#t=") ? url.hash.slice(3) : null;
  return parseTimeParam(hash);
}

function found(videoId: string, url: URL): YouTubeParseResult {
  if (!isValidVideoId(videoId)) return { ok: false, reason: "INVALID_VIDEO_ID" };
  return { ok: true, videoId, startSec: extractStartSec(url) };
}

/**
 * Analyse une saisie d'administrateur et en extrait l'identifiant de la vidéo.
 *
 * Formes acceptées :
 *   https://www.youtube.com/watch?v=ID&t=42
 *   https://youtu.be/ID?t=1m30s
 *   https://www.youtube.com/shorts/ID
 *   https://www.youtube.com/embed/ID?start=42
 *   https://www.youtube.com/live/ID
 *   https://www.youtube-nocookie.com/embed/ID
 *   youtube.com/watch?v=ID              (sans protocole)
 *   ID                                   (identifiant collé seul)
 *
 * Le paramètre `list` est volontairement ignoré : on référence une vidéo, pas
 * une playlist. Coller le lien d'une vidéo « dans » une playlist doit donner la
 * vidéo, pas un échec.
 */
export function parseYouTubeUrl(input: string): YouTubeParseResult {
  const trimmed = input?.trim();
  if (!trimmed) return { ok: false, reason: "EMPTY" };

  // L'identifiant collé seul se reconnaît à l'absence de séparateur d'URL.
  // Ce test doit précéder l'analyse d'URL : `new URL("https://" + id)` en ferait
  // un nom d'hôte, et l'erreur renvoyée parlerait de domaine au lieu d'identifiant.
  if (!trimmed.includes("/") && !trimmed.includes(".") && !trimmed.includes("?")) {
    return isValidVideoId(trimmed)
      ? { ok: true, videoId: trimmed, startSec: null }
      : { ok: false, reason: "INVALID_VIDEO_ID" };
  }

  // `new URL` exige un protocole ; les administrateurs collent souvent sans.
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed.replace(/^\/\//, "")}`;

  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return { ok: false, reason: "NOT_YOUTUBE" };
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!HOSTS.has(host)) return { ok: false, reason: "NOT_YOUTUBE" };

  const segments = url.pathname.split("/").filter(Boolean);

  // youtu.be/ID — le chemin ne contient que l'identifiant.
  if (host === "youtu.be") {
    const [id] = segments;
    return id ? found(id, url) : { ok: false, reason: "NO_VIDEO_ID" };
  }

  const [first, second] = segments;

  if (first === "watch") {
    const id = url.searchParams.get("v");
    return id ? found(id, url) : { ok: false, reason: "NO_VIDEO_ID" };
  }

  if (first === "playlist") return { ok: false, reason: "PLAYLIST_ONLY" };

  if (first?.startsWith("@") || (first && CHANNEL_SEGMENTS.has(first))) {
    return { ok: false, reason: "CHANNEL_URL" };
  }

  if (first && ID_IN_PATH_SEGMENTS.has(first)) {
    return second ? found(second, url) : { ok: false, reason: "NO_VIDEO_ID" };
  }

  return { ok: false, reason: "NO_VIDEO_ID" };
}

/**
 * Variante brève quand la raison de l'échec n'intéresse pas l'appelant.
 * Le formulaire d'administration utilise `parseYouTubeUrl` : un message précis
 * (« ceci est une playlist ») évite un aller-retour avec l'utilisateur.
 */
export function youtubeIdFrom(input: string): string | null {
  const result = parseYouTubeUrl(input);
  return result.ok ? result.videoId : null;
}
