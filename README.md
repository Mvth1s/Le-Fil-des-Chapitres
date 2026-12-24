<div align="center">

<img src="logo/lfdc_logo_banner.png" alt="Le Fil des Chapitres" width="480">

# 📖 Le Fil des Chapitres

**Suivez, organisez et gérez votre lecture de webtoons.**

[![Version](https://img.shields.io/badge/version-0.1.3-blue?style=flat-square)](https://github.com/Mvth1s/Le-Fil-des-Chapitres)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-green?style=flat-square)](LICENSE)
[![Nuxt 4](https://img.shields.io/badge/Nuxt-4.x-00DC82?style=flat-square&logo=nuxt.js)](https://nuxt.com)
[![AdonisJS](https://img.shields.io/badge/AdonisJS-7.x-5A45FF?style=flat-square)](https://adonisjs.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17.x-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker)](https://www.docker.com)

</div>

---

## 📌 Présentation

**Le Fil des Chapitres** est une application web personnelle pour suivre sa progression de lecture de webtoons. Elle comble le manque d'outils dédiés aux webtoons sur des plateformes comme MyAnimeList ou AniList, en proposant une solution auto-hébergeable, libre et sur-mesure.

> ⚠️ Ce projet est en cours de développement actif (Phase 1 — MVP).

---

## ✨ Fonctionnalités

- 📚 **Catalogue global** — Référencez n'importe quel webtoon, même ceux absents des plateformes officielles
- 📋 **Liste de lecture** — Suivez votre progression chapitre par chapitre
- 🏷️ **Genres & filtres** — Organisez et filtrez votre bibliothèque facilement
- ⭐ **Notes & commentaires** — Gardez vos avis personnels sur chaque titre
- ➕ **Progression rapide** — Bouton `+1 chapitre` en un clic, sans formulaire
- 📊 **Statistiques** — Visualisez vos habitudes de lecture
- 🐳 **Auto-hébergeable** — Lancement complet avec une seule commande Docker

---

## 🛠️ Stack technique

| Couche | Technologie |
|---|---|
| Frontend | [Nuxt 4](https://nuxt.com) (Vue 3 + TypeScript) |
| Backend | [AdonisJS 7](https://adonisjs.com) (Node.js 24 + TypeScript) |
| ORM | [Lucid](https://lucid.adonisjs.com) (natif AdonisJS) |
| Base de données | [PostgreSQL 17](https://www.postgresql.org) |
| Conteneurisation | [Docker](https://www.docker.com) + Docker Compose |

---

## 🚀 Démarrage rapide

### Prérequis

- [Docker](https://www.docker.com/get-started) et Docker Compose installés
- [Git](https://git-scm.com) installé

### Installation

```bash
# 1. Cloner le dépôt
git clone https://github.com/Mvth1s/Le-Fil-des-Chapitres.git
cd Le-Fil-des-Chapitres

# 2. Copier le fichier de configuration
cp .env.example .env
```

Éditez `.env` et remplacez chaque marqueur `<...>` par une valeur générée :

```bash
openssl rand -hex 32   # POSTGRES_PASSWORD, DB_OWNER_PASSWORD, DB_APP_PASSWORD, DB_RO_PASSWORD
openssl rand -hex 16   # APP_KEY
```

Puis lancez l'application :

```bash
docker compose up
```

Les migrations (compte `lfdc_owner`), puis les seeders et le serveur (compte `lfdc_app`), s'exécutent automatiquement. L'application est disponible sur [http://localhost:3000](http://localhost:3000).

**Connexion (étape 24).** Toute page demande une session. Au premier lancement, le seeder crée le compte de développement `mvth1s` et affiche **une fois** son mot de passe aléatoire dans les logs du backend (`docker compose logs backend`, ligne « Compte de dev cree »). Pour le (re)définir, ou pour un compte créé avant l'étape 24 : `docker compose exec backend node ace user:reset-password mvth1s`, puis ouvrir `http://localhost:3000` suivi du chemin affiché. Pour inviter un autre compte : `docker compose exec backend node ace user:invite`. Rôles (étape 25) : `mvth1s` est `admin` (seul à modifier ou supprimer des fiches et à gérer la corbeille), tout compte invité est `user` ; changer un rôle : `docker compose exec backend node ace user:role <pseudo> <admin|user>`.

> Si vous aviez un volume local créé avant ce changement des comptes PostgreSQL : `docker compose down -v` (base locale uniquement), puis relancez.
>
> **Attention :** `docker compose down -v` efface définitivement toutes les données de la base locale (volume `postgres_data`). À n'utiliser que si vous acceptez de les perdre.

### Lancement hors Docker

La base reste dans Docker. Le backend et le frontend tournent sur l'hôte (Node.js, voir `.nvmrc`).

**1. Base de données** (depuis la racine du dépôt)

```bash
cp .env.example .env
# remplacer chaque marqueur <...> comme dans le démarrage rapide (openssl rand)
docker compose up -d postgres
```

Postgres est publié sur `127.0.0.1:5432`. Les trois rôles (`lfdc_owner`, `lfdc_app`, `lfdc_ro`) sont créés au premier démarrage.

**2. Backend**

```bash
cd backend
cp .env.example .env
```

Dans `backend/.env`, remplacez les marqueurs par les valeurs du `.env` racine :

| Variable de `backend/.env` | Valeur à recopier depuis le `.env` racine |
|---|---|
| `APP_KEY` | `APP_KEY` |
| `DB_PASSWORD` | `DB_APP_PASSWORD` |
| `DB_MIGRATION_PASSWORD` | `DB_OWNER_PASSWORD` |

```bash
npm ci
node ace migration:run --connection=migration
node ace db:seed
npm run dev
```

L'API écoute sur [http://localhost:3333](http://localhost:3333).

**3. Frontend** (dans un autre terminal)

```bash
cd frontend
cp .env.example .env
```

`frontend/.env` contient les variables serveur du proxy Nitro (jamais envoyées au navigateur) :

| Variable | Rôle | Valeur hors Docker |
|---|---|---|
| `NUXT_API_UPSTREAM` | URL du backend jointe par le proxy `/api/**` | `http://localhost:3333/api` (en Docker : `http://backend:3333/api`) |
| `NUXT_API_KEY` | Valeur de l'en-tête `X-Api-Key`, identique à `API_KEY` du backend | vide en développement |
| `NUXT_BASIC_AUTH_USER`, `NUXT_BASIC_AUTH_PASSWORD` | Basic Auth devant le frontend | vides en développement (désactivée) |

En production, ces quatre variables sont obligatoires (voir `docs/DEPLOIEMENT.md`).

```bash
npm ci
npm run dev
```

### Tests

| Commande (depuis `frontend/`) | Ce qu'elle teste |
|---|---|
| `npm test` | Tests unitaires Vitest (composants, utilitaires) |
| `npm run test:e2e` | Tests de bout en bout Playwright, contre la stack qui tourne déjà |

Côté backend : `node ace test` (Japa, contre un vrai PostgreSQL).

Les tests E2E créent puis suppriment leurs propres webtoons (titres `E2E <horodatage>`).
Ils ne démarrent rien : lancer d'abord `docker compose up`, puis, une seule fois,
`npx playwright install chromium`. Variables facultatives :

| Variable | Rôle | Par défaut |
|---|---|---|
| `E2E_BASE_URL` | URL du frontend | `http://localhost:3000` |
| `E2E_BASIC_AUTH_USER`, `E2E_BASIC_AUTH_PASSWORD` | Identifiants si la Basic Auth est active | aucun |
| `E2E_INVITE_COMMAND` | Commande qui crée l'invitation du compte E2E (projet `setup`) | `node ace user:invite --json` dans `../backend`, avec les variables du backend dans l'environnement ; avec Docker : `docker compose exec -T backend node ace user:invite --json` |
| `E2E_ACE_COMMAND` | Début de commande pour les autres appels `node ace` des E2E (rôle admin du compte principal, étape 25) | `node ace` dans `../backend` ; avec Docker : `docker compose exec -T backend node ace` |

Authentification : le projet Playwright `setup` (`e2e/auth.setup.ts`) crée à chaque exécution
un compte neuf par invitation et la page `/inscription`, puis enregistre sa session
(`e2e/.auth/user.json`, ignoré par git) réutilisée par tous les tests. Ce compte est promu
admin par `node ace user:role` (étape 25) ; le test d'isolation crée en plus un second compte,
non admin.

Ne jamais pointer `E2E_BASE_URL` vers la production. En CI, le job `e2e` monte la stack
complète en conditions de production (build Nuxt, Basic Auth, `X-Api-Key`).

---

## 📁 Structure du projet

```
le-fil-des-chapitres/
├── frontend/               # Application Nuxt 4
│   └── app/
│       ├── components/     # Composants Vue réutilisables
│       ├── pages/          # Pages et routes
│       ├── composables/    # Logique réutilisable (Vue)
│       └── assets/         # Styles, polices, images
│
├── backend/                # API AdonisJS
│   ├── app/
│   │   ├── controllers/    # Contrôleurs des routes API
│   │   ├── models/         # Modèles Lucid (BDD)
│   │   └── validators/     # Validation des données
│   ├── database/
│   │   ├── migrations/     # Migrations SQL
│   │   └── seeders/        # Données initiales (genres)
│   └── start/
│       └── routes.ts       # Déclaration des routes API
│
├── docker/
│   └── postgres/init/      # Création des rôles PostgreSQL au premier démarrage
│
├── docs/                   # Documentation (déploiement, sécurité, audits)
├── .claude/
│   └── agents/             # Sous-agents Claude Code
│
├── docker-compose.yml      # Orchestration des services
├── .env.example            # Modèle de configuration
└── README.md
```

---

## 📖 Documentation

- [Cahier des charges](CAHIER_DES_CHARGES.md) — Spécifications complètes du projet
- [Déploiement](docs/DEPLOIEMENT.md) : hébergement alwaysdata et Vercel, pas à pas
- [Sécurité](docs/SECURITE.md) : socle de sécurité et rotation des secrets
- [Incident](docs/INCIDENT.md) : que faire si un hébergeur est piraté
- [API Reference](docs/api.md) *(à venir)* — Documentation des endpoints
- [Guide de contribution](CONTRIBUTING.md) *(à venir)*

---

## 🗺️ Roadmap

### Phase 1 : MVP *(livrée : `v0.1.0` fonctionnel, puis `v0.1.1` refonte visuelle)*
- [x] Mise en place du projet et de l'environnement Docker
- [x] Schéma de base de données et migrations
- [x] API REST complète (webtoons, liste de lecture, genres)
- [x] Interface : catalogue, fiche webtoon, liste de lecture
- [x] Interface : statistiques basiques
- [x] Intégration de la charte graphique
- [ ] Mise en ligne (étape 11) : voir [Déploiement](docs/DEPLOIEMENT.md)

Deux petits points restent ouverts :
- Tuile « Genres explorés » du UI kit : remplacée par « En cours », car `GET /api/stats` ne renvoie que le top 3 des genres. Il faudrait ajouter un champ à l'API.
- `cover_url` : le backend accepte `http` et `https`, mais la CSP bloque `http`. À restreindre aux URL `https`.

### Phase 2 — Améliorations `v0.2.0`
- [ ] Import / Export CSV ou JSON
- [ ] Upload d'image de couverture en local
- [ ] Mode sombre / clair

### Phase 3 — Multi-utilisateurs `v1.0.0`
- [x] Authentification (session par cookie, inscription sur invitation)
- [ ] Isolation des données par utilisateur
- [ ] Déploiement VPS avec reverse proxy

---

## 🤝 Contribution

Ce projet est personnel et n'accepte pas de contributions externes pour le moment. Les suggestions et retours sont néanmoins les bienvenus via les [Issues](../../issues).

---

## 📄 Licence

Ce projet est sous licence [MIT](LICENSE) — © 2026 Mvth1s.

