/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  LE SECRET DE SIGNATURE DES SESSIONS — SEC-005
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `lib/auth.ts` passait `secret: process.env.BETTER_AUTH_SECRET` sans aucune
 * assertion, et `.env.example` livre la variable **vide**. Le registre classait
 * le constat en *Potential* avec une consigne explicite : ne rien conclure
 * avant d'avoir lu le comportement réel de la bibliothèque. Voici ce que la
 * lecture de `better-auth@1.6.25` donne, et pourquoi ce module existe.
 *
 * ═══ Ce que fait Better Auth quand le secret manque ═══
 *
 * `context/create-context.mjs` :
 *
 * ```
 * secret = legacySecret || "better-auth-secret-12345678901234567890";
 * validateSecret(secret, logger);
 * ```
 *
 * **Un secret absent est remplacé par une constante publiée dans le paquet.**
 * `validateSecret` la refuse ensuite — mais seulement `if (isDefaultSecret &&
 * isProduction)`, et `isProduction` vaut `process.env.NODE_ENV === "production"`,
 * figé au chargement du module.
 *
 * Trois trous en découlent, et c'est le troisième qui coûte :
 *
 *  1. **Hors production, le silence est total.** La constante fait 39
 *     caractères pour 169 bits d'entropie estimée : elle passe *sous* les deux
 *     seuils d'avertissement de la bibliothèque (32 caractères, 120 bits).
 *     Aucun message, et les sessions sont signées avec une valeur que
 *     n'importe qui peut lire sur GitHub. Sur ce projet ce n'est pas théorique :
 *     `next.config.ts` ouvre `allowedDevOrigins` aux plages privées pour tester
 *     depuis un téléphone — le serveur de développement est donc joignable
 *     depuis le réseau local.
 *  2. **`isTest()` court-circuite toute la validation**, et il se déclenche
 *     aussi sur une variable `TEST` truthy.
 *  3. **Le refus arrive TROP TARD.** `betterAuth()` ne construit pas son
 *     contexte : il en garde la **promesse** (`auth/base.mjs` :
 *     `const authContext = initFn(options)`), attendue seulement dans
 *     `handler`. En production, un secret manquant laisse donc le serveur
 *     démarrer, les pages publiques se servir normalement — et c'est la
 *     **première connexion** qui échoue. Le site a l'air debout, personne ne
 *     peut s'authentifier, et l'administrateur est dehors.
 *
 * ═══ Ce que ce module ajoute ═══
 *
 * Une vérification **immédiate**, au chargement de `lib/auth.ts`, sur le même
 * principe que `siteOrigin()` : échouer bruyamment plutôt que continuer avec
 * une valeur fausse. Elle ne remplace pas le contrôle de la bibliothèque, elle
 * le devance et couvre ses angles morts.
 *
 * La règle est pure et testée à part ; `lib/auth.ts` n'en appelle que le
 * garde-fou. C'est le découpage habituel du dépôt — piège 27.
 */

/**
 * La constante que `better-auth@1.6.25` substitue à un secret absent.
 *
 * Recopiée depuis `better-auth/dist/utils/constants.mjs`. ⚠️ **Ce n'est pas un
 * secret** : elle est publique par construction, et c'est précisément ce qui la
 * rend dangereuse. La recopier ici est délibéré — l'importer depuis les
 * entrailles du paquet lierait notre code à un chemin interne non public, qui
 * changera sans préavis. Un test vérifie que la valeur correspond toujours.
 */
export const LIBRARY_DEFAULT_SECRET = "better-auth-secret-12345678901234567890";

/**
 * Seuil repris de la bibliothèque, qui se contente d'un avertissement.
 * 32 octets, c'est ce que produit `openssl rand -base64 32`.
 */
export const MIN_SECRET_LENGTH = 32;

export type SecretRejection =
  | { reason: "MISSING" }
  | { reason: "LIBRARY_DEFAULT" }
  | { reason: "TOO_SHORT"; length: number };

/**
 * La règle, pure : ce qui disqualifie un secret, et pourquoi.
 *
 * Rend `null` quand le secret convient.
 */
export function rejectAuthSecret(raw: string | undefined | null): SecretRejection | null {
  const secret = raw?.trim() ?? "";

  if (secret.length === 0) return { reason: "MISSING" };
  if (secret === LIBRARY_DEFAULT_SECRET) return { reason: "LIBRARY_DEFAULT" };
  if (secret.length < MIN_SECRET_LENGTH) return { reason: "TOO_SHORT", length: secret.length };

  return null;
}

/** Message destiné à un humain qui vient de voir son serveur refuser de démarrer. */
export function explainRejection(rejection: SecretRejection): string {
  const remede = "Générer un secret : openssl rand -base64 32";

  switch (rejection.reason) {
    case "MISSING":
      return `BETTER_AUTH_SECRET est vide. Sans lui, Better Auth signe les sessions avec une constante PUBLIQUE. ${remede}`;
    case "LIBRARY_DEFAULT":
      return `BETTER_AUTH_SECRET vaut le secret par défaut de Better Auth, qui est publié dans le paquet : n'importe qui peut forger une session. ${remede}`;
    case "TOO_SHORT":
      return `BETTER_AUTH_SECRET ne fait que ${rejection.length} caractères, il en faut au moins ${MIN_SECRET_LENGTH}. ${remede}`;
  }
}

/**
 * Le garde-fou, appelé au chargement de `lib/auth.ts`.
 *
 * ═══ Pourquoi deux traitements, et où passe la ligne ═══
 *
 * **`MISSING` et `LIBRARY_DEFAULT` échouent PARTOUT, développement compris.**
 * Les deux veulent dire la même chose — les sessions sont signées avec une
 * valeur publique — et un avertissement ne suffirait pas : il serait noyé dans
 * la sortie de Turbopack, et le défaut est justement conçu pour ne pas se
 * remarquer. Le remède tient en une commande, `CONTRIBUTING.md` la donne déjà,
 * et un clone neuf tombe dessus au premier `pnpm dev` — au meilleur moment.
 *
 * **`TOO_SHORT` n'échoue qu'en production.** C'est une question de force, pas
 * de justesse : un secret court mais aléatoire n'est pas une porte ouverte, et
 * bloquer un nouvel arrivant là-dessus coûterait plus que ça ne rapporte. En
 * production, en revanche, il n'y a aucune raison d'accepter moins que ce que
 * la commande recommandée produit.
 *
 * @param isProduction — passé en paramètre, jamais lu ici depuis `process.env` :
 * c'est ce qui permet au test de jouer les deux cas sans toucher à
 * l'environnement du processus.
 */
export function assertAuthSecret({
  raw,
  isProduction,
  warn = console.warn,
}: {
  raw: string | undefined | null;
  isProduction: boolean;
  warn?: (message: string) => void;
}): void {
  const rejection = rejectAuthSecret(raw);
  if (!rejection) return;

  if (rejection.reason === "TOO_SHORT" && !isProduction) {
    warn(`[auth] ${explainRejection(rejection)}`);
    return;
  }

  throw new Error(explainRejection(rejection));
}
