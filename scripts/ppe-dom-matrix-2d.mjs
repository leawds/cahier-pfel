/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  DOMMatrix, EN 2D — juste ce que pdf.js demande pour lire un texte
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Installée par `pdf-text-worker.mjs` avant le chargement de pdf.js. Sous
 * Node, pdf.js prendrait `DOMMatrix` dans `@napi-rs/canvas`, une bibliothèque
 * de dessin **native** que le build `standalone` n'embarque pas : sans elle,
 * pdf.js ne se charge même pas (constaté le 2026-09-30, voir
 * `docs/chatbot/s2-preparation-documents.md`).
 *
 * ═══ Ce que pdf.js 6.2 en fait pendant une extraction de texte ═══
 *
 * Relevé dans le code de `pdfjs-dist` 6.2.108 :
 *
 * 1. **Au chargement** de `pdf.mjs` : `new DOMMatrix()` (une constante du
 *    code de dessin). Sans `DOMMatrix`, le chargement échoue : **c'est la
 *    seule dépendance dure** de la lecture du texte.
 * 2. **Polices Type3** — des glyphes dessinés, fréquents dans les PDF issus
 *    de TeX ou d'un scan reconnu : `getTextContent` charge la police, puis ses
 *    glyphes (`loadType3Data`) ; un glyphe fait d'un masque d'image passe par
 *    `compileType3Glyph`, qui calcule
 *    `new DOMMatrix().scaleSelf(1 / w, -1 / h).translateSelf(0, -h)` et en lit
 *    `a`…`f`. Le résultat sert à **dessiner** le glyphe. Une erreur y est
 *    rattrapée par pdf.js (« Type3 font resource … is not available ») et le
 *    texte est lu quand même — vérifié en retirant `translateSelf`.
 *
 * Mesuré sur 150 PDF du corpus (580 pages) : seul l'appel du chargement a
 * lieu ; aucun ne passe par le chemin Type3. Tout le reste des usages de
 * pdf.js est dans le code de dessin (canevas), que l'extraction n'exécute pas.
 *
 * ═══ Ce qui est fourni ═══
 *
 * Une matrice affine 2D, `[a c e; b d f; 0 0 1]`, aux formules de la
 * spécification *Geometry Interfaces* : constructeur (rien, 6 ou 16 nombres,
 * objet `a…f` ou `m11…m42`), `multiplySelf`, `preMultiplySelf`,
 * `translateSelf`, `scaleSelf` (sans origine), `invertSelf` et leurs versions
 * qui rendent une copie, `is2D`, `isIdentity`, et les alias `m11…m42`.
 * `tests/chatbot-dom-matrix.test.ts` compare chaque opération à la vraie
 * implémentation (`@napi-rs/canvas`).
 *
 * ═══ Ses limites, voulues ═══
 *
 * - **Pas de 3D**, pas de rotation, d'inclinaison, de symétrie, de
 *   `transformPoint`, ni de chaîne CSS. Un appel absent **lève** (« is not a
 *   function », ou `TypeError` ici) : pdf.js rend alors la page illisible, au
 *   lieu d'un texte faux. Jamais d'échec silencieux.
 * - **À revérifier à chaque montée de version de `pdfjs-dist`** : relancer les
 *   tests, et le contrôle d'équivalence du texte sur le corpus (procédure dans
 *   `docs/chatbot/s2-preparation-documents.md`).
 */

const FROM_16 = [0, 1, 4, 5, 12, 13];

function components(init) {
  if (init === undefined) return [1, 0, 0, 1, 0, 0];
  if (Array.isArray(init) || ArrayBuffer.isView(init)) {
    if (init.length === 6) return Array.from(init);
    if (init.length === 16) return FROM_16.map((i) => init[i]);
    throw new TypeError(`DOMMatrix : 6 ou 16 nombres attendus, ${init.length} reçus`);
  }
  if (init !== null && typeof init === "object") {
    const pick = (short, long, fallback) => init[short] ?? init[long] ?? fallback;
    return [
      pick("a", "m11", 1),
      pick("b", "m12", 0),
      pick("c", "m21", 0),
      pick("d", "m22", 1),
      pick("e", "m41", 0),
      pick("f", "m42", 0),
    ];
  }
  // Une chaîne CSS (« rotate(45deg) »…) : non prise en charge, et surtout pas
  // lue comme l'identité en silence.
  throw new TypeError("DOMMatrix : seules les matrices numériques 2D sont prises en charge");
}

export class DOMMatrix2D {
  constructor(init) {
    const [a, b, c, d, e, f] = components(init);
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    this.e = e;
    this.f = f;
  }

  get is2D() {
    return true;
  }
  get isIdentity() {
    return (
      this.a === 1 && this.b === 0 && this.c === 0 && this.d === 1 && this.e === 0 && this.f === 0
    );
  }

  // Alias de la spécification : m11 = a, m12 = b, m21 = c, m22 = d, m41 = e, m42 = f.
  get m11() {
    return this.a;
  }
  set m11(v) {
    this.a = v;
  }
  get m12() {
    return this.b;
  }
  set m12(v) {
    this.b = v;
  }
  get m21() {
    return this.c;
  }
  set m21(v) {
    this.c = v;
  }
  get m22() {
    return this.d;
  }
  set m22(v) {
    this.d = v;
  }
  get m41() {
    return this.e;
  }
  set m41(v) {
    this.e = v;
  }
  get m42() {
    return this.f;
  }
  set m42(v) {
    this.f = v;
  }

  /** this = this × other */
  multiplySelf(other) {
    const [ma, mb, mc, md, me, mf] = components(other);
    const { a, b, c, d, e, f } = this;
    this.a = a * ma + c * mb;
    this.b = b * ma + d * mb;
    this.c = a * mc + c * md;
    this.d = b * mc + d * md;
    this.e = a * me + c * mf + e;
    this.f = b * me + d * mf + f;
    return this;
  }

  /** this = other × this */
  preMultiplySelf(other) {
    const product = new DOMMatrix2D(other).multiplySelf(this);
    this.a = product.a;
    this.b = product.b;
    this.c = product.c;
    this.d = product.d;
    this.e = product.e;
    this.f = product.f;
    return this;
  }

  translateSelf(tx = 0, ty = 0) {
    return this.multiplySelf([1, 0, 0, 1, tx, ty]);
  }

  /** Sans point d'origine : pdf.js n'en passe pas. */
  scaleSelf(sx = 1, sy = sx) {
    return this.multiplySelf([sx, 0, 0, sy, 0, 0]);
  }

  /** Non inversible : toutes les composantes à `NaN`, comme la spécification. */
  invertSelf() {
    const { a, b, c, d, e, f } = this;
    const det = a * d - b * c;
    if (det === 0 || !Number.isFinite(det)) {
      this.a = this.b = this.c = this.d = this.e = this.f = Number.NaN;
      return this;
    }
    this.a = d / det;
    this.b = -b / det;
    this.c = -c / det;
    this.d = a / det;
    this.e = (c * f - d * e) / det;
    this.f = (b * e - a * f) / det;
    return this;
  }

  multiply(other) {
    return new DOMMatrix2D(this).multiplySelf(other);
  }
  translate(tx, ty) {
    return new DOMMatrix2D(this).translateSelf(tx, ty);
  }
  scale(sx, sy) {
    return new DOMMatrix2D(this).scaleSelf(sx, sy);
  }
  inverse() {
    return new DOMMatrix2D(this).invertSelf();
  }
}
