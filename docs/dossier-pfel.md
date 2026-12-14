# Cahier : dossier de conception PFEL

Projet de plateforme d’apprentissage, M2 IAA, octobre 2026.

## Sujet et périmètre

Le sujet du TP demande une plateforme de gestion des cours, d’interaction enseignant–étudiant et de suivi des apprentissages. Les livrables attendus par le sujet sont l’analyse fonctionnelle et non fonctionnelle, les acteurs et cas d’utilisation, les diagrammes UML, un modèle relationnel, l’application par rôle et sa validation.

Le cahier des charges du projet précise le parcours : une page d’accueil avec catalogue, une inscription étudiante, trois espaces distincts, des cours organisés en chapitres, des dépôts de PDF et de vidéos personnelles, des liens YouTube possibles, un lecteur et un traitement des demandes par l’enseignant. Cahier réalise l’interaction par une discussion dans chaque cours et le suivi par la validation des ressources.

## Besoins et acteurs

| Acteur | Besoins fonctionnels | Règle d’accès |
|---|---|---|
| Visiteur | Explorer le catalogue, rechercher un cours, consulter son programme, créer un compte étudiant, se connecter. | Seuls les cours publiés et visibles sont listés. Le programme ne révèle pas les fichiers. |
| Étudiant | Demander l’inscription, suivre son état, lire les ressources, marquer une ressource terminée, échanger avec l’enseignant. | Les ressources et la discussion d’un cours nécessitent une inscription acceptée. |
| Enseignant | Créer un cours, modifier ses informations, organiser les chapitres, ajouter et prévisualiser des ressources, publier, traiter les demandes, consulter la progression, répondre. | Un enseignant administre uniquement ses cours et leurs inscriptions. |
| Administrateur | Créer un compte étudiant ou enseignant, suspendre ou réactiver un compte, masquer ou réautoriser un cours. | Les pages d’administration vérifient le rôle côté serveur. |

**Besoins non fonctionnels.** Interface en français utilisable au clavier et sur écran mobile. Persistance locale sans service externe, avec séparation entre métadonnées SQL et fichiers. Mots de passe hachés par Better Auth, sessions contrôlées côté serveur, requêtes SQL paramétrées, contrôle de la taille et du format des fichiers. Lecture vidéo avec demandes par plages d’octets. Les pages de discussion stockent et affichent du texte brut.

## UML : cas d’utilisation

La notation ci-dessous emploie les ellipses pour les cas et représente explicitement les acteurs externes au système.

```mermaid
flowchart LR
  V["« acteur » Visiteur"]
  E["« acteur » Étudiant"]
  P["« acteur » Enseignant"]
  A["« acteur » Administrateur"]
  subgraph S["Cahier"]
    C(["Explorer le catalogue"])
    I(["Créer un compte étudiant"])
    L(["Se connecter"])
    D(["Demander une inscription"])
    T(["Lire un support et suivre sa progression"])
    M(["Participer à une discussion"])
    G(["Composer et publier un cours"])
    H(["Déposer un support"])
    R(["Traiter les demandes et suivre les étudiants"])
    X(["Gérer les comptes"])
    Y(["Modérer la visibilité des cours"])
  end
  V --- C & I & L
  E --- C & L & D & T & M
  P --- L & G & H & R & M
  A --- L & X & Y
```

## UML : classes du domaine

```mermaid
classDiagram
  class Utilisateur {
    +id : Identifiant de compte
    +nom : Texte
    +email : Texte
    +role : Role
    +suspendu : Booleen
  }
  class Cours {
    +id : UUID
    +slug : Texte
    +titre : Texte
    +categorie : Texte
    +publie : Booleen
    +masque : Booleen
  }
  class Chapitre {
    +id : UUID
    +titre : Texte
    +position : Entier
  }
  class Ressource {
    +id : UUID
    +titre : Texte
    +type : TypeRessource
    +position : Entier
  }
  class Inscription {
    +etat : EtatInscription
    +demandeeLe : Date
    +decideeLe : Date
  }
  class Progression {
    +termineeLe : Date
  }
  class Message {
    +id : UUID
    +contenu : Texte
    +creeLe : Date
  }
  Utilisateur "1" --> "0..*" Cours : enseigne
  Cours "1" *-- "0..*" Chapitre
  Chapitre "1" *-- "0..*" Ressource
  Utilisateur "1" -- "0..*" Inscription : étudiant
  Cours "1" -- "0..*" Inscription
  Utilisateur "1" -- "0..*" Progression : étudiant
  Ressource "1" -- "0..*" Progression
  Utilisateur "1" -- "0..*" Message : auteur
  Cours "1" -- "0..*" Message
```

## UML : séquence d’inscription et lecture

```mermaid
sequenceDiagram
  actor E as Étudiant
  actor P as Enseignant
  participant W as Cahier
  participant B as SQLite
  participant F as Dépôts locaux
  E->>W: Demander l'inscription au cours
  W->>B: Vérifier le cours et créer PENDING
  W-->>E: Demande en attente
  P->>W: Traiter la demande
  W->>B: Vérifier le propriétaire du cours
  alt Acceptation
    W->>B: Passer à APPROVED
    E->>W: Ouvrir la ressource
    W->>B: Vérifier session, rôle et inscription
    W->>F: Lire le fichier demandé
    W-->>E: Servir le PDF ou la plage vidéo
  else Refus
    W->>B: Passer à REJECTED
    W-->>P: Accès refusé
  end
```

Un étudiant peut redemander l’accès après un refus. L’enseignant peut retirer l’accès après acceptation. Le masquage par l’administration et la suspension d’un compte empêchent aussi l’ouverture des fichiers. La progression est calculée à partir du nombre de ressources validées sur le total du cours.

## Modèle relationnel

PK = clé primaire. FK = clé étrangère. Les noms correspondent au schéma SQL.

| Table | PK | FK | Contraintes principales |
|---|---|---|---|
| `user` | `id` | — | `email` unique ; rôle ADMIN, TEACHER ou STUDENT ; état actif ou suspendu. |
| `session` | `id` | `userId → user` | Token unique ; expiration ; suppression à la suspension. |
| `account` | `id` | `userId → user` | Identifiant du fournisseur et secret haché pour les comptes utilisant un mot de passe. |
| `verification` | `id` | — | Table technique de Better Auth ; aucun envoi d’e-mail dans cette version. |
| `course` | `id` | `teacherId → user` | Slug unique ; états publication et masquage séparés. |
| `chapter` | `id` | `courseId → course` | Position à l’intérieur du cours. |
| `resource` | `id` | `chapterId → chapter` | Type TEXT, PDF, VIDEO ou YOUTUBE ; clé de fichier unique lorsqu’elle existe. |
| `enrollment` | `(courseId, studentId)` | `courseId → course`, `studentId → user` | Une demande par couple ; états PENDING, APPROVED, REJECTED. |
| `progress` | `(studentId, resourceId)` | `studentId → user`, `resourceId → resource` | Une validation par couple. |
| `message` | `id` | `courseId → course`, `authorId → user` | Message daté associé au cours. |

## Composants techniques

- **Pages et formulaires :** Next.js App Router, React et TypeScript. Les actions serveur contrôlent le rôle et la propriété du cours avant toute écriture.
- **Identité :** Better Auth crée les comptes et les sessions. Les rôles sont relus en base à chaque accès protégé.
- **Catalogue et édition :** l’organisation cours → chapitres → ressources est stockée en SQL. Une publication requiert au moins une ressource.
- **Médias :** les fichiers sont nommés par identifiant interne et restent hors du dossier public. L’URL de lecture reçoit l’identifiant de la ressource et vérifie les droits. Les liens YouTube sont normalisés ; l’iframe est chargée à la demande.
- **Reprise de PPE :** même socle applicatif et réutilisation de modules transverses ; logique commerciale et base de données d’origine écartées du TP.

## Recette

| Étape | Résultat attendu |
|---|---|
| Visiteur : recherche « statistiques » et ouvre directement un fichier privé | Le catalogue filtre les cours ; le fichier répond 404. |
| Enseignant : crée un cours sans ressource | Le cours reste en brouillon ; publication refusée. |
| Enseignant : ajoute un chapitre, du texte, un PDF, un MP4 et un lien YouTube | Les quatre formats apparaissent et le cours peut être publié. |
| Un autre enseignant ouvre le cours dans l’éditeur | L’éditeur et les fichiers lui sont refusés. |
| Étudiant : crée un compte et demande l’accès | Demande en attente ; le contenu est bloqué. |
| Enseignant : refuse, puis accepte après une nouvelle demande | L’étudiant peut ouvrir les supports seulement après acceptation. |
| Étudiant : démarre la vidéo déposée, ouvre un PDF, valide une ressource | Les supports fonctionnent ; le tableau de bord affiche une ressource terminée. |
| Étudiant et enseignant : envoient chacun un message | Les messages sont visibles dans le cours. |
| Administrateur : crée un enseignant et masque le cours | Le nouveau compte se connecte ; le cours et ses fichiers disparaissent pour l’étudiant. |
| Administrateur : suspend puis réactive le compte étudiant | L’ancienne session ne donne plus accès ; une nouvelle connexion fonctionne après réactivation. |
| Accueil : viewport mobile et mode sombre | Le contenu tient à l’écran et le thème bascule. |

La recette automatisée et ses contrôles d’accès sont dans [scripts/verify.mjs](../scripts/verify.mjs). Le test vérifie l’adresse et l’ouverture de l’iframe YouTube avec une réponse simulée ; la lecture externe dépend du réseau et des réglages de la vidéo source.


**Résultats obtenus.** Le 15 novembre 2026, la compilation de production et la recette Playwright sur Chromium ont réussi. Le test a démarré la vidéo MP4 déposée dans le lecteur, vérifié la réponse PDF, simulé la réponse YouTube et confirmé la révocation de la session lors d’une suspension. L’accueil a été contrôlé en largeur mobile de 390 px et en thème sombre.
