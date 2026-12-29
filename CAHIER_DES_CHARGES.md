# 📖 Cahier des Charges - Le Fil des Chapitres

> Application web de suivi et gestion de lecture de webtoons.

---

## Table des matières

1. [Présentation du projet](#1-présentation-du-projet)
2. [Contexte et motivations](#2-contexte-et-motivations)
3. [Objectifs](#3-objectifs)
4. [Public cible](#4-public-cible)
5. [Périmètre du projet](#5-périmètre-du-projet)
6. [Fonctionnalités détaillées](#6-fonctionnalités-détaillées)
7. [Architecture technique](#7-architecture-technique)
8. [Schéma de base de données](#8-schéma-de-base-de-données)
9. [Design et charte graphique](#9-design-et-charte-graphique)
10. [Structure de l'application](#10-structure-de-lapplication)
11. [Exigences non-fonctionnelles](#11-exigences-non-fonctionnelles)
12. [Roadmap](#12-roadmap)
13. [Glossaire](#13-glossaire)

---

## 1. Présentation du projet

| Champ | Détail |
|---|---|
| **Nom** | Le Fil des Chapitres |
| **Type** | Application web full-stack |
| **Version actuelle** | Voir `CHANGELOG.md` |
| **Licence** | MIT |
| **Auteur** | Mvth1s |
| **Dépôt** | [GitHub](https://github.com/Mvth1s/Le-Fil-des-Chapitres) (public) |

### En une phrase

**Le Fil des Chapitres** est une application web personnelle permettant de suivre, organiser et gérer sa liste de lecture de webtoons, avec un catalogue global de titres et une progression de lecture individuelle.

---

## 2. Contexte et motivations

### Qu'est-ce qu'un webtoon ?

Un **webtoon** est une bande dessinée numérique, généralement d'origine coréenne, conçue pour être lue verticalement sur smartphone ou navigateur web. Contrairement aux mangas ou comics, les webtoons sont publiés en épisodes appelés **chapitres**, souvent de manière hebdomadaire, sur des plateformes comme Webtoon, Tapas, Manhwa ou des sites de scanlation.

### Pourquoi ce projet ?

Les outils de suivi de lecture existants (MyAnimeList, AniList, Kitsu, etc.) sont principalement orientés **anime et manga**. Ils supportent mal ou partiellement les webtoons : titres manquants, métadonnées incomplètes, impossibilité d'ajouter des œuvres non référencées.

L'objectif est de créer un outil **sur-mesure**, auto-hébergeable, centré uniquement sur les webtoons, avec la liberté d'ajouter n'importe quel titre, même ceux qui ne sont référencés nulle part.

---

## 3. Objectifs

### Objectifs principaux

- ✅ Permettre de **gérer un catalogue global** de webtoons (ajout, modification, suppression)
- ✅ Permettre de **suivre sa progression de lecture** (chapitres lus, statut, notes)
- ✅ Offrir une **interface claire et agréable** pour consulter sa liste de lecture
- ✅ Être **auto-hébergeable** via Docker pour une utilisation personnelle

### Objectifs secondaires

- ✅ Accueillir **plusieurs utilisateurs**, chacun avec sa liste
- ✅ Offrir des **statistiques de lecture** (nombre de chapitres lus, genres favoris, etc.)
- ✅ Permettre l'**import/export** de sa liste de lecture

### Ce que le projet n'est PAS

- ❌ Ce n'est pas un lecteur de webtoons (il n'affiche pas les pages des chapitres)
- ❌ Ce n'est pas un agrégateur de chapitres : il relève chaque nuit le **numéro** du dernier chapitre connu (MangaUpdates, MangaDex, flux RSS de WEBTOON), jamais les pages
- ❌ Ce n'est pas un réseau social (pas de partage, pas de commentaires publics)

---

## 4. Public cible

### Lecteurs de webtoons, en cercle restreint

Le site est d'abord l'outil quotidien de son développeur, ouvert depuis la Phase 3 à d'autres lecteurs.

- **Visiteur** : lit le catalogue et les fiches, sans compte et sans lien de lecture.
- **Membre** (`user`) : a sa liste, visible de lui seul, et peut ajouter des fiches au catalogue partagé.
- **Administrateur** (`admin`) : accepte les inscriptions, modifie et supprime les fiches, gère la corbeille.

Droits détaillés en section 6.8. L'instance reste destinée à un cercle restreint : l'offre alwaysdata Free est réservée à un usage personnel et non lucratif.

---

## 5. Périmètre du projet

### Inclus dans la Phase 1 (MVP)

| Fonctionnalité | Description |
|---|---|
| Catalogue global | Créer, modifier et supprimer des webtoons dans une bibliothèque partagée |
| Liste de lecture | Associer un webtoon à sa liste avec progression et statut |
| Recherche & filtres | Rechercher et filtrer les webtoons par genre, statut, auteur |
| Interface responsive | Utilisable sur desktop et mobile |
| Déploiement Docker | Application conteneurisée, prête à l'emploi |

### Exclu de la Phase 1

| Fonctionnalité | Raison |
|---|---|
| Authentification multi-utilisateurs | Hors MVP. Ajoutée en Phase 3 (section 6.7) |
| Notifications de nouveaux chapitres | Hors MVP. Ajouté en 0.12.0, sans scraping : message Discord après le relevé de nuit |
| Import automatique depuis Webtoon/Tapas | Hors MVP. Depuis la 0.9.0, un titre se cherche à la demande sur MangaUpdates et MangaDex ; pas d'import en masse |
| Application mobile native | Hors périmètre |

---

## 6. Fonctionnalités détaillées

> Les fonctionnalités sont décrites sous forme de **User Stories** : "En tant que [rôle], je veux [action] afin de [bénéfice]."

---

### 6.1 Catalogue global de webtoons

#### US-01 - Ajouter un webtoon au catalogue

> En tant qu'utilisateur, je veux ajouter un nouveau webtoon au catalogue afin de pouvoir ensuite le suivre dans ma liste de lecture.

**Parcours en deux étapes :**
1. Chercher le titre sur MangaUpdates et MangaDex. Un titre déjà au catalogue est signalé.
2. Vérifier la fiche trouvée, puis l'ajouter, avec en option son statut de lecture et son lien personnel.

La recherche du catalogue mène aussi à cet ajout : sous les résultats, un membre peut chercher le même titre au-delà du catalogue. Si le titre est introuvable, la fiche se remplit à la main.

**Champs de la fiche :**
- Titre et auteur (obligatoires)
- Genres (optionnel, sélection multiple dans une liste fermée)
- Nombre total de chapitres (optionnel, modifiable ensuite)
- Liens officiels (optionnel, 10 au plus, sites de `backend/app/services/official_sites.ts`, chacun avec sa langue)
- Image de couverture (optionnel) : URL `https` externe, ou fichier envoyé depuis l'appareil (JPEG, PNG, WebP, GIF ou AVIF, 4 Mo au plus), converti en WebP
- Résumé en français et en anglais (optionnel). Un résumé français rédigé pour le site porte une mention, et laisse la place à celui de MangaDex dès qu'il existe
- Artiste, pays d'origine, dates de publication, dernier chapitre en français et en anglais (optionnel)
- Statut de publication (par défaut `En cours de parution`), jour et fréquence de parution (optionnels)

**Règles métier :**
- Le titre doit être unique dans le catalogue
- Le lien personnel n'entre jamais dans la fiche partagée : il va dans la liste du membre (US-05)
- Couverture envoyée (étape 21) : le type est contrôlé sur le contenu du fichier, pas sur son extension (un fichier texte renommé en `.jpg` est refusé). L'image est convertie en WebP, 600 px de large au plus (1 200 px de haut), sans agrandissement ni métadonnées, pour environ 100 Ko. À la création, le fichier part après l'enregistrement du webtoon ; si son envoi échoue, le webtoon est gardé et la couverture se renvoie depuis la page de modification. Une nouvelle couverture remplace et supprime l'ancienne.

---

#### US-02 - Modifier un webtoon du catalogue

> En tant qu'administrateur, je veux modifier les informations d'un webtoon existant afin de les maintenir à jour (ex : nouveau nombre de chapitres total).

**Champs modifiables :** tous les champs définis lors de la création.

**Droits (étape 25) :** réservé à l'administrateur, titres alternatifs et couverture compris. Exception : le créateur d'une fiche peut envoyer sa couverture dans les 15 minutes qui suivent la création (formulaire d'ajout). Voir la section 6.8.

---

#### US-03 - Supprimer un webtoon du catalogue

> En tant qu'administrateur, je veux supprimer un webtoon du catalogue afin de le retirer, tout en pouvant annuler une erreur pendant 30 jours.

**Règles métier :**
- Réservé à l'administrateur, comme la page Corbeille, la restauration et la suppression définitive (étape 25)
- Une confirmation explicite est demandée avant suppression
- La suppression déplace le webtoon dans la corbeille (suppression douce, étape 19) : il disparaît du catalogue, de la liste de lecture et des statistiques, mais ses entrées de lecture, leur historique, leurs tags et ses titres alternatifs sont conservés
- Un message « Déplacé dans la corbeille » propose « Annuler », qui restaure immédiatement le webtoon
- Depuis la page Corbeille, le webtoon peut être restauré à l'identique (progression, note, historique, tags) ou supprimé définitivement (confirmation, suppression en cascade des entrées de lecture associées)
- Les webtoons en corbeille depuis 30 jours sont supprimés définitivement et automatiquement
- La restauration est refusée si l'un de ses titres (principal ou alternatif, forme normalisée) est entre-temps utilisé par un autre webtoon du catalogue

---

#### US-04 - Consulter le catalogue

> En tant qu'utilisateur, je veux consulter la liste de tous les webtoons du catalogue afin d'avoir une vue d'ensemble des titres disponibles.

**Fonctionnalités de l'affichage :**
- Vue grille (cartes visuelles avec couverture)
- Vue liste (tableau compact)
- Tri par : titre (A-Z), date d'ajout, nombre de chapitres
- Filtres par : genre, thème, public, pays, statut de lecture, auteur
- Carte : drapeau du pays d'origine et, avec un compte, bouton « Lire » (lien français d'abord)

---

### 6.2 Liste de lecture personnelle

#### US-05 - Ajouter un webtoon à ma liste de lecture

> En tant qu'utilisateur, je veux ajouter un webtoon du catalogue à ma liste de lecture afin de suivre ma progression.

**Champs associés à la lecture :**
- Statut (obligatoire) : `En cours` / `Terminé` / `En pause` / `Abandonné` / `À lire`
- Chapitres lus (obligatoire, par défaut 0)
- Note personnelle sur 10 (optionnel)
- Commentaire / avis personnel (optionnel)
- Lien de lecture personnel (optionnel), visible de lui seul, l'administrateur n'y a pas accès
- Date de début de lecture (optionnel, auto-remplie)
- Date de fin de lecture (optionnel, auto-remplie si statut = Terminé)

---

#### US-06 - Mettre à jour ma progression

> En tant qu'utilisateur, je veux mettre à jour rapidement le nombre de chapitres lus afin de garder ma progression à jour sans effort.

**Fonctionnalités :**
- Bouton `+1 chapitre` directement sur la carte (sans ouvrir un formulaire)
- Champ de saisie directe du numéro de chapitre actuel
- Mise à jour automatique du statut si `chapitres lus = chapitres totaux` et que la série est terminée (statut de publication `finished`) → passe à `Terminé`. Une série en cours, en pause ou annulée reste `En cours` : être à jour n'est pas avoir fini.
- Série non terminée : le nombre de chapitres du catalogue = chapitres parus connus, informatif. Le `+1 chapitre` reste proposé une fois ce nombre atteint et peut le dépasser (affiché `Ch. 12 (10 parus)`, barre de progression plafonnée à 100 %), sans modifier le catalogue. Série terminée : pas de `+1` au-delà du total, mais une valeur saisie peut le dépasser.
- Langue de lecture, français ou anglais, modifiable à tout moment sur la fiche et dans la liste. Une seule progression ; les chapitres à lire sont comptés dans cette langue, ou dans l'autre si son dernier chapitre est inconnu.
- Chapitre lu au-delà du dernier connu dans cette langue : signalé à l'administrateur, sans pseudo, page « Fiches à vérifier ». Confirmer met la fiche à jour pour tous ; refuser ne vaut que pour ce nombre.

---

#### US-07 - Modifier les informations de lecture

> En tant qu'utilisateur, je veux modifier le statut, la note ou le commentaire d'un webtoon de ma liste afin de les maintenir à jour.

**Fonctionnalités :**
- Les dates de début et de fin, la note et le commentaire peuvent aussi être modifiés ou effacés
- Note de 0 à 10 par pas de 0,5
- Modification sur place dans le bloc « Ma liste » de la fiche, ou par le crayon d'une carte de la liste ; toucher la carte ouvre la fiche
- Au retour d'une fiche, la liste garde son onglet, sa recherche, ses filtres, son tri et sa position

---

#### US-08 - Retirer un webtoon de ma liste de lecture

> En tant qu'utilisateur, je veux retirer un webtoon de ma liste de lecture sans le supprimer du catalogue afin de gérer ma liste sans perdre les informations du titre.

---

### 6.3 Recherche et filtres

#### US-09 - Rechercher un webtoon

> En tant qu'utilisateur, je veux rechercher un webtoon par son titre ou son auteur afin de le retrouver rapidement dans le catalogue ou dans ma liste.

**Fonctionnalités :**
- Recherche en temps réel (au fur et à mesure de la saisie)
- Recherche insensible à la casse et aux accents
- Recherche du catalogue étendue aux titres alternatifs (étape 16 de la roadmap)
- Aperçu dans le header dès la première lettre : six fiches au plus avec couverture, titre et auteur, progression et `+1 chapitre` si le titre est dans ma liste. Un titre absent peut être ajouté depuis l'aperçu

---

#### US-10 - Filtrer et trier

> En tant qu'utilisateur, je veux filtrer ma liste de lecture par statut, genre ou note afin d'afficher uniquement les webtoons qui m'intéressent.

**Filtres disponibles :**
- Statut de lecture (En cours, Terminé, En pause, Abandonné, À lire)
- Genre(s)
- Note (ex : uniquement les webtoons notés 8 ou plus)

**Tris disponibles :**
- Titre (A-Z / Z-A)
- Date d'ajout (récent / ancien)
- Note (croissant / décroissant)
- Progression (% de chapitres lus)
- Chapitres à lire (les plus gros retards d'abord, lectures en cours ou en pause)

---

### 6.4 Statistiques

#### US-11 - Consulter ses statistiques de lecture

> En tant qu'utilisateur, je veux voir un résumé de mes statistiques afin de visualiser mon activité de lecture.

**Statistiques affichées :**
- Nombre total de webtoons dans la liste
- Répartition par statut (graphique)
- Total de chapitres lus
- Genres les plus lus (top 3)
- Webtoons les mieux notés (top 5)
- Genres explorés, calendrier d'activité sur 12 mois, séries de jours, chapitres du mois (étape 15)

### 6.5 Mes données (Phase 2)

#### US-12 - Exporter et importer mes données

> En tant qu'utilisateur, je veux exporter ma liste de lecture et pouvoir la réimporter afin de ne jamais perdre mes données et de les consulter dans un tableur.

**Fonctionnalités :**
- Export JSON complet (titres lus, progression, notes, commentaires, dates, tags, historique), réimportable
- Export CSV d'une ligne par titre, lisible dans Excel ou LibreOffice Calc (UTF-8, séparateur point-virgule)
- Import d'un export JSON en deux temps : aperçu des ajouts, mises à jour, titres inchangés, conflits et erreurs, puis confirmation
- En cas de titre déjà présent dans la liste, la progression la plus avancée est gardée
- Rien n'est modifié si une seule entrée est en erreur ; un second import du même fichier ne change rien
- Les couvertures envoyées (fichiers) ne sont pas dans l'export : seul leur chemin y figure, ignoré à l'import (avertissement). Les URL externes sont exportées et réimportées

### 6.6 Confort de lecture (Phase 2)

#### US-13 - Choisir le thème clair ou sombre

> En tant qu'utilisateur, je veux choisir un thème sombre afin de lire confortablement le soir, sans perdre l'identité douce et chaleureuse de l'application.

**Fonctionnalités :**
- Choix « Clair », « Sombre » ou « Système » dans le menu du compte, ou dans un menu à part pour un visiteur ; « Clair » par défaut
- « Système » suit la préférence du système d'exploitation en direct
- Le choix est mémorisé dans le navigateur et réappliqué au rechargement, sans flash du thème clair ; les autres onglets ouverts suivent le changement
- Toutes les pages restent lisibles dans les deux thèmes (contraste AA vérifié par calcul)

#### US-14 - Installer l'application sur mon téléphone

> En tant qu'utilisateur, je veux ouvrir Le Fil des Chapitres depuis l'écran d'accueil de mon téléphone, sans barre de navigateur, afin de noter un chapitre lu en deux gestes.

**Fonctionnalités :**
- Application installable (manifeste, icônes dont une icône adaptative « maskable », couleurs du thème clair, affichage `standalone`) ; elle s'ouvre sur « Ma liste »
- Raccourci d'application « Reprendre ma lecture » (appui long sur l'icône) vers la liste filtrée sur les lectures en cours (`/liste?statut=reading`)
- Service worker limité à l'interface (fichiers de l'application, polices, icônes, page hors ligne) : les données (`/api/**`, couvertures comprises) et les pages ne sont jamais mises en cache
- Hors ligne : une navigation affiche une page « Pas de connexion » quand l'appareil se sait hors ligne (sinon, page d'erreur du navigateur) ; une progression (+1) est refusée avec le message « Pas de connexion : la progression n'a pas été enregistrée. » et la valeur affichée ne change pas. Aucune écriture n'est mise en attente
- Sans session (étape 24), l'application installée s'ouvre sur la page de connexion, puis revient sur « Ma liste » (ou la liste filtrée du raccourci) une fois connecté

#### US-20 - Choisir la langue du site

> En tant que visiteur, je veux lire le site en français ou en anglais.

**Fonctionnalités :**
- Choix dans un menu de l'en-tête (drapeau et nom de la langue), mémorisé dans un cookie ; à la première visite, langue du navigateur (français, sinon anglais)
- Interface, genres, dates et messages d'erreur traduits

### 6.7 Comptes (Phase 3)

#### US-15 - M'inscrire

> En tant que visiteur, je veux créer mon compte afin d'avoir ma propre liste de lecture.

**Fonctionnalités :**
- Sans invitation : la demande, avec un mot de présentation facultatif, attend l'accord de l'administrateur sur la page `/demandes`. 20 demandes en attente au plus, effacées après 30 jours sans réponse ; la connexion est refusée d'ici là
- L'administrateur crée une invitation avec `node ace user:invite` (option `--email` pour la réserver à une adresse) et transmet lui-même le lien `/inscription?token=...` : pas d'envoi d'e-mail en 1.0.0
- Une invitation sert une seule fois et expire après 7 jours ; un lien inconnu, expiré ou déjà utilisé affiche le même message
- Formulaire : pseudo (3 à 30 caractères : lettres sans accent, chiffres, point, tiret, tiret bas ; unique sans tenir compte de la casse), adresse e-mail (unique sans tenir compte de la casse), mot de passe (12 à 128 caractères) et sa confirmation
- Le compte créé sur invitation est connecté aussitôt

#### US-16 - Me connecter et me déconnecter

> En tant qu'utilisateur, je veux me connecter avec mon pseudo ou mon adresse e-mail afin de retrouver ma liste, et me déconnecter sur un appareil partagé.

**Fonctionnalités :**
- Connexion par pseudo ou adresse e-mail (sans tenir compte de la casse) et mot de passe ; en cas d'échec, toujours le même message « Identifiants invalides », que le compte existe ou non
- La session dure 14 jours sans activité (expiration glissante), 90 jours au plus, y compris dans l'application installée
- Le catalogue et ses fiches se lisent sans compte, sans le lien de lecture ni aucune action ; l'accueil renvoie alors vers le catalogue
- Toute autre page demande une session : sans session, redirection vers la connexion puis retour sur la page demandée (chemin interne uniquement)
- Rond de profil aux initiales du pseudo dans l'en-tête, qui ouvre un menu (compte, demandes d'inscription pour l'administrateur, thème, « Se déconnecter ») ; après déconnexion, plus aucune donnée n'est accessible

#### US-17 - Réinitialiser mon mot de passe

> En tant qu'utilisateur qui a oublié son mot de passe, je veux en choisir un nouveau à partir d'un lien afin de retrouver l'accès à mon compte.

**Fonctionnalités :**
- L'administrateur crée le lien avec `node ace user:reset-password <e-mail ou pseudo>` et le transmet lui-même (pas d'envoi d'e-mail en 1.0.0)
- Le lien `/reinitialisation?token=...` sert une seule fois et expire après 1 heure ; l'utiliser consomme aussi les autres liens encore valides du compte et ferme toutes les sessions ouvertes du compte
- Le jeton est retiré de la barre d'adresse dès l'ouverture de la page (comme pour l'invitation)
- Après le changement, retour à la page de connexion avec un message de confirmation

### 6.8 Isolation et droits (Phase 3, étape 25)

#### US-18 - Garder mes données pour moi

> En tant qu'utilisateur, je veux que ma liste, ma progression, mon historique, mes tags et mes statistiques ne soient visibles que par moi afin de partager l'instance sans rien exposer.

**Règles :**
- Toutes les données de lecture sont filtrées par le compte connecté : liste, « Nouveaux chapitres », progression, historique, tags (et leurs associations), export, import, statistiques et activité
- L'identifiant d'une donnée d'un autre compte répond 404, exactement comme un identifiant inconnu (jamais 403) : rien n'est révélé de son existence
- Le catalogue reste partagé : une fiche de webtoon (`GET /api/webtoons/:id`) ne contient aucune donnée de liste
- L'administrateur n'a pas accès aux listes des autres comptes
- L'import n'écrit que dans les données du compte connecté ; deux comptes peuvent avoir un tag du même nom

#### US-19 - Contribuer au catalogue partagé

> En tant qu'utilisateur, je veux ajouter un webtoon absent du catalogue, avec sa couverture, afin de le suivre ; en tant qu'administrateur, je veux être seul à pouvoir modifier ou supprimer une fiche que d'autres lisent.

**Rôles :** `user` (défaut de toute inscription) et `admin`. Le rôle se change uniquement en ligne de commande : `node ace user:role <pseudo> <admin|user>`. Le dernier administrateur ne peut pas être rétrogradé.

| Action | `user` | `admin` |
|---|---|---|
| Lire le catalogue, vérifier un doublon, lire les genres | Oui | Oui |
| Ajouter un webtoon (formulaire ou import) | Oui | Oui |
| Envoyer la couverture d'une fiche | Seulement le créateur, dans les 15 minutes après la création | Oui |
| Modifier une fiche (titres alternatifs compris) | Non (403) | Oui |
| Retirer une couverture | Non (403) | Oui |
| Mettre en corbeille, restaurer, voir la corbeille, supprimer définitivement | Non (403) | Oui |
| Import : webtoon trouvé seulement dans la corbeille | Erreur dans le rapport, rien n'est restauré ni recréé | Restauré |

**Règles :**
- Les droits sont appliqués par le backend ; l'interface masque en plus les boutons Modifier, Supprimer, Corbeille et le changement de couverture pour un compte `user`, et affiche « Action réservée à l'administrateur » si le backend refuse
- Accès direct à `/catalogue/corbeille` ou `/catalogue/:id/edit` par un compte `user` : retour au catalogue ou à la fiche, avec le même message
- Le créateur d'une fiche est enregistré (`created_by`) pour cette seule règle ; il n'est jamais affiché ni renvoyé par l'API

---

## 7. Architecture technique

### Vue d'ensemble

![Architecture de production : Vercel, alwaysdata, GitHub Actions et sources externes](docs/schemas/architecture.excalidraw.svg)

En local, tous les services tournent dans Docker.

### Stack technologique

| Couche | Technologie | Version | Rôle |
|---|---|---|---|
| **Frontend** | Nuxt 4 | 4.x | Framework Vue.js avec SSR, routing, et gestion d'état |
| **UI** | Vue 3 | 3.x | Composants réactifs |
| **Backend** | AdonisJS | 7.x (Node.js 24) | Framework Node.js MVC, gestion des routes API |
| **ORM** | Lucid (natif Adonis) | 22.x | Communication avec PostgreSQL en TypeScript |
| **Base de données** | PostgreSQL | 17.x | Stockage relationnel des données |
| **Conteneurisation** | Docker + Docker Compose | - | Déploiement et isolation des services |
| **Langage** | TypeScript | 5.x | Typage statique côté frontend et backend |

### Justification des choix

**Nuxt 4** : SSR natif, routing intégré, excellent support TypeScript, adapté à une application de taille moyenne avec des pages de listes et des formulaires.

**AdonisJS** : Framework structuré (MVC) qui impose de bonnes pratiques sans être aussi complexe que NestJS. Inclut nativement : ORM (Lucid), validation, gestion des migrations, authentification. Idéal pour un développeur junior qui veut construire proprement.

**Lucid ORM** : ORM natif d'AdonisJS. Intégré nativement, pas besoin d'un outil supplémentaire comme Prisma. Fait exactement ce dont le projet a besoin.

**PostgreSQL** : Base de données relationnelle robuste, référence de l'industrie, parfaitement adaptée aux données structurées du projet (webtoons, genres, listes).

**Docker + Docker Compose** : Permet de lancer l'application complète (frontend, backend, base de données) avec une seule commande, sur n'importe quelle machine. Indispensable pour l'auto-hébergement.

### Hébergement de production

| Service | Plateforme | Détail |
|---|---|---|
| Frontend | Vercel Hobby | Région `cdg1`, déploiement par l'intégration Git native |
| Backend | alwaysdata, offre Free | Site Node.js (1 Go disque, 256 Mo RAM, usage personnel non lucratif) |
| Base de données | PostgreSQL alwaysdata | Même compte que le backend |

**Protection de l'instance publique.** Le navigateur ne parle qu'au frontend. Toutes les requêtes `/api/**` passent par une route serveur Nitro (proxy) qui les relaie au backend en ajoutant un en-tête `X-Api-Key`. Le proxy refuse les écritures envoyées par un autre site (`Sec-Fetch-Site: cross-site`, `403`). Le site n'est pas référencé (`noindex`) tant qu'il n'a pas son propre domaine. Le backend exige `X-Api-Key` en production. `GET /health` est public et n'expose aucune information sensible.

**Authentification des utilisateurs (étape 24).** Session par cookie, pas de JWT : le navigateur ne parle qu'au frontend (même origine), aucun jeton n'est stocké côté navigateur. Paquets officiels `@adonisjs/session` (store base de données, table `sessions`) et `@adonisjs/auth` (guard session). Cookie `lfdc_session` : `HttpOnly`, `SameSite=Lax`, `Secure` en production, sans `Domain`, identifiant signé avec `APP_KEY`, expiration glissante de 14 jours. Le proxy Nitro transmet au backend le seul cookie de session et relaie chaque `Set-Cookie` au navigateur sans attribut `Domain`. Toute route `/api/**` exige une session (`401` JSON sinon), sauf la connexion, l'inscription, la réinitialisation du mot de passe et la lecture du catalogue ; `X-Api-Key` reste exigé en plus en production.

Détails opérationnels : `docs/DEPLOIEMENT.md` et `docs/SECURITE.md`.

---

## 8. Schéma de base de données

### Modèle conceptuel

Le projet repose sur une séparation claire entre :
- Le **catalogue global** : les webtoons qui existent indépendamment de tout utilisateur
- La **liste de lecture** : la relation entre un utilisateur et un webtoon, avec sa progression personnelle

![Schéma de la base : comptes, données de chaque utilisateur, catalogue partagé](docs/schemas/base-de-donnees.excalidraw.svg)

### Détail des tables

#### Table `users`

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `username` | VARCHAR(50) | NOT NULL, UNIQUE ; unique sans casse (index `lower(username)`) | Pseudo, 3 à 30 caractères à l'inscription |
| `email` | VARCHAR(254) | NULL ; unique sans casse (index `lower(email)`) | Adresse e-mail, en minuscules. NULL pour le compte créé avant l'étape 24 |
| `password` | VARCHAR(255) | NOT NULL | Mot de passe haché (scrypt, hasher configuré dans `config/hash.ts`) |
| `role` | VARCHAR(10) | NOT NULL, défaut `user`, CHECK (`user`, `admin`) | Rôle sur le catalogue partagé (étape 25), changé par `node ace user:role` |
| `pending_since` | TIMESTAMP | NULL | Date de la demande d'inscription ; NULL une fois le compte accepté |
| `signup_note` | VARCHAR(200) | NULL | Mot de présentation de la demande |
| `created_at` | TIMESTAMP | NOT NULL | Date de création |
| `updated_at` | TIMESTAMP | NOT NULL | Date de dernière modification |

> **Note :** En production, le premier compte est créé par un seeder de bootstrap idempotent (`APP_OWNER_USERNAME`, `APP_OWNER_PASSWORD`, seulement si la table est vide), qui garantit aussi le référentiel des genres et s'exécute à chaque déploiement. Les comptes suivants s'inscrivent avec l'accord de l'administrateur ou sur invitation. Rôle (étape 25) : ce premier compte est créé `admin` ; sur une base existante, la migration donne `admin` au compte le plus ancien, et à lui seul, si aucun admin n'existe.

#### Tables de l'authentification (étape 24)

| Table | Colonnes | Rôle |
|---|---|---|
| `sessions` | `id` (PK, identifiant porté par le cookie), `data` (TEXT, signé), `user_id` (UUID, FK `users` en cascade, indexé), `expires_at` (indexé) | Sessions du store base de données de `@adonisjs/session`. `user_id` rattache la session au compte (fermeture des sessions du compte) |
| `invitations` | `id` (UUID), `token_hash` (SHA-256 hex, UNIQUE), `email` (NULL), `expires_at`, `used_at` (NULL), `created_at` | Invitations à l'inscription, 7 jours, usage unique ; jamais le jeton en clair |
| `password_resets` | `id` (UUID), `token_hash` (SHA-256 hex, UNIQUE), `user_id` (FK `users` en cascade, indexé), `expires_at`, `used_at` (NULL), `created_at` | Liens de réinitialisation, 1 heure, usage unique ; jamais le jeton en clair |

---

#### Table `webtoons`

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `title` | VARCHAR(255) | NOT NULL, UNIQUE | Titre du webtoon |
| `author` | VARCHAR(255) | NOT NULL | Nom de l'auteur |
| `description_fr`, `description_en` | TEXT | NULLABLE | Résumé par langue ; la fiche affiche le français s'il existe |
| `description_fr_by_site` | BOOLEAN | NOT NULL, DEFAULT false | Résumé français rédigé pour le site : mention sur la fiche, remplacé par celui de MangaDex dès qu'il existe |
| `mangaupdates_id`, `mangadex_id` | VARCHAR | NULLABLE | Sources suivies par le relevé de nuit, identifiant tiré de leur adresse |
| `description` | TEXT | NULLABLE | Ancienne description unique, inutilisée depuis la 0.9.0, gardée pour un retour arrière |
| `cover_url` | VARCHAR(500) | NULLABLE | URL `https` externe, ou chemin d'une couverture envoyée (`/api/covers/<uuid>.webp`) |
| `chapters_total` | INTEGER | NULLABLE | Nombre total de chapitres ; pour une série non terminée, chapitres parus connus (informatif, dépassable par la progression) ou NULL. Monté chaque nuit au plus grand de `latest_chapter_fr` et `latest_chapter_en`, jamais baissé |
| `artist` | VARCHAR(255) | NULLABLE | Artiste, quand il est connu |
| `origin_country` | ENUM | NULLABLE | Pays d'origine, code à deux lettres (`KR`, `CN`, `JP`...) |
| `release_start`, `release_end` | VARCHAR(10) | NULLABLE | Premier et dernier chapitre : `AAAA`, `AAAA-MM` ou `AAAA-MM-JJ` selon la précision connue |
| `latest_chapter_fr`, `latest_chapter_en` | INTEGER | NULLABLE | Dernier chapitre connu par langue. La progression du lecteur reste unique |
| `synced_at` | TIMESTAMP | NULLABLE | Dernier passage de `webtoons:sync`, jamais renvoyé |
| `normalized_title` | VARCHAR(255) | NOT NULL, INDEX | Forme normalisée du titre (anti-doublon), remplie par le modèle |
| `publication_status` | ENUM | NOT NULL, défaut `ongoing` | `ongoing` / `hiatus` / `finished` / `cancelled` : état de la série chez l'éditeur |
| `release_day` | SMALLINT | NULLABLE, CHECK 0 à 6 | Jour de parution habituel, 0 = lundi ... 6 = dimanche |
| `release_frequency` | ENUM | NULLABLE | `weekly` / `biweekly` / `monthly` / `irregular` |
| `created_at` | TIMESTAMP | NOT NULL | Date d'ajout au catalogue |
| `updated_at` | TIMESTAMP | NOT NULL | Date de dernière modification |
| `deleted_at` | TIMESTAMP | NULLABLE, INDEX | Date de mise en corbeille ; NULL = webtoon actif |
| `created_by` | UUID | NULLABLE, FK `users` ON DELETE SET NULL, INDEX | Compte qui a créé la fiche (étape 25) ; NULL pour les fiches antérieures. Jamais renvoyé par l'API |

> Auteur de la fiche (étape 25) : `created_by` n'est ni une donnée de progression ni une appartenance. La fiche reste partagée, aucune lecture du catalogue n'est filtrée par cette colonne ; elle sert seulement à autoriser l'envoi de la couverture par son créateur pendant 15 minutes. Les fiches existantes gardent NULL (auteur inconnu) plutôt que d'être attribuées à l'administrateur.

> Corbeille (étape 19) : l'unicité de `title` est un index unique partiel `webtoons_title_active_unique` (`WHERE deleted_at IS NULL`) et non plus une contrainte UNIQUE pleine : un titre en corbeille ne bloque pas la recréation du même titre. L'unicité normalisée (validators, `check-duplicate`) ignore aussi les webtoons en corbeille. Toutes les lectures excluent les webtoons en corbeille et les entrées de liste qui les référencent (scopes Lucid `Webtoon.active` et `UserWebtoon.visible`, condition `deleted_at IS NULL` dans le SQL brut des statistiques). Le rollback de la migration supprime d'abord définitivement les webtoons en corbeille, sans quoi la contrainte UNIQUE pleine ne pourrait pas être recréée.

> Rythme de parution (étape 17) : données du titre, partagées, sur `webtoons` et non sur `user_webtoons`. La migration a mis `finished` aux webtoons existants dont `chapters_total` était renseigné (comportement inchangé pour eux) et `ongoing` aux autres ; les nouveaux webtoons sont `ongoing` par défaut. Seul `finished` déclenche le passage automatique en `completed`.

> Normalisation (`backend/app/services/title_normalizer.ts`) : NFD, retrait des accents latins (U+0300 à U+036F), NFC, minuscules, apostrophes retirées, autre ponctuation remplacée par un espace, espaces réduits. Faite dans le code plutôt qu'avec l'extension PostgreSQL `unaccent`. `normalized_title` n'a pas de contrainte UNIQUE en base : l'unicité normalisée des titres est vérifiée uniquement par les validators (`create_webtoon`, `update_webtoon`), pour deux raisons. Des titres déjà en production avant l'étape 16 peuvent coïncider une fois normalisés, et une contrainte ferait échouer la migration. Surtout, la règle porte sur deux tables (titre principal de `webtoons` et titres de `webtoon_titles`), ce qu'une contrainte UNIQUE ne sait pas exprimer. Conséquence acceptée pour un cercle restreint : deux requêtes simultanées pourraient passer la vérification ; seules `title` (unicité exacte parmi les webtoons actifs, index unique partiel depuis l'étape 19) et (`webtoon_id`, `normalized_title`) sont garanties par la base.

---

#### Table `webtoon_links` (liens officiels)

> Depuis le lot « liens et crédits », les liens d'autres sites sont dans `archived_webtoon_links` (mêmes colonnes), que l'API ne lit jamais. Table à supprimer quand Mvth1s aura repris ce qu'il veut garder.

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `webtoon_id` | UUID | FK → webtoons.id, NOT NULL, ON DELETE CASCADE | Webtoon concerné |
| `url` | VARCHAR(500) | NOT NULL, UNIQUE avec `webtoon_id` | Adresse `http` ou `https` |
| `language` | ENUM | NOT NULL | `fr` / `en` / `ko` / `ja` / `zh` / `other` |
| `position` | INTEGER | NOT NULL | Ordre d'affichage, 0 = lien principal |

> Renvoyés aux seuls comptes connectés (`links`, dans l'ordre). 10 liens au plus par webtoon. Une modification qui envoie `links` remplace la liste entière.

---

#### Table `webtoon_titles` (titres alternatifs)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `webtoon_id` | UUID | FK → webtoons.id, NOT NULL, ON DELETE CASCADE | Webtoon concerné |
| `title` | VARCHAR(255) | NOT NULL | Titre alternatif (titre original, traduction) |
| `language` | ENUM | NOT NULL | `fr` / `en` / `ko` / `ja` / `other` |
| `normalized_title` | VARCHAR(255) | NOT NULL, INDEX | Forme normalisée du titre, remplie par le modèle |
| `created_at` | TIMESTAMP | NOT NULL | Date de création |
| `updated_at` | TIMESTAMP | NOT NULL | Date de dernière modification |

> Donnée du catalogue, partagée (aucun `user_id`). Contrainte UNIQUE sur (`webtoon_id`, `normalized_title`). Un titre alternatif ne peut pas avoir la même forme normalisée que le titre principal ou un titre alternatif d'un autre webtoon (422).

---

#### Table `genres`

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `name` | VARCHAR(100) | NOT NULL, UNIQUE | Nom du genre (ex : "Romance") |
| `slug` | VARCHAR(100) | NOT NULL, UNIQUE | Version URL du nom (ex : "romance") |
| `kind` | ENUM | NOT NULL | `genre` / `public` / `theme` |

**Référentiel (70) :** 23 genres (Action, Romance, Fantasy...), 6 publics (Ecchi, Josei, Mature, Seinen, Shojo, Shonen) et 41 thèmes (Murim, Régression, Donjons...). Liste complète : `backend/database/seeders/genre_seeder.ts`.

---

#### Table `webtoon_genres` (table de jonction)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `webtoon_id` | UUID | FK → webtoons.id | Référence au webtoon |
| `genre_id` | UUID | FK → genres.id | Référence au genre |

> Clé primaire composite : (`webtoon_id`, `genre_id`)

---

#### Table `user_webtoons` (liste de lecture)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `user_id` | UUID | FK → users.id, NOT NULL | Référence à l'utilisateur |
| `webtoon_id` | UUID | FK → webtoons.id, NOT NULL | Référence au webtoon |
| `status` | ENUM | NOT NULL | `reading` / `completed` / `on_hold` / `dropped` / `plan_to_read` |
| `chapters_read` | INTEGER | NOT NULL, DEFAULT 0 | Nombre de chapitres lus |
| `rating` | DECIMAL(3,1) | NULLABLE | Note de 0.0 à 10.0 |
| `comment` | TEXT | NULLABLE | Avis ou commentaire personnel |
| `personal_link` | VARCHAR(500) | NULLABLE | Lien de lecture noté par le membre, renvoyé à lui seul |
| `reading_language` | VARCHAR(2) | NOT NULL, DEFAULT `fr` | Langue de lecture : `fr` ou `en` |
| `dismissed_chapter` | INTEGER | NULLABLE | Nombre de chapitres lus refusé par l'administrateur, jamais renvoyé. Effacé si la langue change |
| `started_at` | DATE | NULLABLE | Date de début de lecture |
| `finished_at` | DATE | NULLABLE | Date de fin de lecture |
| `created_at` | TIMESTAMP | NOT NULL | Date d'ajout à la liste |
| `updated_at` | TIMESTAMP | NOT NULL | Date de dernière mise à jour |

> Contrainte UNIQUE sur (`user_id`, `webtoon_id`) : un utilisateur ne peut ajouter un webtoon qu'une seule fois à sa liste.

---

#### Table `reading_logs` (historique de lecture)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `user_webtoon_id` | UUID | FK → user_webtoons.id, NOT NULL, ON DELETE CASCADE | Entrée de liste concernée |
| `chapters_before` | INTEGER | NOT NULL | Chapitres lus avant le changement |
| `chapters_after` | INTEGER | NOT NULL | Chapitres lus après le changement |
| `created_at` | TIMESTAMPTZ | NOT NULL | Date du changement |

> Une ligne par appel qui change réellement `chapters_read` (hausse ou baisse), écrite dans la même transaction que la mise à jour de l'entrée. Rattachée à `user_webtoons`, jamais à `webtoons` (donnée de suivi personnelle). Index sur (`user_webtoon_id`, `created_at`, `id`) pour l'historique paginé.

---

#### Table `tags` (tags personnels)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `id` | UUID | PK, NOT NULL | Identifiant unique |
| `user_id` | UUID | FK → users.id, NOT NULL, ON DELETE CASCADE | Propriétaire du tag |
| `name` | VARCHAR(40) | NOT NULL | Nom du tag (ex : "Relecture") |
| `color` | ENUM | NOT NULL | `primary` / `blue` / `rose` / `beige` / `accent` (couleurs de la charte) |
| `created_at` | TIMESTAMP | NOT NULL | Date de création |
| `updated_at` | TIMESTAMP | NOT NULL | Date de dernière modification |

> Index unique sur (`user_id`, `lower(name)`) : un nom une seule fois par utilisateur, sans tenir compte de la casse ("Relecture" et "relecture" sont le même tag). 50 tags au plus par utilisateur. Donnée de l'utilisateur : aucun lien avec `webtoons`.

---

#### Table `user_webtoon_tags` (jonction tags / liste de lecture)

| Colonne | Type | Contraintes | Description |
|---|---|---|---|
| `user_webtoon_id` | UUID | FK → user_webtoons.id, ON DELETE CASCADE | Entrée de la liste de lecture |
| `tag_id` | UUID | FK → tags.id, ON DELETE CASCADE | Tag attribué |

> Clé primaire composite : (`user_webtoon_id`, `tag_id`), index sur `tag_id`. Supprimer un tag le retire des entrées sans toucher aux entrées ; retirer une entrée de la liste efface ses associations sans toucher aux tags. Le tag et l'entrée appartiennent au même utilisateur (vérifié par l'API).

---

## 9. Design et charte graphique

### Identité visuelle

| Élément | Détail |
|---|---|
| **Logo** | Pile de livres stylisés traversés par un fil doré sinueux |
| **Slogan visuel** | Webtoon Tracker |
| **Style général** | Minimaliste, doux, éditorial, chaleureux |

### Palette de couleurs

Tokens définis dans `frontend/app/assets/css/main.css`, issus du UI kit.

**Teintes de la charte**

| Token | Hex | Rôle |
|---|---|---|
| `--color-primary` | `#8B9B6A` | Vert olive, actions principales |
| `--color-blue` | `#8FAEC5` | Bleu poudré |
| `--color-rose` | `#C89BA5` | Rose poudré |
| `--color-beige` | `#D4C4A0` | Beige chaud |
| `--color-accent` | `#C9A96E` | Fil doré |
| `--color-text` | `#3D3B2F` | Texte principal |
| `--color-text-muted` | `#8B8B7A` | Gris chaud (3,26:1 sur le fond : jamais pour du texte) |
| `--color-bg` | `#FAF8F4` | Fond principal |

`--color-text-muted` n'est jamais utilisé pour du texte, dans aucun des deux thèmes : il est
réservé aux icônes et pastilles décoratives.

**Nuances et teintes**

| Famille | Nuance sombre (survol, appui) | Teinte claire (surfaces, tags) |
|---|---|---|
| Primary | `#7A8A59` | `#E4E9D8` |
| Blue | `#7E9DB4` | `#E0E9F0` |
| Rose | `#B78A94` | `#F1DFE3` |
| Beige | `#C3B38F` | `#F0E9D6` |
| Accent | `#B4955B` | `#EFE2C5` |

**Neutres chauds**

| Token | Hex | Rôle |
|---|---|---|
| `--color-text-soft` | `#4F4D41` | Encre douce |
| `--color-line` | `#E6E1D4` | Lignes et bordures décoratives |
| `--color-line-soft` | `#EFEAE0` | Lignes discrètes |
| `--color-bg-sunken` | `#F4EFE5` | Fond en creux |
| `--color-surface` | `#FFFFFF` | Surface des cartes |

**Tokens d'accessibilité** (écarts volontaires au UI kit, qui échoue au contraste AA)

| Token | Hex | Ratio | Usage |
|---|---|---|---|
| `--color-on-accent` | `#25231B` | 7,03:1 sur `--color-accent` | Texte sur fond doré |
| `--color-focus` | `#8C6E35` | 4,5:1 sur `--color-bg` | Contour de focus (2 px) |
| `--color-field-border` | `#8B8B7A` | 3,26:1 sur `--color-bg` | Bordure des champs |
| `--color-on-primary` | `#25231B` | 5,24:1 sur `--color-primary` | Texte du bouton principal (toutes tailles) |
| `--color-on-beige` | `#25231B` | 9,1:1 sur `--color-beige` | Texte du bouton secondaire |

**Encres de genre** (texte des tags de genre, posé sur la teinte claire de sa famille, au moins 7:1)

| Token | Hex clair |
|---|---|
| `--color-primary-ink` | `#3F4C24` |
| `--color-blue-ink` | `#334B5F` |
| `--color-rose-ink` | `#673A46` |
| `--color-beige-ink` | `#594922` |

### Thème sombre (étape 22)

Choix « Clair / Sombre / Système » dans le menu du compte ; **Clair par défaut**. « Système » suit
`prefers-color-scheme` en direct. Le choix est mémorisé dans le navigateur (`localStorage`, suivi entre onglets) et
appliqué avant le premier rendu (attribut `data-theme` sur `<html>`, pas de flash). Le thème
sombre redéfinit les mêmes tokens sous `:root[data-theme='dark']` : fonds bruns chauds (jamais
de noir pur ni de bleu froid), texte crème, accents éclaircis pour garder le contraste AA. Ces
couleurs sont réservées au thème sombre. Aucune police ajoutée. Ratios vérifiés par calcul dans
`frontend/tests/utils/design-tokens.spec.ts`.

| Token | Hex sombre | Rôle / ratio |
|---|---|---|
| `--color-bg` | `#1E1B15` | Fond principal (et `theme-color`) |
| `--color-surface` | `#28241C` | Surface des cartes |
| `--color-bg-sunken` | `#16140F` | Fond en creux |
| `--color-line` / `--color-line-soft` | `#3E392E` / `#332F26` | Lignes |
| `--color-text` | `#F1EAD8` | Crème, 14,3:1 sur le fond |
| `--color-text-soft` | `#D3CAB3` | 10,5:1 sur le fond |
| `--color-text-muted` | `#9A927C` | 5,5:1 sur le fond |
| `--color-primary` | `#A7B783` | Olive éclairci |
| `--color-blue` | `#A3BFD3` | Bleu poudré éclairci |
| `--color-rose` | `#D6AAB4` | Rose poudré éclairci |
| `--color-beige` | `#D8C9A6` | Beige éclairci |
| `--color-accent` | `#D6B77A` | Fil doré éclairci |
| `--color-on-accent`, `--color-on-primary`, `--color-on-beige` | `#1E1B15` | Encre brune sur teinte pleine (8,9:1, 8,0:1, 10,5:1) |
| `--color-focus` | `#E0C48A` | 10,2:1 sur le fond |
| `--color-field-border` | `#8F876F` | 4,8:1 sur le fond, 4,3:1 sur la surface |

| Famille | Nuance marquée (plus claire en sombre) | Teinte sourde (surfaces, tags) | Encre de genre |
|---|---|---|---|
| Primary | `#C2D0A0` | `#353B27` | `#C8D5A6` |
| Blue | `#BDD2E1` | `#28333D` | `#BCD2E2` |
| Rose | `#E4C0C8` | `#3D2B30` | `#E8C4CC` |
| Beige | `#E6DBBF` | `#383224` | `#E2D2AC` |
| Accent | `#E3C895` | `#3D3322` | - |

Autres tokens par thème : voile des modales (`--color-overlay`), ombres (`--shadow-*`, plus
denses en sombre), arrêts des couvertures générées (`--cover-*`, assombris d'environ 25 % en
sombre, pile de livres crème).

### Couleurs de statut

Pastille décorative, le libellé reste en `--color-text`.

| Statut | Couleur |
|---|---|
| `reading` | Sauge (`--color-primary`) |
| `completed` | Bleu (`--color-blue`) |
| `on_hold` | Beige (`--color-beige`) |
| `dropped` | Rose (`--color-rose`) |
| `plan_to_read` | Gris (`--color-text-muted`) |

### Couleurs de genre

Cinq tons (sauge, bleu, rose, beige, neutre), chacun un couple fond et texte à 7:1 au moins dans les deux thèmes (teinte `--color-*-tint` et encre `--color-*-ink`). Les genres du référentiel y sont rattachés ; les thèmes, le public et tout genre inconnu prennent le ton neutre.

| Ton | Genres |
|---|---|
| Sauge | Action, Arts martiaux, Aventure, Comédie, Historique, Sports, Super-héros |
| Bleu | Thriller, Mystère, Surnaturel, Science-Fiction, Crime, Mecha, Psychologique |
| Rose | Romance, Boys' Love, Girls' Love, Horreur, Isekai |
| Beige | Fantasy, Drame, Tragédie, Tranche de vie |
| Neutre | Thèmes, public et repli |

### Couvertures générées

Sans image, la couverture est un dégradé suivi d'une pile de livres. Neuf dégradés sont construits sur les teintes de la charte (sauge, bleu, rose, beige, quatre mélanges et un dégradé nuit dorée). Le choix est déterministe : un hash de l'identifiant du webtoon donne toujours le même dégradé. Les arrêts sont des tokens `--cover-*`, assombris en thème sombre. `cover_url` contient une URL `https` externe ou le chemin d'une couverture envoyée (étape 21), affichés de la même façon.

### Typographie

| Usage | Police | Style | Taille par défaut |
|---|---|---|---|
| Nom de l'app à l'accueil | Dancing Script | Bold 700 | 52px |
| Grands titres de page (H1) | Dancing Script | Bold 700 | 40 à 48px |
| Titres de section (H2) | Playfair Display | Bold 700 | 24 à 28px |
| Titres de carte (H3) | Playfair Display | SemiBold 600 | 20px |
| Corps de texte | Playfair Display | Regular 400 | 17px |
| Petit texte, labels | Playfair Display | Regular 400 | 16px |
| Badges, tags, statuts | Playfair Display | Italic 400 | 15px, le minimum du site |

Les tailles sont écrites en `rem` (tokens `--fs-*` de `main.css`) pour suivre le réglage du navigateur. H1 et H2 suivent la largeur de l'écran.

### Polices auto-hébergées

Dancing Script et Playfair Display (romain et italique) sont servies en woff2 variables depuis `frontend/public/fonts/`, sous licence OFL (texte joint à chaque police). Il n'y a plus d'appel à Google Fonts : la CSP impose `font-src 'self'`.

---

## 10. Structure de l'application

### Routes frontend (Nuxt 4)

| Route | Page | Description |
|---|---|---|
| `/` | Accueil / Dashboard | Avec un compte : « Nouveaux chapitres » (séries en cours qui ont des chapitres à lire), lectures en cours, aperçu chiffré, derniers ajouts. Un visiteur est renvoyé au catalogue |
| `/catalogue` | Catalogue global | Liste de tous les webtoons du catalogue avec recherche et filtres |
| `/catalogue/new` | Ajouter un webtoon | Recherche du titre, vérification de la fiche trouvée (`?source=`), ou saisie à la main (`?manuel=1`) |
| `/catalogue/:id` | Fiche webtoon | Infos, genres, résumé, bloc « Ma liste » (ajout, puis modification sur place), « Lire ce webtoon » (lien personnel et liens officiels, avec un compte), autres titres, historique si le titre est dans la liste, webtoons similaires |
| `/catalogue/:id/edit` | Modifier un webtoon | Formulaire de modification d'un webtoon existant. Administrateur seulement (étape 25), sinon retour à la fiche |
| `/liste` | Ma liste de lecture | Liste personnelle avec statuts, progression, tags et filtres (dont le filtre par tag). Onglet de statut lu et écrit dans `?statut=` (`reading`, `completed`, `on_hold`, `plan_to_read`, `dropped` ; absent ou inconnu = « Tous »), cible du raccourci « Reprendre ma lecture » |
| `/catalogue/corbeille` | Corbeille | Webtoons supprimés, date de suppression définitive, restauration et suppression définitive (lien depuis le catalogue). Administrateur seulement (étape 25), sinon retour au catalogue |
| `/liste/tags` | Mes tags | Création, renommage, couleur et suppression des tags personnels |
| `/liste/donnees` | Mes données | Export JSON / CSV de la liste, import d'un export JSON (aperçu puis application) |
| `/statistiques` | Statistiques | Graphiques et résumés de lecture |
| `/liste/sites` | Mes sites de lecture | Domaines de ses liens personnels et changement de domaine en une fois |
| `/compte` | Mon compte | Identité, sécurité (mot de passe, autres appareils), préférences (langue, thème), données (export, suppression du compte) |
| `/confidentialite` | Confidentialité | Données gardées, durées, hébergeurs, cookies (`#cookies`). Publique |
| `/mentions-legales` | Mentions légales | Éditeur sous pseudo, hébergeurs, droits sur les contenus, signalement (`#signalement`). Publique |
| `/conditions` | Conditions d'utilisation | Règles du catalogue, compte, modération. Publique |
| `/connexion` | Connexion | Pseudo ou e-mail et mot de passe. `?redirect=` : page de retour (chemin interne uniquement, sinon `/`). `?reinitialise=1` : message après réinitialisation. Publique |
| `/inscription` | Inscription | Demande de compte, ou inscription directe avec `?token=` (invitation). Publique |
| `/a-verifier` | Fiches à vérifier | Fiches sans source, couverture, résumé français ou auteur connu. Administrateur seulement |
| `/demandes` | Demandes d'inscription | Accepter ou refuser les comptes en attente. Administrateur seulement |
| `/reinitialisation` | Nouveau mot de passe | Lit `?token=` (lien de réinitialisation). Publique |

`/cookies` et `/signalement` (avant la 0.14.0) redirigent en `301` vers les deux ancres ci-dessus.

`/catalogue` et `/catalogue/:id` se lisent sans session ; `/` y renvoie alors. Toute autre page, sauf celles marquées « Publique », exige une session (middleware de route global) : sans session, redirection vers `/connexion?redirect=<page demandée>`. L'état du compte est résolu au rendu serveur par `GET /api/auth/me`, sans flash. Seule une `401` vaut « pas de session » ; si le serveur ne répond pas (502, 504, réseau), une alerte le dit sans rediriger. Une `401` reçue sur un autre appel `/api` ramène à la connexion.

Fichiers de l'application installable (étape 23, servis depuis `frontend/public/`, hors routes Nuxt) :
`/manifest.webmanifest` (`start_url` `/liste`), `/sw.js` (service worker, portée `/`),
`/offline.html` (page hors ligne), `/icons/icon-192.png`, `/icons/icon-512.png`,
`/icons/icon-maskable-512.png` et `/apple-touch-icon.png`. Aucun endpoint API ajouté.

### Endpoints API (AdonisJS)

#### Authentification (étape 24)

| Méthode | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Avec `token` (invitation) : `201` avec le compte, session ouverte. Sans `token` : compte en attente, `202`, aucune session. Champs `username`, `email`, `password`. Publique |
| `POST` | `/api/auth/login` | Connexion (`identifier` : pseudo ou e-mail, `password`), `200` avec le compte, session ouverte. Publique |
| `POST` | `/api/auth/logout` | Déconnexion, `204` (ligne de session supprimée) |
| `GET` | `/api/auth/me` | Compte de la session, `200` `{ id, username, email, role, createdAt }` |
| `PUT` | `/api/user/password` | Changer de mot de passe (`currentPassword`, `password`), `204` ; ferme les autres sessions |
| `DELETE` | `/api/user/sessions` | Fermer les sessions des autres appareils, `200` `{ closed }` |
| `DELETE` | `/api/user/account` | Supprimer son compte (`currentPassword`), `204` ; `409` pour un administrateur |
| `POST` | `/api/auth/reset-password` | Nouveau mot de passe (`token`, `password`), `204`. Publique |
| `GET` | `/api/catalogue-issues` | Admin : fiches incomplètes et ce qui leur manque (`source`, `cover`, `summary`, `author`) |
| `GET` | `/api/chapter-reports` | Admin : chapitres lus au-delà du dernier connu, un par fiche et par langue, sans pseudo : `[{ webtoonId, title, language, chapter, known, chaptersTotal }]` |
| `POST` | `/api/chapter-reports/approve` | Admin : `{ reports: [{ webtoonId, language, chapter }] }`, 1 000 au plus. Monte le dernier chapitre de la langue et le total, jamais en baisse, `204` |
| `POST` | `/api/chapter-reports/dismiss` | Admin : même corps. Ce nombre n'est plus signalé, `204` |
| `GET` | `/api/signup-requests` | Admin : demandes d'inscription en attente |
| `POST` | `/api/signup-requests/:id/approve` | Admin : accepter une demande, `204` ; `404` si elle est déjà traitée ou expirée |
| `DELETE` | `/api/signup-requests/:id` | Admin : refuser une demande (compte supprimé), `204` ; `404` de même |

Règles de contrat de l'authentification :

- Lecture publique, sans session : `GET /api/catalogue`, `/api/catalogue/preview`, `/api/webtoons/:id`, `/api/webtoons/:id/similar`, `/api/genres`, `/api/covers/:file`. Le champ `links` est alors absent de la réponse.
- Essais limités par adresse IP : 5 échecs de connexion par identifiant et 20 au total, 30 requêtes d'inscription et 30 de réinitialisation. Au-delà, `429` `{ "message": "Trop de tentatives..." }` et `Retry-After` pendant 15 minutes.
- Toute autre route `/api/**` renvoie `401` `{ "message": "Unauthorized" }` sans session valide (session absente, expirée, ou compte supprimé). `GET /health` reste public. En production, `X-Api-Key` est vérifié avant la session.
- Connexion refusée : `400` `{ "message": "Identifiants invalides" }`, identique que le compte existe ou non ; si le compte n'existe pas, le mot de passe est quand même vérifié contre un hash factice (temps de réponse comparable). `400` et non `401` : pour le frontend, `401` signifie « pas de session ».
- Jeton d'invitation ou de réinitialisation inconnu, expiré ou déjà utilisé : `422` sur le champ `token`, même message pour les trois cas. Une invitation réservée à une adresse refuse toute autre adresse avec la même `422`.
- Validation (`422` au format VineJS) : pseudo 3 à 30 caractères (`[A-Za-z0-9._-]`), mot de passe 12 à 128 caractères. Le jeton est vérifié ensuite, avant tout hachage du mot de passe. Pseudo et e-mail uniques sans tenir compte de la casse : vérifiés par les index **après** une invitation valide (violation traduite en `422` sur le champ), pour qu'un tiers sans invitation ne puisse pas savoir si un pseudo existe. Une inscription refusée ne consomme pas l'invitation.
- `POST /api/auth/reset-password` réussi : supprime toutes les sessions du compte.
- Réponses `/api` relayées par le proxy : `Cache-Control: no-store` quand le backend n'en fournit pas (couvertures exceptées).
- Réponses de compte : `{ id, username, email, role }` (`role` : `user` ou `admin`, étape 25), jamais le hash.
- Connexion et inscription régénèrent l'identifiant de session (pas de fixation de session).
- Pas d'envoi d'e-mail en 1.0.0 : invitations et liens de réinitialisation sont créés en ligne de commande par l'administrateur (`node ace user:invite`, `node ace user:reset-password`).

#### Webtoons

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/catalogue` | Une page de fiches : `{ data, entries, options, meta }`. Paramètres facultatifs : `page`, `perPage` (48, 100 au plus), `q`, `author`, `genre`, `theme`, `audience` (slugs), `country`, `status` (compte connecté, `none` = hors de ma liste), `sort` (`title`, `recent`, `chapters`). `meta.approximate` : aucun titre exact pour `q`, les fiches renvoyées sont les plus proches. `entries` : entrées du compte connecté sur ces fiches, `[]` pour un visiteur |
| `GET` | `/api/catalogue/preview?q=` | Aperçu pendant la saisie : `{ data, entries, meta }`, 6 fiches au plus, celles dont le titre commence par `q` d'abord. `q` : une lettre au moins, sinon `422` |
| `GET` | `/api/webtoons/check-duplicate` | Webtoons dont un titre est égal ou proche de `title` (`excludeId` facultatif), 5 au plus |
| `GET` | `/api/catalogue-lookup?title=` | Chercher un titre sur MangaUpdates, 8 résultats au plus ; 40 recherches par quart d'heure et par compte |
| `GET` | `/api/catalogue-lookup/:sourceId` | Champs du formulaire d'ajout, complétés par MangaDex ; `502` si un site ne répond pas |
| `GET` | `/api/reading-sites` | Domaines des liens personnels du compte et nombre de liens |
| `PUT` | `/api/reading-sites` | Remplacer un domaine (`from`, `to`) dans tous ses liens personnels, `200` `{ updated }` |
| `GET` | `/api/webtoons/:id` | Détail d'un webtoon |
| `GET` | `/api/webtoons/:id/similar` | Les 4 fiches au plus qui partagent le plus de genres (2 au moins). Publique, sans `links` ; `[]` si la fiche est inconnue |
| `POST` | `/api/webtoons` | Créer un nouveau webtoon |
| `PUT` | `/api/webtoons/:id` | Modifier un webtoon. Admin |
| `DELETE` | `/api/webtoons/:id` | Mettre un webtoon en corbeille (suppression douce, `204`). Admin |
| `POST` | `/api/webtoons/:id/restore` | Restaurer un webtoon de la corbeille (`200`). Admin |

Règles de contrat des droits (étape 25) :

- Tout compte connecté : `GET` du catalogue, `check-duplicate`, genres, `POST /api/webtoons` (le compte est enregistré dans `created_by`, jamais renvoyé).
- Réservé à l'admin : `PUT` et `DELETE /api/webtoons/:id` (titres alternatifs compris), `POST .../restore`, `DELETE .../cover`, `GET /api/trash`, `DELETE /api/trash/:id`. Un autre compte reçoit `403` `{ "message": "Forbidden" }` avant toute lecture de la fiche (un id inconnu répond donc aussi `403`) ; sans session, `401` comme partout.
- `POST /api/webtoons/:id/cover` : admin, ou créateur de la fiche dans les 15 minutes qui suivent sa création ; sinon `403`. Webtoon inconnu ou en corbeille : `404`, vérifié avant le droit.
- Données d'utilisateur (liste, historique, tags, export, import, statistiques) : toujours celles du compte connecté ; l'id d'une donnée d'un autre compte répond `404`, comme un id inconnu, jamais `403`. L'admin n'a aucun accès aux listes des autres.

Règles de contrat du catalogue (titres alternatifs et anti-doublon) :

- `GET /api/webtoons/:id` renvoie `alternativeTitles: [{ id, webtoonId, title, language, createdAt, updatedAt }]`, triés par titre. `normalizedTitle` n'est jamais exposé.
- `POST` et `PUT` acceptent `alternativeTitles: [{ title, language }]` (100 au plus, `language` parmi `fr`, `en`, `ko`, `ja`, `other`), écrits dans la même transaction que le webtoon. `PUT` : absent = inchangé, présent (même vide) = remplacement complet.
- Doublons au sein d'un même webtoon (titre alternatif égal au titre principal ou à un autre titre alternatif, une fois normalisé) : ignorés sans erreur, la première occurrence est gardée.
- `422` si le titre principal (`title`) ou un titre alternatif (`alternativeTitles.<index>.title`) a la même forme normalisée qu'un titre principal ou alternatif d'un autre webtoon. En `PUT`, le titre principal n'est comparé que si sa forme normalisée change.
- `title` : 255 caractères au plus (`422` au-delà), comme les titres alternatifs.
- Violation d'unicité levée par PostgreSQL (code `23505`, requêtes concurrentes qui passent toutes deux le validator) : traduite en `422` au même format que les erreurs VineJS (`rule: database.unique`, champ `title` ou `alternativeTitles`), jamais en `500`.
- Rythme de parution : `GET` renvoie `publicationStatus`, `releaseDay` et `releaseFrequency`. `POST` et `PUT` les acceptent, tous optionnels (`POST` : `ongoing`, `null`, `null` par défaut ; `PUT` : absent = inchangé). `releaseDay` (entier de 0 = lundi à 6 = dimanche) et `releaseFrequency` acceptent `null` pour effacer ; `publicationStatus: null` est traité comme absent. `422` pour une valeur hors liste, un jour hors 0 à 6 ou décimal.
- `check-duplicate` : égal = mêmes formes normalisées ; proche = l'une contient l'autre, la plus courte faisant au moins 4 caractères. Réponse : `[{ id, title, matchedTitle }]` (`matchedTitle` : titre principal ou alternatif qui correspond), égalités d'abord puis par titre. `422` si `title` est absent ou si `excludeId` n'est pas un UUID.

#### Couvertures (étape 21)

| Méthode | Endpoint | Description |
|---|---|---|
| `POST` | `/api/webtoons/:id/cover` | Envoyer une couverture (multipart, champ `cover`), `200` avec le webtoon |
| `DELETE` | `/api/webtoons/:id/cover` | Retirer la couverture (`cover_url` à NULL, fichier local supprimé), `204`. Admin |
| `GET` | `/api/covers/:file` | Contenu d'une couverture envoyée (`image/webp`) |

Règles de contrat des couvertures :

- `POST .../cover` : `404` si le webtoon est inconnu ou en corbeille ; `403` si le compte n'est ni admin ni créateur de la fiche depuis moins de 15 minutes (étape 25) ; `413` au-delà de 4 Mo (sous le plafond de 4,5 Mo que Vercel impose au corps des requêtes) ; `422` si le champ `cover` manque, si le contenu n'est pas une image JPEG, PNG, WebP, GIF ou AVIF (contrôle par le contenu, extension et `Content-Type` ignorés) ou s'il dépasse 16 mégapixels (SVG et document balisé refusés dès les premiers octets). Une seule conversion à la fois (file d'attente en mémoire, 256 Mo de RAM). Conversion en WebP (600 px de large au plus, 1 200 px de haut, sans agrandissement, orientation EXIF appliquée puis métadonnées retirées, qualité réduite par paliers pour viser 100 Ko), nom `<uuid>.webp`, écriture atomique dans `COVERS_DIR`. `cover_url` devient `/api/covers/<uuid>.webp` ; l'ancien fichier local est supprimé après la validation en base ; si la mise à jour en base échoue, le nouveau fichier est supprimé.
- `DELETE .../cover` : idempotent (`204` même sans couverture) ; `404` si le webtoon est inconnu ou en corbeille.
- `GET /api/covers/:file` : nom contraint à `<uuid>.webp` (sinon `404`, aucune traversée de chemin), `404` si le fichier n'existe pas. En-têtes `Content-Type: image/webp`, `Cache-Control: public, max-age=31536000, immutable` (réécrit en `private` par le proxy Nitro) et `X-Content-Type-Options: nosniff`.
- `coverUrl` en `POST /api/webtoons` : URL `https` uniquement. En `PUT` : URL `https`, ou le chemin local **actuel** du webtoon (lu sous verrou de ligne dans la transaction) renvoyé tel quel (`422`, règle `localCover`, pour tout autre chemin local). Remplacer une couverture locale par une URL externe supprime le fichier.
- Mise en corbeille : le fichier est gardé (restauration). Suppression définitive (`DELETE /api/trash/:id` ou purge après 30 jours) : le fichier est supprimé.

#### Corbeille

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/trash` | Webtoons en corbeille, les plus récemment supprimés d'abord. Admin |
| `DELETE` | `/api/trash/:id` | Supprimer définitivement un webtoon en corbeille (cascade réelle, `204`). Admin |

Règles de contrat de la corbeille (étape 19) :

- `DELETE /api/webtoons/:id` remplit `deleted_at` (`204`) sans rien supprimer ; `updated_at` reste inchangé. Les entrées de liste, l'historique, les tags d'entrée et les titres alternatifs restent en base. Un webtoon déjà en corbeille répond `404`.
- Un webtoon en corbeille est invisible partout : absent de `GET /api/catalogue`, `GET /api/webtoons/:id`, `PUT` et `DELETE /api/webtoons/:id` en `404`, absent de `check-duplicate`. Ses entrées sont absentes de `GET /api/user/list` et `to-read-this-week`, et `PUT`, `PATCH .../progress`, `GET .../history` et `DELETE /api/user/list/:id` répondent `404`. `POST /api/user/list` sur un webtoon en corbeille répond `404`. `GET /api/stats`, `GET /api/stats/activity` et le nombre d'entrées des tags les ignorent, journal de lecture compris.
- `GET /api/trash` : chaque élément porte les champs du webtoon (genres compris), `deletedAt` et `purgeAt` (`deletedAt` + 30 jours). La purge des éléments expirés est faite avant la lecture.
- `POST /api/webtoons/:id/restore` : `200` avec le webtoon (genres et titres alternatifs), `deleted_at` remis à NULL ; tout revient à l'identique. `404` si le webtoon n'est pas en corbeille. `409` avec `{ errors: [{ message }] }` si un de ses titres (principal ou alternatif, forme normalisée) est utilisé par un webtoon actif, ou si l'index unique partiel est violé par une création concurrente.
- `DELETE /api/trash/:id` : `404` pour un webtoon actif ou inconnu. Restauration et suppression définitive simultanées s'exécutent l'une après l'autre (verrou de ligne), la seconde répond `404`.
- Purge automatique : suppression définitive des webtoons en corbeille depuis 30 jours ou plus, au démarrage du backend (sans bloquer le démarrage, échec journalisé) et à chaque `GET /api/trash`.

#### Liste de lecture

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/user/list` | Récupère la liste de lecture de l'utilisateur |
| `GET` | `/api/user/list/to-read-this-week` | Entrées avec un nouveau chapitre probable (`newChapterLikely`), triées par jour de parution (lundi d'abord) puis par titre. Plus appelé par le site depuis la 0.14.0 |
| `POST` | `/api/user/list` | Ajouter un webtoon à la liste |
| `PUT` | `/api/user/list/:id` | Modifier une entrée (statut, chapitres, note, commentaire, dates, tags) |
| `PATCH` | `/api/user/list/:id/progress` | Mise à jour rapide de la progression (+1 chapitre) |
| `DELETE` | `/api/user/list/:id` | Retirer un webtoon de la liste |
| `GET` | `/api/user/list/:id/history` | Historique de progression d'une entrée, paginé (`page`, `limit` de 1 à 50, 10 par défaut), du plus récent au plus ancien |

Règles de contrat de la liste de lecture :

- `PUT` : un champ absent n'est pas modifié. `rating`, `comment`, `startedAt` et `finishedAt` acceptent `null` pour effacer la valeur.
- `rating` (`POST` et `PUT`) : entre 0 et 10, par pas de 0,5.
- `chaptersRead` (`POST`, `PUT` et `PATCH .../progress`) : entier positif ou nul, qui peut dépasser `chapters_total`. Seul `{ "increment": true }` s'arrête au total d'un webtoon `finished` (`422`, code `E_CHAPTERS_EXCEED_TOTAL`). La progression ne modifie jamais le catalogue : un dépassement est signalé à l'administrateur (`/api/chapter-reports`).
- `readingLanguage` (`POST` et `PUT`) : `fr` (défaut) ou `en`.
- `PATCH .../progress` accepte soit `{ "increment": true }` (bouton `+1 chapitre` : le serveur ajoute 1 à la valeur en base, même si l'écran n'est pas à jour), soit `{ "chaptersRead": N }` (valeur exacte). Si `increment` est présent, `chaptersRead` est ignoré.
- Passage automatique en `completed` : quand `chaptersRead` atteint `chapters_total` et que le webtoon est `finished` uniquement. Une série `ongoing`, `hiatus` ou `cancelled` garde le statut envoyé ou existant. La règle n'est évaluée que quand `chaptersRead` change : un webtoon qui passe ensuite à `finished` ne termine pas rétroactivement les lecteurs déjà à jour.
- `finished_at` est renseigné automatiquement au passage au statut `completed` (y compris par atteinte de `chapters_total` d'une série terminée), s'il n'est pas déjà fourni.
- `newChapterLikely` (booléen, sur chaque entrée de `GET /api/user/list`, `to-read-this-week` et des réponses `POST`, `PUT` et `PATCH .../progress`) : vrai si l'entrée est `reading`, le webtoon `ongoing`, le lecteur à jour (`chapters_total` connu et atteint), le jour et la fréquence de parution connus, et qu'une parution est attendue strictement après le jour de la dernière progression (dernier `reading_logs` de l'entrée, sinon `updated_at` de l'entrée), aujourd'hui compris, en jours civils `Europe/Paris`. `weekly` : un jour de parution passé ; `biweekly` : au moins 14 jours écoulés ; `monthly` : premier jour de parution du mois passé ; `irregular` : jamais. Un `+1` (la dernière progression devient aujourd'hui) fait disparaître le signal.
- Tags : chaque entrée de `GET /api/user/list`, `to-read-this-week` et des réponses `POST`, `PUT` et `PATCH .../progress` porte `tags: [{ id, userId, name, color, createdAt, updatedAt }]`, triés par nom sans casse (`[]` si aucun). `POST` et `PUT` acceptent `tagIds` (tableau d'UUID distincts, 50 au plus) : remplacement complet des tags de l'entrée ; en `PUT`, absent = inchangé, `[]` = aucun tag. `422` (champ `tagIds`, code `E_INVALID_TAG_IDS`) si un id n'est pas un tag de l'utilisateur ; rien n'est alors modifié.
- Historique (`reading_logs`) : chaque appel `POST`, `PUT` ou `PATCH .../progress` qui change réellement `chaptersRead` écrit une ligne `chaptersBefore -> chaptersAfter` dans la même transaction (une ligne par appel, baisses comprises ; `POST` à 0 chapitre n'écrit rien). Pas d'historique rétroactif. Les lignes sont supprimées avec l'entrée. Réponse de `GET .../history` : `{ meta, data }` (paginator Lucid, clés en camelCase).

#### Tags personnels

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/user/tags` | Tags de l'utilisateur, triés par nom sans casse, avec `entriesCount` (nombre d'entrées qui les portent) |
| `POST` | `/api/user/tags` | Créer un tag (`name`, `color`) |
| `PUT` | `/api/user/tags/:id` | Renommer un tag et/ou changer sa couleur (champ absent = inchangé) |
| `DELETE` | `/api/user/tags/:id` | Supprimer un tag (retiré des entrées, entrées intactes) |

- `name` : 1 à 40 caractères après suppression des espaces de début et de fin, unique par utilisateur sans tenir compte de la casse (`422`, `rule: database.unique`, y compris en cas de requêtes concurrentes). Renommer un tag en changeant seulement sa casse est permis.
- `color` : `primary`, `blue`, `rose`, `beige` ou `accent` (couleurs de la charte), jamais d'hexadécimal (`422`).
- 50 tags au plus par utilisateur : `422` (code `E_TAG_LIMIT_REACHED`) au-delà ; le comptage est sérialisé par utilisateur.
- Un tag d'un autre utilisateur répond `404` en `PUT` et `DELETE` et n'apparaît jamais dans `GET`.
- Réponses `POST` (`201`) et `PUT` (`200`) : le tag avec `entriesCount`. `DELETE` : `204`.

#### Données (import / export)

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/user/export` | Télécharger la liste de lecture (`format=json` par défaut, ou `csv`) |
| `POST` | `/api/user/import` | Importer un export JSON (`mode=preview` par défaut, ou `apply`) |

Règles de contrat (étape 20, format détaillé dans `docs/FORMAT_EXPORT.md`) :

- `GET /api/user/export` : pièce jointe (`Content-Disposition: attachment`, fichier `le-fil-des-chapitres-AAAA-MM-JJ.json` ou `.csv`, date de Paris). Entrées visibles de l'utilisateur seulement (pas la corbeille). JSON versionné `{ version: 1, exportedAt, entries, tags }` : fiche du webtoon (genres par slug, titres alternatifs, rythme de parution), progression, noms des tags et historique de chaque entrée. CSV : une ligne par entrée, UTF-8 avec BOM, séparateur `;`, formules neutralisées ; non réimportable. `422` pour un autre `format`.
- `POST /api/user/import` : JSON uniquement, corps de 2 Mo au plus (`413`), 2 000 entrées au plus, validation stricte (`422` au format VineJS, dates futures comprises : `startedAt` / `finishedAt` après aujourd'hui à Paris, historique à plus de 5 minutes dans le futur). `preview` n'écrit rien et renvoie `{ mode, applied, summary, toCreate, toUpdate, unchanged, conflicts, errors, tagsToCreate }` (`200`, erreurs comprises). `apply` refait l'analyse puis applique dans une seule transaction : `200` (`applied: true`), `422` avec le même rapport si une entrée est en erreur (rien n'est écrit), `409` si les données ont changé pendant l'import.
- Correspondance par titre normalisé (principal ou alternatif) parmi les webtoons actifs ; à défaut, un webtoon en corbeille est restauré (à l'application seulement ; son entrée existante compte alors comme une mise à jour, jamais comme inchangée), sinon le webtoon est créé (genres inconnus ignorés et signalés, `created_by` = le compte qui importe). Un webtoon existant n'est jamais modifié. Restaurer est réservé à l'admin (étape 25) : pour un autre compte, l'entrée est une erreur du rapport (« seul l'administrateur peut le restaurer »), donc `apply` répond `422` sans rien écrire ; le webtoon n'est ni restauré ni recréé (un doublon de la fiche en corbeille empêcherait ensuite sa restauration).
- Titre déjà dans la liste : la progression la plus avancée (`chaptersRead` le plus grand) est gardée avec son statut, sa note, son commentaire et ses dates ; à égalité, l'existant. Tags ajoutés (union). Borne des séries `finished` : erreur sur l'entrée. Passage en `completed` si l'import change `chaptersRead` d'une entrée existante.
- Historique : lignes du fichier réinsérées pour les entrées créées ; une ligne ajoutée si l'import change la progression d'une entrée existante. Tags recréés par nom sans casse, couleur hors charte remplacée par `primary`, limite de 50 (erreur globale). Un second import du même fichier ne change rien.

#### Genres

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/genres` | Liste tous les genres disponibles |

#### Statistiques

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/stats` | Retourne les statistiques de lecture de l'utilisateur |
| `GET` | `/api/stats/activity` | Activité de lecture par jour (`from`, `to` au format `YYYY-MM-DD`, facultatifs ; par défaut les 365 derniers jours ; 366 jours au plus), séries et chapitres du mois |

- Activité : calculée en SQL sur `reading_logs`, jours civils du fuseau `Europe/Paris` (fixé côté backend). Chapitres d'un jour = somme des hausses du jour ; les baisses (corrections) ne comptent pas et ne sont pas soustraites. Réponse : `{ from, to, timezone, days: [{ date, chapters }], totalChapters, currentStreak, longestStreak, chaptersThisMonth }`, `days` limité aux jours non nuls, triés. `currentStreak` : série de jours consécutifs qui se termine aujourd'hui ou hier ; `currentStreak` et `longestStreak` portent sur tout l'historique, indépendamment de la plage ; `chaptersThisMonth` porte sur le mois civil en cours. `422` si une date est invalide, si `from` est après `to` ou si la plage dépasse 366 jours.

#### Santé

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Public, hors `/api`, sans `X-Api-Key`. `200` `{"status":"ok"}` si la base répond, `503` `{"status":"error"}` sinon. N'expose aucun détail. |

#### Protection en production

En production, toute requête `/api/**` doit porter l'en-tête `X-Api-Key` (valeur de `API_KEY` du backend), sinon `401`. Le proxy Nitro du frontend l'ajoute ; le navigateur ne la voit jamais. Hors production, si `API_KEY` est absente, la vérification est désactivée. Cette clé s'ajoute à la session utilisateur (étape 24), elle ne la remplace pas.

---

## 11. Exigences non-fonctionnelles

### Performance

- Les pages doivent se charger en **moins de 2 secondes** sur une connexion standard
- Les requêtes API doivent répondre en **moins de 500ms** pour les opérations courantes
- La recherche en temps réel doit être **debouncée** (délai de 300ms) pour éviter les requêtes excessives

### Accessibilité

- L'interface doit être utilisable sur **desktop et mobile** (design responsive)
- Les tailles de texte minimum sont de **15px** pour garantir la lisibilité
- Les contrastes respectent WCAG AA dans les deux thèmes, et 7:1 pour les textes courants
- Tout s'utilise au clavier ; boutons et champs font 44 px de haut
- `frontend/e2e/accessibility.spec.ts` lance axe sur les pages dans les deux thèmes, en CI

### Sécurité

- Aucun secret en dur dans le code ou le dépôt : variables d'environnement uniquement
- Les mots de passe sont **hachés avec scrypt** (hasher configuré d'AdonisJS, jamais stockés en clair) ; les jetons d'invitation et de réinitialisation ne sont stockés que sous forme de hash SHA-256
- Authentification par session (cookie `HttpOnly`, `SameSite=Lax`, `Secure` en production, store en base) ; message d'échec de connexion unique et temps de réponse comparable que le compte existe ou non
- Isolation et autorisation côté backend (étape 25) : données de lecture filtrées par le compte connecté (`404` pour celles d'autrui), écritures réservées du catalogue en `403` pour un compte non admin ; masquer les boutons n'est qu'un confort
- Les variables sensibles sont stockées dans un fichier **`.env`** non versionné, présent dans le `.gitignore`
- Trois comptes PostgreSQL distincts : `_owner` (migrations, GRANT, bootstrap ; mot de passe uniquement dans l'environnement GitHub `production`), `_app` (DML seul, utilisé par le backend), `_ro` (lecture seule, consultation et sauvegardes)
- Instance publique protégée : proxy Nitro, en-tête `X-Api-Key` exigé par le backend en production (voir section 7)
- Envoi de couvertures : seule route multipart, 4 Mo au plus, type contrôlé sur le contenu, limite de pixels, conversion systématique en WebP sous un nom généré, fichiers servis uniquement par un nom `<uuid>.webp`
- En-têtes de sécurité HTTP et CORS en liste blanche
- `npm audit` et gitleaks bloquants en CI, dependabot activé
- Les entrées utilisateur sont **validées et assainies** côté serveur avant traitement
- Politique détaillée : `docs/SECURITE.md`

### Obligations légales

- Mentions légales, confidentialité et conditions d'utilisation, liées en bas de chaque page. Sources et règles de mise à jour : `docs/PAGES_LEGALES.md`
- Aucun cookie à accepter : seulement la connexion et la langue choisie

### Maintenabilité

- Le code est entièrement écrit en **TypeScript** (frontend et backend)
- Le projet suit une **structure de dossiers claire** et documentée
- Un fichier `README.md` explique comment installer et lancer le projet localement

### Déploiement

- L'application doit pouvoir être lancée avec la commande **`docker compose up`**
- Les migrations de base de données doivent s'exécuter **automatiquement** au démarrage
- L'environnement de développement et de production sont séparés via des fichiers `.env` distincts
- En production, le backend est déployé par un workflow GitHub (`deploy-backend.yml`, SSH/rsync, releases et lien `current`) et le frontend par l'intégration Git de Vercel
- Les seeders de bootstrap (premier compte, créé `admin`, genres) s'exécutent à chaque déploiement
- Chaque nuit, `update-catalogue.yml` lance `node ace webtoons:sync` en production (règles : `backend/app/services/catalogue_sync.ts`) : toutes les fiches, séries terminées comprises ; une fiche sans source est reliée à MangaUpdates si un seul résultat porte exactement son titre, sinon citée dans le bilan Discord. Complète aussi titres alternatifs, auteur « Inconnu », couverture absente, état de la série et, le lundi, rythme de parution

---

## 12. Roadmap

### Phase 1 - MVP (Version 0.1.0)

> Objectif : avoir une application fonctionnelle pour un usage personnel solo.

- [x] Mise en place du projet (Nuxt 4 + AdonisJS + PostgreSQL + Docker)
- [x] Création du schéma de base de données et des migrations
- [x] API REST : CRUD complet sur les webtoons
- [x] API REST : gestion de la liste de lecture
- [x] Interface : catalogue (liste + fiche détail)
- [x] Interface : formulaires d'ajout et de modification
- [x] Interface : liste de lecture avec filtres et statuts
- [x] Interface : mise à jour rapide de la progression (+1 chapitre)
- [x] Interface : statistiques basiques
- [x] Design : intégration de la charte graphique (couleurs, typographies, logo)
- [x] Déploiement : configuration Docker Compose complète

### Phase 2 - Amélioration (Version 0.2.0)

> Étapes 12 à 23 de `roadmap.md`.

- [x] Tests de bout en bout (Playwright)
- [x] Mise à jour rapide de la progression depuis le catalogue (+1 chapitre)
- [x] Historique de lecture (dates de chaque progression)
- [x] Statistiques d'activité (calendrier de lecture, séries de jours)
- [x] Titres alternatifs et détection des doublons
- [x] Rythme de parution et indicateur "nouveau chapitre probable" (sans scraping)
- [x] Système de tags personnalisés en plus des genres
- [x] Corbeille : suppression douce des webtoons, restauration pendant 30 jours
- [x] Import / Export de la liste (format CSV ou JSON)
- [x] Image de couverture : upload (pas seulement URL externe)
- [x] Mode sombre / clair (clair par défaut)
- [x] Application installable (PWA)

### Phase 3 - Multi-utilisateurs (Version 1.0.0)

> Étapes 24 à 28 de `roadmap.md`. L'hébergement reste sur
> alwaysdata (backend, base) et Vercel (frontend) ; le passage sur VPS est repoussé après la 1.0.0.

- [x] Système d'authentification complet (inscription validée par l'administrateur ou sur invitation, connexion, déconnexion, réinitialisation du mot de passe par lien ; session par cookie)
- [x] Isolation des listes de lecture par utilisateur ; rôles `user` et `admin` sur le catalogue partagé
- [x] Page de profil utilisateur et gestion du compte (export, suppression)
- [x] Gestion des sessions et sécurité renforcée
- [ ] Mise en production multi-utilisateurs sur alwaysdata et Vercel : en ligne, reste la version 1.0.0 (`roadmap.md`, étape 28)

---

## 13. Glossaire

| Terme | Définition |
|---|---|
| **Webtoon** | Bande dessinée numérique conçue pour être lue verticalement sur écran, souvent publiée par épisodes (chapitres) |
| **Chapitre** | Un épisode d'un webtoon, équivalent à un chapitre de roman ou de manga |
| **Catalogue** | La bibliothèque globale de tous les webtoons référencés dans l'application, indépendamment de la liste de lecture d'un utilisateur |
| **Liste de lecture** | La liste personnelle d'un utilisateur, avec sa progression et ses notes sur chaque webtoon |
| **Statut** | L'état de lecture d'un webtoon pour un utilisateur : En cours, Terminé, En pause, Abandonné, À lire |
| **ORM** | Object-Relational Mapping : outil qui permet de manipuler une base de données en code (TypeScript ici) sans écrire de SQL manuellement |
| **API REST** | Interface de communication entre le frontend et le backend, via des requêtes HTTP standardisées |
| **SSR** | Server-Side Rendering : technique où les pages HTML sont générées côté serveur avant d'être envoyées au navigateur |
| **Docker** | Outil qui permet d'empaqueter une application et ses dépendances dans des conteneurs isolés et portables |
| **Migration** | Script SQL qui décrit une modification de la structure de la base de données (ajout de table, de colonne, etc.) |
| **MVP** | Minimum Viable Product : version minimale d'un produit qui contient uniquement les fonctionnalités essentielles |
| **CRUD** | Create, Read, Update, Delete : les quatre opérations de base sur des données |
| **UUID** | Identifiant unique universel, format standard pour les clés primaires en base de données |
| **Scrypt** | Algorithme de hachage sécurisé utilisé pour stocker les mots de passe de manière irréversible |
| **Debounce** | Technique qui limite la fréquence d'exécution d'une fonction (ex : attendre que l'utilisateur ait fini de taper avant de lancer une recherche) |
| **WCAG** | Web Content Accessibility Guidelines : recommandations internationales pour l'accessibilité web |
