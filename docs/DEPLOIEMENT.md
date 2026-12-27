# Déploiement : alwaysdata (backend et base) et Vercel (frontend)

Guide pas à pas, du compte vide à l'application en ligne. Offres gratuites, usage
personnel non lucratif. Limites de l'offre et sources : annexe
« Limites d'alwaysdata ». Socle de sécurité : `docs/SECURITE.md`.

Dans tout le guide, `<compte>` est le nom de votre compte alwaysdata.

## Vue d'ensemble

![Architecture de production](schemas/architecture.excalidraw.svg)

| Élément | Plateforme | Comment il est livré |
|---|---|---|
| Backend AdonisJS | Site Node.js alwaysdata (Free) | Workflow `.github/workflows/deploy-backend.yml` (build, rsync, migrations, bascule, redémarrage) |
| Base PostgreSQL 17 | alwaysdata, même compte | Migrations et GRANT rejoués par le workflow |
| Frontend Nuxt | Vercel (Hobby), région `cdg1` | Intégration Git native de Vercel, branche `main` |

Le navigateur ne parle qu'au frontend. Les requêtes `/api/**` passent par un proxy
Nitro qui ajoute l'en-tête `X-Api-Key` exigé par le backend. Le catalogue
se lit sans compte, le reste demande une connexion. `GET /health` reste public.

Ordre à suivre : sections 1 à 8 (backend), puis 9 (frontend), puis 10 (vérification).

---

## 1. Compte alwaysdata

1. Ouvrir <https://www.alwaysdata.com> puis **Sign up**.
2. Choisir l'offre **Free** (quota de 1 Go, base de données et `node_modules` compris).
3. Champ **Account name** : choisir un nom court en minuscules, par exemple `lfdc`.
   Ce nom donne l'adresse du backend `https://<compte>.alwaysdata.net`. L'offre Free
   n'autorise que cette adresse (pas de domaine personnalisé).
4. Activer la double authentification (2FA) : elle est requise pour créer un jeton
   API (section 5). Écran : **Account > Profile**, ou l'écran de sécurité du compte.

Rappel : le backend est un "site", pas un "service" (l'offre Free ne permet pas de
services). Une seule instance tourne, mise en veille après 30 minutes sans requête.

## 2. Base de données et trois utilisateurs

### 2.1 Créer la base

1. Menu **Databases > PostgreSQL**, bouton **Add a database**.
2. **Name** : le nom complet sera `<compte>_lfdc` (alwaysdata préfixe avec le compte).
   Noter ce nom : c'est `DB_NAME` / `DB_DATABASE`.
3. **Type** : PostgreSQL, version **17** (comme le local et la CI).
4. Valider.

### 2.2 Créer les trois utilisateurs

Menu **Databases > PostgreSQL > Users**, bouton **Add a PostgreSQL user**, trois fois.
Pour chaque mot de passe, générer une valeur aléatoire sur votre poste :

```bash
openssl rand -hex 32
```

| Utilisateur (nom complet) | Droits à donner dans l'interface | Rôle |
|---|---|---|
| `<compte>_owner` | Tous les privilèges sur la base `<compte>_lfdc` | Migrations, GRANT, bootstrap. Utilisé uniquement par le workflow. |
| `<compte>_app` | Lecture seule (l'interface ne propose rien de plus fin) | Compte du backend. Les droits d'écriture (DML) sont posés par `grants.sql` à chaque déploiement. |
| `<compte>_ro` | Lecture seule | Consultation et sauvegardes `pg_dump`. |

Les noms d'utilisateurs exacts vous sont affichés par alwaysdata : les recopier tels
quels dans les secrets (section 6).

Hôte de la base : `postgresql-<compte>.alwaysdata.net`, port `5432`.

> **Avertissement : ne jamais revalider les droits de `<compte>_app` dans l'interface
> alwaysdata.** Cette action réinitialise les GRANT posés par `grants.sql`, et le
> backend perd ses droits d'écriture (erreurs 500). Si c'est arrivé, relancer le
> workflow : `gh workflow run deploy-backend.yml` (le script est idempotent).

Conserver les trois mots de passe dans un gestionnaire de mots de passe. Ils ne
doivent jamais apparaître dans le dépôt.

## 3. SSH : clé de déploiement

### 3.1 Générer une clé dédiée

Sur votre poste (une clé uniquement pour ce déploiement, sans passphrase car elle sera
utilisée par la CI) :

```bash
ssh-keygen -t ed25519 -C deploy-lfdc -N "" -f ./deploy-lfdc
```

Deux fichiers : `deploy-lfdc` (privée, deviendra le secret `ALWAYSDATA_SSH_KEY`) et
`deploy-lfdc.pub` (publique).

### 3.2 Déclarer la clé et l'utilisateur SSH

1. Menu **Remote access > SSH/SFTP**.
2. Créer ou ouvrir l'utilisateur SSH du compte. Son nom est `ALWAYSDATA_SSH_USER`.
3. Champ **Authorized keys** (clés publiques autorisées) : coller le contenu de
   `deploy-lfdc.pub`. Enregistrer.
4. Vérifier que la connexion par clé est autorisée pour cet utilisateur.

Hôte SSH : `ssh-<compte>.alwaysdata.net`, port 22. Pas d'accès root.

### 3.3 Empreinte de l'hôte (known_hosts)

Le workflow refuse tout hôte inconnu (`StrictHostKeyChecking=yes`). Il faut lui fournir
la ligne `known_hosts` et la **comparer aux empreintes affichées par alwaysdata**.

```bash
ssh-keyscan ssh-<compte>.alwaysdata.net > known_hosts.txt
ssh-keygen -lf known_hosts.txt
```

Comparer chaque empreinte (`SHA256:...`) avec celles de l'interface alwaysdata
(page d'aide SSH et écran **Remote access > SSH/SFTP**). Si elles diffèrent, ne pas
continuer. Le contenu de `known_hosts.txt` devient `ALWAYSDATA_SSH_KNOWN_HOSTS`.

### 3.4 Tester la connexion

```bash
ssh -i ./deploy-lfdc <utilisateur-ssh>@ssh-<compte>.alwaysdata.net 'node --version'
```

Ne pas répéter les essais en cas d'échec : alwaysdata bloque l'IP après une dizaine
d'échecs.

Une fois la clé privée copiée dans le secret GitHub (section 6), supprimer les fichiers
locaux `deploy-lfdc`, `deploy-lfdc.pub` et `known_hosts.txt`.

## 4. Site Node.js

### 4.1 Créer le site

1. Menu **Web > Sites**, bouton **Add a site**.
2. **Name** : `lfdc-backend`.
3. **Addresses** : `<compte>.alwaysdata.net`.
4. **Type** : Node.js.
5. **Command** : `node <APP_DIR>/current/bin/server.js`, avec `<APP_DIR>` le chemin
   absolu choisi pour `ALWAYSDATA_APP_DIR`, par exemple
   `node /home/<compte>/lfdc/current/bin/server.js`.
   Utiliser `node` (ou `/usr/bin/node`), jamais `nodejs`.
6. **Working directory** : laisser vide ou mettre `<APP_DIR>/current`. Les chemins
   restent absolus de toute façon.
7. Ne pas enregistrer tout de suite si `current` n'existe pas encore : le site
   démarrera au premier déploiement (section 8).

`<APP_DIR>` doit être un chemin absolu simple (lettres, chiffres, `.`, `_`, `-`),
par exemple `/home/<compte>/lfdc`. Le workflow le refuse sinon.

### 4.2 Version de Node

Menu **Environment > Node.js** : choisir **Node 24**. Le workflow vérifie la version
avant de toucher à la base et échoue si ce n'est pas `v24.*`.

### 4.3 Variables d'environnement du site

Menu **Environment** (variables du site) ou champ **Environment** du site. Format
`NOM=valeur`, une par ligne.

Générer les deux secrets sur votre poste :

```bash
openssl rand -hex 16   # APP_KEY (32 caractères)
openssl rand -hex 32   # API_KEY (64 caractères)
```

| Variable | Valeur | Remarque |
|---|---|---|
| `NODE_ENV` | `production` | Active les contrôles de démarrage (secrets obligatoires) |
| `TZ` | `UTC` | |
| `LOG_LEVEL` | `info` | |
| `APP_KEY` | sortie de `openssl rand -hex 16` | Chiffrement AdonisJS ; signe aussi le cookie et les données de session (étape 24) : la changer déconnecte tous les comptes |
| `API_KEY` | sortie de `openssl rand -hex 32` | Même valeur que `NUXT_API_KEY` sur Vercel |
| `DB_HOST` | `postgresql-<compte>.alwaysdata.net` | |
| `DB_PORT` | `5432` | |
| `DB_DATABASE` | `<compte>_lfdc` | |
| `DB_USER` | `<compte>_app` | Jamais `_owner` |
| `DB_PASSWORD` | mot de passe de `_app` | |
| `NODE_OPTIONS` | `--max-old-space-size=96 --max-semi-space-size=4` | Plafonds mémoire de Node, choisis au test de charge du 24/12/2026 (section « Test de charge ») |
| `COVERS_DIR` | `<APP_DIR>/shared/covers` (chemin absolu, ex. `/home/<compte>/lfdc/shared/covers`) | Couvertures envoyées (étape 21). Obligatoire et absolu en production : sans elle, le backend refuse de démarrer. Même `<APP_DIR>` que la variable GitHub `ALWAYSDATA_APP_DIR` |

`HOST` et `PORT` sont fournis par alwaysdata : ne pas les définir.

Authentification (étape 24) : **aucune variable de plus**. Les sessions sont stockées dans
la table `sessions` (créée par les migrations du workflow) et leur cookie est signé avec
`APP_KEY`. Pas de service d'e-mail, donc pas de variable SMTP.

> **Mémoire.** La limite de 256 Mo est par compte, pas par site. Pendant un déploiement, les migrations tournent à côté du site (le workflow les limite). Si le site est tué pendant un déploiement, relancer le workflow (`gh workflow run deploy-backend.yml --ref main`) ou arrêter le site avant de déployer.

**Ne jamais mettre sur le site** : `DB_MIGRATION_USER`, `DB_MIGRATION_PASSWORD`,
`APP_OWNER_USERNAME`, `APP_OWNER_PASSWORD`, ni le mot de passe de `_owner`. Le site
tourne avec `_app` seulement. Si une variable obligatoire manque, le backend refuse
de démarrer en production.

Toute modification du site ou de l'environnement redémarre le site.

### 4.4 Couvertures envoyées (étape 21)

Les couvertures envoyées depuis l'application sont converties en WebP (600 px de large,
environ 100 Ko) et stockées dans `<APP_DIR>/shared/covers`, **hors** du dossier
`releases/` : un déploiement ne les efface pas. Le workflow crée ce dossier s'il manque
(étape 0 du script distant) et vérifie qu'il est inscriptible ; il ne le vide jamais.
Choix retenu : la variable `COVERS_DIR` du site pointe directement sur ce dossier
(pas de lien symbolique dans chaque release). Le workflow passe la même valeur aux
commandes `node ace` du déploiement.

**À faire avant la première mise en production de l'étape 21** : ajouter `COVERS_DIR`
dans les variables du site (section 4.3). Sans elle, le site ne redémarre pas après le
déploiement et le health check du workflow échoue (rollback décrit en 11.2).

Points à vérifier sur alwaysdata après le premier envoi :

- sharp utilise un binaire précompilé Linux x64 qui exige glibc 2.28 ou plus
  (`ldd --version` en SSH ; Debian 11 et 12 conviennent). Le build se fait sur le runner
  GitHub, rien n'est compilé sur le serveur ;
- une couverture envoyée s'affiche toujours après un nouveau déploiement ;
- l'espace disque utilisé (interface alwaysdata, **Disques**) : environ 100 Ko par
  couverture, quota de 1 Go partagé avec la base et les releases.

Taille maximale : 4 Mo (frontend, proxy et backend), choisie pour rester sous le
plafond de 4,5 Mo que Vercel impose au corps d'une requête avant le proxy. Les couvertures ne sont pas dans l'export JSON
(`docs/FORMAT_EXPORT.md`) : pour les sauvegarder, copier le dossier
(`scp -r <utilisateur-ssh>@ssh-<compte>.alwaysdata.net:<APP_DIR>/shared/covers .`).

## 5. Jeton API et identifiant du site

Le workflow redémarre le site par l'API alwaysdata.

### 5.1 Jeton API

1. Menu **Account > Profiles** (ou **Profile**) : créer un **profil dédié**, par
   exemple `deploy-lfdc`, avec la **seule permission "Sites"**. La 2FA doit être active.
2. Menu **API tokens** : créer un jeton rattaché à ce profil. Application name :
   `lfdc-deploy`.
3. Copier le jeton (affiché une fois). C'est `ALWAYSDATA_API_TOKEN`. Il doit ne
   contenir que lettres, chiffres, `_` et `-`.

### 5.2 Identifiant numérique du site

Dans **Web > Sites**, ouvrir le site : l'identifiant figure dans l'URL de la page
(`.../site/<id>/`). C'est `ALWAYSDATA_SITE_ID` (chiffres uniquement).

Contrôle possible, avec le jeton (la limite de l'API est de 10 requêtes par minute
sans authentification) :

```bash
read -rs TOKEN; ACCOUNT=<compte>
printf 'user = "%s account=%s:"\n' "$TOKEN" "$ACCOUNT" \
  | curl -s --basic -K - https://api.alwaysdata.com/v1/site/ | head -c 300
```

Le jeton est lu en saisie masquée et passé à `curl` par l'entrée standard : il
n'apparaît ni dans l'historique du shell ni dans `ps`.

## 6. Environnement GitHub `production` et secrets

### 6.1 Créer l'environnement

1. Dépôt GitHub > **Settings > Environments > New environment** : nom `production`.
2. **Deployment branches and tags** : **Selected branches and tags**, ajouter la
   règle `main`. Seule `main` peut alors utiliser les secrets.
3. Facultatif : activer **Required reviewers** (vous-même) pour valider chaque
   déploiement à la main.

### 6.2 Secrets

Depuis la racine du dépôt, avec `gh` connecté (`gh auth status`). Chaque commande
demande la valeur en saisie (rien dans l'historique du shell). Pour la clé et le
known_hosts, rediriger le fichier.

```bash
gh secret set --env production ALWAYSDATA_SSH_HOST            # ssh-<compte>.alwaysdata.net
gh secret set --env production ALWAYSDATA_SSH_USER            # utilisateur SSH (3.2)
gh secret set --env production ALWAYSDATA_SSH_KEY < ./deploy-lfdc
gh secret set --env production ALWAYSDATA_SSH_KNOWN_HOSTS < ./known_hosts.txt
gh secret set --env production ALWAYSDATA_API_TOKEN           # jeton (5.1)
gh secret set --env production ALWAYSDATA_ACCOUNT             # <compte>
gh secret set --env production ALWAYSDATA_SITE_ID             # identifiant numérique (5.2)
gh secret set --env production DB_HOST                        # postgresql-<compte>.alwaysdata.net
gh secret set --env production DB_NAME                        # <compte>_lfdc
gh secret set --env production DB_OWNER_USER                  # <compte>_owner
gh secret set --env production DB_OWNER_PASSWORD              # mot de passe de _owner
gh secret set --env production DB_APP_USER                    # <compte>_app (nom seul)
gh secret set --env production DB_RO_USER                     # <compte>_ro (nom seul)
gh secret set --env production APP_OWNER_USERNAME             # pseudo du premier compte (admin)
gh secret set --env production APP_OWNER_PASSWORD             # son mot de passe
gh secret set --env production BACKEND_HEALTH_URL             # https://<compte>.alwaysdata.net/health
```

Mot de passe du premier compte :

```bash
openssl rand -base64 24
```

Variable (pas un secret) :

```bash
gh variable set --env production ALWAYSDATA_APP_DIR --body "/home/<compte>/lfdc"
```

Vérifier : `gh secret list --env production` doit montrer les 16 secrets, et
`gh variable list --env production` la variable. Le workflow nomme exactement ces
17 éléments ; s'il en manque un, il se termine en succès sans rien déployer et
liste les manquants dans le résumé du run.

Supprimer ensuite les fichiers locaux sensibles :

```bash
shred -u ./deploy-lfdc ./deploy-lfdc.pub ./known_hosts.txt
```

### 6.3 La CI n'a besoin d'aucun secret

Le workflow `ci.yml` (pull requests vers `dev` et `main`) génère à chaque run des
valeurs aléatoires jetables pour Postgres et l'application. Ne rien configurer pour
lui. Seul `deploy-backend.yml` utilise l'environnement `production`.

Chaque PR ne lance que les jobs utiles, choisis d'après les fichiers modifiés
(`.github/scripts/changed-parts.sh`) :

| Changement | Jobs lancés |
|---|---|
| Documentation, images, autres workflows | Recherche de secrets seule |
| Tests d'un seul côté (`backend/tests`, `frontend/tests`) | Ce côté, sans test de bout en bout |
| Code du backend ou du frontend | Ce côté, audit des dépendances, puis bout en bout |
| `ci.yml`, ou fichier partagé par les tests des deux côtés | Tout |

Le bout en bout (`e2e`) attend que les tests rapides passent. Vers `dev` : Chromium seul. Vers `main` :
Chromium, Firefox et WebKit. Un nouveau push annule le run précédent de la même PR.

## 7. Protection de la branche `main`

Objectif : pas de push direct, PR obligatoire, CI verte obligatoire, pas de force-push.

Checks exigés (noms des jobs de `.github/workflows/ci.yml`) :
`changes`, `secrets-scan`, `deps-audit`, `backend-checks`, `backend-test`,
`backend-build`, `frontend-checks`, `frontend-test`, `frontend-build`, `e2e`.

Un job ignoré (skipped, section 6.3) compte comme une réussite. Ne pas renommer un job sans changer
aussi cette liste : la fusion vers `main` resterait bloquée.

### 7.1 Par l'interface

**Settings > Branches > Add branch ruleset** (ou *Add classic branch protection rule*),
cible `main` :

- Require a pull request before merging
- Require status checks to pass : ajouter les dix checks ci-dessus
- Block force pushes
- Restrict deletions

### 7.2 Par la ligne de commande

Protection classique de branche, depuis la racine (remplacer `<proprietaire>` par le
compte GitHub) :

```bash
gh api -X PUT repos/<proprietaire>/Le-Fil-des-Chapitres/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["changes", "secrets-scan", "deps-audit", "backend-checks",
                 "backend-test", "backend-build", "frontend-checks",
                 "frontend-test", "frontend-build", "e2e"]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

`required_approving_review_count: 0` : PR obligatoire sans relecteur imposé
(projet à auteur unique). Un dépôt privé sur une offre gratuite peut ne pas proposer
cette API : utiliser alors l'interface ou rendre le dépôt public.

## 8. Premier déploiement

![Les onze étapes du déploiement du backend, puis le contrôle de /health](schemas/deploiement-backend.excalidraw.svg)

Le site n'est pas encore démarré. Lancer le workflow depuis `main` :

```bash
gh workflow run deploy-backend.yml --ref main
gh run watch
```

Le workflow : build sur le runner, envoi par rsync dans `<APP_DIR>/releases/<release>`,
migrations en `_owner`, rejeu de `grants.sql`, bootstrap (premier compte et
genres), bascule atomique du lien `current`, redémarrage du site par l'API,
vérification de `/health` (10 essais espacés de 6 s). Il garde la release en service
et la précédente.

Si le site n'a jamais démarré, le redémarrage par l'API le lance. Sinon, dans
**Web > Sites**, bouton **Restart**.

### 8.1 Vérifier `/health`

```bash
curl -i https://<compte>.alwaysdata.net/health
```

Attendu : `200` et `{"status":"ok"}`. La route exécute `SELECT 1 FROM genres LIMIT 1`
avec `_app` : elle vérifie la connexion, l'existence de la table `genres` et le droit
`SELECT`. Une table vide reste valide. Un `503` avec `{"status":"error"}` (sans détail)
signale une base injoignable (variables `DB_*` du site) ou un schéma et des droits absents
(tables non migrées, `GRANT` de `_app` réinitialisés).

### 8.2 Vérifier que `_app` ne peut pas créer de table

Depuis une session SSH sur alwaysdata (la base n'est documentée comme joignable que
depuis le serveur) :

```bash
ssh <utilisateur-ssh>@ssh-<compte>.alwaysdata.net
psql -h postgresql-<compte>.alwaysdata.net -U <compte>_app -d <compte>_lfdc \
  -c 'CREATE TABLE test_droits (id int);'
```

Le mot de passe est demandé en saisie. Résultat attendu : une erreur contenant
`permission denied for schema public`. Si la table est créée, les droits sont trop
larges : la supprimer avec `_owner` et revoir la section 2.

Contrôle inverse (le backend peut écrire) : le parcours de la section 10.

### 8.3 Comptes utilisateurs : mot de passe du propriétaire, invitations (étape 24)

**Nouveaux membres.** Ils s'inscrivent sur `/inscription` et l'administrateur accepte sur `/demandes`,
sans SSH. Les invitations ci-dessous restent utiles pour un compte actif tout de suite.

Depuis l'étape 24, toute route `/api` exige une session : il faut un compte avec un mot de
passe connu pour utiliser l'application. Il n'y a ni envoi d'e-mail ni endpoint
d'administration : tout passe par `node ace` en SSH, sur la release en service.

**Compte du propriétaire.** Il a été créé au premier déploiement par `bootstrap_seeder.ts`,
avec le pseudo `APP_OWNER_USERNAME` et le mot de passe `APP_OWNER_PASSWORD` (secrets de
l'environnement GitHub `production`), **sans adresse e-mail**. Deux cas :

- le mot de passe `APP_OWNER_PASSWORD` est connu : se connecter directement sur
  `/connexion` avec le pseudo et ce mot de passe ;
- il est inconnu ou doit changer : créer un lien de réinitialisation par le pseudo
  (procédure ci-dessous), puis ouvrir le lien et choisir le mot de passe dans la page.

Le mot de passe n'est jamais écrit dans une commande, un fichier ou un secret : seul le lien
passe par le terminal, et il expire après une heure.

**Environnement de `node ace` en SSH.** Le shell SSH ne reçoit pas les variables du site.
`node ace` en production exige les mêmes variables que le site ; `APP_KEY` et `API_KEY`
peuvent être jetables (les commandes de compte ne s'en servent pas, comme dans le workflow
de déploiement) ; le compte `_app` suffit (DML).

```bash
ssh <utilisateur-ssh>@ssh-<compte>.alwaysdata.net
cd <APP_DIR>/current
export NODEJS_VERSION=24 NODE_ENV=production TZ=UTC LOG_LEVEL=warn PORT=3333 HOST=127.0.0.1 \
  NODE_OPTIONS=--max-old-space-size=96 \
  DB_HOST=postgresql-<compte>.alwaysdata.net DB_PORT=5432 \
  DB_DATABASE=<compte>_lfdc DB_USER=<compte>_app \
  COVERS_DIR=<APP_DIR>/shared/covers
export APP_KEY="$(openssl rand -hex 16)" API_KEY="$(openssl rand -hex 32)"
# Mot de passe de _app, saisi sans echo et hors de l'historique du shell.
read -rs DB_PASSWORD && export DB_PASSWORD
```

Puis, dans le même shell :

```bash
# Lien de reinitialisation (1 heure, usage unique), par pseudo ou par e-mail.
node ace user:reset-password <pseudo ou e-mail> --base-url=https://<url-vercel>

# Invitation a l'inscription (7 jours, usage unique), eventuellement reservee a une adresse.
node ace user:invite --base-url=https://<url-vercel> [--email=<adresse>]
```

Chaque commande affiche le lien complet. Le transmettre soi-même, par un canal privé
(message direct, pas un canal public). Fermer la session SSH ensuite (`exit`) : les
variables disparaissent avec elle.

Remarques :
- le compte du propriétaire n'a pas d'e-mail : il se connecte par son pseudo (aucune page ne
  permet encore d'ajouter un e-mail) ;
- une réinitialisation ferme toutes les sessions ouvertes du compte ;
- après trop d'essais, la connexion est bloquée 15 minutes pour l'adresse concernée.
  Redémarrer le site alwaysdata remet les compteurs à zéro.

### 8.4 Rôles : vérifier que le propriétaire est admin (étape 25)

Le déploiement de l'étape 25 ajoute `users.role` (`user` par défaut, ou `admin`) et
`webtoons.created_by`. La migration donne `admin` au compte le plus ancien, celui du
propriétaire, et à lui seul ; tout autre compte reste `user`. Sans compte admin, plus
personne ne peut modifier ou supprimer une fiche ni ouvrir la corbeille. **À vérifier juste
après le premier déploiement de l'étape**, dans le shell SSH préparé en section 8.3 :

```bash
# Idempotent : "already has the role admin" confirme que la migration a fait son travail ;
# sinon, la commande promeut le compte.
node ace user:role <pseudo du proprietaire> admin
```

Contrôle en lecture seule, avec le compte `_ro` (mot de passe saisi par `psql`) :

```bash
psql -h postgresql-<compte>.alwaysdata.net -U <compte>_ro -d <compte>_lfdc -c \
  "SELECT username, role, created_at FROM users ORDER BY created_at;"
```

Attendu : le propriétaire en `admin`, les éventuels autres comptes en `user`. Aucune donnée
n'est à rattacher : `user_webtoons.user_id` et `tags.user_id` sont NOT NULL avec clé
étrangère depuis leur création. Contrôle facultatif, les deux nombres doivent valoir 0 :

```bash
psql -h postgresql-<compte>.alwaysdata.net -U <compte>_ro -d <compte>_lfdc -c \
  "SELECT (SELECT count(*) FROM user_webtoons uw LEFT JOIN users u ON u.id = uw.user_id
            WHERE u.id IS NULL) AS entrees_orphelines,
          (SELECT count(*) FROM user_webtoon_tags ut
             JOIN user_webtoons uw ON uw.id = ut.user_webtoon_id
             JOIN tags t ON t.id = ut.tag_id
            WHERE t.user_id <> uw.user_id) AS tags_croises;"
```

Changer un rôle plus tard : `node ace user:role <pseudo> <admin|user>` (le dernier admin ne
peut pas être rétrogradé). Aucune route de l'API ne change un rôle.

## 9. Frontend sur Vercel

### 9.1 Compte et import

1. Créer un compte sur <https://vercel.com> avec l'offre **Hobby** (usage personnel
   non commercial). Se connecter avec GitHub.
2. **Add New > Project**, choisir le dépôt `Le-Fil-des-Chapitres` (autoriser
   l'application Vercel sur ce dépôt).
3. **Root Directory** : `frontend` (bouton Edit).
4. **Framework Preset** : Nuxt (détecté automatiquement).
5. Ne pas déployer tout de suite : ouvrir d'abord **Environment Variables**.

### 9.2 Variables d'environnement (environnement Production)

| Variable | Valeur |
|---|---|
| `NUXT_API_UPSTREAM` | `https://<compte>.alwaysdata.net/api` |
| `NUXT_API_KEY` | la même valeur que `API_KEY` du site alwaysdata |

Les deux sont obligatoires : sans l'une d'elles (ou avec un marqueur `<...>`), le
frontend refuse de démarrer et les pages dynamiques répondent 500
(`frontend/server/plugins/check-env.ts`). Elles ne sont jamais envoyées au navigateur.

### 9.3 Branche de production et région

- **Settings > Git > Production Branch** : `main`. Les autres branches produisent des
  déploiements de prévisualisation (Preview), qui n'ont pas les variables Production :
  ils échouent au démarrage, ce qui est voulu.
- La région `cdg1` (Paris) est fixée par `frontend/vercel.json`.

Lancer le déploiement (**Deploy**). Chaque push sur `main` redéploie ensuite.

## 10. Vérification finale

| Contrôle | Commande ou action | Attendu |
|---|---|---|
| Visiteur | Ouvrir l'URL Vercel dans un navigateur privé | Le catalogue s'affiche, sans « Ajouter un webtoon » ; une fiche n'a pas de bouton « Lire ce webtoon » |
| Santé du backend | `curl -i https://<compte>.alwaysdata.net/health` | `200` `{"status":"ok"}` |
| Backend sans clé | `curl -i https://<compte>.alwaysdata.net/api/genres` | `401` `{"message":"Unauthorized"}` |
| Backend avec clé, sans session | `curl -i -H "X-Api-Key: <API_KEY>" https://<compte>.alwaysdata.net/api/user/list` | `401` `{"message":"Unauthorized"}` (session exigée) |
| Page sans session | Ouvrir `https://<url-vercel>/liste` | Redirection vers `/connexion?redirect=/liste` |
| Connexion | Se connecter avec le compte du propriétaire (section 8.3) | Retour sur la page demandée, rond de profil aux initiales dans l'en-tête ; cookie `lfdc_session` `HttpOnly`, `Secure`, `SameSite=Lax` (outils de développement du navigateur) |
| Rôle du propriétaire | Une fois connecté, ouvrir `https://<url-vercel>/api/auth/me` | `"role":"admin"` ; le bouton « Corbeille » est visible sur le catalogue (section 8.4) |
| Déconnexion | Rond de profil, puis « Se déconnecter » | Retour sur `/connexion` ; `/liste` redirige de nouveau vers la connexion |
| En-têtes de sécurité | `curl -sI https://<url-vercel>/catalogue` | `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY` |

Parcours fonctionnel complet, dans le navigateur, une fois connecté (section 8.3) :

1. Catalogue : ajouter un webtoon à la main (« Remplir la fiche à la main ») avec un nombre total de chapitres (par exemple 2) et le
   statut de publication `Terminée` (seule une série terminée passe en `completed`).
2. Ajouter ce webtoon à la liste de lecture.
3. Cliquer sur `+1 chapitre` : la progression passe à 1 sur 2.
4. Cliquer une seconde fois : le statut passe automatiquement à `completed`.
5. Ouvrir la page statistiques : le webtoon est compté comme terminé.
6. Supprimer le webtoon de test depuis sa fiche, puis définitivement depuis la corbeille.

Le premier appel après 30 minutes d'inactivité est lent (démarrage à froid du site
alwaysdata) : c'est normal.

### 10.1 Application installable : test sur Android (étape 23)

À faire une fois l'étape 23 déployée en production (fusion sur `main`). C'est la
condition "Terminé quand" de l'étape ; elle ne peut pas être vérifiée en CI.

Prérequis : un téléphone Android avec Chrome à jour, l'URL de production Vercel (HTTPS,
obligatoire pour un service worker) et un compte.

1. **Contrôle préalable sur ordinateur (facultatif).** Ouvrir l'URL de production dans
   Chrome, se connecter, puis outils de développement > **Application** :
   - **Manifest** : nom "Le Fil des Chapitres", trois icônes affichées, aucune erreur
     ni avertissement en haut du panneau ;
   - **Service workers** : `/sw.js` au statut "activated and is running" ;
   - **Cache storage** : `lfdc-shell-v4` et `lfdc-assets-v4`, sans aucune URL `/api/`.
2. **Installation.** Sur le téléphone, ouvrir l'URL dans Chrome, se
   connecter. Menu (trois points) > **Ajouter à l'écran d'accueil** > **Installer**
   (et non "Créer un raccourci", qui ouvrirait un simple onglet). Si seul "Créer un
   raccourci" est proposé, l'installation a échoué : voir les causes plus bas.
3. **Icône.** L'icône (pile de livres sur fond crème) apparaît sur l'écran d'accueil,
   entière dans le masque du lanceur (rond, carré arrondi...), sans livre coupé.
4. **Ouverture.** Toucher l'icône : l'app s'ouvre sur "Ma liste", **sans barre
   d'adresse**, barre d'état couleur crème. Sans session, la page de connexion s'affiche
   d'abord.
5. **+1.** Sur une lecture en cours, toucher "+1 chapitre" : la progression augmente.
6. **Raccourci.** Appui long sur l'icône > **Reprendre ma lecture** : la liste s'ouvre
   sur l'onglet "En cours".
7. **Hors ligne.** Passer en mode avion, l'app étant ouverte :
   - toucher "+1 chapitre" : message "Pas de connexion : la progression n'a pas été
     enregistrée.", la valeur ne change pas ;
   - fermer l'app (balayage dans les apps récentes) puis la rouvrir : page "Pas de
     connexion" aux couleurs de l'app, bouton "Réessayer".
   Quitter le mode avion, toucher "Réessayer" : la liste revient.
8. **Redémarrage.** Redémarrer le téléphone, rouvrir l'app : elle s'ouvre toujours sur
   "Ma liste", la session dure 14 jours. Le service worker ne sert la page "Pas de
   connexion" que si le téléphone se sait hors ligne (mode avion, par exemple). S'il se
   croit connecté sans l'être (Wi-Fi sans Internet), Chrome affiche sa propre page.

**Mise à jour de l'app.** Un nouveau déploiement est pris en compte au prochain
démarrage complet de l'app (fermée dans les apps récentes, puis rouverte), pas pendant
qu'elle est ouverte : le service worker n'utilise pas `skipWaiting`, pour ne pas changer
de fichiers sous une page ouverte.

**En cas d'échec :**

| Symptôme | Cause probable | Action |
|---|---|---|
| Seul "Créer un raccourci" est proposé | Manifeste non chargé ou service worker absent | Contrôle de l'étape 1 sur ordinateur ; vérifier la CSP (`manifest-src 'self'`, `worker-src 'self'`) dans les en-têtes |
| Manifeste en 401 | Fichier devenu protégé (Deployment Protection Vercel activée, par exemple) sans `crossorigin="use-credentials"` | Vérifier la balise `<link rel="manifest">` dans le HTML de la page |
| Page d'erreur de Chrome au lieu de "Pas de connexion" | Le téléphone se croit en ligne (`navigator.onLine` vrai) alors que le réseau est coupé | Comportement attendu (voir l'étape 8) |
| Ancienne version affichée | Mise à jour en attente | Fermer complètement l'app et la rouvrir |

Désinstallation : appui long sur l'icône > **Désinstaller** (ou Infos sur l'appli).

## 11. En cas de problème

### 11.1 Où regarder

| Où | Comment |
|---|---|
| Déploiement backend | Onglet **Actions** du dépôt, run `Deploy backend`, résumé du run (manquants, rollback) |
| Logs du site alwaysdata | **Web > Sites**, menu du site, **Logs** ; ou en SSH dans `~/admin/logs/` |
| Frontend | Vercel, projet, **Deployments**, déploiement, **Build Logs** et **Runtime Logs** |
| Santé | `curl -i https://<compte>.alwaysdata.net/health` |

Symptômes courants :

| Symptôme | Cause probable | Action |
|---|---|---|
| Échec à "Check alwaysdata API access" | Jeton expiré ou révoqué (401), ou API indisponible | Rien n'a été déployé ni migré. Renouveler `ALWAYSDATA_API_TOKEN` (section 6), relancer le workflow |
| Workflow vert mais rien déployé | Secret ou variable manquant | Lire le résumé du run, compléter la section 6 |
| `/health` en 503 | Variables `DB_*` erronées, tables non migrées ou `GRANT` de `_app` réinitialisés | Corriger `DB_*` dans Environment (le site redémarre), ou relancer `gh workflow run deploy-backend.yml --ref main` (rejoue migrations et grants) |
| Écritures en erreur 500 après une action dans l'interface | Droits de `_app` réinitialisés | `gh workflow run deploy-backend.yml --ref main` |
| Backend tué sans message | Dépassement des 256 Mo de RAM | Revoir `NODE_OPTIONS` (section « Test de charge ») |
| Vercel 500 sur toutes les pages | Variable `NUXT_*` manquante | Compléter les variables Production, redéployer |
| Connexion SSH refusée plusieurs fois | IP bloquée par alwaysdata | Attendre, ne pas insister |

### 11.2 Rollback du backend

Les migrations déjà appliquées ne sont **pas** annulées. Ne jamais lancer
`migration:fresh`, `migration:reset` ni `db:wipe` sur la base de production.

En SSH sur alwaysdata, lister les releases puis repointer `current` :

```bash
ssh <utilisateur-ssh>@ssh-<compte>.alwaysdata.net
ls -1t <APP_DIR>/releases
ln -sfn <APP_DIR>/releases/<release-precedente> <APP_DIR>/current.tmp \
  && mv -T <APP_DIR>/current.tmp <APP_DIR>/current
```

Puis redémarrer le site : **Web > Sites > Restart**, ou

```bash
read -rs TOKEN; ACCOUNT=<compte>
printf 'user = "%s account=%s:"\n' "$TOKEN" "$ACCOUNT" \
  | curl -fsS -X POST --basic -K - \
    https://api.alwaysdata.com/v1/site/<ALWAYSDATA_SITE_ID>/restart/
```

Le workflow conserve la release en service, la précédente (cible de `current` avant la
bascule) et les 3 releases les plus récentes ; les autres sont supprimées à chaque
déploiement. Le dossier `shared/covers` n'est jamais touché. Pour annuler une
migration, écrire une nouvelle migration corrective (jamais de retour arrière
manuel sur la production).

**Ne pas revenir à une release antérieure à l'étape 25 une fois des membres invités.**
Avant l'étape 24, le code utilise le premier compte de la base pour tout le monde : chacun
verrait et modifierait la même liste. Corriger par une nouvelle release.

Retour avant l'étape 16 : l'ajout de webtoons fonctionne (`normalized_title` vaut `''` par
défaut). Les fiches ajoutées ou renommées pendant ce temps peuvent échapper à l'anti-doublon
une fois revenu à la version récente. Pour une fiche ajoutée, l'ouvrir en modification et
l'enregistrer suffit ; pour une fiche renommée, changer de nouveau son titre.

Corbeille (étape 19) : le `down` de la migration `add_deleted_at_to_webtoons_table`
**vide la corbeille** (suppression définitive des webtoons en corbeille, avec leurs
entrées de liste et leur historique) avant de recréer la contrainte UNIQUE sur
`title`. Revenir à une release antérieure à l'étape 19 sans annuler la migration fait
réapparaître les webtoons en corbeille dans le catalogue et la liste.

Frontend : dans Vercel, **Deployments**, choisir un déploiement précédent réussi,
**Promote to Production** (ou *Instant Rollback*).

### 11.3 Rotation d'un secret compromis

Hébergeur piraté ou plusieurs secrets touchés : suivre `docs/INCIDENT.md`, dans l'ordre.
La procédure détaillée de chaque secret est dans `docs/SECURITE.md`. Résumé :

| Secret | Où le changer | Commande de génération |
|---|---|---|
| `API_KEY` / `NUXT_API_KEY` | Site alwaysdata **et** Vercel (même valeur), redémarrer et redéployer | `openssl rand -hex 32` |
| `APP_KEY` | Site alwaysdata | `openssl rand -hex 16` |
| Mot de passe `_app` | Interface alwaysdata (sans revalider les droits), variable `DB_PASSWORD` du site | `openssl rand -hex 32` |
| Mot de passe `_owner` | Interface alwaysdata, secret `DB_OWNER_PASSWORD` | `openssl rand -hex 32` |
| Mot de passe `_ro` | Interface alwaysdata, usage manuel seulement | `openssl rand -hex 32` |
| Clé SSH de déploiement | Retirer l'ancienne clé de Remote access > SSH/SFTP, ajouter la nouvelle, secret `ALWAYSDATA_SSH_KEY` | `ssh-keygen -t ed25519 -C deploy-lfdc -N "" -f ./deploy-lfdc` |
| Jeton API | Révoquer dans alwaysdata, nouveau jeton, secret `ALWAYSDATA_API_TOKEN` | interface |
| Mot de passe du compte applicatif | Ne se change pas par le workflow (ignoré après le 1er déploiement) : voir `docs/SECURITE.md` | `openssl rand -base64 24` |

Changer le mot de passe d'un utilisateur dans l'interface peut réinitialiser ses droits :
relancer ensuite le workflow, qui rejoue `grants.sql`.

### 11.4 Sauvegardes

Chaque déploiement sauvegarde la base dans `<APP_DIR>/shared/backups` juste avant les
migrations, et garde les 3 derniers fichiers. Si la sauvegarde échoue, le déploiement
s'arrête et la base n'est pas modifiée. Ces fichiers contiennent des hash de mots de passe
et restent chez alwaysdata : ils protègent d'une migration ratée, pas de la perte du compte.

Pour restaurer, vérifier d'abord le fichier (`pg_restore -l <fichier>`), puis le restaurer
dans une **base vide**, jamais par-dessus la production.

alwaysdata conserve les sauvegardes 3 jours seulement. Pour garder un historique,
exporter régulièrement avec le compte lecture seule (depuis le serveur en SSH) :

```bash
pg_dump -h postgresql-<compte>.alwaysdata.net -U <compte>_ro -d <compte>_lfdc \
  -Fc -f lfdc-$(date +%F).dump
```

Récupérer le fichier avec `scp`, le stocker hors dépôt. Le quota de 1 Go inclut la base
et les fichiers. Les couvertures envoyées (`<APP_DIR>/shared/covers`) ne sont ni dans
ce dump ni dans l'export JSON : les copier à part (section 4.4).

---

## Annexe : variables par plateforme

| Variable | Alwaysdata (site) | Vercel | GitHub `production` | Poste local (`.env`) |
|---|---|---|---|---|
| `NODE_ENV=production` | oui | | | non |
| `TZ=UTC` | oui | | | oui (backend) |
| `LOG_LEVEL=info` | oui | | | oui (backend) |
| `NODE_OPTIONS` | oui | | | |
| `COVERS_DIR` | oui (`<APP_DIR>/shared/covers`) | | | non (défaut `backend/storage/covers` ; fixé par docker-compose) |
| `APP_KEY` (signe aussi les sessions, étape 24) | oui | | | oui |
| `API_KEY` | oui | | | facultatif |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE` | oui | | `DB_HOST`, `DB_NAME` | oui |
| `DB_USER`, `DB_PASSWORD` (`_app`) | oui | | `DB_APP_USER` (nom seul) | oui |
| `DB_RO_USER` | | | oui (nom seul) | |
| `DB_OWNER_USER`, `DB_OWNER_PASSWORD` | **jamais** | | oui | `DB_OWNER_PASSWORD` |
| `APP_OWNER_USERNAME`, `APP_OWNER_PASSWORD` | **jamais** | | oui | facultatif |
| `NUXT_API_UPSTREAM` | | oui | | `frontend/.env` |
| `NUXT_API_KEY` | | oui (= `API_KEY`) | | facultatif |
| `ALWAYSDATA_SSH_HOST`, `_SSH_USER`, `_SSH_KEY`, `_SSH_KNOWN_HOSTS` | | | oui | |
| `ALWAYSDATA_API_TOKEN`, `_ACCOUNT`, `_SITE_ID` | | | oui | |
| `ALWAYSDATA_APP_DIR` | | | variable | |
| `BACKEND_HEALTH_URL` | | | oui | |

---

## Test de charge

Fait en local le 24/12/2026, build de production, 284 fiches, 274 entrées de liste par compte.
Chaque lecteur enchaîne catalogue, liste, +1 chapitre, fiche et statistiques pendant 20 secondes.
Mémoire : pic résident du processus, limite d'alwaysdata à 256 Mo.

| Version et réglage | Lecteurs | Temps médian | 95 % sous | Mémoire |
|---|---|---|---|---|
| 0.9.0, `--max-old-space-size=128`, listes presque vides | 3 | 56 ms | 536 ms | 325 Mo |
| 0.9.1, même réglage | 3 | 22 ms | 85 ms | 260 Mo |
| 0.9.1, `--max-old-space-size=96 --max-semi-space-size=4` | 3 | 17 ms | 59 ms | 214 Mo |
| 0.9.1, `--max-old-space-size=96 --max-semi-space-size=4` | 10 | 20 ms | 95 ms | 247 Mo |

La différence vient des listes, lues sans modèles Lucid (`backend/app/services/catalogue_list.ts`).
Mesure sur une autre machine qu'alwaysdata : les écarts comptent, pas les valeurs exactes.

---

## Relevé du catalogue

![Relevé de nuit : sources lues, premier passage, dernier chapitre, bilan Discord](schemas/releve-catalogue.excalidraw.svg)

Lancé chaque nuit par `update-catalogue.yml`, ou à la main : Actions > Update catalogue > Run
workflow, branche `main`. Règles détaillées : `backend/app/services/catalogue_sync.ts`.

GitHub lance les tâches planifiées avec plusieurs heures de retard (près de 7 h fin décembre 2026).
Le workflow a donc quatre horaires, de 20 h 17 à 4 h 17 UTC : le premier qui démarre fait le relevé,
les suivants s'arrêtent sans message Discord si un relevé a moins de 15 heures. Un lancement à la main
n'est jamais sauté.

---

## Notifications Discord (facultatif)

Deux webhooks, un par salon, enregistrés comme secrets du **dépôt** (Settings > Secrets and
variables > Actions > New repository secret), pas de l'environnement `production` :

| Secret | Salon | Contenu |
|---|---|---|
| `DISCORD_WEBHOOK_CATALOGUE` | Relevé | Bilan de chaque relevé de nuit (`update-catalogue.yml`), puis, s'il y en a, les nouveaux chapitres des séries en cours de lecture d'un administrateur |
| `DISCORD_WEBHOOK_PROJET` | Projet | Déploiements, CI en échec sur `dev` et `main`, PR, issues, versions (`notify-discord.yml`) |

Un troisième webhook prévient d'une demande d'inscription. Il est envoyé par le backend : son adresse
va dans les variables d'environnement du **site alwaysdata** (Web > Sites > modifier > Variables
d'environnement), sous le nom `DISCORD_SIGNUP_WEBHOOK`, puis redémarrer le site. Celui du salon Projet
convient. Sans cette variable, le nombre de demandes s'affiche quand même dans le header de l'administrateur.

L'adresse d'un webhook vaut mot de passe : quiconque la possède peut écrire dans le salon. Si elle
fuite, supprimer le webhook dans Discord, en créer un autre et remplacer le secret.

---

## Limites d'alwaysdata (offre Free)

Pages officielles consultées les 10 et 11/11/2026, à revérifier avant tout changement d'offre.

| Sujet | Limite | Conséquence ici | Source |
|---|---|---|---|
| Usage | Non lucratif, adresse `<compte>.alwaysdata.net` seule, pas de « service » | Le backend est un « site ». Un domaine propre demande une offre payante | [Tarifs](https://help.alwaysdata.com/en/docs/admin-billing/billing/public-cloud-prices/) |
| Ressources | 1 Go de disque (fichiers, base et mails), 256 Mo de RAM pour tout le compte, 1/4 de CPU | Plafonds de Node ; anciennes releases supprimées | Même page |
| Dépassement de mémoire | Un processus du compte est tué, pas forcément le plus gourmand | Migrations limitées à 96 Mo pendant un déploiement | [Ressources](https://help.alwaysdata.com/en/docs/technical-specifications/system-resources-alerts-and-limitations/) |
| Veille | Arrêt après 30 minutes sans requête, une seule instance | Première visite lente, courte coupure à chaque redémarrage | [Limites](https://help.alwaysdata.com/en/docs/technical-specifications/limits/) |
| PostgreSQL | Deux profils de droits seulement ; toute validation dans l'interface les réinitialise | `grants.sql` rejoué à chaque déploiement | [PostgreSQL](https://help.alwaysdata.com/en/docs/web-hosting/databases/postgresql/) |
| Accès à la base | Accès depuis l'extérieur et TLS non documentés | Migrations lancées en SSH sur le serveur | Même page |
| Jeton API | Mêmes droits que son profil, 2FA exigée | Profil dédié avec la seule permission « Sites » | [Jetons](https://help.alwaysdata.com/en/docs/admin-billing/profile/tokens/) |
| SSH | IP bloquée après une dizaine d'échecs | Hôte vérifié, aucun nouvel essai automatique | [SSH](https://help.alwaysdata.com/en/docs/web-hosting/remote-access/ssh/troubleshooting/) |
| Sauvegardes | Chaque jour, gardées 3 jours, dans un autre centre de données | Copie personnelle à prévoir (section 11.4) | [Sauvegardes](https://help.alwaysdata.com/en/docs/web-hosting/backups/) |
| Lieu | Serveurs en région parisienne, données chiffrées au repos | Hébergement et droit français | [Architecture](https://help.alwaysdata.com/en/docs/technical-specifications/architecture/) |
