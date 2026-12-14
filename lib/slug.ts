/**
 * Génération de slugs pour les segments de `ContentNode.path`.
 *
 * Les libellés sont majoritairement en arabe. Un slug arabe brut donnerait des
 * chemins encodés en pourcents illisibles (`/%D8%A7%D9%84%D8%B1...`), pénibles
 * à déboguer et à partager. On préfère donc le libellé latin quand il existe,
 * et on retombe sur un identifiant court sinon.
 *
 * Le slug n'est PAS destiné à l'affichage : c'est une clé technique. Le libellé
 * visible par l'élève vient toujours de `labels`.
 */

const NON_SLUG = /[^a-z0-9]+/g;

/** Retire les diacritiques latins : « Générale » → « generale ». */
function stripDiacritics(input: string): string {
  // Plage U+0300–U+036F : marques diacritiques combinantes, isolées par NFD.
  return input.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function slugify(input: string): string {
  return stripDiacritics(input.toLowerCase())
    .replace(NON_SLUG, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Suffixe court aléatoire, sans caractères ambigus. */
function shortId(length = 6): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

/**
 * Construit un slug à partir de libellés multilingues, en privilégiant le
 * français puis l'anglais (latins), et en retombant sur un identifiant court
 * si aucun libellé latin n'est exploitable (cas d'un libellé purement arabe).
 */
export function slugFromLabels(labels: Record<string, unknown>, fallbackPrefix = "n"): string {
  for (const key of ["fr", "en"]) {
    const value = labels[key];
    if (typeof value === "string") {
      const slug = slugify(value);
      if (slug) return slug;
    }
  }
  return `${fallbackPrefix}-${shortId()}`;
}

/**
 * Rend un slug unique au sein d'une fratrie.
 * La contrainte `@@unique([formationId, path])` est le filet de sécurité ;
 * cette fonction évite d'aller jusqu'à l'erreur de base.
 */
export function uniqueSlug(desired: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(desired)) return desired;

  for (let i = 2; i < 1000; i++) {
    const candidate = `${desired}-${i}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${desired}-${shortId()}`;
}
