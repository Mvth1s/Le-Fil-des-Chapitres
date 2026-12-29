# roadmap.md - Le Fil des Chapitres

> Ce qui est fait, ce qui reste, et les décisions prises. Contexte général : `CLAUDE.md`.
> Contenu de chaque version : `CHANGELOG.md`.
>
> Mise à jour du 26/12/2026 : le détail des étapes terminées (1 à 27) a été retiré. Il reste
> dans l'historique Git de ce fichier (`git log -p roadmap.md`).

---

## Reste à faire avant la 1.0.0

### Étape 28 - Mise en production multi-utilisateurs

Fait : site public sans Basic Auth, catalogue lisible sans compte et sans lien de lecture, migrations et
sauvegarde automatiques à chaque déploiement, sessions signées par `APP_KEY`, test de charge.

À faire ou à vérifier par Mvth1s :
- [ ] Deux comptes réels utilisent le site sans voir les données l'un de l'autre.
- [ ] Site alwaysdata : `NODE_OPTIONS` à la valeur de `docs/DEPLOIEMENT.md` section 4.3, et `DB_USER` se
  termine par `_app`.
- [ ] Une couverture envoyée s'affiche encore après un déploiement, et l'espace disque est correct.
- [ ] Application installée sur Android (`docs/DEPLOIEMENT.md` section 10.1).
- [ ] Vraie identité sur les comptes alwaysdata et Vercel, adresse de contact testée
  (`docs/PAGES_LEGALES.md`).
- [ ] Offre Vercel Hobby et durée du journal alwaysdata (`docs/SECURITE.md` section 2.9).
- [ ] Un passage au lecteur d'écran.

Terminé quand la liste est cochée, puis `CHANGELOG.md` 1.0.0 et release `dev` -> `main`.

### Nettoyages, avec l'accord de Mvth1s

- [ ] Supprimer la colonne `webtoons.description`, inutilisée depuis la 0.9.0.
- [ ] Supprimer la table `archived_webtoon_links`, une fois repris ce qu'il veut garder.
- [ ] Supprimer `GET /api/user/list/to-read-this-week`, que le site n'appelle plus depuis la 0.14.0.

### Fiches à compléter à la main

- Auteurs « Inconnu », pays de « Boukun Meika no Hangyakusha ».
- Dates de fin : aucune des sources du relevé ne les donne.

---

## Étapes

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
| 11 | Déploiement (alwaysdata, Vercel) | `deploy/production-setup` | [x] |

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

Règle inchangée : dans chaque étape, le backend (migration, endpoint) est testé avant d'écrire la
moindre page.

---

## Conventions Git détaillées

![Branches : feature vers dev, release vers main, resynchronisation, mise en production](docs/schemas/branches-git.excalidraw.svg)

**Branches**

- `main` : code stable, déployé. Jamais de commit direct.
- `dev` : branche d'intégration. Chaque étape part de `dev` et y retourne par fusion.
- Une branche par étape, nommée `<prefixe>/<nom-kebab-case>`.
- Préfixes autorisés : `feature/`, `fix/`, `style/`, `chore/`, `refactor/`, `deploy/`.
- Supprimer la branche d'étape après fusion dans `dev`.

**Commits**

- Format : `type: description courte en minuscules`.
- Types : `feat`, `fix`, `chore`, `style`, `refactor`, `docs`, `test`, `deploy`.
- Un commit doit rester lisible seul : éviter les commits fourre-tout qui mélangent
  plusieurs sujets sans rapport.

**Cycle d'une étape**

1. Partir de `dev` à jour, créer la branche de l'étape.
2. Faire trancher les choix ouverts par Mvth1s avant d'écrire du code.
3. Développer, committer par sous-tâche cohérente.
4. Vérifier le critère "Terminé quand" de l'étape (test manuel avant toute fusion, tests backend,
   Vitest et E2E verts).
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

## Décisions qui durent

| Sujet | Décision | Où |
|---|---|---|
| Liens de lecture | Le catalogue n'accepte que des sites officiels. Tout autre lien est personnel, visible de son seul auteur. Un visiteur n'en voit aucun | `CAHIER_DES_CHARGES.md` US-01, US-05 |
| Sites de scans | Aucune lecture automatique, aucun contournement de protection | Ci-dessous |
| Catalogue | Recherche à la demande chez MangaUpdates et MangaDex, pas d'import en masse | US-01 |
| Résumés français | Celui de MangaDex d'abord. Sinon, un texte rédigé pour le site, avec une mention | US-01 |
| Suivi FR et EN | Une langue de lecture par titre et une seule progression ; le dernier chapitre paru est séparé par langue. Un chapitre lu au-delà est confirmé par l'administrateur (29/12/2026) | `CLAUDE.md` section 5 |
| Comptes | Session par cookie, pas de JWT. Inscription validée par l'administrateur, pas d'e-mail envoyé | `docs/SECURITE.md` 2.6 |
| Catalogue partagé | Tout membre ajoute, seul l'administrateur modifie et supprime | US-19 |
| Historique | Une ligne par changement de progression, rien de rétroactif | `CLAUDE.md` section 5 |
| Import | La progression la plus avancée est gardée | `docs/FORMAT_EXPORT.md` |
| PWA | Écrite à la main, sans module. Aucune donnée en cache, aucune écriture hors ligne | US-14 |
| Référencement | `noindex` jusqu'à un domaine et un hébergement propres | Lancement |

### Sources du relevé

| Source | Usage | Constat |
|---|---|---|
| MangaUpdates, MangaDex | Relevé de nuit et recherche à l'ajout, par leur API | Le français y est incomplet : 92 séries sur 270 avaient un chapitre français sur MangaDex le 24/12/2026 |
| WEBTOON | Flux RSS d'une fiche qui a un lien `webtoons.com`, jamais les pages | Trois séries écartées, leur flux français s'arrête à l'épisode 6 ou 7 : Seoul Station Druid, The Greatest Estate Developer, The Last Adventurer |
| manga-scantrad | Aucun | Lecture automatique refusée par le site (`robots_disallowed`, 24/12/2026) |
| Blossom Scans, Poseidon Scans, Toonaki, Rimu Scans | Aucun | Ni flux RSS ni API documentée sur leur page d'accueil (24/12/2026) |
| AniList | Aucun | Ses conditions interdisent l'usage par un site de suivi de lecture |

---

## Au lancement

- Domaine et hébergement propres, puis référencement et mesure d'audience.
- Revoir les pages légales avant toute publicité, tout paiement ou tout outil de mesure.

## Après la 1.0.0

- Versions automatiques avec semantic-release, Husky et commitlint. Souhait de Mvth1s du 25/12/2026,
  rien à installer avant.
- Mangas, en v2 ou v3, une fois les webtoons bien finis.
- Passage sur un VPS ou un homelab avec reverse proxy (Caddy ou Nginx), avec le projet Coolify.
