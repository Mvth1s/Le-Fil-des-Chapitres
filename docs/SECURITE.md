# Sécurité - Le Fil des Chapitres

Socle de sécurité de la version 0.1.0. Chaque mesure "en place" cite le fichier qui la porte.
Ce qui dépend d'un réglage de plateforme (GitHub, alwaysdata, Vercel) et ne peut pas être
vérifié dans le dépôt est marqué **non vérifiable dans le dépôt**.

Sources : le code du dépôt, les rapports `docs/audits/securite-*.md`, les hypothèses H1 à H12
de `docs/release-0.1.0.md`.

---

## 1. Modèle de menace

**Contexte.** Application personnelle, un seul utilisateur, exposée sur Internet : frontend
Nuxt sur Vercel, backend AdonisJS et PostgreSQL sur alwaysdata. Les données (catalogue de
webtoons, progression de lecture) ne sont pas sensibles : leur divulgation n'aurait pas de
conséquence grave. En revanche leur **intégrité** compte (des mois de suivi de lecture), ainsi
que la **disponibilité** raisonnable du service et la protection des **comptes** qui le font
tourner.

**Acteurs considérés.**

| Acteur | Comportement attendu | Ce qui l'arrête |
|---|---|---|
| Robots et moteurs d'indexation | Explorent et indexent tout ce qui répond | `robots.txt`, `noindex`, Basic Auth |
| Scanners automatiques | Testent chemins connus, failles de frameworks, identifiants par défaut | Basic Auth, clé `X-Api-Key`, 500 génériques, dépendances auditées |
| Attaquant opportuniste | Réutilise un secret fuité (dépôt, logs), tente une injection ou un abus d'API | Aucun secret versionné, gitleaks, validation serveur, compte `_app` sans DDL |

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
| Validation au démarrage, frontend | En build de production, refus si `basicAuthUser`, `basicAuthPassword`, `apiKey` ou `apiUpstream` est vide ; seuls les noms des clés sont cités | `frontend/server/plugins/check-env.ts` |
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

| Mesure | Détail | Fichier |
|---|---|---|
| Proxy Nitro | Le navigateur ne parle qu'au frontend ; `/api/**` est relayé côté serveur. En-têtes client relayés par liste blanche (`accept`, `content-type`, `accept-language`) : jamais `Authorization`, `Cookie` ni `Host`. Segments `.` / `..` refusés (400), redirections non suivies, erreur réseau en 502 générique. Délai de 10 s vers l'amont, lecture de la réponse comprise (504), corps entrant limité à 100 ko (413 sans appeler le backend), sauf l'import (2 Mo, 30 s) et l'envoi de couverture (`POST /api/webtoons/<uuid>/cover` seulement : 4 Mo + 64 ko, 30 s) ; un corps chunked est lu en mémoire avant le contrôle (raccourci documenté dans le fichier, plafond de la plateforme) | `frontend/server/api/[...path].ts` |
| Basic Auth | Devant tout ce que sert Nitro (pages SSR, `/api`). Comparaison à temps constant (`timingSafeEqual` sur SHA-256), les deux comparaisons toujours exécutées | `frontend/server/middleware/basic-auth.ts` |
| Clé `X-Api-Key` | Ajoutée par le proxy, exigée par le backend sur tout `/api` quand `API_KEY` est défini (toujours en production). Comparaison à temps constant, clé jamais loguée | `backend/app/middleware/api_key_middleware.ts`, `backend/start/routes.ts`, `backend/start/kernel.ts` |
| `/health` public | Hors `/api`, sans clé ; répond seulement `ok` / `error`, sans version ni détail. C'est la seule route publique : aucune route `GET /` | `backend/start/routes.ts` |
| En-têtes de sécurité | HSTS, `nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, `Permissions-Policy`, CSP (`frame-ancestors 'none'`, `object-src 'none'`, `connect-src 'self'`, `worker-src 'self'` et `manifest-src 'self'` depuis l'étape 23...), en production via `routeRules` | `frontend/nuxt.config.ts` |
| CORS liste blanche | Origines lues dans `CORS_ORIGINS`, vide en production (aucun accès cross-origin), `credentials: false` | `backend/config/cors.ts` |
| 500 génériques | En production, toute erreur 5xx renvoie `{ "message": "Internal server error" }` ; l'erreur complète reste dans les logs | `backend/app/exceptions/handler.ts` |
| Identifiants invalides | Un `:id` non UUID ne correspond à aucune route (404) au lieu d'atteindre PostgreSQL | `backend/start/routes.ts` |
| Limites de corps | JSON et formulaires limités à 100 ko (2 Mo pour l'import). Multipart désactivé partout sauf `POST /api/webtoons/:id/cover` (4 Mo + 64 ko de marge, sous les 4,5 Mo de Vercel, 10 champs, 16 ko de champs texte ; 413 au-delà pendant la lecture) | `backend/config/bodyparser.ts`, `backend/app/middleware/body_parser_middleware.ts` |
| Envoi de couvertures (étape 21) | Surface d'upload unique. Type contrôlé sur le **contenu** par sharp (JPEG, PNG, WebP, GIF, AVIF ; extension et `Content-Type` ignorés, HEIC refusé ; SVG et tout document balisé refusés dès les premiers octets, BOM et espaces compris), 413 au-delà de 4 Mo, refus au-delà de 16 mégapixels annoncés (anti « bombe » de décompression : en-tête contrôlé, puis `limitInputPixels` au décodage), image tronquée refusée (`failOn: 'error'`). Toujours réencodée en WebP (le fichier envoyé n'est jamais servi ni gardé). Fichiers temporaires écrits dans `COVERS_DIR` (`.upload-<uuid>.tmp`) et tous supprimés après la requête, quelles que soient l'issue et les parties envoyées (AdonisJS ne les purge pas) ; ceux de plus d'une heure sont supprimés au démarrage (`start/cover_tmp_cleanup.ts`), métadonnées EXIF/GPS retirées, nom généré `<uuid>.webp`, écriture atomique. Mémoire : cache libvips désactivé, un thread, une seule conversion à la fois (file d'attente en mémoire). Lecture : route contrainte à `<uuid>.webp` (aucune traversée de chemin), `Content-Type: image/webp`, `nosniff`. `coverUrl` local accepté en `PUT` seulement s'il est déjà celui du webtoon, lu sous verrou de ligne (pas de vol du fichier d'un autre) | `backend/app/services/cover_storage.ts`, `backend/app/controllers/covers_controller.ts`, `backend/start/routes.ts` |
| Cache des couvertures | Le backend envoie `Cache-Control: public, max-age=31536000, immutable` ; le proxy le réécrit en `private` : derrière la Basic Auth, `public` permettrait au CDN de Vercel (qui suit `Cache-Control` faute de `CDN-Cache-Control`) de stocker l'image et de la resservir sans identifiants | `frontend/server/api/[...path].ts` |
| Logs sans secrets | Redaction de `authorization`, `cookie`, `x-api-key`, `password` ; le plugin `check-env` ne cite que des noms de clés | `backend/config/logger.ts`, `frontend/server/plugins/check-env.ts` |
| Non-indexation | `Disallow: /`, meta `robots` et en-tête `X-Robots-Tag: noindex, nofollow` | `frontend/public/robots.txt`, `frontend/nuxt.config.ts` |
| Ports locaux | PostgreSQL (5432), backend (3333), frontend (3000) et Adminer (8080) liés à `127.0.0.1` (Docker contourne le pare-feu de l'hôte) | `docker-compose.yml` |
| Validation serveur | Validators AdonisJS avant tout accès à la base. Champs URL : `coverUrl` n'accepte que `https://` (`HTTPS_URL`, évite le contenu mixte) ou le chemin exact `/api/covers/<uuid>.webp` (`cover_url_rule.ts`, `PUT` et import seulement), `link` accepte `http://` et `https://` (`HTTP_URL`) ; le protocole est obligatoire, ce qui refuse `javascript:`, `data:` et `ftp:` | `backend/app/validators/` (`url_options.ts`, `create_webtoon.ts`, `update_webtoon.ts`) |
| Import de données (étape 20) | Seul le JSON versionné est réimportable (`version` exigé). Corps limité à 2 Mo sur la seule route `/api/user/import` (413 au-delà, au proxy comme au backend), 30 s vers l'amont. Validation stricte avant tout accès à la base : 2 000 entrées au plus, 5 000 lignes d'historique par entrée, compteurs de chapitres bornés à 1 000 000, longueurs de texte bornées, énumérations connues, slugs de genre par expression régulière, dates dans le futur refusées. Deux temps : `preview` n'écrit rien ; `apply` recalcule le plan dans **une seule transaction** sous verrou de ligne et n'écrit rien si une entrée est en erreur (422), 409 sur conflit d'unicité concurrent. Un chemin de couverture locale (`/api/covers/<uuid>.webp`) est accepté mais ignoré (aucun vol du fichier d'un autre webtoon). Le contrôle de taille et du nombre d'entrées côté navigateur n'est qu'un confort, le serveur reste la référence | `backend/app/validators/import_data.ts`, `backend/app/services/data_import.ts`, `backend/app/controllers/user_data_controller.ts`, `backend/app/middleware/body_parser_middleware.ts`, `frontend/server/api/[...path].ts`, `frontend/app/utils/user-data.ts` |
| Export de données (étape 20) | JSON ou CSV (`format` validé par énumération), entrées visibles seulement (pas la corbeille). Réponse en `Content-Disposition: attachment` et `Cache-Control: no-store`, relayés par le proxy (liste blanche d'en-têtes de réponse). **Injection CSV** : toute cellule texte (en-tête compris) qui commence par `=`, `+`, `-`, `@`, tabulation ou retour chariot est préfixée d'une apostrophe avant l'échappement RFC 4180, pour que le tableur ne l'exécute pas comme une formule ; les cellules numériques sont produites par le serveur, jamais à partir de texte libre | `backend/app/services/data_export.ts` (`csvTextCell`, `FORMULA_TRIGGERS`), `backend/app/controllers/user_data_controller.ts`, `frontend/server/api/[...path].ts` (`RETURNED_HEADERS`) |
| Script anti-flash du thème (étape 22) | Script inline placé en tête du `<head>` : lit `localStorage` (`lfdc-theme`), n'accepte que `light`, `dark` ou `system` (toute autre valeur retombe sur le défaut), puis pose `data-theme` et la meta `theme-color`. Contenu constant généré au build, aucune donnée utilisateur interpolée dans le HTML. Autorisé par `'unsafe-inline'` déjà présent dans `script-src`, sans hash (voir section 2.6) | `frontend/app/utils/theme.ts` (`THEME_INIT_SCRIPT`), `frontend/nuxt.config.ts` (`app.head.script`) |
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

### 2.6 Écarts connus et assumés

| Écart | Conséquence | Décision ou piste |
|---|---|---|
| Fichiers statiques servis sans Basic Auth | Tout ce qui est dans `public/` (manifeste, `sw.js`, icônes, `offline.html`, favicons, polices, `robots.txt`) et `/_nuxt/` est servi avant le middleware `basic-auth.ts` : en local par le handler statique de Nitro, placé en tête des handlers quand `serveStatic` est actif (code de `nitropack` dans `frontend/node_modules`), sur Vercel par le CDN sans passer par la fonction Nitro (`frontend/server/middleware/basic-auth.ts` et `frontend/server/plugins/check-env.ts`, commentaires). Vérifié par `frontend/e2e/pwa.spec.ts` (Basic Auth active) : `/liste`, `/liste?statut=reading` (cibles de `start_url` et du raccourci) et `/api/user/list` répondent 401 sans identifiants, `/offline.html` répond 200 sans payload Nuxt. Le comportement du CDN Vercel n'est **pas vérifiable dans le dépôt** | Risque accepté : ces fichiers ne contiennent aucune donnée (manifeste : nom, couleurs, URL de l'app ; page hors ligne sans script ni donnée). Toute donnée reste derrière les pages SSR et `/api`. Option : Deployment Protection de Vercel |
| CSP avec `'unsafe-inline'` (H12) | Nuxt injecte des scripts inline sans nonce (configuration runtime, payload SSR) ; la CSP limite moins un XSS. Le script anti-flash du thème (étape 22) en profite aussi. **Pas de hash** pour ce script : dès qu'une source `script-src` contient un hash ou un nonce, les navigateurs ignorent `'unsafe-inline'`, ce qui bloquerait les scripts inline de Nuxt | Accepté (`frontend/nuxt.config.ts`, commentaire de la CSP ; `frontend/app/utils/theme.ts`) ; nonce par requête en amélioration future, qui couvrirait à la fois Nuxt et le script de thème |
| Jeton API alwaysdata non restreignable nativement | Un jeton a les droits du profil qui le crée (H7) | Profil alwaysdata dédié avec la seule permission "Sites" (**non vérifiable dans le dépôt**) |
| Restrictions des agents Claude déclaratives | Aucune règle `permissions.deny` (pas de `.claude/settings.json`) n'impose les interdits | Décision de Mvth1s (audit lot 3, M3) |
| Données hébergées en France (H10) | alwaysdata : serveurs en région parisienne, chiffrement au repos ; datacenter de sauvegarde d'un prestataire non nommé | Accepté |
| Isolation partielle des secrets du workflow | `npm ci` tourne sans secret, mais un script `postinstall` d'une dépendance pourrait écrire dans `$GITHUB_ENV` et influencer les steps suivants, qui eux reçoivent des secrets (`.github/workflows/deploy-backend.yml`, step "Build backend") | Accepté ; atténué par `npm audit`, Dependabot et le lockfile |
| Secrets `_owner` dans l'environnement distant | Pendant le déploiement, `DB_PASSWORD` de `_owner` est exporté dans l'environnement des process `node ace` et `psql` sur alwaysdata, lisible par le même utilisateur Unix que le site (`.github/workflows/deploy-backend.yml`, step "Migrate, grant, bootstrap and switch") | Accepté : exposition limitée à la durée du déploiement, jamais écrit sur disque |
| `_app` a le DML sur `adonis_schema*` | `grants.sql` accorde le DML sur toutes les tables du schéma `public`, y compris les tables de suivi des migrations (`backend/database/sql/grants.sql`) | Accepté en 0.1.0 ; révoquer ces tables pour `_app` en amélioration future |
| Failles npm modérées restantes | `deepmerge`, `minimatch`, `glob` (présents dans `backend/package-lock.json` et `frontend/package-lock.json`) : correctifs uniquement en version majeure, sous le seuil `high` du job `deps-audit` donc non bloquants | Accepté ; les mises à jour de version Dependabot ignorent les majeures npm (`.github/dependabot.yml`) : suivi par `npm audit` en CI (`.github/workflows/ci.yml`, job `deps-audit`) et montée majeure faite à la main. Également couvertes par les mises à jour de sécurité Dependabot (section 2.5) quand un correctif existe, ces dernières n'étant pas soumises à la règle `ignore`. Résultat de `npm audit` non rejoué par la documentation. Note du 2026-11-20 : l'avis picomatch GHSA-fc5q-39xc-vjpf (high, sans correctif) a fait échouer `deps-audit` sur des PR Dependabot le 2026-11-17, puis GitHub l'a retiré le 2026-11-18 ; `npm audit --omit=dev --audit-level=high` ne remonte plus que 2 vulnérabilités modérées (`minimatch`, `glob`) sur `main` et `dev` (constat communiqué par l'orchestrateur, **non vérifiable dans le dépôt**) |
| Couvertures hors sauvegarde applicative | Les fichiers de `shared/covers` ne sont pas dans l'export JSON ; leur seule copie est le disque alwaysdata (sauvegardes de la plateforme, quelques jours) | Accepté ; une couverture perdue se renvoie depuis la fiche. Copie périodique du dossier en amélioration future |
| Corps d'envoi lu en mémoire par le proxy | `readRawBody` charge jusqu'à 4 Mo (plus 64 ko) avant de relayer ; sur Vercel, la plateforme coupe de toute façon à 4,5 Mo | Accepté (un seul utilisateur, Basic Auth) |
| Images Docker par tag | `postgres:17` (compose et CI), `adminer:4`, `node:24-alpine` non épinglées par digest ; Dependabot ne couvre pas l'écosystème `docker`. La base alwaysdata est en PostgreSQL 17 (**non vérifiable dans le dépôt**) | Local et CI uniquement pour les images ; digest en amélioration future (audit lot 2, constat 10) |

---

## 3. Rotation des secrets

Générer chaque nouvelle valeur avec `openssl rand -hex 32` (ou `-hex 16` pour `APP_KEY`),
directement dans l'interface cible, sans la coller dans un fichier versionné, un ticket ou
un message. Changer une variable de site alwaysdata redémarre le site ; changer une variable
Vercel n'a d'effet qu'au déploiement suivant.

| Secret | Où le changer | Ordre | Quoi redéployer |
|---|---|---|---|
| `APP_KEY` | Variables du site alwaysdata ; local : `.env` | 1. Générer (16 octets hex). 2. Remplacer dans le site alwaysdata | Redémarrage automatique du site. Aucun code de `backend/app` n'utilise le chiffrement : rien à re-chiffrer |
| `API_KEY` (backend) et `NUXT_API_KEY` (frontend) | Variable du site alwaysdata et variable Vercel ; local : `API_KEY` dans `.env` (sert aux deux) | Toujours ensemble, même valeur. 1. Saisir la nouvelle valeur dans Vercel. 2. La saisir dans alwaysdata (redémarrage). 3. Redéployer Vercel aussitôt | Site alwaysdata et déploiement Vercel. Entre les étapes 2 et 3, `/api` répond 401 (une seule clé acceptée à la fois) |
| Basic Auth (`NUXT_BASIC_AUTH_USER`, `NUXT_BASIC_AUTH_PASSWORD`) | Variables Vercel ; local : `.env` | 1. Changer les deux variables. 2. Redéployer | Déploiement Vercel. Le navigateur redemande les identifiants |
| Mot de passe `_app` | Interface alwaysdata (utilisateurs PostgreSQL), puis variable `DB_PASSWORD` du site | 1. Changer le mot de passe dans alwaysdata. 2. Mettre à jour `DB_PASSWORD` du site (redémarrage). 3. Relancer le workflow `deploy-backend.yml` (`workflow_dispatch`) pour rejouer `grants.sql`, la modification dans l'interface pouvant réinitialiser les droits (H3) | Site alwaysdata, puis workflow. Coupure de l'API entre 1 et 2 |
| Mot de passe `_owner` | Interface alwaysdata, puis secret `DB_OWNER_PASSWORD` de l'environnement GitHub `production` | 1. Interface alwaysdata. 2. Secret GitHub. 3. Relancer le workflow pour vérifier | Workflow seulement : le site n'utilise jamais `_owner` |
| Mot de passe `_ro` | Interface alwaysdata (le mot de passe n'est stocké nulle part dans le dépôt ni dans GitHub) | 1. Interface alwaysdata. 2. Relancer le workflow pour rejouer `grants.sql` | Workflow |
| Mots de passe locaux (`_owner`, `_app`, `_ro`, `postgres`) | `.env` racine + `ALTER ROLE ... PASSWORD` en superuser dans le conteneur | 1. `ALTER ROLE`. 2. `.env`. 3. Redémarrer les services. Les mots de passe ne sont lus qu'au premier démarrage du volume (`.env.example`) | `docker compose up` |
| Clé SSH de déploiement | Paire générée en local (`ssh-keygen -t ed25519`, clé dédiée au déploiement), clé publique dans alwaysdata (Remote access > SSH), clé privée dans le secret `ALWAYSDATA_SSH_KEY` | 1. Ajouter la nouvelle clé publique. 2. Remplacer le secret GitHub. 3. Relancer le workflow. 4. Retirer l'ancienne clé publique. 5. Supprimer la copie locale de la clé privée | Workflow |
| `ALWAYSDATA_SSH_KNOWN_HOSTS` | Secret GitHub | Seulement si l'hôte change de clé : relever la ligne (`ssh-keyscan`), **comparer l'empreinte à celle affichée par alwaysdata**, puis remplacer le secret | Workflow |
| Jeton API alwaysdata | Profil alwaysdata dédié (permission "Sites" seule, 2FA requise pour créer un jeton, H7), secret `ALWAYSDATA_API_TOKEN` | 1. Créer le nouveau jeton. 2. Remplacer le secret. 3. Relancer le workflow (step "Restart site"). 4. Révoquer l'ancien jeton | Workflow |
| `APP_OWNER_PASSWORD` | Secret de l'environnement GitHub `production` | Remplacer le secret | Aucun effet immédiat : `bootstrap_seeder.ts` ne crée l'utilisateur que si la table `users` est vide et ne modifie jamais un utilisateur existant. Aucune connexion n'existe en phase 1. Changer le hash stocké n'a pas de commande dédiée dans le dépôt |
| Secrets CI | Aucun | Sans objet : valeurs générées à chaque run | Aucun |

En cas de fuite avérée : faire tourner le secret concerné **avant** toute autre action, puis
vérifier les logs de la plateforme. Un secret poussé dans Git est considéré comme compromis
même après suppression du commit.

---

## 4. Améliorations futures

| Priorité | Mesure | Effort |
|---|---|---|
| Haute | Rate limiting sur le backend et protection anti brute force de la Basic Auth (aujourd'hui aucune limite de tentatives dans `frontend/server/middleware/basic-auth.ts`) | Moyen |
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
| Basse | Authentification réelle (Phase 3), qui remplacera la Basic Auth comme protection d'accès | Élevé |
