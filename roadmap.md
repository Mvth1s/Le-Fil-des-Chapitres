# roadmap.md - Le Fil des Chapitres

> Détail des étapes de développement. Chaque étape correspond à une ligne de la roadmap
> haut niveau du `CAHIER_DES_CHARGES.md` (section 12). Une branche par étape, fusion
> uniquement quand le critère "Terminé quand" est vérifié. Contexte général du projet :
> voir `CLAUDE.md`.
>
> Mise à jour du 18/12/2026 : Phases 2 et 3 détaillées étape par étape, fonctionnalités
> ajoutées après validation de Mvth1s (tests E2E, issue #76, historique et statistiques
> d'activité, titres alternatifs et anti-doublon, rythme de parution, corbeille, PWA).
> La Phase 3 reste hébergée sur alwaysdata et Vercel ; le passage sur VPS est repoussé
> après la 1.0.0.

---

## Vue d'ensemble

### Phase 1 - MVP (version 0.1.x)

| # | Étape | Branche | Fait |
|---|---|---|---|
| 1 | Mise en place du projet (Docker local) | `chore/setup-project` | [x] |
| 2 | Schéma de base de données et migrations | `feature/database-schema` | [x] |
| 3 | API REST : CRUD webtoons (catalogue) | `feature/api-webtoons` | [x] |
| 4 | API REST : liste de lecture et statistiques | `feature/api-user-list` | [x] |
| 5 | Design system (composants, charte graphique) | `feature/design-system` | [x] |
| 6 | Interface : catalogue (liste + fiche détail) | `feature/catalogue-ui` | [x] |
| 7 | Interface : formulaires d'ajout et de modification | `feature/webtoons-forms` | [x] |
| 8 | Interface : liste de lecture (filtres, statuts) | `feature/reading-list-ui` | [x] |
| 9 | Interface : mise à jour rapide de la progression | `feature/progress-quick-update` | [x] |
| 10 | Interface : statistiques basiques | `feature/stats-ui` | [x] |
| 11 | Déploiement (alwaysdata, Vercel) | `deploy/production-setup` | [ ] |

### Phase 2 - Amélioration (version 0.2.0)

| # | Étape | Branche | Fait |
|---|---|---|---|
| 12 | Tests de bout en bout (Playwright) | `chore/e2e-playwright` | [x] |
| 13 | +1 chapitre depuis le catalogue (issue #76) | `feature/catalogue-quick-progress` | [x] |
| 14 | Historique de lecture | `feature/reading-history` | [x] |
| 15 | Statistiques d'activité (calendrier, série) | `feature/activity-stats` | [x] |
| 16 | Titres alternatifs et anti-doublon | `feature/alternative-titles` | [x] |
| 17 | Rythme de parution et "à jour" | `feature/release-schedule` | [x] |
| 18 | Tags personnalisés | `feature/custom-tags` | [x] |
| 19 | Corbeille (suppression douce) | `feature/soft-delete` | [x] |
| 20 | Import / export JSON et CSV | `feature/import-export` | [x] |
| 21 | Upload des couvertures | `feature/cover-upload` | [x] |
| 22 | Mode clair / sombre | `style/theme-switch` | [x] |
| 23 | Application installable (PWA) | `feature/pwa` | [x] |

### Phase 3 - Multi-utilisateurs (version 1.0.0)

| # | Étape | Branche | Fait |
|---|---|---|---|
| 24 | Authentification (inscription, connexion) | `feature/auth` | [x] |
| 25 | Isolation des données par utilisateur | `feature/user-isolation` | [x] |
| 26 | Page de profil et gestion du compte | `feature/compte-et-securite` | [x] |
| 27 | Sessions et sécurité renforcée | `feature/compte-et-securite` | [x] |
| 28 | Mise en production multi-utilisateurs (alwaysdata, Vercel) | `deploy/multi-user` | [ ] |

### Ordre et dépendances

```
Phase 1 : 11 (recette en ligne) doit être cochée avant d'ouvrir la Phase 2

Phase 2 (toutes les étapes dépendent de 12, à faire en premier) :
  12 E2E ............ filet de sécurité
  13 #76 ............ aucune autre dépendance
  14 Historique ----> 15 Stats d'activité
  16 Titres alt. ---> 20 Import (dédoublonnage)
  17 Parution ....... s'appuie sur 14 (date de dernière progression)
  18 Tags ----------> 20 Export (les tags sont exportés)
  19 Corbeille ...... aucune autre dépendance
  21 Upload ......... aucune autre dépendance, mais impacte le quota disque (voir étape)
  22 Thème -> 23 PWA (les couleurs du manifeste dépendent du thème)

Phase 3 : 24 -> 25 -> 26 -> 27 -> 28, strictement dans cet ordre
```

Règle inchangée : dans chaque étape, la partie backend (migration, endpoint) est testée
manuellement avant d'écrire la moindre page Nuxt.

---

## Conventions Git détaillées

![Branches : feature vers dev, release vers main, resynchronisation, mise en production](docs/schemas/branches-git.excalidraw.svg)

**Branches**

- `main` : code stable, déployé. Jamais de commit direct.
- `dev` : branche d'intégration. Chaque étape part de `dev` et y retourne par fusion.
- Une branche par étape, nommée `<prefixe>/<nom-kebab-case>` (voir tables ci-dessus).
- Préfixes autorisés : `feature/`, `fix/`, `style/`, `chore/`, `refactor/`, `deploy/`.
- Supprimer la branche d'étape après fusion dans `dev`.

**Commits**

- Format : `type: description courte en minuscules`.
- Types : `feat`, `fix`, `chore`, `style`, `refactor`, `docs`, `test`, `deploy`.
- Un commit doit rester lisible seul : éviter les commits fourre-tout qui mélangent
  plusieurs sujets sans rapport.

**Cycle d'une étape**

1. Partir de `dev` à jour, créer la branche de l'étape.
2. Trancher les points listés dans "Décisions à prendre" avant d'écrire du code.
3. Développer, committer par sous-tâche cohérente.
4. Vérifier le critère "Terminé quand" de l'étape (test manuel systématique avant toute
   fusion, en particulier pour les endpoints backend ; à partir de l'étape 12, le
   parcours E2E doit aussi rester vert).
5. Relecture par le sous-agent `code-reviewer` avant fusion.
6. Fusionner dans `dev`. Ne jamais fusionner dans `main` sans validation explicite de Mvth1s.
7. Mettre à jour la documentation (`docs-keeper`) si l'étape a changé un endpoint, un
   schéma ou l'architecture : `CLAUDE.md` sections 5 et 7, `CAHIER_DES_CHARGES.md`
   section 10, `CHANGELOG.md`.

**Ce qu'on ne fait jamais**

- Committer un `.env` ou un secret en clair.
- Passer à l'étape suivante avant que le critère "Terminé quand" soit rempli.
- Modifier une étape déjà fusionnée dans `dev` en amendant un commit ancien.

---

## Phase 1 - Détail des étapes

### Étapes 1 à 10 - Terminées

Livrées dans les versions 0.1.0 à 0.1.3 (voir `CHANGELOG.md`). Le détail historique de
ces étapes reste consultable dans l'historique Git de ce fichier.

---

### Étape 11 - Déploiement (alwaysdata, Vercel)

**Branche :** `deploy/production-setup`
**Dépend de :** Étapes 1 à 10 terminées

Objectif : rendre l'application accessible en ligne, protégée, conformément à
`CLAUDE.md` section 11 et à `CAHIER_DES_CHARGES.md` sections 7 et 11. Le détail
opérationnel vit dans `docs/DEPLOIEMENT.md`, la politique de sécurité dans `docs/SECURITE.md`.

État au 24/12/2026 :
- [x] Tout le code et la configuration dans le dépôt (proxy Nitro, Basic Auth, `X-Api-Key`,
  rôles PostgreSQL, `deploy-backend.yml`, `docs/DEPLOIEMENT.md`)
- [x] Comptes alwaysdata et Vercel créés
- [x] Backend v0.1.3 déployé sur alwaysdata par le workflow (21/11/2026)
- [x] Frontend importé sur Vercel, protégé par Basic Auth (21/11/2026)
- [ ] Recette en ligne (étape 10 de `docs/DEPLOIEMENT.md`), voir la liste ci-dessous

Recette en ligne, à cocher une par une :
- [x] Le frontend demande le Basic Auth ; de mauvais identifiants renvoient 401.
- [x] `curl` direct sur le backend `/api/webtoons` sans `X-Api-Key` renvoie 401.
- [x] `GET /health` répond 200, sans aucune information sensible dans le corps.
- [x] Les genres et l'utilisateur existent en base (70 genres par l'API, compte connecté, 24/12/2026).
- [ ] Parcours complet en ligne : créer un webtoon, l'ajouter à la liste, +1 chapitre,
  voir la statistique bouger.
- [ ] Le backend tourne bien avec `_app` (variables d'environnement du site alwaysdata).
- [x] Un second déploiement par `deploy-backend.yml` réussit sans intervention manuelle.
- [x] CI de sécurité verte sur `main` (gitleaks, `npm audit`).
- [ ] Réveil après mise en veille (30 min sans requête) : le premier chargement aboutit,
  temps noté dans `docs/DEPLOIEMENT.md`.
- [x] En-têtes de sécurité présents sur le frontend (vérifiés le 24/12/2026).

Terminé quand :
- Toute la liste de recette ci-dessus est cochée.
- `CHANGELOG.md` mentionne la mise en ligne.

Ce qu'on apprend : déploiement Node.js sur un hébergeur mutualisé, moindre privilège
PostgreSQL, proxy serveur et secrets d'infrastructure, CI/CD avec GitHub Actions.

---

## Version 0.1.2 - Mises à jour et ajustements

Pas d'étape numérotée : lots fusionnés dans `dev`.

- [x] PostgreSQL 16 -> 17 en local et en CI (la base alwaysdata est déjà en 17).
- [x] `GET /api/stats` : champ `distinctGenres` ; tuile « Genres explorés » sur la page statistiques.
- [x] `coverUrl` : https uniquement (création et mise à jour).
- [x] Mises à jour de dépendances (voir `CHANGELOG.md`).

## Version 0.1.3 - Correctif

- [x] `GET /health` vérifie l'accès à la table `genres` avec `_app`.

---

## Phase 2 - Détail des étapes (version 0.2.0)

Objectif de la phase : rendre l'outil plus agréable au quotidien (surtout sur téléphone),
garder une trace de la lecture dans le temps, et fiabiliser le catalogue.

Contraintes d'hébergement à garder en tête pendant toute la phase (offre alwaysdata Free) :
- 1 Go de disque au total, partagé entre fichiers, mails et bases de données.
- 256 Mo de RAM, une seule instance, mise en veille après 30 min sans requête.
- Chaque déploiement crée une release datée avec ses `node_modules` : les anciennes
  releases consomment le même quota disque.

---

### Étape 12 - Tests de bout en bout (Playwright)

**Branche :** `chore/e2e-playwright`
**Dépend de :** Étape 11

Objectif : avoir un filet de sécurité avant d'ajouter une dizaine de fonctionnalités.

Contenu :
- Playwright côté `frontend/` (navigateur Chromium seul pour commencer)
- Base de test dédiée, lancée par Docker Compose, jamais la production
- Parcours "chemin heureux" : créer un webtoon, l'ajouter à la liste, +1 chapitre jusqu'au
  passage en `completed`, vérifier la page statistiques
- Parcours d'erreur : formulaire invalide (422 affiché), webtoon inexistant (404)
- Job CI dédié, bloquant sur les PR vers `dev`

Décisions à prendre :
- Ajout de dépendance (`@playwright/test`) : à valider (règle CLAUDE.md section 13).
- Exécuter les E2E sur chaque PR ou seulement avant une release (durée de la CI).

Terminé quand :
- `npx playwright test` passe en local contre la stack Docker.
- Le job CI est vert et bloque la fusion en cas d'échec.

Ce qu'on apprend : tests E2E, isolation des données de test, CI avec services.

---

### Étape 13 - +1 chapitre depuis le catalogue (issue #76)

**Branche :** `feature/catalogue-quick-progress`
**Dépend de :** Étape 12

Objectif : avancer sa lecture sans passer par la page liste.

Contenu (conforme à l'issue #76, qui fait foi) :
- Frontend uniquement, aucune modification backend : croiser `GET /api/webtoons` et
  `GET /api/user/list` via `webtoon_id`, puis appeler l'endpoint existant
  `PATCH /api/user/list/:id/progress`
- Bouton +1 visible seulement sur les titres de la liste au statut `plan_to_read` ou
  `reading` ; les titres hors liste gardent le bouton "Ajouter à ma liste"
- Progression `X/Y` affichée à côté du bouton, mise à jour avec la réponse du backend
- Même apparence que le bouton +1 de la liste, en vue grille et en vue liste
- Passage automatique en `completed` géré par le backend, reflété sur la carte (bouton
  masqué ensuite)

Terminé quand :
- Tous les critères d'acceptation de l'issue #76 sont remplis, tests Vitest compris
  (affichage conditionnel et appel API).
- Un test E2E couvre le +1 depuis le catalogue.
- L'issue #76 est fermée par la PR.

---

### Étape 14 - Historique de lecture

**Branche :** `feature/reading-history`
**Dépend de :** Étape 12

Objectif : savoir quand chaque chapitre a été lu.

Contenu :
- Migration `reading_logs` : `id` (UUID), `user_webtoon_id` (FK, cascade),
  `chapters_before`, `chapters_after`, `created_at`. Liée à `user_webtoons`, jamais à
  `webtoons` (règle d'architecture 1)
- Écriture d'une ligne à chaque changement de `chapters_read` : `PATCH .../progress` et
  `PUT /api/user/list/:id`, dans la même transaction que la mise à jour
- `GET /api/user/list/:id/history` : historique paginé d'une entrée
- Frontend : frise chronologique sur la fiche webtoon (dernières progressions)

Décisions à prendre :
- Une ligne par appel (un saut de 10 à 25 chapitres = une ligne) ou une ligne par
  chapitre. Une ligne par appel est plus légère et suffit pour les statistiques.
- Que faire des progressions déjà en base : pas d'historique rétroactif (recommandé) ou
  une ligne d'initialisation datée du jour de la migration.

Terminé quand :
- Chaque modification de progression crée exactement une ligne, vérifiée en SQL.
- Une baisse de chapitre (correction) est aussi tracée.
- L'historique s'affiche sur la fiche.

Ce qu'on apprend : transactions Lucid, journal d'événements, pagination.

---

### Étape 15 - Statistiques d'activité

**Branche :** `feature/activity-stats`
**Dépend de :** Étape 14

Objectif : visualiser son rythme de lecture.

Contenu :
- `GET /api/stats/activity?from=&to=` : chapitres lus par jour sur la période
  (agrégation sur `reading_logs`), série en cours et meilleure série de jours
- Page statistiques : calendrier type "heatmap" sur 12 mois, tuiles "série en cours",
  "meilleure série", "chapitres ce mois-ci"
- Couleurs du calendrier tirées de la palette (dégradé de `--color-primary`)

Décisions à prendre :
- Fuseau horaire de référence pour découper les jours (recommandé : `Europe/Paris`,
  fixé côté backend).

Terminé quand :
- Les chiffres affichés correspondent à une requête SQL de contrôle sur `reading_logs`.
- Le calendrier reste lisible sur mobile et respecte le contraste AA.

---

### Étape 16 - Titres alternatifs et anti-doublon

**Branche :** `feature/alternative-titles`
**Dépend de :** Étape 12

Objectif : retrouver un webtoon quel que soit le nom utilisé, et ne pas le créer deux fois.

Contenu :
- Migration `webtoon_titles` : `id`, `webtoon_id` (FK, cascade), `title`, `language`
  (`fr`, `en`, `ko`, `ja`, autre). Donnée du catalogue, partagée
- Recherche du catalogue étendue aux titres alternatifs
- `GET /api/webtoons/check-duplicate?title=` : renvoie les titres proches (comparaison
  sans casse ni accents)
- Formulaire d'ajout : alerte non bloquante "Ce webtoon existe peut-être déjà" avec lien
- Formulaire : ajout et retrait de titres alternatifs

Décisions à prendre :
- Normalisation des titres : extension PostgreSQL `unaccent` (nécessite le compte
  `_owner` et sa disponibilité sur alwaysdata, à vérifier) ou normalisation dans le code
  avec une colonne `normalized_title`.
- Un titre alternatif peut-il être identique au titre principal d'un autre webtoon
  (recommandé : non, contrainte vérifiée par le validator).

Terminé quand :
- Rechercher un titre alternatif retrouve le webtoon.
- Saisir un titre existant à la casse ou aux accents près déclenche l'alerte.

---

### Étape 17 - Rythme de parution et "à jour"

**Branche :** `feature/release-schedule`
**Dépend de :** Étape 14

Objectif : savoir sans scraping quels webtoons ont probablement un nouveau chapitre.

Contenu :
- Migration sur `webtoons` (donnée du titre, partagée) : `publication_status`
  (`ongoing`, `hiatus`, `finished`, `cancelled`), `release_day` (0 à 6, nullable),
  `release_frequency` (`weekly`, `biweekly`, `monthly`, `irregular`)
- Calcul "nouveau chapitre probable" : entrée en `reading`, lecteur à jour, et un jour de
  parution passé depuis la dernière progression (date issue de `reading_logs`)
- Accueil : section "À lire cette semaine"
- Badges "Nouveau chapitre probable" et "En pause" sur la liste

Décisions à prendre :
- **Règle métier existante à revoir.** Aujourd'hui, `chapters_read == chapters_total`
  passe l'entrée en `completed`. Pour une série en cours, être à jour ne veut pas dire
  avoir fini. Proposition : ne déclencher le passage en `completed` que si
  `publication_status = finished`. Changement de règle à valider, à répercuter dans
  `CLAUDE.md` section 5 et le cahier des charges.
- `chapters_total` d'une série en cours : nombre de chapitres parus à ce jour, à mettre
  à jour à la main, ou NULL.

Terminé quand :
- Un webtoon hebdomadaire lu à jour lundi apparaît dans "À lire cette semaine" après
  son jour de parution, et disparaît après un +1.
- Un webtoon `ongoing` lu à jour ne passe plus en `completed`.

---

### Étape 18 - Tags personnalisés

**Branche :** `feature/custom-tags`
**Dépend de :** Étape 12

Objectif : classer ses lectures selon ses propres critères ("relecture", "coup de coeur").

Contenu :
- Migrations `tags` (`id`, `user_id`, `name`, `color`, UNIQUE (`user_id`, `name`)) et
  `user_webtoon_tags` (jonction). Les tags appartiennent à l'utilisateur, pas au
  catalogue : ils se rattachent à `user_webtoons`
- CRUD `GET|POST|PUT|DELETE /api/user/tags` et assignation dans `PUT /api/user/list/:id`
- Liste de lecture : filtre par tag, tags affichés sur les cartes
- Couleur choisie parmi les couleurs de la charte uniquement

Terminé quand :
- On crée, renomme et supprime un tag ; la suppression retire le tag des entrées sans
  toucher aux entrées.
- Le filtre par tag fonctionne avec les autres filtres.

---

### Étape 19 - Corbeille (suppression douce)

**Branche :** `feature/soft-delete`
**Dépend de :** Étape 12

Objectif : pouvoir annuler la suppression d'un webtoon pendant 30 jours.

Contenu :
- Colonne `deleted_at` sur `webtoons`
- `DELETE /api/webtoons/:id` remplit `deleted_at` au lieu de supprimer ; les entrées de
  liste et l'historique restent intacts mais masqués
- `GET /api/trash`, `POST /api/webtoons/:id/restore`, `DELETE /api/trash/:id` (suppression
  définitive, cascade réelle)
- Purge automatique des éléments de plus de 30 jours
- Page "Corbeille" accessible depuis le catalogue

Décisions à prendre :
- **Contrainte UNIQUE sur `title`.** Un titre en corbeille bloquerait la recréation du
  même titre. Remplacer la contrainte par un index unique partiel
  (`WHERE deleted_at IS NULL`).
- Déclenchement de la purge : tâche planifiée alwaysdata, ou purge au démarrage du
  backend (plus simple, compatible avec la mise en veille).
- Toutes les requêtes du catalogue, des statistiques et de la liste doivent exclure les
  éléments supprimés : prévoir un scope Lucid commun plutôt que des filtres répétés.

Terminé quand :
- Supprimer puis restaurer un webtoon remet la liste, la progression et l'historique à
  l'identique.
- Les statistiques ignorent les webtoons en corbeille.

---

### Étape 20 - Import / export JSON et CSV

**Branche :** `feature/import-export`
**Dépend de :** Étapes 14, 16 et 18

Objectif : sortir ses données à tout moment et les réimporter.

Contenu :
- `GET /api/user/export?format=json|csv` : liste de lecture complète. Le JSON contient
  tout (catalogue des titres lus, progression, notes, tags, historique) ; le CSV est une
  vue à plat pour un tableur
- `POST /api/user/import` en deux temps : analyse (aperçu des créations, mises à jour et
  doublons détectés via l'étape 16) puis confirmation
- Format JSON versionné (`"version": 1`) et documenté dans `docs/`
- Page "Mes données" avec les deux actions

Décisions à prendre :
- En cas de conflit à l'import (titre déjà dans la liste) : ignorer, écraser, ou garder
  la progression la plus avancée (recommandé).
- Taille maximale du fichier importé (256 Mo de RAM côté backend).

Terminé quand :
- Export JSON, purge de la base locale, import : la liste revient à l'identique, tags et
  historique compris.
- Le CSV s'ouvre correctement dans LibreOffice Calc (encodage UTF-8, séparateur documenté).

---

### Étape 21 - Upload des couvertures

**Branche :** `feature/cover-upload`
**Dépend de :** Étape 12

Objectif : ne plus dépendre d'URL externes qui disparaissent.

Contenu :
- `POST /api/webtoons/:id/cover` (multipart) : contrôle du type réel du fichier (pas
  seulement l'extension), taille d'entrée maximale, conversion en WebP redimensionné,
  nom de fichier généré (UUID)
- Stockage hors du dossier des releases (dossier partagé, relié par lien symbolique),
  sinon chaque déploiement efface les images
- Service des images par le backend, à travers le proxy Nitro
- `cover_url` externe toujours accepté en alternative
- Nettoyage automatique des anciennes releases dans `deploy-backend.yml`

Décisions à prendre :
- **Règle de `CLAUDE.md` section 11 à modifier** : "Pas de stockage d'images" était lié à
  Render. Changement à valider explicitement.
- Budget disque : avec 1 Go partagé (fichiers, mails, bases), viser environ 100 Ko par
  couverture (largeur 600 px, WebP). 200 couvertures représentent alors environ 20 Mo.
- Bibliothèque de traitement d'image (`sharp` ou équivalent) : dépendance native, à
  valider et à tester sur alwaysdata avant de coder la suite.
- Sauvegarde des images : non couverte par l'export JSON de l'étape 20.

Terminé quand :
- Une couverture envoyée survit à un nouveau déploiement.
- Un fichier non image renommé en `.jpg` est refusé (422).
- L'espace disque utilisé est vérifié dans l'interface alwaysdata après les tests.

Décisions prises (validées par Mvth1s) :
- Règle de `CLAUDE.md` section 11 remplacée : couvertures en WebP dans le dossier
  partagé, budget ~100 Ko, non couvertes par l'export.
- `sharp` 0.35.6 (version exacte, binaire précompilé linux-x64 glibc). Stockage dans
  `<APP_DIR>/shared/covers`, pointé par la variable `COVERS_DIR` du site (pas de lien
  symbolique). Nettoyage : release en service, précédente et 3 plus récentes gardées.
- Import d'un chemin local exporté : accepté puis ignoré (`coverUrl` à null,
  avertissement), voir `docs/FORMAT_EXPORT.md`.

> **Statut.** Code, tests (Japa, Vitest, Playwright) et documentation faits ; le
> refus du faux `.jpg` (422) est couvert par les tests. **Restent à faire par
> Mvth1s** : ajouter `COVERS_DIR` sur le site alwaysdata avant la mise en production,
> puis vérifier sur alwaysdata qu'une couverture envoyée survit à un nouveau
> déploiement et contrôler l'espace disque utilisé (`docs/DEPLOIEMENT.md`, section 4.4).

---

### Étape 22 - Mode clair / sombre

**Branche :** `style/theme-switch`
**Dépend de :** Étape 12

Objectif : un thème sombre optionnel, le thème clair restant celui par défaut.

Contenu :
- Palette sombre déclinée de la charte (tokens CSS dédiés, fournis avec la maquette)
- Choix "Clair / Sombre / Système" dans le header, mémorisé côté navigateur
- Pas de flash au chargement (classe de thème posée avant le rendu)
- Vérification du contraste AA sur les deux thèmes, couvertures générées comprises

Décisions à prendre :
- Valeur par défaut : "Clair" (recommandé, cohérent avec la charte) ou "Système".

Terminé quand :
- Toutes les pages sont lisibles dans les deux thèmes, contraste AA vérifié.
- Le choix persiste après rechargement.

Décisions prises (validées par Mvth1s) :
- Valeur par défaut : "Clair". Choix "Clair / Sombre / Système".
- Palette sombre sous `:root[data-theme='dark']`, documentée dans `CLAUDE.md` section 8 et
  `CAHIER_DES_CHARGES.md` section 9 ; aucune police ajoutée, aucune dépendance.
- Script anti-flash inline dans le head, couvert par le `'unsafe-inline'` déjà présent dans
  la CSP (un hash sha256 désactiverait `'unsafe-inline'` et bloquerait les scripts inline
  de Nuxt).

> **Statut.** Code, tests (Vitest : contrastes des deux thèmes, script anti-flash ;
> Playwright : persistance, absence de flash, mode Système) et documentation faits.

---

### Étape 23 - Application installable (PWA)

**Branche :** `feature/pwa`
**Dépend de :** Étape 22

Objectif : ouvrir l'app depuis l'écran d'accueil du téléphone et faire +1 en deux gestes.

Contenu :
- Manifeste (nom, icônes depuis `logo/`, couleurs du thème, `display: standalone`)
- Service worker limité au cache de l'interface ; aucune écriture hors ligne (une
  progression faite hors ligne est refusée avec un message clair)
- Raccourci d'application "Reprendre ma lecture" vers la liste filtrée sur `reading`

Décisions à prendre :
- Module : `@vite-pwa/nuxt` est documenté pour Nuxt 3 ; la compatibilité Nuxt 4 est à
  vérifier avant de l'ajouter.
- **Basic Auth et manifeste.** Le navigateur ne transmet pas les identifiants pour
  charger le manifeste par défaut : il faut `crossorigin="use-credentials"` sur la balise
  du manifeste, sinon l'installation échoue en production. À tester sur Android dès le
  début de l'étape.

Terminé quand :
- L'app s'installe sur Android depuis la production, s'ouvre sans barre de navigateur,
  et le +1 fonctionne.
- Le score PWA de l'audit Lighthouse ne signale pas d'erreur bloquante.

Décisions prises :
- Pas de module : manifeste et service worker écrits à la main, aucune dépendance.
  `@vite-pwa/nuxt` 2.0.5 (28/11/2026) dépend de `@nuxt/kit` ^4.7.0 et supporte donc
  Nuxt 4, mais il apporte Workbox et sa chaîne de build pour un besoin limité à
  quelques dizaines de lignes.
- `start_url` `/liste` ; raccourci "Reprendre ma lecture" vers `/liste?statut=reading`
  (la page liste lit et écrit désormais l'onglet de statut dans `?statut=`).
- Cache limité à l'interface : `/_nuxt/`, `/fonts/`, `/icons/` en cache-first, page
  `offline.html` précachée. Jamais `/api/**` (couvertures comprises), ni les pages HTML
  (le rendu serveur y embarque les données), ni les requêtes autres que GET. Pas de
  `skipWaiting` : une nouvelle version s'active une fois l'app fermée.
- Navigations : le service worker ne répond que si `navigator.onLine` est faux (page hors
  ligne) ; sinon le navigateur les traite seul, ce qui garde l'invite native de la Basic
  Auth fiable. Cas perdu : réseau coupé avec `onLine` vrai (page d'erreur du navigateur).
- Exception à la règle "TypeScript partout" pour `frontend/public/sw.js`, documentée dans
  `CLAUDE.md` section 4.
- CSP : `worker-src 'self'` et `manifest-src 'self'` ajoutées.
- Basic Auth : les fichiers de `public/` (manifeste, `sw.js`, icônes, page hors ligne)
  sont servis avant le middleware, en local comme sur le CDN de Vercel, comme le reste
  des fichiers statiques (risque déjà accepté, `docs/SECURITE.md`). Les pages, dont
  `start_url`, et `/api` restent protégées. `crossorigin="use-credentials"` est posé
  sur la balise du manifeste quand même.
- Lighthouse n'a plus de catégorie PWA depuis sa version 12 : critères d'installabilité
  contrôlés à la main et par l'E2E (manifeste analysé par Chromium sans erreur, icônes
  en 200, service worker actif avec gestionnaire `fetch`, HTTPS en production).

> **Statut.** Code, tests (Vitest et Playwright) et documentation faits. **Reste à faire
> par Mvth1s :** le test d'installation sur Android depuis la production
> (`docs/DEPLOIEMENT.md`, section 10.1), qui conditionne le "Terminé quand".

---

### Clôture de la Phase 2

- Tous les tests E2E verts, recette manuelle sur mobile.
- `CHANGELOG.md` version 0.2.0, `CAHIER_DES_CHARGES.md` section 12 mise à jour.
- Release `dev` -> `main` selon `CLAUDE.md` section 9.

---

## Phase 3 - Détail des étapes (version 1.0.0)

Objectif de la phase : permettre à plusieurs personnes d'utiliser l'instance, chacune avec
sa liste, sans changer d'hébergement (alwaysdata pour le backend et la base, Vercel pour
le frontend). Le passage sur VPS est hors périmètre de la 1.0.0.

Changements de cadre à acter avant l'étape 24 :
- `CLAUDE.md` règle 3 ("Multi-utilisateurs anticipé, pas implémenté") à réécrire.
- Le Basic Auth global du frontend devra disparaître, sinon personne ne peut s'inscrire.
- L'offre alwaysdata Free est réservée à un usage personnel et non lucratif, avec des
  ressources limitées : l'instance reste destinée à un cercle restreint.

---

### Étape 24 - Authentification (inscription, connexion)

**Branche :** `feature/auth`
**Dépend de :** Phase 2 terminée

Contenu :
- Inscription, connexion, déconnexion, mot de passe hashé (déjà prévu dans `users`)
- Middleware d'authentification sur toutes les routes `/api/**` (catalogue compris),
  seul `GET /health` reste public
- Pages de connexion et d'inscription aux couleurs de la charte
- Réinitialisation du mot de passe

Décisions à prendre :
- **Session par cookie ou jeton.** Le cahier des charges parle de JWT. Comme le navigateur
  ne parle qu'au frontend (proxy Nitro, même origine), une session par cookie `HttpOnly`
  est plus simple et évite de stocker un jeton côté navigateur. À trancher, puis mettre à
  jour le cahier des charges.
- Inscription ouverte ou sur invitation (recommandé : invitation, vu les limites de
  l'hébergement).
- Envoi d'e-mails (réinitialisation, invitation) : service à choisir, ou réinitialisation
  manuelle par l'administrateur en 1.0.0.
- Sort du `X-Api-Key` : il reste utile entre le proxy et le backend, en plus de
  l'authentification utilisateur.

Terminé quand :
- On s'inscrit (ou on accepte une invitation), on se connecte, on se déconnecte.
- Toute route `/api/**` renvoie 401 sans session valide.

Décisions prises (options recommandées, demande de Mvth1s de dérouler la roadmap) :
- **Session par cookie `HttpOnly`, pas de JWT.** Paquets officiels `@adonisjs/session`
  8.4.0 (publié le 19/11/2026, compatible AdonisJS 7, épinglé en exact) et
  `@adonisjs/auth` déjà présent, guard `web` par session, sans jeton « se souvenir de moi ».
- **Store en base de données** (table `sessions`) plutôt que le cookie chiffré : la
  session se révoque en supprimant sa ligne, et chaque ligne est rattachée au compte
  (`user_id`, `session.tag()`), ce que l'étape 27 utilisera pour l'invalidation. Aucun
  secret de plus : le cookie est signé avec `APP_KEY`.
- Cookie `lfdc_session` : `HttpOnly`, `SameSite=Lax`, `Secure` en production, sans `Domain`,
  expiration glissante de 14 jours (persistant, utile pour la PWA).
- CSRF complète (`@adonisjs/shield`) reportée à l'étape 27 : `SameSite=Lax`, API JSON et
  même origine suffisent d'ici là (écart noté dans `docs/SECURITE.md`).
- **Inscription sur invitation** : `node ace user:invite` (7 jours, usage unique, jeton
  stocké en SHA-256, adresse facultative). **Pas d'envoi d'e-mail en 1.0.0** :
  réinitialisation par `node ace user:reset-password <e-mail ou pseudo>` (1 heure, usage
  unique, table `password_resets` dédiée), l'administrateur transmet les liens.
- `X-Api-Key` conservé entre le proxy et le backend, vérifié avant la session. Basic Auth
  globale conservée (retrait à l'étape 28).
- Hachage : le hasher déjà configuré (scrypt), le cahier des charges qui parlait de bcrypt
  est aligné. Connexion par pseudo ou e-mail, message unique « Identifiants invalides »
  (`400`), hash factice si le compte n'existe pas.
- `users.email` nullable : le compte créé avant l'étape 24 n'en a pas et se connecte par
  son pseudo ; mot de passe du propriétaire en production par `user:reset-password` sur
  son pseudo (`docs/DEPLOIEMENT.md`, section 8.3), jamais en dur.
- Toute route `/api/**` protégée, couvertures comprises (le cookie part avec les balises
  `img` de même origine).
- `getCurrentUser(ctx)` lit la session : les données de liste, tags, historique,
  import / export et statistiques suivent déjà le compte connecté. Rôle admin, droits sur
  le catalogue, rattachement des données existantes et tests d'isolation complets restent
  à l'étape 25.
- E2E : projet Playwright `setup` qui crée un compte par `node ace user:invite` et la vraie
  page d'inscription, `storageState` partagé ; aucun endpoint de test dans l'API.
- Corrections de relecture : `safeRedirect` refuse tout chemin normalisé en `//hote` ;
  unicité du pseudo et de l'e-mail tranchée par les index après l'invitation (pas
  d'énumération) ; jeton vérifié avant tout hachage ; la réinitialisation supprime les
  sessions du compte ; seule une 401 de `/me` vaut « pas de session » (sinon alerte sans
  redirection) ; `Cache-Control: no-store` par défaut au proxy ; jeton retiré de l'URL.
- **La limitation de débit (étape 27) est un prérequis avant d'ouvrir l'instance à
  d'autres personnes** : pas d'invitation envoyée avant.

> **Statut.** Code, tests (Japa, Vitest, Playwright) et documentation faits. **Reste à faire
> par Mvth1s :** définir le mot de passe du compte propriétaire en production (ou utiliser
> `APP_OWNER_PASSWORD`) au premier déploiement de l'étape, voir `docs/DEPLOIEMENT.md`
> section 8.3.

---

### Étape 25 - Isolation des données par utilisateur

**Branche :** `feature/user-isolation`
**Dépend de :** Étape 24

Contenu :
- Toutes les requêtes sur `user_webtoons`, `reading_logs`, `tags`, export et statistiques
  filtrées par l'utilisateur connecté
- Accéder à l'entrée d'un autre utilisateur renvoie 404 (pas 403, pour ne rien révéler)
- Rattachement des données existantes au compte de Mvth1s
- Autorisation explicite des écritures du catalogue partagé (`POST`, `PUT`,
  `DELETE /api/webtoons`, titres alternatifs, couvertures, corbeille) selon la règle
  retenue ci-dessous, appliquée côté backend (policy ou middleware), pas seulement en
  masquant les boutons
- Tests backend dédiés : deux utilisateurs, aucune fuite croisée

Décisions à prendre :
- **Droits sur le catalogue partagé.** Qui peut modifier ou supprimer un webtoon que
  d'autres lisent ? Proposition : tout le monde ajoute, seul un rôle `admin` modifie et
  supprime. Nécessite une colonne `role` sur `users`.
- Corbeille (étape 19) : réservée à l'administrateur.

Terminé quand :
- Les tests d'isolation passent pour chaque endpoint utilisateur.
- Un second compte de test ne voit rien de la liste de Mvth1s.
- Un utilisateur non autorisé reçoit 403 sur chaque écriture du catalogue réservée, tests
  backend à l'appui.

Décisions prises (options recommandées, demande de Mvth1s de dérouler la roadmap) :
- **Rôle** : colonne `users.role` (`user` par défaut, `admin`), contrainte `CHECK`. La
  migration donne `admin` au compte le plus ancien (celui de Mvth1s), et à lui seul, s'il
  n'existe aucun admin : sûre en production, idempotente, rien d'autre n'est touché. Table
  vide (CI, nouvelle installation) : les seeders créent le compte propriétaire directement
  en admin. Changement de rôle uniquement par `node ace user:role <pseudo> <admin|user>`,
  qui refuse de rétrograder le dernier admin (verrou sur les admins).
- **Droits sur le catalogue partagé** : tout compte lit et ajoute (`POST /api/webtoons`,
  import) ; modifier (titres alternatifs compris), mettre en corbeille, restaurer, retirer
  une couverture et toute la corbeille sont réservés à l'admin. `@adonisjs/bouncer` n'est
  pas installé : middleware nommé `admin` (`403` JSON, posé après `auth`) et un service de
  décision unique (`services/catalogue_permissions.ts`), sans nouvelle dépendance.
- **Couverture à la création** : `POST .../cover` permis au créateur de la fiche pendant
  15 minutes après sa création, grâce à `webtoons.created_by` (FK `users`, nullable,
  `ON DELETE SET NULL`). Compatible avec la règle 1 de `CLAUDE.md` : ce n'est ni une
  progression ni une appartenance (aucune lecture n'est filtrée par cette colonne, jamais
  renvoyée par l'API), seulement la provenance de la fiche. Fiches existantes : NULL
  (auteur inconnu) plutôt qu'attribuées à l'admin, qui a déjà tous les droits.
- **Import** : crée des fiches pour tout compte (`created_by` renseigné). Un webtoon présent
  seulement dans la corbeille n'est restauré que pour un admin ; pour un autre compte,
  l'entrée est une erreur claire du rapport et `apply` est refusé en entier. Le recréer
  aurait fait un doublon de la fiche en corbeille, ensuite impossible à restaurer (`409`),
  et masqué l'entrée existante du compte.
- **Isolation** : toutes les requêtes de liste, historique, « À lire cette semaine », tags,
  export, import et statistiques étaient déjà filtrées par `getCurrentUser(ctx)` depuis
  l'étape 24 ; vérifiées une à une (SQL brut compris). L'id d'une donnée d'autrui répond
  `404`, même corps qu'un id inconnu ; l'admin n'a pas accès aux listes des autres.
  `GET /api/webtoons/:id` ne renvoie aucune donnée de liste. `newChapterLikely` et
  `duplicate_finder` portent sur le catalogue partagé ou sur des entrées déjà filtrées.
- **Données existantes** : aucune migration de rattachement. `user_webtoons.user_id` et
  `tags.user_id` sont NOT NULL avec clé étrangère depuis leur création, `reading_logs` et
  `user_webtoon_tags` en dépendent : aucune donnée ne peut être orpheline. Requêtes de
  contrôle dans `docs/DEPLOIEMENT.md`, section 8.4.
- **Frontend** : rôle dans `/api/auth/me` et `useAuth().isAdmin` ; boutons Modifier,
  Supprimer et Corbeille masqués pour un compte `user` (la couverture ne se change que
  depuis la page de modification, réservée) ; middleware de route `admin` sur la corbeille
  et la modification (retour au catalogue ou à la fiche, avec un toast) ; « Action réservée
  à l'administrateur. » sur toute `403`.
- **Tests** : Japa (deux comptes `user` et l'admin, chaque endpoint utilisateur ; `403` et
  `2xx` sur chaque écriture réservée ; fenêtre du créateur ; migration ; commande), Vitest
  (affichage conditionnel, middleware) et E2E (second compte invité ; le compte E2E
  principal est promu admin par `node ace user:role`).

> **Statut.** Code, tests (Japa, Vitest, Playwright) et documentation faits. **Reste à faire
> par Mvth1s :** après le premier déploiement de l'étape, vérifier que son compte est admin
> (`docs/DEPLOIEMENT.md`, section 8.4).

---

### Étape 26 - Page de profil et gestion du compte

**Branche :** `feature/user-profile`
**Dépend de :** Étape 25

Contenu :
- Page profil : pseudo, changement de mot de passe, préférences (thème)
- Export de ses données (réutilise l'étape 20)
- Suppression de son compte et de toutes ses données (droit à l'effacement RGPD)
- Page "Confidentialité" : données collectées, durée de conservation, hébergeurs et pays
  d'hébergement

Terminé quand :
- Supprimer un compte efface sa liste, ses tags et son historique, vérifié en SQL, sans
  toucher au catalogue partagé.

---

### Étape 27 - Sessions et sécurité renforcée

**Branche :** `feature/security-hardening`
**Dépend de :** Étape 26

Contenu :
- [x] Limitation de débit sur la connexion, l'inscription et la réinitialisation, blocage
  temporaire après plusieurs échecs (fait en avance, 24/12/2026)
- [x] Écritures venant d'un autre site refusées par le proxy (#121)
- [x] Expiration des sessions (14 jours sans activité, 90 jours au plus), invalidation à la déconnexion et au changement de mot de passe
  (la réinitialisation par lien supprime déjà les sessions du compte depuis l'étape 24)
- [x] Protection CSRF : trois barrières sans jeton, décision dans `docs/SECURITE.md` 2.9
- [x] Politique de mot de passe (longueur minimale, refus des mots de passe trop courants)
- [x] Journalisation des connexions et échecs, sans donnée sensible
- [x] Audit selon la grille d'`auditeur-securite` (`docs/audits/`), mise à jour de `docs/SECURITE.md`

Terminé quand :
- L'audit de sécurité ne relève aucun point bloquant.
- Les tests de limitation de débit et d'expiration de session passent.

---

### Étape 28 - Mise en production multi-utilisateurs (alwaysdata, Vercel)

**Branche :** `deploy/multi-user`
**Dépend de :** Étape 27

Contenu :
- [x] Retrait du Basic Auth global, maintien de `X-Api-Key` entre proxy et backend, et
  catalogue lisible sans compte, sans les liens de lecture (fait en avance, 24/12/2026)
- Référencement : à activer seulement avec un hébergement et un domaine propres
- [x] Migrations de production rejouées par `deploy-backend.yml`, sauvegarde manuelle de la
  base juste avant (export de l'étape 20 et dump SQL)
- [x] Aucun nouveau secret : sessions signées par `APP_KEY`, pas d'envoi d'e-mail
- [x] Test de charge léger (`docs/DEPLOIEMENT.md`). Reste à Mvth1s : nouvelle valeur de `NODE_OPTIONS`
  sur le site alwaysdata
- [x] Mise à jour de `docs/DEPLOIEMENT.md`

Terminé quand :
- Deux comptes réels utilisent l'instance en production sans fuite de données.
- `CHANGELOG.md` version 1.0.0, release `dev` -> `main`.

---

## Après la 1.0.0

Pistes non planifiées, à rediscuter le moment venu :
- Migration vers un VPS ou un homelab avec reverse proxy (Caddy ou Nginx), cohérente avec
  le projet de VPS et Coolify.

### Idées notées le 24/12/2026 (à planifier)

**Fait le 24/12/2026 (0.9.0).** Résumés en français et en anglais, avec le choix sur la fiche. 239
résumés français rédigés à partir des textes anglais. Les titres dans les deux langues passent par
les titres alternatifs, déjà rattachés à une langue. Recherche à l'ajout dans MangaUpdates et
MangaDex. Changement de domaine d'un site de lecture en un seul endroit, sans table : les sites sont
déduits des liens. Colonne `webtoons.link` supprimée.
- Reste à faire : supprimer la colonne `webtoons.description`, gardée pour un retour arrière.

**Fait le 24/12/2026 (0.4.0).** Plusieurs liens de lecture par webtoon (`webtoon_links`), artiste,
pays, dates, genres étendus et classés, dernier chapitre connu en FR et en EN avec relevé chaque
nuit (`webtoons:sync`). Suivi FR et EN : une seule progression, le chapitre 50 est le même dans les
deux langues ; seul le dernier chapitre disponible est séparé.
- Dates de fin : aucune des sources ne les donne, à saisir à la main.

**Sources multiples pour le catalogue.** Souhait de Mvth1s : lire surtout en français
(manga-scantrad), parfois en anglais, et ne dépendre d'aucun site en particulier. Demande
d'origine : importer tous les webtoons français de manga-scantrad.
- manga-scantrad : le 24/12/2026, l'outil de lecture de Claude a été refusé par le site
  (`robots_disallowed`). Pas de lecture automatique ; liens ajoutés à la main.

**Sources de chapitres supplémentaires.** Le relevé de nuit couvre MangaDex et MangaUpdates. Le
français y est incomplet : le 24/12/2026, 92 séries sur les 270 suivies ont un chapitre français sur MangaDex.
- Lecture des pages de manga-scantrad : à étudier seulement si les API ne suffisent pas, après
  lecture de ses conditions et de son `robots.txt`, sans contourner de protection anti-robot.
- WEBTOON officiel : fait le 24/12/2026, par le flux RSS du site, français compris. Il suffit d'un
  lien `https://www.webtoons.com/fr/.../list?title_no=...` sur la fiche. Pas de lecture des pages,
  interdite par leurs conditions. Trois séries écartées, leur flux français s'arrête à l'épisode 6
  ou 7 : Seoul Station Druid, The Greatest Estate Developer, The Last Adventurer.
- Sites de scans français regardés le 24/12/2026 (Blossom Scans, Poseidon Scans, Toonaki, Rimu
  Scans) : leur page d'accueil ne propose ni flux RSS ni API documentée. Non retenus.
- manga-scantrad.com : `robots_disallowed` le 24/12/2026, comme le `.io`. Liens seulement.
- AniList est exclu : ses conditions interdisent l'usage par un site de suivi de lecture.

**Fait le 24/12/2026 (0.10.0 à 0.12.0).** Création de compte ouverte avec accord de l'administrateur,
drapeaux d'origine, site en français et en anglais, modification de la lecture sur la fiche, bouton
« Lire », tri par chapitres à lire, alerte Discord des nouveaux chapitres, webtoons similaires.

**Après la v1.** Versions automatiques avec semantic-release, Husky et commitlint. Souhait de Mvth1s du
25/12/2026, rien à installer avant.
