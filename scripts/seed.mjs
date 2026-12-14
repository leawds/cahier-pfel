import { betterAuth } from "better-auth";
import { mkdirSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { openDatabase, mediaDir } from "../db/connection.mjs";

const db = openDatabase();
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) {
  throw new Error("Définis BETTER_AUTH_SECRET dans .env.local.");
}

const auth = betterAuth({
  database: db,
  secret,
  baseURL: process.env.BETTER_AUTH_URL || "http://127.0.0.1:3072",
  emailAndPassword: { enabled: true, autoSignIn: false },
  logger: { disabled: true },
});

const password = process.env.PFEL_DEMO_PASSWORD || "CahierDemo26!";
const one = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

async function user(email, name, role) {
  const existing = one("SELECT id,role FROM user WHERE email=?", email);
  if (existing && existing.role !== role) {
    throw new Error("Une adresse de démonstration appartient à un autre rôle : " + email);
  }
  if (existing) return existing.id;
  const { user } = await auth.api.signUpEmail({ body: { email, name, password } });
  run("UPDATE user SET role=? WHERE id=?", role, user.id);
  return user.id;
}

const admin = await user("admin@pfel.test", "Meriem Haddad", "ADMIN");
const teacher = await user("prof@pfel.test", "Amel Benali", "TEACHER");
const other = await user("prof2@pfel.test", "Karim Mansouri", "TEACHER");
const student = await user("etudiant@pfel.test", "Yasmine Aït Ali", "STUDENT");
const applicant = await user("demande@pfel.test", "Samir Rahmani", "STUDENT");

const id = (n) => "cf000000-0000-4000-8000-" + String(n).padStart(12, "0");

function course(n, slug, owner, title, category, summary, tone, published) {
  run(
    "INSERT OR IGNORE INTO course(id,slug,teacherId,title,category,summary,tone,published) VALUES(?,?,?,?,?,?,?,?)",
    id(n),
    slug,
    owner,
    title,
    category,
    summary,
    tone,
    published,
  );
}

function chapter(n, courseN, title, description, position) {
  run(
    "INSERT OR IGNORE INTO chapter(id,courseId,title,description,position) VALUES(?,?,?,?,?)",
    id(n),
    id(courseN),
    title,
    description,
    position,
  );
}

function resource(n, chapterN, title, kind, body, position, key = null, mime = null) {
  run(
    "INSERT OR IGNORE INTO resource(id,chapterId,title,kind,body,position,storageKey,fileName,mime) VALUES(?,?,?,?,?,?,?,?,?)",
    id(n),
    id(chapterN),
    title,
    kind,
    body,
    position,
    key,
    key,
    mime,
  );
}

mkdirSync(mediaDir, { recursive: true });
for (const key of ["fiche-sql.pdf", "introduction-sql.mp4"]) {
  copyFileSync(join(process.cwd(), "scripts", "demo", key), join(mediaDir, key));
}

db.exec("BEGIN IMMEDIATE");
try {
  course(
    1,
    "bases-de-donnees",
    teacher,
    "Comprendre les bases de données",
    "Informatique",
    "Conçois un modèle relationnel propre (clés primaires, clés étrangères, formes normales) et maîtrise SQL avec des supports texte, PDF, vidéo locale et YouTube.",
    "blue",
    1,
  );
  course(
    2,
    "analyse-de-donnees",
    other,
    "Les bases de l’analyse de données",
    "Statistiques",
    "Explore un jeu de données, distingue variables quantitatives et qualitatives, et choisis le graphique adapté à ta problématique.",
    "sage",
    1,
  );
  course(
    3,
    "gestion-de-projet",
    teacher,
    "Organiser un projet d’équipe",
    "Méthodologie",
    "Découpe un projet logiciel en livrables vérifiables, identifie le chemin critique et pilote les dépendances entre tâches.",
    "gold",
    1,
  );
  course(
    4,
    "algorithmique-atelier",
    teacher,
    "Atelier d’algorithmique",
    "Informatique",
    "Un atelier pratique pour décomposer un problème, analyser sa complexité temporelle et comparer plusieurs stratégies avant de coder.",
    "blue",
    0,
  );

  chapter(11, 1, "Le modèle relationnel", "Identifie les tables, leurs clés primaires/étrangères et l’intégrité référentielle.", 0);
  chapter(12, 1, "Tes premières requêtes SQL", "Explore, filtre et trie une table avec SELECT, WHERE, ORDER BY et JOIN.", 1);
  chapter(21, 2, "Décrire un jeu de données", "Repère les types de variables et choisis des indicateurs de tendance centrale et de dispersion.", 0);
  chapter(22, 2, "Choisir une visualisation", "Relie la question métier posée au choix du graphique le plus lisible.", 1);
  chapter(31, 3, "Du besoin au plan de travail", "Formule un objectif mesurable et découpe le projet en livrables clairs.", 0);
  chapter(32, 3, "Suivre les dépendances", "Repère les tâches bloquantes et construis un planning réaliste.", 1);

  // Course 1 : showcase des 4 formats (TEXT, VIDEO locale, PDF, YOUTUBE)
  resource(
    111,
    11,
    "Tables, clés primaires (PK) et étrangères (FK)",
    "TEXT",
    "Dans le modèle relationnel, une table représente un ensemble d’entités de même nature. Chaque ligne (tuple) correspond à une occurrence précise ; chaque colonne (attribut) décrit une propriété atomique.\n\nLa clé primaire (PK) identifie de façon unique chaque ligne d’une table : elle ne peut jamais être nulle ni dupliquée. La clé étrangère (FK) référence la clé primaire d’une autre table afin de garantir l’intégrité référentielle (impossible de créer un emprunt vers un livre inexistant).\n\nEn pratique, une relation 1-N place toujours la clé étrangère du côté N, tandis qu’une relation N-N se traduit par une table d’association portant une clé primaire composite.\n\nExercice guidé : modélise une bibliothèque universitaire avec les tables Livre, Étudiant et Emprunt. Où placer les clés étrangères et quelle contrainte ajouter ?",
    0,
  );
  resource(
    112,
    11,
    "Introduction vidéo au modèle relationnel",
    "VIDEO",
    "",
    1,
    "introduction-sql.mp4",
    "video/mp4",
  );
  resource(
    121,
    12,
    "Fiche pratique : lire une table avec SQL",
    "PDF",
    "",
    0,
    "fiche-sql.pdf",
    "application/pdf",
  );
  resource(
    122,
    12,
    "Exercice : filtrer, trier et agréger en SQL",
    "TEXT",
    "Une requête SQL de lecture suit toujours un ordre logique précis : FROM sélectionne la source, WHERE filtre les lignes individuelles, GROUP BY regroupe par catégorie, HAVING filtre les groupes, SELECT projette les colonnes et ORDER BY trie le résultat final.\n\nPiège classique : on ne peut pas utiliser une fonction d’agrégation (COUNT, AVG) dans une clause WHERE ; il faut passer par HAVING.\n\nExercice : écris une requête qui renvoie les titres des livres de la catégorie « Sciences », publiés après 2020, classés du plus récent au plus ancien.\n\nIndice : combine WHERE avec AND puis utilise ORDER BY annee DESC.",
    1,
  );
  resource(
    123,
    12,
    "Cours vidéo YouTube : SQL & bases relationnelles",
    "YOUTUBE",
    JSON.stringify({ videoId: "HXV3zeQKqGY", startSec: null }),
    2,
  );

  // Course 2 : TEXT + YOUTUBE (enseignant 2)
  resource(
    211,
    21,
    "Variables, moyenne et médiane",
    "TEXT",
    "Avant de calculer le moindre indicateur, distingue les variables qualitatives (catégories nominales ou ordinales) des variables quantitatives (discrètes ou continues).\n\nLa moyenne arithmétique est très sensible aux valeurs extrêmes (outliers) : sur des salaires ou des temps de réponse réseau, la médiane et l’écart interquartile (IQR) donnent une image beaucoup plus fidèle de la distribution centrale.",
    0,
  );
  resource(
    212,
    21,
    "Cours vidéo YouTube : Introduction à la Data Science",
    "YOUTUBE",
    JSON.stringify({ videoId: "ua-CiDNNj30", startSec: null }),
    1,
  );
  resource(
    221,
    22,
    "Une question, un graphique",
    "TEXT",
    "Pour comparer des catégories entre elles, privilégie un diagramme en barres avec une origine à zéro. Pour suivre une évolution temporelle, utilise une courbe continue. Pour explorer la corrélation entre deux variables numériques, commence toujours par un nuage de points (scatter plot).",
    0,
  );

  // Course 3 : TEXT
  resource(
    311,
    31,
    "Définir les livrables et critères d’acceptation",
    "TEXT",
    "Un projet bien cadré commence par un objectif vérifiable, décomposé en livrables concrets (WBS). Chaque livrable doit avoir un responsable unique, une échéance réaliste et un critère d’acceptation mesurable permettant de confirmer qu’il est réellement terminé.",
    0,
  );
  resource(
    321,
    32,
    "Repérer les dépendances et le chemin critique",
    "TEXT",
    "Trace les tâches dans l’ordre où elles peuvent démarrer. Une tâche dépendante ne commence qu’après la livraison des éléments dont elle a besoin. Le chemin critique correspond à la plus longue chaîne de tâches dépendantes : tout retard sur ce chemin décale directement la date finale du projet.",
    0,
  );

  run(
    "INSERT OR IGNORE INTO enrollment(courseId,studentId,status,decidedAt) VALUES(?,?,'APPROVED',CURRENT_TIMESTAMP)",
    id(1),
    student,
  );
  run(
    "INSERT OR IGNORE INTO enrollment(courseId,studentId,status) VALUES(?,?,'PENDING')",
    id(1),
    applicant,
  );
  run(
    "INSERT OR IGNORE INTO enrollment(courseId,studentId,status) VALUES(?,?,'PENDING')",
    id(2),
    student,
  );
  run("INSERT OR IGNORE INTO progress(studentId,resourceId) VALUES(?,?)", student, id(111));
  run(
    "INSERT OR IGNORE INTO message(id,courseId,authorId,body) VALUES(?,?,?,?)",
    id(91),
    id(1),
    teacher,
    "Bienvenue ! Utilise cette discussion si tu as une question sur le modèle relationnel ou SQL.",
  );
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
console.log("Démonstration prête : 3 espaces, 3 cours publics (4 formats : Texte, PDF, Vidéo, YouTube).");
