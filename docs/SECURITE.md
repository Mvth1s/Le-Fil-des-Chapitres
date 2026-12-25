# Sécurité - Le Fil des Chapitres

Socle de sécurité de la version 0.1.0, complété à l'étape 24 (authentification par session,
section 2.6). Chaque mesure "en place" cite le fichier qui la porte.
Ce qui dépend d'un réglage de plateforme (GitHub, alwaysdata, Vercel) et ne peut pas être
vérifié dans le dépôt est marqué **non vérifiable dans le dépôt**.

Sources : le code du dépôt, les rapports `docs/audits/securite-*.md`, les hypothèses H1 à H12
de `docs/release-0.1.0.md`.

---

## 1. Modèle de menace

**Contexte.** Application personnelle, exposée sur Internet, ouverte depuis l'étape 24 à un
cercle restreint de comptes validés par l'administrateur (isolation des données et rôles depuis
l'étape 25, durcissement des sessions à l'étape 27) : frontend
Nuxt sur Vercel, backend AdonisJS et PostgreSQL sur alwaysdata. Les données (catalogue de
webtoons, progression de lecture) ne sont pas sensibles : leur divulgation n'aurait pas de
conséquence grave. En revanche leur **intégrité** compte (des mois de suivi de lecture), ainsi
que la **disponibilité** raisonnable du service et la protection des **comptes** qui le font
tourner.

**Acteurs considérés.**

| Acteur | Comportement attendu | Ce qui l'arrête |
|---|---|---|
| Robots et moteurs d'indexation | Explorent et indexent tout ce qui répond | `robots.txt`, `noindex` |
| Scanners automatiques | Testent chemins connus, failles de frameworks, identifiants par défaut | Session, essais limités, clé `X-Api-Key`, 500 génériques, dépendances auditées |
| Attaquant opportuniste | Réutilise un secret fuité (dépôt, logs), tente une injection ou un abus d'API | Aucun secret versionné, gitleaks, validation serveur, compte `_app` sans DDL |
| Tiers sans compte | Tente de deviner un compte ou un mot de passe, d'utiliser un compte non validé, de réutiliser un lien | Session exigée sur `/api`, inscription validée par l'administrateur ou par invitation à usage unique, message d'échec unique, jetons hachés et expirants (section 2.6) |
| Utilisateur invité curieux ou malveillant | Lit ou modifie la liste, les tags ou les statistiques d'un autre compte en devinant des identifiants ; altère ou vide le catalogue partagé | Toute donnée de lecture filtrée par le compte de la session (`404` pour l'id d'autrui) ; écritures du catalogue autres que la création réservées au rôle `admin` (`403`), section 2.7 |

Hors périmètre : attaquant ciblé disposant de moyens importants, compromission des
plateformes elles-mêmes (Vercel, alwaysdata, GitHub).

**Actifs à protéger.**

| Actif | Risque principal | Mesures |
|---|---|---|
| Base PostgreSQL | Altération ou suppression des données | Trois comptes, `_app` limité au DML, sauvegardes plateforme |
| Secrets (clés, mots de passe) | Fuite puis accès direct à l'API ou à la base | Aucune valeur en dur, variables de plateforme, gitleaks |
| Compte alwaysdata | Prise de contrôle de l'hébergement | Clé SSH dédiée, jeton API sur profil restreint |
| Dépôt GitHub | Injection de code déployé automatiquement | Environnement `production`, actions épinglées, permissions minimales |

---

## 2. Socle en place

### 2.1 Secrets

| Mesure | Détail | Fichier |
|---|---|---|
| Aucune valeur en dur | Les fichiers d'exemple ne contiennent que des marqueurs `<a-generer: ...>` ou des valeurs vides | `.env.example`, `backend/.env.example` |
| `.env` non versionné | `.env` et `.env.*` ignorés, sauf `.env.example` | `.gitignore` |
| Source unique en local | `.env` racine lu par compose ; `${VAR:?message}` fait échouer le démarrage si un secret manque | `docker-compose.yml` |
| CI à valeurs éphémères | Mots de passe PostgreSQL et `APP_KEY` générés par `openssl rand` à chaque run, masqués (`::add-mask::`) | `.github/workflows/ci.yml` (step "Generate ephemeral secrets") |
| Écart assumé en CI | Les GitHub Secrets `CI_APP_KEY` / `CI_DB_PASSWORD` prévus initialement ne sont pas utilisés : rien à stocker ni à faire tourner, CI fonctionnelle avant toute création de secret | `docs/release-0.1.0.md` (notes de décision) |
| Environnement GitHub `production` | Seul le job de déploiement lit les secrets de production ; job ignoré proprement si un secret manque (noms seulement dans le résumé) | `.github/workflows/deploy-backend.yml` (`environment: production`, step "Check deployment secrets") |
| Secrets hors de `npm ci` et des lignes de commande | Secrets exposés uniquement aux steps qui en ont besoin, transmis au serveur par l'entrée standard de `bash -s`, à `curl` par `-K -` | `.github/workflows/deploy-backend.yml` |
| Validation au démarrage, backend | Refus de démarrer si `APP_KEY` (16 car. min.), `DB_PASSWORD` manquent ; `API_KEY` obligatoire en production (32 car. min.) | `backend/start/env.ts` |
| Validation au démarrage, frontend | En build de production, refus si `apiKey` ou `apiUpstream` est vide ; seuls les noms des clés sont cités | `frontend/server/plugins/check-env.ts` |
| Marqueurs refusés | Toute valeur commençant par `<` (marqueur de `.env.example`) est rejetée | `backend/start/env.ts` (fonction `secret`), `frontend/server/plugins/check-env.ts`, `docker/postgres/init/01-roles.sh` |
| Mots de passe hachés | Utilisateur unique créé avec `hash.make` (driver scrypt), mot de passe en clair jamais logué | `backend/database/seeders/bootstrap_seeder.ts`, `backend/config/hash.ts` |

Les valeurs de production vivent dans les variables du site alwaysdata, les variables
d'environnement Vercel et les secrets de l'environnement GitHub `production`
(**non vérifiable dans le dépôt**).

### 2.2 Données personnelles

| Mesure | Détail | Source |
|---|---|---|
| Pseudo uniquement | Seul le pseudo `Mvth1s` apparaît dans le code ; l'utilisateur local s'appelle `mvth1s` | `backend/database/seeders/user_seeder.ts` |
| Historique Git non réécrit | 20 merges faits sur GitHub portent le nom réel du profil et 2 commits une adresse personnelle. **Non réécrit, décision de Mvth1s.** Aucun nom ni adresse n'est recopié ici | `docs/release-0.1.0.md` (points ouverts), `docs/audits/securite-2026-11-10-lot1.md` |
| Prévention | Remplacer le champ "Name" du profil GitHub par le pseudo et utiliser l'adresse noreply GitHub dans `user.email` (**non vérifiable dans le dépôt**) | `docs/release-0.1.0.md`, `docs/audits/securite-2026-11-11-lot5.md` |

### 2.3 Base de données : trois comptes

| Compte | Droits | Utilisé par | Fichier |
|---|---|---|---|
| `_owner` | Propriétaire du schéma, DDL | Migrations, `grants.sql`, bootstrap (déploiement en SSH) | `docker/postgres/init/01-roles.sh`, `.github/workflows/deploy-backend.yml` |
| `_app` | `SELECT, INSERT, UPDATE, DELETE` sur les tables, `USAGE, SELECT` sur les séquences | Backend en fonctionnement, tests CI | `backend/database/sql/grants.sql`, `docker-compose.yml`, `.github/workflows/ci.yml` |
| `_ro` | `SELECT` seul | Consultation (Adminer, psql), sauvegardes futures | `backend/database/sql/grants.sql` |

Points clés :

- `grants.sql` pose aussi des `ALTER DEFAULT PRIVILEGES` pour les tables créées par les
  futures migrations, ne crée aucun rôle et ne contient aucun mot de passe.
- Le même modèle tourne en local et en CI : les deux montent les mêmes
  `docker/postgres/init/01-roles.sh` et `grants.sql`. Les tests CI s'exécutent en `_app`,
  ce qui prouve que le DML suffit (`.github/workflows/ci.yml`, job `backend-test`).
- `REVOKE CREATE ON SCHEMA public FROM PUBLIC` en local (`docker/postgres/init/01-roles.sh`).
- En production, `grants.sql` est rejoué après chaque migration par le workflow de
  déploiement. **Ne jamais revalider les droits de `_app` dans l'interface alwaysdata** :
  cela réinitialise les GRANT (H3) ; si c'est fait, relancer le workflow.
- Les rôles de production sont créés dans l'interface alwaysdata
  (**non vérifiable dans le dépôt**).

### 2.4 Exposition HTTP

![Contrôles successifs d'une requête /api et réponse en cas de refus](schemas/controle-des-requetes.excalidraw.svg)

| Mesure | Détail | Fichier |
|---|---|---|
| Proxy Nitro | Le navigateur ne parle qu'au frontend ; `/api/**` est relayé côté serveur. En-têtes client relayés par liste blanche (`accept`, `content-type`, `accept-language`) : jamais `Authorization` ni `Host`. `Cookie` : seul le cookie de session `lfdc_session` part vers le backend (étape 24, `frontend/server/utils/session-cookie.ts`), les autres cookies de l'origine restent sur le frontend. Chaque `Set-Cookie` du backend est relayé séparément (`getSetCookie`) et sans attribut `Domain` : le cookie reste attaché à l'origine du frontend. `Cache-Control: no-store` par défaut sur les réponses `/api` sans en-tête du backend (données de compte), sauf les couvertures ; un en-tête du backend est gardé (l'export reste en `no-store`) (`frontend/server/utils/api-cache-control.ts`). Segments `.` / `..` refusés (400), redirections non suivies, erreur réseau en 502 générique. Délai de 10 s vers l'amont, lecture de la réponse comprise (504), corps entrant limité à 100 ko (413 sans appeler le backend), sauf l'import (2 Mo, 30 s) et l'envoi de couverture (`POST /api/webtoons/<uuid>/cover` seulement : 4 Mo + 64 ko, 30 s) ; un corps chunked est lu en mémoire avant le contrôle (raccourci documenté dans le fichier, plafond de la plateforme) | `frontend/server/api/[...path].ts` |
| Essais limités (étape 27) | Par adresse du visiteur : 5 échecs de connexion par identifiant, 20 au total, 30 requêtes d'inscription et 30 de réinitialisation ; `429` pendant 15 minutes. Compté avant le hachage, donc une rafale simultanée ne passe pas. IPv6 regroupée par `/64`. L'adresse vient de `X-Client-IP`, posé par le proxy et protégé par `X-Api-Key` ; le proxy ne lit `X-Forwarded-For` que sur Vercel, qui l'écrase lui-même | `backend/app/services/auth_throttle.ts`, `frontend/server/api/[...path].ts` |
| Écritures d'un autre site (#121) | Le proxy répond `403` à tout POST, PUT, PATCH ou DELETE dont `Sec-Fetch-Site` vaut `cross-site` | `frontend/server/utils/cross-site.ts` |
| Catalogue public | Lecture seule des fiches, genres et couvertures. Les liens de lecture ne sont jamais renvoyés sans session, ni par l'API ni dans la page rendue | `backend/app/controllers/webtoons_controller.ts`, `backend/tests/functional/public_catalogue.spec.ts` |
| Lien personnel | `personal_link` n'est renvoyé qu'au propriétaire de l'entrée, administrateur compris dans l'interdiction. Le catalogue n'accepte que des sites officiels (`422` sinon) | `backend/app/services/official_sites.ts`, `backend/tests/functional/user_isolation.spec.ts` |
| Clé `X-Api-Key` | Ajoutée par le proxy, exigée par le backend sur tout `/api` quand `API_KEY` est défini (toujours en production), vérifiée **avant** la session (étape 24) : elle ne remplace pas l'authentification utilisateur et inversement. Comparaison à temps constant, clé jamais loguée | `backend/app/middleware/api_key_middleware.ts`, `backend/start/routes.ts`, `backend/start/kernel.ts` |
| `/health` public | Hors `/api`, sans clé ni session ; répond seulement `ok` / `error`, sans version ni détail. Seules autres routes sans session : `POST /api/auth/login`, `/register`, `/reset-password` et la lecture du catalogue (clé `X-Api-Key` exigée en production). Aucune route `GET /` | `backend/start/routes.ts` |
| En-têtes de sécurité | HSTS, `nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, `Permissions-Policy`, CSP (`frame-ancestors 'none'`, `object-src 'none'`, `connect-src 'self'`, `worker-src 'self'` et `manifest-src 'self'` depuis l'étape 23...), en production via `routeRules` | `frontend/nuxt.config.ts` |
| CORS liste blanche | Origines lues dans `CORS_ORIGINS`, vide en production (aucun accès cross-origin), `credentials: false` | `backend/config/cors.ts` |
| 500 génériques | En production, toute erreur 5xx renvoie `{ "message": "Internal server error" }` ; l'erreur complète reste dans les logs | `backend/app/exceptions/handler.ts` |
| Identifiants invalides | Un `:id` non UUID ne correspond à aucune route (404) au lieu d'atteindre PostgreSQL | `backend/start/routes.ts` |
| Limites de corps | JSON et formulaires limités à 100 ko (2 Mo pour l'import). Multipart désactivé partout sauf `POST /api/webtoons/:id/cover` (4 Mo + 64 ko de marge, sous les 4,5 Mo de Vercel, 10 champs, 16 ko de champs texte ; 413 au-delà pendant la lecture) | `backend/config/bodyparser.ts`, `backend/app/middleware/body_parser_middleware.ts` |
| Envoi de couvertures (étape 21) | Surface d'upload unique. Type contrôlé sur le **contenu** par sharp (JPEG, PNG, WebP, GIF, AVIF ; extension et `Content-Type` ignorés, HEIC refusé ; SVG et tout document balisé refusés dès les premiers octets, BOM et espaces compris), 413 au-delà de 4 Mo, refus au-delà de 16 mégapixels annoncés (anti « bombe » de décompression : en-tête contrôlé, puis `limitInputPixels` au décodage), image tronquée refusée (`failOn: 'error'`). Toujours réencodée en WebP (le fichier envoyé n'est jamais servi ni gardé). Fichiers temporaires écrits dans `COVERS_DIR` (`.upload-<uuid>.tmp`) et tous supprimés après la requête, quelles que soient l'issue et les parties envoyées (AdonisJS ne les purge pas) ; ceux de plus d'une heure sont supprimés au démarrage (`start/cover_tmp_cleanup.ts`), métadonnées EXIF/GPS retirées, nom généré `<uuid>.webp`, écriture atomique. Mémoire : cache libvips désactivé, un thread, une seule conversion à la fois (file d'attente en mémoire). Lecture : route contrainte à `<uuid>.webp` (aucune traversée de chemin), `Content-Type: image/webp`, `nosniff`. `coverUrl` local accepté en `PUT` seulement s'il est déjà celui du webtoon, lu sous verrou de ligne (pas de vol du fichier d'un autre) | `backend/app/services/cover_storage.ts`, `backend/app/controllers/covers_controller.ts`, `backend/start/routes.ts` |
| Cache des couvertures | Le backend envoie `Cache-Control: public, max-age=31536000, immutable` ; le proxy le réécrit en `private` : `public` permettrait au CDN de Vercel (qui suit `Cache-Control` faute de `CDN-Cache-Control`) de garder une image supprimée | `frontend/server/api/[...path].ts` |
| Logs sans secrets | Redaction de `authorization`, `cookie`, `x-api-key`, `password` ; le plugin `check-env` ne cite que des noms de clés | `backend/config/logger.ts`, `frontend/server/plugins/check-env.ts` |
| Non-indexation | `Disallow: /`, meta `robots` et en-tête `X-Robots-Tag: noindex, nofollow` | `frontend/public/robots.txt`, `frontend/nuxt.config.ts` |
| Ports locaux | PostgreSQL (5432), backend (3333), frontend (3000) et Adminer (8080) liés à `127.0.0.1` (Docker contourne le pare-feu de l'hôte) | `docker-compose.yml` |
| Validation serveur | Validators AdonisJS avant tout accès à la base. Champs URL : `coverUrl` n'accepte que `https://` (`HTTPS_URL`, évite le contenu mixte) ou le chemin exact `/api/covers/<uuid>.webp` (`cover_url_rule.ts`, `PUT` et import seulement), `link` accepte `http://` et `https://` (`HTTP_URL`) ; le protocole est obligatoire, ce qui refuse `javascript:`, `data:` et `ftp:` | `backend/app/validators/` (`url_options.ts`, `create_webtoon.ts`, `update_webtoon.ts`) |
| Import de données (étape 20) | Seul le JSON versionné est réimportable (`version` exigé). Corps limité à 2 Mo sur la seule route `/api/user/import` (413 au-delà, au proxy comme au backend), 30 s vers l'amont. Validation stricte avant tout accès à la base : 2 000 entrées au plus, 5 000 lignes d'historique par entrée, compteurs de chapitres bornés à 1 000 000, longueurs de texte bornées, énumérations connues, slugs de genre par expression régulière, dates dans le futur refusées. Deux temps : `preview` n'écrit rien ; `apply` recalcule le plan dans **une seule transaction** sous verrou de ligne et n'écrit rien si une entrée est en erreur (422), 409 sur conflit d'unicité concurrent. Un chemin de couverture locale (`/api/covers/<uuid>.webp`) est accepté mais ignoré (aucun vol du fichier d'un autre webtoon). Le contrôle de taille et du nombre d'entrées côté navigateur n'est qu'un confort, le serveur reste la référence | `backend/app/validators/import_data.ts`, `backend/app/services/data_import.ts`, `backend/app/controllers/user_data_controller.ts`, `backend/app/middleware/body_parser_middleware.ts`, `frontend/server/api/[...path].ts`, `frontend/app/utils/user-data.ts` |
| Export de données (étape 20) | JSON ou CSV (`format` validé par énumération), entrées visibles seulement (pas la corbeille). Réponse en `Content-Disposition: attachment` et `Cache-Control: no-store`, relayés par le proxy (liste blanche d'en-têtes de réponse). **Injection CSV** : toute cellule texte (en-tête compris) qui commence par `=`, `+`, `-`, `@`, tabulation ou retour chariot est préfixée d'une apostrophe avant l'échappement RFC 4180, pour que le tableur ne l'exécute pas comme une formule ; les cellules numériques sont produites par le serveur, jamais à partir de texte libre | `backend/app/services/data_export.ts` (`csvTextCell`, `FORMULA_TRIGGERS`), `backend/app/controllers/user_data_controller.ts`, `frontend/server/api/[...path].ts` (`RETURNED_HEADERS`) |
| Script anti-flash du thème (étape 22) | Script inline placé en tête du `<head>` : lit `localStorage` (`lfdc-theme`), n'accepte que `light`, `dark` ou `system` (toute autre valeur retombe sur le défaut), puis pose `data-theme` et la meta `theme-color`. Contenu constant généré au build, aucune donnée utilisateur interpolée dans le HTML. Autorisé par `'unsafe-inline'` déjà présent dans `script-src`, sans hash (voir section 2.9) | `frontend/app/utils/theme.ts` (`THEME_INIT_SCRIPT`), `frontend/nuxt.config.ts` (`app.head.script`) |
| Application installable (étape 23) | Service worker `/sw.js` de même origine (`worker-src 'self'`), manifeste de même origine (`manifest-src 'self'`). Périmètre du cache : uniquement `/_nuxt/`, `/fonts/`, `/icons/` (cache-first) et la page `/offline.html` précachée. **Jamais** `/api/**` (couvertures `/api/covers/` comprises), **jamais** de page HTML (les navigations vont toujours au réseau, repli sur la page hors ligne seulement en cas d'échec réseau, une 401 de la Basic Auth est rendue telle quelle), **jamais** de requête autre que GET (aucune écriture rejouée ou mise en attente), jamais une autre origine. Seules les réponses 200 de même origine sont gardées (jamais une 401). Pas de `skipWaiting()` ; anciens caches `lfdc-*` supprimés à l'activation, cache d'assets plafonné à 120 entrées. Page hors ligne sans script ni donnée | `frontend/public/sw.js`, `frontend/public/offline.html`, `frontend/public/manifest.webmanifest`, `frontend/nuxt.config.ts`, tests `frontend/tests/pwa/sw.spec.ts` et `frontend/e2e/pwa.spec.ts` |

### 2.5 Dépendances, dépôt et livraison

| Mesure | Détail | Fichier |
|---|---|---|
| `npm audit` bloquant | `--omit=dev --audit-level=high` sur backend et frontend, à chaque PR | `.github/workflows/ci.yml` (job `deps-audit`) |
| gitleaks bloquant | Binaire officiel 8.30.1 vérifié par SHA-256, scan des commits de la PR, `--redact` | `.github/workflows/ci.yml` (job `secrets-scan`) |
| Faux positifs tracés | Chaque exception est commentée : exemples de commande curl issus de la documentation (aucune clé réelle) ; clé `APP_KEY` fixe de l'ancienne CI éphémère (ajoutée au commit `5f458c0`, retirée au commit `9ca5d62`, aucune donnée réelle, réutilisée dans aucun `.env` local). Elle reste dans l'historique public : **ne jamais la réutiliser** (entrée `5f458c0`, `.github/workflows/ci.yml`, règle `generic-api-key`) | `.gitleaksignore` |
| Dependabot (mises à jour de version) | Mensuel, PR ouvertes sur `dev` (`target-branch`) pour passer par la CI avant `main`. npm backend et npm frontend : un groupe mineures + correctifs par dossier, majeures ignorées (`update-types: version-update:semver-major`, faites à la main). GitHub Actions : majeures, mineures et correctifs regroupés dans une seule PR. `cooldown` de 14 jours avant de proposer une version publiée ; 2 PR ouvertes au plus par écosystème | `.github/dependabot.yml` |
| Dependabot (mises à jour de sécurité) | **Actives** depuis le 2026-11-11, ainsi que les alertes de vulnérabilité : réglage GitHub constaté via l'API, **non vérifiable dans le dépôt**. Avec `target-branch` défini, elles ne suivent pas les règles de `.github/dependabot.yml` (groupes, `ignore`, `cooldown`) et ouvrent leurs PR sur `main`. Traitement en hotfix : CI verte, fusion en squash, puis resynchronisation `main` vers `dev`. L'ouverture de la PR ne déclenche aucun déploiement ; seule la fusion sur `main` déclenche `deploy-backend.yml` (push sur `main` touchant `backend/**`) et le déploiement Vercel (branche de production `main`, réglage Vercel non vérifiable dans le dépôt) | Réglage GitHub (Settings > Code security) |
| Actions épinglées par SHA | `actions/checkout`, `actions/setup-node` épinglées par SHA complet, tag en commentaire | `.github/workflows/ci.yml`, `.github/workflows/deploy-backend.yml` |
| Permissions minimales | `permissions: contents: read` sur les deux workflows ; `persist-credentials: false` sur chaque `actions/checkout` (le jeton n'est pas laissé dans `.git/config`) | `.github/workflows/ci.yml`, `.github/workflows/deploy-backend.yml` |
| Échec explicite des scripts | `shell: bash` au niveau du job de déploiement : `-eo pipefail`, une commande en échec dans un tube arrête le step | `.github/workflows/deploy-backend.yml` |
| Rollback préservé | Le nettoyage des anciennes releases ne supprime jamais la cible actuelle de `current` (relue au moment du nettoyage) ni sa cible précédente ; il garde aussi les 3 releases les plus récentes. Les couvertures sont hors des releases (`shared/covers`) | `.github/workflows/deploy-backend.yml` (step "Migrate, grant, bootstrap and switch") |
| Clé SSH de déploiement dédiée | Clé privée en secret `ALWAYSDATA_SSH_KEY`, écrite en fichier 600 sous `RUNNER_TEMP`, supprimée en fin de job (`if: always()`) | `.github/workflows/deploy-backend.yml` |
| Hôte SSH vérifié | `known_hosts` fourni en secret, `StrictHostKeyChecking yes`, `BatchMode yes` (pas d'essais répétés qui bloqueraient l'IP du runner) | `.github/workflows/deploy-backend.yml` |
| Entrées contrôlées | `ALWAYSDATA_APP_DIR`, `ALWAYSDATA_SITE_ID`, `ALWAYSDATA_ACCOUNT`, `ALWAYSDATA_API_TOKEN` validés par expression régulière avant usage | `.github/workflows/deploy-backend.yml` |
| Déploiement non interruptible | `concurrency` sans annulation : une migration n'est jamais coupée | `.github/workflows/deploy-backend.yml` |
| Protection de branche | **À activer** sur `main` et `dev` (PR obligatoire, check CI requis). **Non vérifiable dans le dépôt** | Réglage GitHub |

### 2.6 Authentification des utilisateurs (étape 24)

| Mesure | Détail | Fichier |
|---|---|---|
| Session par cookie, pas de JWT | Paquets officiels `@adonisjs/session` 8.4.0 et `@adonisjs/auth` (guard `web` par session, sans jeton « se souvenir de moi »). Aucun jeton stocké côté navigateur | `backend/config/session.ts`, `backend/config/auth.ts`, `backend/adonisrc.ts` |
| Store en base | Table `sessions` (store `database`) : le cookie ne porte que l'identifiant de session, signé avec `APP_KEY` ; la donnée (id de l'utilisateur) reste côté serveur, signée. Une session se révoque en supprimant sa ligne. Chaque session est rattachée à son compte (`user_id`, `session.tag()` à la connexion, clé étrangère en cascade) pour l'invalidation de l'étape 27. Session anonyme vide : aucune ligne écrite | `backend/config/session.ts`, `backend/database/migrations/1798300000001_create_sessions_table.ts`, `backend/app/controllers/auth_controller.ts` |
| Cookie | `lfdc_session`, `HttpOnly`, `SameSite=Lax`, `Secure` en production (`app.inProduction`), `Path=/`, sans `Domain`, persistant (`Max-Age` 14 jours). Expiration glissante : chaque requête repousse l'expiration de la ligne et renvoie le cookie. `renewMissingSessionId` : un identifiant de session terminée n'est jamais réutilisé | `backend/config/session.ts` |
| Fixation de session | Connexion et inscription régénèrent l'identifiant de session (`auth.use('web').login`) | `@adonisjs/auth` (guard session), `backend/app/controllers/auth_controller.ts` |
| Déconnexion | La session est vidée, ce qui supprime sa ligne : le cookie restant ne désigne plus rien (vérifié en base et par curl à travers le proxy) | `backend/app/controllers/auth_controller.ts`, `backend/tests/functional/auth.spec.ts` |
| Toute route `/api` protégée | Middleware nommé `auth` sur le groupe `/api` (écritures du catalogue, corbeille, liste, tags, données, stats, `logout`, `me`) : `401` `{ "message": "Unauthorized" }` sans session, session expirée ou compte supprimé. Échantillon de chaque groupe testé | `backend/app/middleware/auth_middleware.ts`, `backend/start/routes.ts`, `backend/tests/functional/auth.spec.ts` (groupe « 401 sans session ») |
| Utilisateur courant | `getCurrentUser(ctx)` lit l'utilisateur de la session (plus le premier utilisateur de la table) : liste, tags, historique, import / export et statistiques sont ceux du compte connecté | `backend/app/services/current_user.ts` |
| Mots de passe | Hachés avec le hasher configuré (scrypt, `cost` 16384) ; 12 à 128 caractères (politique avancée : étape 27). Jamais renvoyés (`serializeAs: null`, réponses limitées à `{ id, username, email, role }`), jamais logués (redaction `password`, `*.password`), jamais passés en argument de commande ni écrits dans un seeder | `backend/config/hash.ts`, `backend/app/validators/account_rules.ts`, `backend/app/models/user.ts`, `backend/config/logger.ts` |
| Échec de connexion indistinct | Même réponse `400` `{ "message": "Identifiants invalides" }` pour un compte inconnu ou un mauvais mot de passe ; si le compte n'existe pas, le mot de passe est vérifié contre un hash factice (scrypt) pour un temps de réponse comparable | `backend/app/services/credentials.ts`, `backend/app/controllers/auth_controller.ts` |
| Inscription ouverte, validée | `POST /api/auth/register` sans jeton crée un compte **en attente** (`users.pending_since`) : aucune session, connexion refusée (`403`, seulement après le bon mot de passe) jusqu'à l'accord sur `/demandes` (rôle `admin`). Contre les robots : 10 demandes par adresse et par quart d'heure, champ piège, 20 demandes en attente au plus. Refus ou 30 jours sans réponse : demande effacée. **Compromis assumé** : « pseudo déjà pris » et « e-mail déjà utilisé » sont répondus sans invitation, faute d'e-mail pour le dire autrement ; la limite d'essais freine l'énumération. Alerte Discord : pseudo seul, jamais l'e-mail ni le mot laissé | `backend/app/services/signup_requests.ts`, `backend/app/controllers/signup_requests_controller.ts`, `backend/tests/functional/signup_requests.spec.ts` |
| Inscription sur invitation | `node ace user:invite` (administrateur, SSH en production) : jeton de 32 octets aléatoires, stocké en SHA-256 seulement, 7 jours, usage unique, éventuellement réservé à une adresse. Jeton vérifié **avant** tout hachage scrypt (un faux jeton ne coûte qu'une requête SQL), puis relu et consommé dans la même transaction que la création du compte, sous verrou de ligne (`FOR UPDATE`) : deux inscriptions simultanées ne peuvent pas l'utiliser deux fois (testé). Jeton inconnu, expiré ou utilisé : même `422`. **Pas d'énumération des comptes** : le validator ne vérifie pas l'unicité ; pseudo et e-mail uniques sans casse sont tranchés par les index d'expression, seulement après une invitation valide (un faux jeton n'apprend rien sur les comptes, testé) | `backend/commands/user_invite.ts`, `backend/app/services/auth_tokens.ts`, `backend/app/controllers/auth_controller.ts`, `backend/database/migrations/1798300000002_create_invitations_table.ts`, `backend/database/migrations/1798300000000_add_email_to_users_table.ts` |
| Réinitialisation du mot de passe | `node ace user:reset-password <e-mail ou pseudo>` (administrateur) : jeton haché en SHA-256, 1 heure, usage unique, vérifié avant le hachage. Dans une seule transaction : le lien et les autres liens valides du compte sont consommés, le mot de passe change et **toutes les sessions du compte sont supprimées** (une session ouverte avant reçoit `401` après, testé). Pas de connexion automatique | `backend/commands/user_reset_password.ts`, `backend/app/services/auth_tokens.ts`, `backend/database/migrations/1798300000003_create_password_resets_table.ts` |
| Pas d'envoi d'e-mail | Choix de la 1.0.0 : aucun service d'e-mail, donc aucun secret SMTP ni fournisseur tiers. L'administrateur transmet lui-même les liens d'invitation et de réinitialisation par un canal de son choix | Décision de l'étape 24 (`roadmap.md`) |
| Aucun endpoint de test | Les E2E créent leur compte par `node ace user:invite` puis la vraie page d'inscription ; l'API n'a aucune route réservée aux tests | `frontend/e2e/auth.setup.ts`, `frontend/e2e/helpers.ts` |
| Frontend | Middleware de route global : sans session, seuls le catalogue et ses fiches s'affichent, sinon redirection vers `/connexion?redirect=...` ; la cible est validée (`safeRedirect` : chemin interne uniquement, refus de `//`, `/\`, schéma, caractères de contrôle même encodés, pages d'authentification, et de tout résultat normalisé qui commence par `//` ou contient `\`, comme `/.//hote`, `/a/..//hote` ou `/%2e//hote`) contre les redirections ouvertes. État du compte résolu au rendu serveur (pas de page protégée envoyée sans session). Seule une `401` de `/api/auth/me` vaut « pas de session » ; une autre erreur (502, 504, réseau) affiche une alerte « Le serveur ne répond pas » sans rediriger (l'API exige toujours la session). Une `401` sur un autre appel `/api` ramène à la connexion. Jeton d'invitation ou de réinitialisation retiré de l'URL au montage de la page (gardé en mémoire pour l'envoi). Données mises en cache par `useFetch` oubliées à chaque connexion et déconnexion | `frontend/app/middleware/auth.global.ts`, `frontend/app/utils/auth.ts`, `frontend/app/plugins/auth-unauthorized.client.ts`, `frontend/app/composables/useAuth.ts`, `frontend/app/components/AuthUnavailableNotice.vue`, `frontend/app/pages/inscription.vue`, `frontend/app/pages/reinitialisation.vue` |
| PWA | Le service worker ne met toujours en cache ni `/api/**` ni les pages : aucune donnée d'un compte ne survit à la déconnexion dans le cache. `start_url` et le raccourci redirigent en 302 vers la connexion sans session (testé en E2E) | `frontend/public/sw.js`, `frontend/e2e/auth.spec.ts` |

### 2.7 Isolation des données et rôles (étape 25)

| Mesure | Détail | Fichier |
|---|---|---|
| Données filtrées par compte | Liste, « À lire cette semaine », progression, historique, tags et leurs associations, export, import, statistiques et activité : toutes les requêtes filtrent sur l'utilisateur de `getCurrentUser(ctx)` (SQL brut compris). Les requêtes sans `user_id` ne portent que sur des ids déjà vérifiés comme appartenant au compte. Associer le tag d'un autre compte à une entrée : `422` | `backend/app/controllers/user_list_controller.ts`, `tags_controller.ts`, `stats_controller.ts`, `backend/app/services/data_export.ts`, `data_import.ts` |
| `404` et non `403` | L'id d'une entrée ou d'un tag d'un autre compte répond exactement comme un id inconnu (même `404`, même corps, testé) : rien n'est révélé de son existence. L'admin n'a pas plus accès aux listes des autres | `backend/tests/functional/user_isolation.spec.ts` |
| Rôle | `users.role` : `user` (défaut, toute inscription) ou `admin`, contrainte `CHECK`. Changé uniquement par `node ace user:role` (SSH), jamais par l'API ; le dernier admin ne peut pas être rétrogradé (verrou `FOR UPDATE` sur les admins). Migration : le compte le plus ancien devient admin, seul, si aucun admin n'existe | `backend/commands/user_role.ts`, `backend/app/services/user_roles.ts`, `backend/database/migrations/1798400000000_add_role_to_users_table.ts` |
| Écritures réservées du catalogue | `PUT` et `DELETE /api/webtoons/:id` (titres alternatifs compris), restauration, retrait de couverture, `GET` et `DELETE` de la corbeille : middleware nommé `admin`, posé après `auth`, `403` `{ "message": "Forbidden" }` avant toute lecture de la fiche. Sans dépendance (`@adonisjs/bouncer` non installé) : un point de décision unique | `backend/app/middleware/admin_middleware.ts`, `backend/app/services/catalogue_permissions.ts`, `backend/start/routes.ts` |
| Couverture du créateur | `POST .../cover` : admin, ou créateur de la fiche (`webtoons.created_by`) dans les 15 minutes après la création, pour le formulaire d'ajout (création puis envoi). Contrôlé avant toute lecture du fichier envoyé. `created_by` n'est jamais renvoyé par l'API (pas d'identifiant de compte qui circule) | `backend/app/controllers/covers_controller.ts`, `backend/app/models/webtoon.ts` |
| Import | N'écrit que chez le compte connecté ; crée des fiches avec `created_by`. Un webtoon présent seulement dans la corbeille ne peut être restauré que par un admin : pour un autre compte, erreur dans le rapport, `apply` refusé en entier | `backend/app/services/data_import.ts` |
| Frontend | Boutons Modifier, Supprimer, Corbeille et changement de couverture masqués pour un compte `user` ; middleware de route `admin` sur la corbeille et la modification ; message « Action réservée à l'administrateur » sur un `403`. Confort seulement : la décision reste au backend | `frontend/app/middleware/admin.ts`, `frontend/app/composables/useAuth.ts` |

### 2.8 Compte, sessions et journal (étapes 26 et 27)

| Mesure | Détail | Fichier |
|---|---|---|
| Mot de passe redemandé | Changer de mot de passe et supprimer son compte exigent le mot de passe actuel, avec la même limite d'essais que la connexion : une session laissée ouverte ne suffit pas | `backend/app/controllers/account_controller.ts` |
| Fermeture des sessions | Changer de mot de passe ferme toutes les autres sessions et annule les liens de réinitialisation ; la session courante change d'identifiant. `DELETE /api/user/sessions` ferme les autres appareils à la demande | `backend/app/services/user_session.ts` |
| Durée de vie | 14 jours sans activité, 90 jours au plus depuis la connexion, même utilisée chaque jour. La déconnexion supprime la ligne en base | `backend/config/session.ts`, `backend/app/services/user_session.ts` |
| Mots de passe devinables | 12 caractères minimum ; refus de 2 041 mots de passe longs déjà vus dans des fuites (SecLists), des répétitions, et de ceux construits sur le pseudo, l'e-mail ou le nom du site. Pas de règle sur les majuscules ou les symboles. Le lien de réinitialisation ne compare pas au pseudo | `backend/app/validators/password_strength_rule.ts`, `backend/app/services/password_rules.ts` (copie identique affichée pendant la saisie : `frontend/app/utils/password_rules.ts`, égalité testée) |
| Droit à l'effacement | `DELETE /api/user/account` supprime le compte et, par cascade, liste, historique, tags, sessions et liens ; l'invitation nominative part aussi. Les fiches du catalogue restent, sans auteur. Refusé (`409`) à un administrateur | `backend/tests/functional/account.spec.ts` |
| Journal des connexions | Une ligne JSON par connexion, échec, blocage, déconnexion, changement ou suppression (`authEvent`). Compte désigné par son id, adresse IP tronquée (/24 ou /64). Jamais l'identifiant saisi, l'e-mail ni un jeton | `backend/app/services/auth_log.ts` |
| Pages légales | Publiques, liées en bas de chaque page (obligations et sources : `docs/PAGES_LEGALES.md`). Page Confidentialité : À reprendre à tout changement de donnée gardée, de durée ou d'hébergeur | `frontend/app/pages/confidentialite.vue` |

### 2.9 Écarts connus et assumés

| Écart | Conséquence | Décision ou piste |
|---|---|---|
| Fichiers statiques publics | Tout ce qui est dans `public/` (manifeste, `sw.js`, icônes, `offline.html`, favicons, polices, `robots.txt`) et `/_nuxt/` est servi sans session | Risque accepté : ces fichiers ne contiennent aucune donnée (testé pour `offline.html` par `frontend/e2e/pwa.spec.ts`) |
| CSP avec `'unsafe-inline'` (H12) | Nuxt injecte des scripts inline sans nonce (configuration runtime, payload SSR) ; la CSP limite moins un XSS. Le script anti-flash du thème (étape 22) en profite aussi. **Pas de hash** pour ce script : dès qu'une source `script-src` contient un hash ou un nonce, les navigateurs ignorent `'unsafe-inline'`, ce qui bloquerait les scripts inline de Nuxt | Accepté (`frontend/nuxt.config.ts`, commentaire de la CSP ; `frontend/app/utils/theme.ts`) ; nonce par requête en amélioration future, qui couvrirait à la fois Nuxt et le script de thème |
| Jeton API alwaysdata non restreignable nativement | Un jeton a les droits du profil qui le crée (H7) | Profil alwaysdata dédié avec la seule permission "Sites" (**non vérifiable dans le dépôt**) |
| Restrictions des agents Claude déclaratives | Aucune règle `permissions.deny` (pas de `.claude/settings.json`) n'impose les interdits | Décision de Mvth1s (audit lot 3, M3) |
| Données hébergées en France (H10) | alwaysdata : serveurs en région parisienne, chiffrement au repos ; datacenter de sauvegarde d'un prestataire non nommé | Accepté |
| Isolation partielle des secrets du workflow | `npm ci` tourne sans secret, mais un script `postinstall` d'une dépendance pourrait écrire dans `$GITHUB_ENV` et influencer les steps suivants, qui eux reçoivent des secrets (`.github/workflows/deploy-backend.yml`, step "Build backend") | Accepté ; atténué par `npm audit`, Dependabot et le lockfile |
| Secrets `_owner` dans l'environnement distant | Pendant le déploiement, `DB_PASSWORD` de `_owner` est exporté dans l'environnement des process `node ace` et `psql` sur alwaysdata, lisible par le même utilisateur Unix que le site (`.github/workflows/deploy-backend.yml`, step "Migrate, grant, bootstrap and switch") | Accepté : exposition limitée à la durée du déploiement, jamais écrit sur disque |
| `_app` a le DML sur `adonis_schema*` | `grants.sql` accorde le DML sur toutes les tables du schéma `public`, y compris les tables de suivi des migrations (`backend/database/sql/grants.sql`) | Accepté en 0.1.0 ; révoquer ces tables pour `_app` en amélioration future |
| Failles npm modérées restantes | `deepmerge`, `minimatch`, `glob` (présents dans `backend/package-lock.json` et `frontend/package-lock.json`) : correctifs uniquement en version majeure, sous le seuil `high` du job `deps-audit` donc non bloquants | Accepté ; les mises à jour de version Dependabot ignorent les majeures npm (`.github/dependabot.yml`) : suivi par `npm audit` en CI (`.github/workflows/ci.yml`, job `deps-audit`) et montée majeure faite à la main. Également couvertes par les mises à jour de sécurité Dependabot (section 2.5) quand un correctif existe, ces dernières n'étant pas soumises à la règle `ignore`. Résultat de `npm audit` non rejoué par la documentation. Note du 2026-11-20 : l'avis picomatch GHSA-fc5q-39xc-vjpf (high, sans correctif) a fait échouer `deps-audit` sur des PR Dependabot le 2026-11-17, puis GitHub l'a retiré le 2026-11-18 ; `npm audit --omit=dev --audit-level=high` ne remonte plus que 2 vulnérabilités modérées (`minimatch`, `glob`) sur `main` et `dev` (constat communiqué par l'orchestrateur, **non vérifiable dans le dépôt**) |
| Couvertures hors sauvegarde applicative | Les fichiers de `shared/covers` ne sont pas dans l'export JSON ; leur seule copie est le disque alwaysdata (sauvegardes de la plateforme, quelques jours) | Accepté ; une couverture perdue se renvoie depuis la fiche. Copie périodique du dossier en amélioration future |
| Corps d'envoi lu en mémoire par le proxy | `readRawBody` charge jusqu'à 4 Mo (plus 64 ko) avant de relayer ; sur Vercel, la plateforme coupe de toute façon à 4,5 Mo | Accepté (une seule instance, plafond de 4 Mo) |
| CSRF sans jeton (`@adonisjs/shield` non installé) | Trois barrières déjà en place : le proxy refuse toute écriture `Sec-Fetch-Site: cross-site` (`403`), le cookie est `SameSite=Lax`, et le backend n'accepte que les requêtes portant `X-Api-Key`, connue du seul proxy, avec un corps JSON (multipart réservé aux couvertures) | Décision du 24/12/2026 : un jeton n'ajouterait rien ici. À revoir si le site passe sur un domaine partagé avec d'autres applications (`same-site`) |
| Conditions de l'offre Hobby de Vercel | Son accord de traitement des données (DPA) vise les offres payantes, et ses conditions prévoient un usage possible des contenus pour entraîner des modèles sur l'offre Hobby (lu le 24/12/2026) | À trancher par Mvth1s avant d'ouvrir à d'autres personnes : réglage de refus dans Vercel, ou hébergement européen du frontend |
| Durée du journal chez alwaysdata | Réglable dans leur interface (Avancé > Journaux), non fixée par le dépôt | À régler par Mvth1s ; la page Confidentialité y renvoie |
| Attaque répartie sur beaucoup d'adresses | Les essais sont limités par adresse, pas par compte : un blocage par compte permettrait à n'importe qui d'empêcher le propriétaire de se connecter. Compteurs en mémoire, remis à zéro au redémarrage du backend | Accepté : 12 caractères minimum par mot de passe. Avec plusieurs instances, passer les compteurs en base |
| Catalogue public lisible en masse | Aucune limite sur `GET /api/catalogue` (par pages) : un robot peut copier les fiches ou solliciter le backend (256 Mo) | Accepté : aucune donnée personnelle, pare-feu de Vercel devant. À revoir si le site est référencé |
| Cookie de langue | `lfdc_langue` (`fr` ou `en`), posé seulement au choix d'une langue dans le menu, un an, `SameSite=Lax`, lisible par script. Ne part jamais vers le backend | Accepté : une préférence d'affichage, toute autre valeur est ignorée |
| Cookie de session anonyme | Toute réponse sous `/api` (et `/health`) pose un cookie `lfdc_session` vide, sans ligne en base : comportement du middleware de session d'AdonisJS | Accepté : il ne donne accès à rien |
| Corps multipart lu avant le contrôle de session | Le bodyparser s'exécute avant les middlewares de route : un envoi de couverture sans session est lu (4 Mo au plus, fichiers temporaires supprimés après la réponse) avant la `401`. Même situation qu'avant l'étape 24 avec `X-Api-Key` | Accepté (`X-Api-Key` en production, écritures d'un autre site refusées) |
| Images Docker par tag | `postgres:17` (compose et CI), `adminer:4`, `node:24-alpine` non épinglées par digest ; Dependabot ne couvre pas l'écosystème `docker`. La base alwaysdata est en PostgreSQL 17 (**non vérifiable dans le dépôt**) | Local et CI uniquement pour les images ; digest en amélioration future (audit lot 2, constat 10) |

---

## 3. Rotation des secrets

Générer chaque nouvelle valeur avec `openssl rand -hex 32` (ou `-hex 16` pour `APP_KEY`),
directement dans l'interface cible, sans la coller dans un fichier versionné, un ticket ou
un message. Changer une variable de site alwaysdata redémarre le site ; changer une variable
Vercel n'a d'effet qu'au déploiement suivant.

| Secret | Où le changer | Ordre | Quoi redéployer |
|---|---|---|---|
| `APP_KEY` | Variables du site alwaysdata ; local : `.env` | 1. Générer (16 octets hex). 2. Remplacer dans le site alwaysdata | Redémarrage automatique du site. Aucun code de `backend/app` n'utilise le chiffrement : rien à re-chiffrer. Depuis l'étape 24, `APP_KEY` signe le cookie et les données de session : la changer **déconnecte tout le monde** (effet voulu en cas de fuite) |
| `API_KEY` (backend) et `NUXT_API_KEY` (frontend) | Variable du site alwaysdata et variable Vercel ; local : `API_KEY` dans `.env` (sert aux deux) | Toujours ensemble, même valeur. 1. Saisir la nouvelle valeur dans Vercel. 2. La saisir dans alwaysdata (redémarrage). 3. Redéployer Vercel aussitôt | Site alwaysdata et déploiement Vercel. Entre les étapes 2 et 3, `/api` répond 401 (une seule clé acceptée à la fois) |
| Mot de passe `_app` | Interface alwaysdata (utilisateurs PostgreSQL), puis variable `DB_PASSWORD` du site | 1. Changer le mot de passe dans alwaysdata. 2. Mettre à jour `DB_PASSWORD` du site (redémarrage). 3. Relancer le workflow `deploy-backend.yml` (`workflow_dispatch`) pour rejouer `grants.sql`, la modification dans l'interface pouvant réinitialiser les droits (H3) | Site alwaysdata, puis workflow. Coupure de l'API entre 1 et 2 |
| Mot de passe `_owner` | Interface alwaysdata, puis secret `DB_OWNER_PASSWORD` de l'environnement GitHub `production` | 1. Interface alwaysdata. 2. Secret GitHub. 3. Relancer le workflow pour vérifier | Workflow seulement : le site n'utilise jamais `_owner` |
| Mot de passe `_ro` | Interface alwaysdata (le mot de passe n'est stocké nulle part dans le dépôt ni dans GitHub) | 1. Interface alwaysdata. 2. Relancer le workflow pour rejouer `grants.sql` | Workflow |
| Mots de passe locaux (`_owner`, `_app`, `_ro`, `postgres`) | `.env` racine + `ALTER ROLE ... PASSWORD` en superuser dans le conteneur | 1. `ALTER ROLE`. 2. `.env`. 3. Redémarrer les services. Les mots de passe ne sont lus qu'au premier démarrage du volume (`.env.example`) | `docker compose up` |
| Clé SSH de déploiement | Paire générée en local (`ssh-keygen -t ed25519`, clé dédiée au déploiement), clé publique dans alwaysdata (Remote access > SSH), clé privée dans le secret `ALWAYSDATA_SSH_KEY` | 1. Ajouter la nouvelle clé publique. 2. Remplacer le secret GitHub. 3. Relancer le workflow. 4. Retirer l'ancienne clé publique. 5. Supprimer la copie locale de la clé privée | Workflow |
| `ALWAYSDATA_SSH_KNOWN_HOSTS` | Secret GitHub | Seulement si l'hôte change de clé : relever la ligne (`ssh-keyscan`), **comparer l'empreinte à celle affichée par alwaysdata**, puis remplacer le secret | Workflow |
| Jeton API alwaysdata | Profil alwaysdata dédié (permission "Sites" seule, 2FA requise pour créer un jeton, H7), secret `ALWAYSDATA_API_TOKEN` | 1. Créer le nouveau jeton. 2. Remplacer le secret. 3. Relancer le workflow (step "Restart site"). 4. Révoquer l'ancien jeton | Workflow |
| `APP_OWNER_PASSWORD` | Secret de l'environnement GitHub `production` | Remplacer le secret | Aucun effet sur un compte existant : `bootstrap_seeder.ts` ne crée l'utilisateur que si la table `users` est vide. Pour changer le mot de passe d'un compte (propriétaire compris) : `node ace user:reset-password <e-mail ou pseudo>` en SSH, puis la page du lien (`docs/DEPLOIEMENT.md`) |
| Mot de passe d'un compte utilisateur | Page `/reinitialisation` | 1. `node ace user:reset-password <e-mail ou pseudo> --base-url=<URL du frontend>` en SSH. 2. Ouvrir le lien (1 heure, usage unique) | Aucun. Le changement de mot de passe supprime toutes les sessions du compte |
| Secrets CI | Aucun | Sans objet : valeurs générées à chaque run | Aucun |

Hébergeur piraté : suivre la procédure pas à pas de `docs/INCIDENT.md`.

En cas de fuite avérée : faire tourner le secret concerné **avant** toute autre action, puis
vérifier les logs de la plateforme. Un secret poussé dans Git est considéré comme compromis
même après suppression du commit.

---

## 4. Améliorations futures

| Priorité | Mesure | Effort |
|---|---|---|
| Haute | Sauvegardes externes chiffrées : `pg_dump` régulier avec le compte `_ro`, chiffré, stocké hors alwaysdata (les sauvegardes Free ne couvrent que 3 jours) | Moyen |
| Haute | Surveillance et alertes : sonde externe sur `/health` (avec délai de requête pour détecter les lenteurs et la mise en veille), alerte sur échec du workflow de déploiement | Faible |
| Haute | Activer la protection de branche sur `main` et `dev` (PR et CI obligatoires) | Faible |
| Moyenne | Retirer à `_app` le DML sur `adonis_schema` et `adonis_schema_versions` (`REVOKE` dans `grants.sql`) | Faible |
| Basse | Durcir l'isolation du workflow : `npm ci --ignore-scripts` au build si les dépendances le permettent | Faible |
| Moyenne | Rotation périodique planifiée des secrets (section 3), au moins annuelle et à chaque doute | Faible |
| Moyenne | Audit OWASP ASVS niveau 1 complet | Moyen |
| Basse | CSP sans `'unsafe-inline'` : nonce par requête posé sur les scripts inline de Nuxt et sur le script de thème (`THEME_INIT_SCRIPT`), un hash seul ne suffisant pas tant que Nuxt garde des scripts inline sans nonce | Élevé |
| Moyenne | Résorber les failles npm modérées (`deepmerge`, `minimatch`, `glob`) si les mises à jour de sécurité Dependabot ne les traitent pas, par une montée de version majeure manuelle des dépendances qui les tirent (les mises à jour de version Dependabot ignorent les majeures npm), en surveillant `npm audit` en CI | Moyen |
| Basse | Images Docker épinglées par digest, écosystème `docker` ajouté à Dependabot | Faible |
