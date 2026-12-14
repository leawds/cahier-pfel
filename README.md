# Cahier · Plateforme pédagogique PFEL (M2 IAA · USTO-MB)

**Réalisé par :** Belarbi Wail Mourad & Zaid Sidi Mohammed Wassim — **G1 · Master 2 IAA · USTO-MB**

**Cahier.** est une plateforme pédagogique web (mini-LMS) conçue pour le module **PFEL**. Elle réunit un catalogue public et **trois espaces cloisonnés par rôle** (`Étudiant`, `Enseignant`, `Administration`), une diffusion sécurisée de supports multi-formats (**Texte**, **PDF**, **Vidéo MP4/WebM locale**, **YouTube**), et une **architecture IA Hybride RAG (BM25 multi-supports + DeepSeek + repli automatique Qwen local via Ollama)**.

---

## Démarrage rapide

Prérequis : **Node.js 24+**

```bash
npm ci
node scripts/init.mjs
npm run demo:seed
npm run build
npm run start
```

Ouvre ensuite **[http://127.0.0.1:3072](http://127.0.0.1:3072)** (ou `http://localhost:3072`).  
*(Sous PowerShell Windows, si l'exécution de scripts est restreinte, utilise `npm.cmd` à la place de `npm`.)*

- `scripts/init.mjs` génère automatiquement un secret local `BETTER_AUTH_SECRET` dans `.env.local` (jamais committé).
- La base **SQLite** et les fichiers déposés sont stockés hors `public/` dans `.data/`.

---

## Comptes de démonstration

Mot de passe commun : **`CahierDemo26!`** *(démonstration locale uniquement)*

| Rôle | Nom | E-mail | Scénario à montrer |
|---|---|---|---|
| **Administration** | Meriem Haddad | `admin@pfel.test` | Créer un enseignant, masquer/réautoriser un cours, suspendre un compte (révocation immédiate). |
| **Enseignante** | Amel Benali | `prof@pfel.test` | Gérer les chapitres, ajouter/modifier/supprimer des ressources (4 formats), accepter la demande de Samir. |
| **Enseignant** | Karim Mansouri | `prof2@pfel.test` | Démontrer l'isolation : chaque enseignant ne voit et n'édite que ses propres cours. |
| **Étudiante** | Yasmine Aït Ali | `etudiant@pfel.test` | Suivre *« Comprendre les bases de données »* (Texte, Vidéo locale, PDF, YouTube), progression, discussion et Assistant IA RAG. |
| **Étudiant** | Samir Rahmani | `demande@pfel.test` | Voir la demande `En attente`, puis accéder immédiatement au cours dès validation par l'enseignante. |

---

## Architecture IA Hybride (RAG SQLite + DeepSeek + Repli Qwen)

L'assistant intégré dans l'espace étudiant repose sur une architecture en 3 couches (`lib/assistant/` & `app/api/assistant/route.ts`) :

1. **RAG Multi-Supports dans SQLite (`resource_chunk` + BM25)** :
   - Découpe avec chevauchement (overlap) et indexe **l'ensemble des supports texte et PDF du cours** (jusqu'à 30 pages par PDF via `pdfjs-dist` en Worker Thread isolé).
   - Classe les passages via **BM25** avec boost contextuel sur le support ouvert et le chapitre courant, et attache des **citations cliquables `[S1]`, `[S2]`**.
2. **Orchestrateur Hybride avec repli automatique (`lib/assistant/provider.ts`)** :
   - **Moteur principal (Cloud)** : API **DeepSeek** (`deepseek-chat`) avec **streaming SSE en temps réel** dès que `DEEPSEEK_API_KEY` est défini dans `.env.local` (strictement côté serveur, jamais exposé au client).
   - **Repli automatique (Edge / Local)** : si aucune clé n'est fournie ou en cas de coupure réseau, l'assistant bascule automatiquement sur **Ollama local** (`qwen2.5:0.5b` sur `127.0.0.1:11434`).
3. **3 modes pédagogiques** :
   - **Tuteur** : explications sourcées `[S1]` et indices avant correction pour les exercices.
   - **Quiz QCM** : génère 3 questions structurées (JSON validé par Zod) jouables directement dans le tiroir avec score et explications sourcées.
   - **Fiche de révision** : synthèse structurée (idée centrale, points clés, pièges fréquents).

Pour activer DeepSeek en local, ajoute simplement dans `.env.local` :

```env
DEEPSEEK_API_KEY=sk-...
DEEPSEEK_MODEL=deepseek-chat
```

---

## Sécurité & Architecture technique

- **Stack** : Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · SQLite (`node:sqlite` + WAL + `PRAGMA foreign_keys=ON`) · Better Auth · Zod.
- **RBAC serveur strict** : chaque Server Action et route API re-vérifie la session, le rôle et `user.disabled = 0` en base (révocation instantanée).
- **Médias protégés** : aucun fichier déposé dans `public/`. Tout passe par `/api/media/[id]` avec contrôle d'accès, streaming `HTTP 206` (Byte Ranges), validation par *magic bytes*, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin` et CSP `frame-ancestors 'self'`.
- **Intégration YouTube propre** : façade miniature `16:9` sans cookie (`youtube-nocookie.com`), `referrerPolicy="strict-origin-when-cross-origin"`, gestion propre des horodatages (`t=` / `start=`) et des erreurs d'URL.

---

## Vérification & Tests E2E

```bash
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

La suite Playwright (`scripts/verify.mjs`) démarre une instance de production isolée sur le port `3073` avec une base temporaire et valide le catalogue, les 3 rôles, l'isolation RBAC, les 4 formats de ressources (y compris streaming `206` et intégration YouTube), l'édition/suppression de ressource, les inscriptions, la progression, la discussion, la modération, le responsive mobile (`390px`) et le thème sombre.

---

## Documentation de conception

Le dossier complet d'analyse, cas d'utilisation, diagrammes UML et schéma relationnel est disponible dans [docs/dossier-pfel.md](docs/dossier-pfel.md) et [db/schema.sql](db/schema.sql).
