# CLAUDE.md - Le Fil des Chapitres

> Contexte permanent du projet. Ce fichier est chargé dans chaque session Claude Code.
> Le garder court et factuel. Les détails vont dans `CAHIER_DES_CHARGES.md` et `roadmap.md`.

---

## 1. Le projet en une phrase

Application web personnelle de suivi de lecture de webtoons : un catalogue global de titres
et une liste de lecture individuelle avec progression, statuts et statistiques.

Double objectif : outil réellement utilisé au quotidien, et support d'apprentissage de la stack.

**Auteur unique :** Mvth1s (développeur junior). Utilisateurs : Mvth1s et, depuis la Phase 3,
un cercle restreint, chaque inscription étant validée par l'administrateur.
Licence MIT. Version courante : voir `CHANGELOG.md`.

---

## 2. Stack

| Couche | Techno | Version |
|---|---|---|
| Frontend | Nuxt (Vue 3) | 4.x |
| Backend | AdonisJS | 7.x |
| ORM | Lucid | 22.x |
| Runtime | Node.js | 24 LTS |
| Base de données | PostgreSQL | 17.x |
| Langage | TypeScript | 5.x |
| Dev local | Docker + Docker Compose | - |

Pas de React, pas de Prisma, pas de NestJS. Ces choix ont été arbitrés et sont fermes.

---

## 3. Structure du dépôt

![Structure du projet](docs/schemas/structure-projet.excalidraw.svg)

`frontend/` (Nuxt 4), `backend/` (AdonisJS 7), `docker/`, `docs/`, `.github/` (CI, livraison, relevé), `logo/` (sources du logo et des icônes), `.claude/agents/`.

---

## 4. Règles d'architecture non négociables

1. **Séparation catalogue / progression.** La table `webtoons` contient les données du titre
   (partagées, indépendantes de tout utilisateur). La progression de lecture vit exclusivement
   dans la table de jonction `user_webtoons`. Ne jamais ajouter de colonne `user_id`,
   `chapters_read`, `status` ou `rating` directement sur `webtoons`. Seule exception admise :
   `created_by` (étape 25), auteur de la fiche pour la traçabilité, jamais renvoyé par l'API
   et jamais utilisé pour filtrer une lecture du catalogue.
2. **Backend avant frontend.** Aucune page Nuxt n'est écrite tant que les endpoints de l'étape
   correspondante ne répondent pas correctement en test manuel (Postman / Insomnia / Thunder Client).
3. **Authentification par session, multi-utilisateurs.** Depuis l'étape 24 :
   session par cookie `HttpOnly` (`@adonisjs/session`, store base de données, table
   `sessions` ; `@adonisjs/auth`, guard `web`), pas de JWT. Toute route `/api/**` exige une
   session (middleware nommé `auth`, `401` JSON), sauf `POST /api/auth/login`, `/register`
   et `/reset-password` (essais limités par adresse, `services/auth_throttle.ts`) et la
   lecture du catalogue (`GET /api/catalogue`, `/catalogue/preview`, `/webtoons/:id`, `/genres`, `/covers/:file`).
   Sans session, les liens de lecture ne sont ni chargés ni renvoyés (`WebtoonsController`) ; `GET /health` reste public. L'utilisateur de la requête se lit
   uniquement par `getCurrentUser(ctx)` (`backend/app/services/current_user.ts`).
   Inscription ouverte mais validée par l'administrateur (`users.pending_since`, page `/demandes`), ou sur invitation (`node ace user:invite`), réinitialisation par lien
   (`node ace user:reset-password`), pas d'envoi d'e-mail.
   **Isolation et rôles (étape 25).** Toute donnée d'utilisateur (liste, historique, tags,
   import / export, statistiques) est filtrée par `getCurrentUser(ctx)` ; l'id d'une donnée
   d'autrui répond 404, jamais 403. `users.role` vaut `user` (défaut) ou `admin`, changé
   uniquement par `node ace user:role`. Tout compte lit le catalogue et crée des fiches
   (`POST /api/webtoons`, import). Modifier une fiche (titres alternatifs compris), la mettre
   en corbeille, la restaurer, retirer sa couverture et toute la corbeille : admin seulement,
   par le middleware nommé `admin` (403 JSON, posé après `auth`). Envoyer une couverture :
   admin, ou créateur de la fiche dans les 15 minutes après sa création
   (`backend/app/services/catalogue_permissions.ts`). Import d'un non-admin : un webtoon en
   corbeille est une erreur du rapport, jamais restauré. Le frontend masque les actions
   réservées (`useAuth().isAdmin`, middleware de route `admin`) par confort seulement.
   **Protection de l'instance publique, en plus de la session :** le navigateur ne parle
   qu'au frontend ; les requêtes `/api/**` passent par un proxy Nitro qui ajoute un en-tête
   `X-Api-Key` exigé par le backend en production, transmet le seul cookie de session et
   relaie les `Set-Cookie` sans `Domain`. Plus de HTTP Basic Auth depuis la 0.3.0 : le site
   est public, sans référencement (`noindex`).
4. **TypeScript partout.** Pas de fichier `.js` dans `frontend/` ni `backend/`.
   **Exception unique :** `frontend/public/sw.js`, le service worker (étape 23). Le
   navigateur le télécharge et l'exécute tel quel à l'URL fixe `/sw.js`, hors du bundle
   Vite ; le produire depuis TypeScript exigerait une étape de build et un tsconfig
   `webworker` dédiés. JavaScript sans dépendance ni import, testé par Vitest
   (`frontend/tests/pwa/sw.spec.ts`). Il ne met jamais en cache `/api/**`, les pages ni
   une requête autre que GET ; changer son `CACHE_VERSION` à chaque modification.
5. **Validation systématique côté serveur** avant tout accès à la base (validators AdonisJS).

---

## 5. Schéma de base de données

Quatorze tables, clés primaires en UUID (PK composite pour les jonctions, identifiant aléatoire
texte pour `sessions`), colonnes en `snake_case`.

| Table | Rôle | Points clés |
|---|---|---|
| `users` | Comptes | `username` et `email` (nullable, NULL pour le compte d'avant l'étape 24) uniques sans casse (index `lower(...)`). Mot de passe haché scrypt (`config/hash.ts`). `role` (`user` ou `admin`, NOT NULL, défaut `user`, CHECK `users_role_check`, étape 25). `pending_since` (nullable) : demande d'inscription en attente ; `signup_note` (200 car., nullable). |
| `webtoons` | Catalogue global | `title` NOT NULL, unique parmi les webtoons actifs (index unique partiel `WHERE deleted_at IS NULL`), `author` NOT NULL, `chapters_total` nullable. `normalized_title` indexé (rempli par le modèle). Rythme de parution : `publication_status` (`ongoing`, `hiatus`, `finished`, `cancelled`, NOT NULL, défaut `ongoing`), `release_day` (0 = lundi à 6 = dimanche, nullable), `release_frequency` (`weekly`, `biweekly`, `monthly`, `irregular`, nullable). Corbeille : `deleted_at` (nullable, indexé), purge définitive après 30 jours. `created_by` (étape 25) : FK `users` nullable, `ON DELETE SET NULL`, indexée, NULL pour les fiches d'avant l'étape 25, jamais sérialisée. Informations (nullables) : `description_fr` et `description_en`, `description_fr_by_site` (résumé rédigé pour le site, remplacé dès que MangaDex en a un), `mangaupdates_id` et `mangadex_id` (sources du relevé), `artist`, `origin_country` (liste fermée), `release_start` et `release_end` (`AAAA`, `AAAA-MM` ou `AAAA-MM-JJ`), `latest_chapter_fr` et `latest_chapter_en` (la progression, elle, reste unique), `synced_at` (interne, `webtoons:sync`). `description` : ancienne colonne, inutilisée depuis la 0.9.0, à supprimer. |
| `webtoon_links` | Liens officiels du catalogue | `url`, `language` (`fr`, `en`, `ko`, `ja`, `zh`, `other`), `position` (0 = principal). FK vers `webtoons` en cascade. UNIQUE (`webtoon_id`, `url`). Jamais renvoyés sans session. |
| `webtoon_titles` | Titres alternatifs | `title`, `language` (`fr`, `en`, `ko`, `ja`, `other`), `normalized_title`. FK vers `webtoons` en cascade. UNIQUE (`webtoon_id`, `normalized_title`). Donnée du catalogue. |
| `genres` | Référentiel | Référentiel inséré par seeder. `kind` : `genre`, `public` ou `theme`. `name` et `slug` UNIQUE. |
| `webtoon_genres` | Jonction many-to-many | PK composite (`webtoon_id`, `genre_id`). |
| `archived_webtoon_links` | Anciens liens non officiels | Jamais lue par l'API. À supprimer plus tard. |
| `user_webtoons` | Liste de lecture | `personal_link` : lien noté par le membre, renvoyé à lui seul. `reading_language` (`fr` ou `en`, défaut `fr`). `dismissed_chapter` : nombre de chapitres refusé par l'admin, jamais renvoyé. UNIQUE (`user_id`, `webtoon_id`). Cascade depuis `webtoons`. |
| `tags` | Tags personnels | `user_id` FK vers `users` en cascade, `name` (40 car. max), `color` (`primary`, `blue`, `rose`, `beige`, `accent` : clés de la charte, jamais d'hex). Index unique (`user_id`, `lower(name)`). 50 tags max par utilisateur. Donnée de l'utilisateur, pas du catalogue. |
| `user_webtoon_tags` | Jonction tags / liste | PK composite (`user_webtoon_id`, `tag_id`), cascade des deux côtés. Rattachée à `user_webtoons`, jamais à `webtoons`. |
| `reading_logs` | Historique de progression | Une ligne par changement de `chapters_read` (`chapters_before`, `chapters_after`, `created_at`). FK vers `user_webtoons` en cascade, jamais vers `webtoons`. |
| `sessions` | Sessions (étape 24) | Store `database` de `@adonisjs/session` : `id`, `data` (signé), `user_id` (FK `users` en cascade, posé par `session.tag()`), `expires_at` (14 jours glissants). |
| `invitations` | Invitations (étape 24) | `token_hash` (SHA-256, UNIQUE, jamais le jeton), `email` facultatif, `expires_at` (7 jours), `used_at` (usage unique). |
| `password_resets` | Liens de réinitialisation (étape 24) | `token_hash` (SHA-256, UNIQUE), `user_id` (FK en cascade), `expires_at` (1 heure), `used_at` (usage unique). |

Statuts autorisés (`user_webtoons.status`) :
`reading`, `completed`, `on_hold`, `dropped`, `plan_to_read`.

Règle métier : si `chapters_read` atteint `chapters_total` **et** que le webtoon est
`finished`, le statut passe automatiquement à `completed`. Pour une série `ongoing`, `hiatus`
ou `cancelled`, être à jour ne change pas le statut. La règle ne joue que quand
`chapters_read` change (pas de complétion rétroactive quand un webtoon passe à `finished`).
Pour une série non terminée, `chapters_total` = chapitres parus connus (purement
informatif) ou NULL. Le relevé de nuit monte `chapters_total` au plus grand de
`latest_chapter_fr` et `latest_chapter_en`, série terminée comprise, sans jamais le baisser. Une valeur saisie peut toujours
dépasser `chapters_total` ; seul le +1 s'arrête au total d'une série `finished` (422). La
progression n'écrit jamais dans le catalogue.

Chapitres à confirmer (`backend/app/services/chapter_reports.ts`) : entrées dont
`chapters_read` dépasse le dernier chapitre connu dans leur `reading_language`. Liste déduite,
jamais enregistrée, sans pseudo. L'admin confirme (la fiche monte) ou refuse (`dismissed_chapter`)
sur `/a-verifier`.

"Nouveau chapitre probable" (`newChapterLikely`, calculé par
`backend/app/services/new_chapter_likely.ts`) : entrée `reading`, série `ongoing`, lecteur à
jour, jour et fréquence connus, et un jour de parution (heure de Paris) passé depuis la
dernière progression (dernier `reading_logs`, sinon `updated_at` de l'entrée).

Anti-doublon : `normalized_title` = titre sans casse, accents, apostrophes ni ponctuation
(`backend/app/services/title_normalizer.ts`, seule implémentation). Un titre principal ou
alternatif ne peut pas avoir la même forme normalisée qu'un titre d'un autre webtoon actif (422).

Corbeille : `DELETE /api/webtoons/:id` remplit `deleted_at` (suppression douce). Toute lecture
de webtoons passe par le scope Lucid `Webtoon.active` (ou `trashed`), toute lecture d'entrées
de liste par `UserWebtoon.visible` ; le SQL brut répète `deleted_at IS NULL`. Purge
(`backend/app/services/trash.ts`) au démarrage et à chaque `GET /api/trash`.

---

## 6. Conventions de code

**Base de données :** `snake_case` pour tables et colonnes. Tables au pluriel.

**Modèles Lucid :** classe au singulier PascalCase (`UserWebtoon`), propriétés en `camelCase`,
mapping automatique via `@column({ columnName: 'chapters_read' })` si besoin.

**Controllers AdonisJS :** un controller par ressource, nom au pluriel
(`WebtoonsController`, `UserListController`, `StatsController`).
Méthodes RESTful : `index`, `show`, `store`, `update`, `destroy`.

**Validators :** un fichier par action de création ou de mise à jour, dans `app/validators/`.

**Composants Vue :** PascalCase, préfixe `App` pour les composants du design system
(`AppButton`, `AppCard`, `AppBadge`, `AppInput`, `AppSelect`, `AppNavbar`).
Un composant par fichier, `<script setup lang="ts">`.

**Réponses API :** JSON uniquement. Codes HTTP corrects (201 à la création, 204 à la
suppression, 422 sur erreur de validation, 404 sur ressource absente).

---

## 7. Endpoints de référence

```
POST   /api/auth/register          (public)
POST   /api/auth/login             (public)
POST   /api/auth/logout
GET    /api/auth/me
PUT    /api/user/password
DELETE /api/user/sessions
DELETE /api/user/account
POST   /api/auth/reset-password    (public)
GET    /api/catalogue-issues
GET    /api/chapter-reports
POST   /api/chapter-reports/approve
POST   /api/chapter-reports/dismiss
GET    /api/signup-requests
POST   /api/signup-requests/:id/approve
DELETE /api/signup-requests/:id

GET    /api/catalogue              (public : page, filtres et tri ; entrées du compte connecté)
GET    /api/catalogue/preview      (public : aperçu de la recherche du header)
GET    /api/webtoons/check-duplicate
GET    /api/webtoons/:id           (public, sans `links`)
GET    /api/webtoons/:id/similar   (public, sans `links`)
POST   /api/webtoons
PUT    /api/webtoons/:id
DELETE /api/webtoons/:id
POST   /api/webtoons/:id/restore
POST   /api/webtoons/:id/cover
DELETE /api/webtoons/:id/cover
GET    /api/catalogue-lookup
GET    /api/catalogue-lookup/:sourceId
GET    /api/reading-sites
PUT    /api/reading-sites
GET    /api/covers/:file           (public)

GET    /api/trash
DELETE /api/trash/:id

GET    /api/genres                 (public)

GET    /api/user/list
GET    /api/user/list/to-read-this-week
POST   /api/user/list
PUT    /api/user/list/:id
PATCH  /api/user/list/:id/progress
DELETE /api/user/list/:id
GET    /api/user/list/:id/history

GET    /api/user/tags
POST   /api/user/tags
PUT    /api/user/tags/:id
DELETE /api/user/tags/:id

GET    /api/user/export
POST   /api/user/import

GET    /api/stats
GET    /api/stats/activity
```

Réservés à l'admin (étape 25, 403 sinon) : `PUT` et `DELETE /api/webtoons/:id`,
`POST /api/webtoons/:id/restore`, `DELETE /api/webtoons/:id/cover`, `GET /api/trash`,
`DELETE /api/trash/:id`, `/api/catalogue-issues`, `/api/chapter-reports`, `/api/signup-requests`. `POST /api/webtoons/:id/cover` : admin ou créateur de la fiche
pendant 15 minutes. `GET /api/auth/me` renvoie `role`.

Toute modification de cette liste doit être répercutée dans `CAHIER_DES_CHARGES.md` section 10.

---

## 8. Charte graphique

Style : minimaliste, doux, éditorial, chaleureux.

**Polices** (auto-hébergées dans `frontend/public/fonts`, servies depuis `/fonts`, plus de Google Fonts) :
- Dancing Script : logo, navbar, grands titres (H1)
- Playfair Display : titres de section, cartes, corps de texte, badges

**Palette :**

| Variable CSS | Hex | Usage |
|---|---|---|
| `--color-primary` | `#8B9B6A` | Vert olive, actions principales |
| `--color-blue` | `#8FAEC5` | Bleu poudré, accents secondaires |
| `--color-rose` | `#C89BA5` | Rose poudré, accents secondaires |
| `--color-beige` | `#D4C4A0` | Beige chaud, accents secondaires |
| `--color-accent` | `#C9A96E` | Fil doré, éléments de mise en valeur |
| `--color-text` | `#3D3B2F` | Texte principal |
| `--color-text-muted` | `#8B8B7A` | Texte secondaire |
| `--color-bg` | `#FAF8F4` | Fond principal |

**Thème sombre** (étape 22, couleurs autorisées pour ce thème seulement) : mêmes noms de
variables, redéfinis sous `:root[data-theme='dark']` dans `frontend/app/assets/css/main.css`.

| Variable CSS | Hex sombre | Usage |
|---|---|---|
| `--color-primary` | `#A7B783` | Olive éclairci |
| `--color-blue` | `#A3BFD3` | Bleu poudré éclairci |
| `--color-rose` | `#D6AAB4` | Rose poudré éclairci |
| `--color-beige` | `#D8C9A6` | Beige éclairci |
| `--color-accent` | `#D6B77A` | Fil doré éclairci |
| `--color-text` | `#F1EAD8` | Texte crème |
| `--color-text-muted` | `#9A927C` | Texte secondaire |
| `--color-bg` | `#1E1B15` | Fond brun chaud |

Nuances, teintes, neutres, encres de genre, couvertures et ombres sombres : tableau complet dans
`CAHIER_DES_CHARGES.md` section 9 ("Thème sombre"). Choix "Clair / Sombre / Système" dans le
menu du compte (ou son propre menu sans compte), Clair par défaut, mémorisé dans `localStorage` (`lfdc-theme`, suivi entre onglets) ; attribut `data-theme`
posé avant le rendu par un script inline du head (`app/utils/theme.ts`). Composants : jamais de
hex, rgba, `white` ni `black` en dur, uniquement des `var(--...)`. Ratios AA des deux thèmes
vérifiés dans `frontend/tests/utils/design-tokens.spec.ts`.

`--color-text-muted` n'est jamais utilisé pour du texte, dans aucun des deux thèmes (icônes et
pastilles décoratives seulement). Texte sur le bouton principal : `--color-on-primary`
(`#25231B` en clair, plus profond que `--color-text`, 5,24:1 sur l'olive).
Textes courants, texte secondaire et étiquettes : 7:1 au moins (`READING` dans le test des tokens).

Pages d'erreur : `app/error.vue`, répliques et sources dans `utils/error-scenes.ts` (jamais de réplique sans source).

Tailles en `rem`, jamais en px, pour suivre le réglage du navigateur. Minimum : 15px (tags, badges, notes), 16px ailleurs (`--fs-small`). Page au contenu étroit : `page--narrow` ou `page--form`, colonne centrée. Boutons et champs : 44px de haut. `e2e/accessibility.spec.ts` lance axe (WCAG A et AA) dans les deux thèmes et contrôle titres, zones, tailles et débordements. Contrastes conformes WCAG AA, dans les deux thèmes.

Ne jamais introduire une couleur ou une police hors de cette liste sans validation explicite.

---

## 9. Git

**Branches :** seules `main` (stable) et `dev` (intégration) sont permanentes, en local comme
sur GitHub. Jamais de commit direct sur `main`. Les branches de travail partent de `dev`,
reviennent par PR vers `dev` et sont supprimées après fusion (suppression automatique activée
sur GitHub).
Préfixes : `feature/`, `fix/`, `style/`, `chore/`, `refactor/`, `deploy/`.

**Release :** PR `dev` -> `main` fusionnée en squash (imposé par l'historique linéaire de
`main`), puis PR de resynchronisation `main` -> `dev` pour que `dev` contienne le commit de
release.

**Dependabot** (`.github/dependabot.yml`) : mises à jour de version mensuelles, ciblant `dev`,
un groupe mineures + correctifs par dossier, majeures npm ignorées (faites à la main),
majeures des actions regroupées, délai de 14 jours après publication, 2 PR ouvertes au plus.
`vue-tsc` est épinglé en exact (3.3.11) et ignoré de 3.3.12 à 3.4 exclu (faux positifs
de typecheck sur `design-system.vue`).
Les mises à jour de sécurité (réglage de dépôt, actif depuis le 2026-11-11, avec les alertes
de vulnérabilité) ne suivent pas ces règles et ouvrent leurs PR sur `main`. Elles se traitent
en hotfix : CI verte, fusion en squash, puis resynchronisation `main` -> `dev`. L'ouverture de
la PR ne déclenche aucun déploiement ; seule la fusion sur `main` le fait.

**Commits :** `type: description courte en minuscules`
Types : `feat`, `fix`, `chore`, `style`, `refactor`, `docs`, `test`, `deploy`.

Une branche par étape de la roadmap. Fusion uniquement quand la condition
"Terminé quand" de l'étape est remplie.

---

## 10. Commandes utiles

```bash
# Environnement complet (après cp .env.example .env et génération des valeurs)
docker compose up

# Backend (depuis backend/)
node ace serve --hmr
node ace migration:run --connection=migration      # compte _owner, seul autorisé au DDL
node ace migration:rollback --connection=migration
node ace db:seed                                   # dev : affiche le mot de passe du compte mvth1s
node ace user:invite [--email=...] [--base-url=...] [--json]     # lien /inscription?token=...
node ace user:reset-password <email|pseudo> [--base-url=...]      # lien /reinitialisation?token=...
node ace user:role <pseudo> <admin|user>                          # refuse de retrograder le dernier admin
node ace webtoons:sync [--dry-run] [--if-due]                              # releve du catalogue (chaque nuit en production)
node ace webtoons:refresh [--dry-run]                             # remplace couvertures, resumes et credits par ceux des sources
node ace make:controller Webtoons
node ace make:validator webtoon
node ace make:model Webtoon -m

# Frontend (depuis frontend/)
npm run dev
npm run build
```

---

## 11. Hébergement

Offres gratuites, usage personnel. Guide pas à pas :
`docs/DEPLOIEMENT.md`.

| Service | Plateforme | Points d'attention |
|---|---|---|
| Backend | Site Node.js alwaysdata (Free) | 256 Mo de RAM, mise en veille après 30 min sans requête, une seule instance |
| Base de données | PostgreSQL alwaysdata (même compte) | Sauvegardes de la plateforme limitées à quelques jours |
| Frontend | Vercel (Hobby), région `cdg1` | Intégration Git native, branche de production `main` |

Contraintes à ne jamais oublier :
- **Déploiement backend** par le workflow `deploy-backend.yml` (SSH + rsync, releases et
  lien `current`, migrations et `grants.sql` exécutés en `_owner`, puis redémarrage ;
  garde la release courante, la précédente et les 3 plus récentes).
- **Droits de `_app`.** Ne jamais revalider les droits de l'utilisateur `_app` dans
  l'interface alwaysdata (cela réinitialise les GRANT) ; si c'est fait, relancer le workflow.
- **Couvertures envoyées** (étape 21). Converties en WebP (600 px de large, budget
  ~100 Ko) sous un nom `<uuid>.webp`, dans `COVERS_DIR` : en production le dossier partagé
  `<APP_DIR>/shared/covers`, hors des releases (variable du site alwaysdata). `cover_url`
  vaut alors `/api/covers/<uuid>.webp` ; une URL `https` externe reste acceptée. Images
  non couvertes par l'export JSON (sauvegarde à part). Seule route multipart :
  `POST /api/webtoons/:id/cover` (4 Mo, sous le plafond de 4,5 Mo de Vercel).
- **Variables d'environnement.** Gérées séparément sur chaque plateforme, jamais versionnées.

---

## 12. Mode de collaboration attendu

Claude Code écrit le code. Mvth1s valide, comprend et décide.

- **Exécuter, puis expliquer.** Annoncer brièvement l'intention, produire le code, puis
  expliciter les décisions non triviales. Le projet est un support d'apprentissage :
  tout fichier produit doit être compréhensible par son auteur.
- **S'arrêter sur les choix structurants.** Ajout de dépendance, choix d'un starter ou
  d'un module, changement de schéma, modification d'un endpoint existant : demander avant.
- **Une étape à la fois.** Ne jamais enchaîner sur l'étape suivante de la roadmap, même si
  la précédente se termine vite.
- **Signaler les antipatterns** plutôt que de les contourner silencieusement.
- **Poser une question** en cas d'ambiguïté au lieu de deviner.
- **Commenter les fichiers structurants** (docker-compose, migrations, logique métier),
  pas le code trivial.
- Interface en deux langues (`frontend/app/utils/i18n.ts`) : tout texte affiché s'écrit en français
  dans `t('...')` et sa traduction va dans `frontend/app/locales/en.ts` (un test échoue s'il en
  manque une). `t()` s'appelle à l'affichage, jamais au chargement d'un module. Le backend répond en
  français, le frontend traduit (`translateMessage`)
- Vocabulaire français pour les explications, anglais pour le code, les noms de variables
  et les messages de commit.

---

## 12 bis. Sécurité

Socle "PME", détaillé dans `docs/SECURITE.md` :
- Aucun secret en dur. Local : `.env` racine non versionné. CI : valeurs aléatoires générées
  à chaque run. Production : variables alwaysdata / Vercel et environnement GitHub
  `production`. En production, le démarrage échoue si un secret obligatoire manque.
- Trois comptes PostgreSQL : `_owner` (migrations, GRANT, bootstrap), `_app` (DML seul,
  utilisé par le backend), `_ro` (lecture seule). Le même modèle tourne en local et en CI.
- Seul le pseudo `Mvth1s` apparaît dans le dépôt.
- Comptes (étape 24) : session cookie `lfdc_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en
  production), aucun secret en plus d'`APP_KEY`. Jetons d'invitation et de réinitialisation
  stockés en SHA-256 seulement. Échec de connexion : un seul message, hash factice si le
  compte n'existe pas. Aucun endpoint de test dans l'API : les E2E créent leur compte par
  `node ace user:invite` (promu admin par `node ace user:role`).
- Rôles (étape 25) : autorisation au backend (middleware `admin`), jamais par l'API pour
  changer un rôle ; données d'autrui en 404, écritures réservées du catalogue en 403.
- CI : seuls les jobs utiles tournent (`.github/scripts/changed-parts.sh`, à compléter si un test lit un fichier de
  l'autre dossier). Noms des jobs figés par la protection de `main`.
- CI bloquante : gitleaks, `npm audit --omit=dev --audit-level=high`, actions épinglées par
  SHA, `permissions:` minimales. Dependabot mensuel vers `dev` (voir section 9).

---

## 13. Interdits

- Committer un fichier `.env` ou une chaîne de connexion en clair.
- Lancer `migration:fresh`, `migration:reset` ou `db:wipe` sur la base de production alwaysdata.
- Écrire un mot de passe en dur (code, seeder, workflow) ou en argument de commande :
  passer par `node ace user:reset-password` et la page du lien.
- Ajouter un endpoint de test dans l'API, ou ouvrir une session à un compte non validé.
- Pousser directement sur `main`.
- Ajouter une dépendance sans l'annoncer et la justifier.
- Refactoriser du code hors du périmètre de la demande.
- Utiliser des tirets cadratins ou des caractères invisibles dans les fichiers générés.
- Modifier `CAHIER_DES_CHARGES.md` ou `roadmap.md` sans demande explicite.

---

## 14. Sous-agents disponibles

Chaque agent a un rôle unique, un périmètre en écriture et des interdits communs
(voir `.claude/agents/`). Aucun agent ne fait d'opération Git ni ne touche aux dépendances.

| Agent | Rôle | Écrit dans |
|---|---|---|
| `backend-adonisjs` | Code applicatif backend | `backend/app`, `start`, `config`, `database`, config du framework |
| `frontend-nuxt` | Code applicatif frontend | `frontend/app`, `server`, `public`, `nuxt.config.ts` |
| `deploiement` | Exécution locale et livraison | compose, `docker/`, Dockerfiles, `.github/`, `.env.example` |
| `testeur-backend` | Tests fonctionnels Japa | `backend/tests` |
| `testeur-frontend` | Tests Vitest | `frontend/tests` |
| `docs-keeper` | Documentation | `*.md` racine (sauf CLAUDE.md), `docs/` (sauf sécurité et audits) |
| `gardien-securite-doc` | Documentation de sécurité | `docs/SECURITE.md` |
| `code-reviewer` | Relecture avant PR | rien (lecture seule) |
| `auditeur-securite` | Audit du socle de sécurité | `docs/audits/securite-*.md` |
| `auditeur-fonctionnel` | Comparaison appli / user stories | rien (rapport dans la réponse) |
| `verificateur-hypotheses` | Vérification sur sources officielles | rien (rapport dans la réponse) |

---

## 15. Documents de référence

- `CAHIER_DES_CHARGES.md` : périmètre, user stories, schéma détaillé, charte graphique complète
- `roadmap.md` : étapes de développement, conventions Git détaillées, critères de fin d'étape
- `README.md` : installation et lancement
- `docs/DEPLOIEMENT.md`, `docs/SECURITE.md`, `docs/INCIDENT.md` : mise en production, socle de sécurité, piratage d'un hébergeur
- `docs/PAGES_LEGALES.md`, `docs/FORMAT_EXPORT.md` : obligations légales, fichiers d'export
- `docs/schemas/` : schémas Excalidraw, tout nouveau schéma y va

En cas de contradiction entre ce fichier et le cahier des charges, le cahier des charges
fait foi. Signaler la contradiction plutôt que de trancher seul.
