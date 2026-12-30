# Changelog

Toutes les modifications notables de ce projet sont consignées ici.
Format : [Keep a Changelog 1.1.0](https://keepachangelog.com/fr/1.1.0/).
Versionnage : [SemVer](https://semver.org/lang/fr/).

## [Unreleased]

## [0.18.1] - 2026-12-30

### Ajouté

- Balise de validation Google Search Console dans le `<head>`. Le site reste non référencé (`noindex`).

### Sécurité

- `js-yaml` (outil de développement du frontend) mis à jour en 4.3.3 : plus d'alerte haute.

## [0.18.0] - 2026-12-29

### Ajouté

- Aperçu de la recherche du header dès la première lettre : couverture, titre, auteur, progression, `+1 chapitre`, et ajout d'un titre absent du catalogue.
- Langue de lecture par titre, français ou anglais. Les chapitres à lire et le lien « Lire » suivent cette langue.
- Chapitres lus au-delà de ceux de la fiche : signalés à l'administrateur sans pseudo, qui les confirme ou les refuse sur « Fiches à vérifier ».

### Modifié

- Série terminée : le nombre de chapitres saisi peut dépasser le total de la fiche, import compris. Le `+1` s'arrête toujours au total.

### Sécurité

- `node-forge` (outil de build du frontend) mis à jour : 0 alerte.

## [0.17.0] - 2026-12-27

### Ajouté

- Page « Fiches à vérifier » (administrateur) : fiches sans source, sans couverture, sans résumé français ou à l'auteur inconnu.
- Recherche tolérante aux fautes de frappe : sans titre exact, les titres les plus proches s'affichent.
- Liens officiels WEBTOON français et anglais ajoutés par le relevé, une fois leur flux vérifié. Une série dont seul un extrait est public n'est pas liée.

### Modifié

- Séries dont la numérotation repart de 1 à chaque saison : les saisons précédentes sont comptées (Tower of God : 650 au lieu de 235).
- Relevé de nuit : quatre horaires, car GitHub lance ces tâches avec des heures de retard. Le premier fait le relevé, les autres s'arrêtent aussitôt.

### Corrigé

- Un texte fait uniquement de liens n'est plus pris pour un résumé ; ceux déjà enregistrés sont retirés, et « Boss in School » reçoit un résumé.

### Sécurité

- `minimatch` et `glob` (outils de développement et de build du frontend) mis à jour : 0 alerte.

## [0.16.2] - 2026-12-27

### Modifié

- Fiche réorganisée : autres titres sous l'auteur, puis publication, artiste, pays et derniers chapitres avant les genres. « Lire ce webtoon » passe au-dessus de « Ma liste ».

## [0.16.1] - 2026-12-27

### Modifié

- Résumés français rédigés pour les 12 fiches qui n'en ont ni chez WEBTOON ni chez MangaDex.
- Résumés de MangaUpdates sans leur mention d'origine (« From Tapas: ») ni marques de mise en forme.

## [0.16.0] - 2026-12-27

### Ajouté

- Actualisation des fiches, lancée à la main (`webtoons:refresh`, workflow « Update catalogue ») : couvertures hébergées hors des sites connus remplacées par celles de MangaUpdates, résumés français de WEBTOON ou de MangaDex, auteurs, artistes et pays des sources, genres manquants. Mode « vérifier » sans écriture, ancienne valeur gardée au journal.

## [0.15.1] - 2026-12-27

### Ajouté

- MangaToon, WebComics et Tencent (ac.qq.com) acceptés comme sites officiels.

### Corrigé

- Relevé de nuit : une fiche n'est plus reliée seule à un manga japonais du même nom, elle est listée sur Discord.
- Sources et liens officiels de quatre fiches, dont « Doctor Daughter », reliée à tort à un manga de 2008.

## [0.15.0] - 2026-12-27

### Ajouté

- Titres alternatifs remplis seuls, au relevé de nuit et à l'ajout, dans toutes les langues de MangaUpdates et MangaDex : la recherche du catalogue les trouve. La fiche montre le français, l'anglais et la langue d'origine, le reste derrière « Voir plus ».
- Relevé de nuit : une fiche sans source est reliée à MangaUpdates si un seul résultat porte exactement son titre. Les autres sont listées sur Discord.
- Relevé de nuit : état de la série (si les sources s'accordent, jamais de réouverture d'une série terminée), auteur « Inconnu » et couverture manquante complétés, « - » compté comme un champ vide. Le lundi, jour et fréquence de parution déduits des dates de sortie, s'ils manquent.

### Modifié

- Nombre de chapitres : suit chaque nuit le plus grand du français et de l'anglais, sans jamais baisser.
- Relevé de nuit : toutes les fiches, y compris les séries terminées, relues jusqu'ici tous les 30 jours.
- Formulaire d'une fiche : la couverture passe en premier, et l'aperçu avant le formulaire sur téléphone. 100 titres alternatifs au plus au lieu de 20.
- CI : chaque PR ne lance que les jobs utiles. Documentation et images ne relancent plus les tests, les tests de bout en bout attendent les tests rapides et n'utilisent que Chromium vers `dev`, les trois navigateurs vers `main`.
- Documentation remise à jour sur le code de la 0.14.0. Structure du projet dessinée dans un schéma Excalidraw, schémas de la base et du relevé complétés, roadmap réduite à ce qui reste et aux décisions.

### Retiré

- Anciens fichiers : `Maquette/`, suivis des versions 0.1.0 et 0.1.1, audits de sécurité intermédiaires de novembre, README par défaut de Nuxt, logos en double. Ils restent dans l'historique Git.

## [0.14.0] - 2026-12-25

### Ajouté

- Accueil : « Nouveaux chapitres », les séries en cours où le relevé de nuit a trouvé des chapitres non lus. Remplace « À lire cette semaine », qui restait vide faute de jour de parution sur les fiches.
- Pied de page complet : présentation, navigation, sources des fiches créditées avec un lien, pages légales, contact, version.
- Recherche au-delà du catalogue : sous les résultats, un membre peut chercher le même titre chez MangaUpdates et MangaDex, puis l'ajouter.
- Fiche : drapeau du pays, nom au survol, au clavier ou au toucher.

### Modifié

- Pages au contenu étroit centrées au lieu d'être collées à gauche (pages légales, demandes, sites de lecture, données, formulaire de fiche).
- Page d'ajout refaite en deux étapes : chercher le titre, puis vérifier la fiche trouvée et l'ajouter, avec le statut et son lien de lecture. La saisie à la main reste possible.
- Lien de lecture personnel : dans « Lire ce webtoon », à côté des liens officiels, et non plus dans les champs repliés.
- Fiche : résumé avant « Ma liste ».
- Résumés français : ceux de MangaDex remplacent les textes rédigés pour le site, dès le relevé de nuit suivant. Les autres portent la mention « Résumé rédigé pour ce site ».
- Pages légales réduites de cinq à trois et raccourcies : les cookies rejoignent Confidentialité, le signalement rejoint les Mentions légales. Les anciennes adresses redirigent.
- Accueil : logo dessiné sans fond, lisible dans les deux thèmes.
- Accessibilité : textes plus grands, tailles qui suivent le réglage du navigateur, contraste d'au moins 7:1 pour les textes et les étiquettes. Plus de débordement avec un texte agrandi ou espacé.

### Retiré

- `GET /api/webtoons` (liste complète du catalogue) : remplacée par `GET /api/catalogue`, par pages, depuis la 0.13.0.

## [0.13.0] - 2026-12-25

### Ajouté

- Rond de profil aux initiales du pseudo dans l'en-tête. Il ouvre un menu : compte, demandes d'inscription (administrateur), thème, déconnexion.
- Bouton pour afficher le mot de passe pendant la saisie, sur tous les champs de mot de passe.
- Règles d'un nouveau mot de passe suivies en direct : longueur, caractères différents, pseudo, e-mail et nom du site. Les mêmes règles sont partagées par le backend et le frontend.
- Lien de lecture personnel : chaque membre note le sien dans sa liste, visible de lui seul. Page « Mes sites de lecture » pour changer un domaine d'un coup, ouverte à tous les membres.
- Crédit du site d'où vient chaque couverture.
- Pages d'erreur (introuvable, réservée, panne, hors ligne) dans le style du site, avec un jeu de mots et une réplique créditée. Une adresse inconnue répond enfin 404.
- Mentions légales, cookies, conditions d'utilisation et signalement d'un contenu, liés en bas de chaque page. Page Confidentialité complétée (bases légales, Discord, transferts hors d'Europe).
- Contrôle d'accessibilité axe en CI (`@axe-core/playwright`), en clair et en sombre.

### Modifié

- En-tête sur une seule ligne, du téléphone au grand écran. Liens, recherche et réglages repliés dans un menu sous 1 024 px de large.
- Catalogue par pages de 48 titres : recherche, filtres et tri faits par le serveur et gardés dans l'adresse. L'auteur devient un champ de recherche. Sur téléphone, les filtres se replient.
- Le catalogue partagé n'accepte plus que des sites officiels. Les autres liens sont archivés en base, et deviennent le lien personnel de l'administrateur.
- Langue du site dans un menu déroulant, avec drapeaux.
- Lire le catalogue sans compte ne dépose plus de cookie de session.
- Lisibilité : textes d'un cran plus grands, boutons et champs d'au moins 44px, titres dans l'ordre, zones de recherche nommées. Un test E2E le vérifie sur 17 pages.
- Page « Mon compte » centrée, en trois cartes : sécurité, préférences, données. Le formulaire de mot de passe s'ouvre sur place.
- Chiffres alignés partout : le « 1 » de « Mvth1s » ne se lit plus comme un « i ».

## [0.12.1] - 2026-12-24

### Modifié

- Documentation : README, cahier des charges, `CLAUDE.md` et `docs/SECURITE.md` remis au niveau du site (inscription ouverte, deux langues, relevé de nuit, fin du Basic Auth, adresses des pages). Aucun changement dans l'application.

## [0.12.0] - 2026-12-24

### Ajouté

- Fiche : statut, chapitres, note, commentaire, dates et tags se modifient sur place, dans le bloc « Ma liste » placé en haut de la page.
- Bouton « Lire » sur les cartes : ouvre le lien de lecture, le français d'abord. Seulement avec un compte.
- Tri « Chapitres à lire » dans la liste.
- Webtoons similaires en bas de la fiche, d'après les genres en commun (`GET /api/webtoons/:id/similar`).
- Message Discord après le relevé de nuit quand une série en cours de lecture a de nouveaux chapitres.

### Modifié

- Ma liste : une carte ouvre la fiche, un crayon ouvre la modification. Au retour, l'onglet, la recherche, les filtres, le tri et la position dans la page sont conservés.
- État de 24 autres séries restées « en cours » : 15 annulées, 9 terminées, d'après MangaUpdates.

## [0.11.0] - 2026-12-24

### Ajouté

- Site en français et en anglais, avec un choix par drapeau dans le header. Première visite : français si le navigateur est en français, anglais sinon. Genres, dates, messages d'erreur et page Confidentialité compris.

### Modifié

- Header sur deux lignes en dessous de 1500 px de large.

## [0.10.0] - 2026-12-24

### Ajouté

- Page de création de compte ouverte à tous : la demande attend l'accord de l'administrateur, qui accepte ou refuse sur la page « Demandes d'inscription ». Alerte Discord facultative (`DISCORD_SIGNUP_WEBHOOK`).
- Drapeau du pays d'origine sur les cartes.

### Modifié

- État de 56 séries restées « en cours » : 29 en pause, 20 annulées, 7 terminées, d'après MangaUpdates.
- Recherche à l'ajout : une série marquée « Completed », « Axed » ou « Canceled » sur MangaUpdates n'est plus proposée « en cours ».

## [0.9.1] - 2026-12-24

### Modifié

- Catalogue et liste de lecture : lecture de la base allégée. Au test de charge avec 3 lecteurs, la mémoire passe de 325 à 214 Mo et le temps médian de 56 à 17 ms (nouveau réglage `NODE_OPTIONS` compris).
- Tests de bout en bout sur Firefox et WebKit (moteur de Safari), en plus de Chromium.

## [0.9.0] - 2026-12-24

### Ajouté

- Résumés en français et en anglais, au choix sur la fiche. 239 résumés français rédigés pour les fiches qui n'en avaient qu'en anglais.
- Ajout d'un webtoon : recherche par titre qui remplit la fiche depuis MangaUpdates et MangaDex.
- Page « Sites de lecture » (administrateur) : changer le domaine d'un site corrige tous ses liens.
- Fiche : sources suivies affichées et modifiables.

### Modifié

- API : `descriptionFr`, `descriptionEn`, `mangaupdatesId` et `mangadexId` remplacent `description`. La liste du catalogue ne contient plus les résumés. Les anciens exports restent importables.

### Supprimé

- Colonne `webtoons.link`, inutilisée depuis la 0.4.0.

## [0.8.0] - 2026-12-24

### Ajouté

- Page « Mon compte » : informations, changement de mot de passe, déconnexion des autres appareils, thème, export et suppression du compte.
- Page « Confidentialité », publique, liée en bas de chaque page.
- Journal des connexions, avec une adresse IP tronquée et sans identifiant saisi.

### Modifié

- Un nouveau mot de passe trop courant ou construit sur le pseudo, l'e-mail ou le nom du site est refusé.
- Une session se ferme au plus tard 90 jours après la connexion. Changer de mot de passe ferme toutes les autres.

## [0.7.0] - 2026-12-24

### Ajouté

- Titre d'onglet propre à chaque page.

### Modifié

- Message Discord du relevé : total du catalogue, fiches lues, modifiées, sans changement et en erreur, durée, puis le détail des nouveaux chapitres et des erreurs.
- Messages de validation en français.

### Corrigé

- Lecture commencée ou terminée après minuit : la date est celle de Paris, plus celle de la veille.
- Une date de lecture dans le futur est refusée à la saisie, comme à l'import.
- Import : un commentaire, une note ou une date vide dans le fichier n'efface plus la valeur en place.
- Un membre ne peut plus recréer un titre qui est dans la corbeille, ce qui bloquait sa restauration.
- Textes et nombres trop grands : erreur claire au lieu d'une erreur 500.

## [0.6.1] - 2026-12-24

### Ajouté

- Documentation : six schémas Excalidraw modifiables dans `docs/schemas/` (architecture, base, déploiement, relevé, contrôles de sécurité, branches).

## [0.6.0] - 2026-12-24

### Ajouté

- Import : un administrateur peut ajouter des liens de lecture à des fiches existantes. Les liens en place ne changent pas.

## [0.5.0] - 2026-12-24

### Ajouté

- Relevé de nuit : flux RSS de WEBTOON, pour toute fiche avec un lien `webtoons.com` en français ou en anglais. 16 liens officiels français ajoutés au catalogue.
- Notifications Discord sur deux salons : bilan du relevé, et vie du projet (déploiements, CI en échec, PR, issues, versions). Sans webhook configuré, rien n'est envoyé.

### Modifié

- Liens manga-scantrad : `.io` devient `.com`.

## [0.4.0] - 2026-12-24

### Ajouté

- Fiches : artiste, pays d'origine, dates du premier et du dernier chapitre (année, mois ou jour), dernier chapitre connu en français et en anglais.
- Genres : 70 entrées au lieu de 14, classées en genres, public et thèmes. Filtres du catalogue par thème, public et pays.
- Plusieurs liens de lecture par webtoon, chacun avec sa langue. Le lien existant est repris comme lien principal.
- Chapitres restants par langue sur les cartes et la fiche (« 12 à lire en FR, 20 en EN »). La progression reste unique.
- Commande `node ace webtoons:sync` et workflow `update-catalogue.yml` : complètent les fiches et relèvent les chapitres chaque nuit sur MangaUpdates et MangaDex.

### Modifié

- API : `links` (liste) remplace `link` (adresse seule). Les anciens exports restent importables.
- Statistiques : le classement et le nombre de genres ignorent les thèmes et le public.
- `README.md` remis à jour.

## [0.3.0] - 2026-12-24

### Ajouté

- Catalogue et fiches lisibles sans compte, en lecture seule. Le lien de lecture n'est renvoyé qu'aux comptes connectés. Sans session, l'accueil mène au catalogue et l'en-tête propose « Se connecter ».

### Modifié

- **Basic Auth retirée** : plus de fenêtre d'identifiants avant le site. Les variables `NUXT_BASIC_AUTH_*` ne servent plus.

### Sécurité

- Essais de connexion, d'inscription et de réinitialisation limités par adresse, `429` pendant 15 minutes (`@adonisjs/limiter` 3.1.0, nouvelle dépendance).
- Le proxy refuse les écritures envoyées par un autre site (#121).

## [0.2.0] - 2026-12-24

### Ajouté

- Documentation : `docs/INCIDENT.md`, procédure à suivre quand un hébergeur est piraté ou qu'un secret a fuité.
- Tests de bout en bout Playwright et job CI `e2e` : stack complète en conditions de production (#88).
- Catalogue : bouton +1 chapitre sur les titres « à lire » et « en cours », en vue grille et en vue liste, avec la progression `X / Y` (#76).
- Historique de lecture : table `reading_logs` (une ligne par changement de chapitres lus, baisses comprises, écrite dans la même transaction que la mise à jour), endpoint `GET /api/user/list/:id/history` paginé et frise « Historique de lecture » sur la fiche webtoon avec « Voir plus ». Pas d'historique rétroactif pour les progressions existantes.
- Statistiques d'activité : endpoint `GET /api/stats/activity` (chapitres lus par jour en heure de Paris, série en cours, meilleure série, chapitres du mois), calendrier de lecture sur 12 mois et tuiles « Série en cours », « Meilleure série », « Chapitres ce mois-ci » sur la page statistiques.
- Titres alternatifs et anti-doublon : table `webtoon_titles` (titre, langue), colonne `normalized_title` sur `webtoons` (remplie pour les titres existants par la migration), champ `alternativeTitles` dans `GET`, `POST` et `PUT /api/webtoons`, endpoint `GET /api/webtoons/check-duplicate`. Un titre dont la forme normalisée (sans casse, accents ni ponctuation) existe déjà sur un autre webtoon est refusé (422). Formulaire : ajout et retrait de titres alternatifs, alerte non bloquante « Ce webtoon existe peut-être déjà ». Fiche : section « Autres titres ». La recherche du catalogue trouve aussi les titres alternatifs.
- Rythme de parution : colonnes `publication_status` (`ongoing`, `hiatus`, `finished`, `cancelled`), `release_day` (0 = lundi à 6 = dimanche) et `release_frequency` (`weekly`, `biweekly`, `monthly`, `irregular`) sur `webtoons`, exposées par `GET`, `POST` et `PUT /api/webtoons`. Champ `newChapterLikely` sur les entrées de la liste de lecture et endpoint `GET /api/user/list/to-read-this-week`. Formulaire : statut de publication, fréquence et jour de parution. Fiche : statut et rythme ("Hebdomadaire, le mardi"). Cartes : badges « Nouveau chapitre probable » et « Série en pause ». Accueil : section « À lire cette semaine ».

- Tags personnels : tables `tags` (nom unique par utilisateur sans tenir compte de la casse, 40 caractères au plus, couleur parmi les cinq couleurs de la charte, 50 tags au plus) et `user_webtoon_tags`, rattachées à la liste de lecture et non au catalogue. Endpoints `GET`, `POST`, `PUT` et `DELETE /api/user/tags` (avec le nombre d'entrées par tag), champ `tagIds` dans `POST` et `PUT /api/user/list` (remplacement complet) et `tags` sur chaque entrée de la liste. Page « Mes tags » (`/liste/tags`, lien « Gérer mes tags » depuis la liste) : création, renommage, couleur, suppression avec confirmation. Tags en cases à cocher dans la modale d'édition, pastilles sur les cartes et filtre « Tag » dans la liste de lecture, combiné aux autres filtres. Supprimer un tag le retire des entrées sans toucher aux entrées.

- Corbeille : colonne `deleted_at` sur `webtoons`, endpoints `GET /api/trash` (avec la date de purge prévue), `POST /api/webtoons/:id/restore` (`409` si un titre a été repris entre-temps) et `DELETE /api/trash/:id` (suppression définitive en cascade). Purge automatique des webtoons en corbeille depuis 30 jours, au démarrage du backend et à chaque consultation de la corbeille. Page « Corbeille » (`/catalogue/corbeille`, lien depuis le catalogue) : restauration, suppression définitive avec confirmation, date de suppression définitive. Toast « Déplacé dans la corbeille » avec bouton « Annuler » après une suppression depuis la fiche.

- Import / export : endpoints `GET /api/user/export` (JSON versionné `version: 1` ou CSV UTF-8 avec BOM, séparateur `;`, formules neutralisées, en pièce jointe) et `POST /api/user/import` en deux temps (`mode=preview` sans écriture, puis `mode=apply` en une seule transaction, tout ou rien). Correspondance par titre normalisé (principal ou alternatif), création des webtoons absents du catalogue, restauration de ceux en corbeille, progression la plus avancée gardée en cas de conflit, historique réinséré pour les entrées créées, tags recréés par nom. Corps de 2 Mo et 2 000 entrées au plus. Page « Mes données » (`/liste/donnees`, lien depuis la liste) : export JSON et CSV, import d'un fichier avec aperçu détaillé et bouton « Appliquer » bloqué en cas d'erreur. Format décrit dans `docs/FORMAT_EXPORT.md`.

- Couvertures envoyées : endpoints `POST /api/webtoons/:id/cover` (multipart, champ `cover`, 4 Mo au plus pour rester sous le plafond de 4,5 Mo de Vercel, type contrôlé sur le contenu : JPEG, PNG, WebP, GIF ou AVIF, 16 mégapixels au plus, SVG refusé dès les premiers octets), `DELETE /api/webtoons/:id/cover` et `GET /api/covers/:file`. Conversion en WebP (600 px de large au plus, qualité adaptée pour viser 100 Ko, orientation appliquée, métadonnées retirées, une conversion à la fois), nom `<uuid>.webp`, stockage dans `COVERS_DIR` (dossier partagé hors des releases en production). L'ancien fichier est supprimé au remplacement et à la suppression définitive du webtoon. Formulaire webtoon : choix « Adresse web » ou « Fichier », aperçu, messages d'erreur, état « Envoi de la couverture... » ; en création, le fichier part après l'enregistrement du webtoon. Dépendance `sharp` 0.35.6 (backend).

- Thème sombre (étape 22) : palette sombre déclinée de la charte (fonds bruns chauds, texte crème, accents éclaircis), mêmes tokens redéfinis sous `:root[data-theme='dark']`. Sélecteur « Clair / Sombre / Système » dans l'en-tête (boutons radio, clavier), Clair par défaut, choix mémorisé dans `localStorage` et suivi entre onglets ; sélecteur masqué (place gardée) jusqu'à la relecture du choix, contour système en contrastes forcés ; « Système » suit `prefers-color-scheme` en direct. Script inline en tête du `<head>` qui pose `data-theme` et la meta `theme-color` avant le premier rendu (pas de flash), `color-scheme` suivi en CSS. Tests : contrastes AA calculés pour les deux thèmes (Vitest) et E2E Playwright (persistance au rechargement, absence de flash, mode Système, clavier).

- Application installable (étape 23) : manifeste `manifest.webmanifest` (`start_url` `/liste`, `standalone`, couleurs du thème clair, icônes 192, 512 et 512 « maskable » générées depuis le logo vectoriel, sources `logo/lfdc_icon.svg` et `logo/lfdc_icon_maskable.svg`), lié avec `crossorigin="use-credentials"` (identifiants Basic Auth envoyés si le fichier est protégé) ; raccourci « Reprendre ma lecture » vers `/liste?statut=reading`. Service worker écrit à la main (`public/sw.js`, sans dépendance, enregistré en production seulement) : cache de l'interface uniquement (`/_nuxt/`, polices, icônes, page hors ligne), jamais `/api/**`, ni les couvertures, ni les pages, ni les requêtes autres que GET ; navigations laissées au navigateur (invite native de la Basic Auth) sauf si `navigator.onLine` est faux, auquel cas `offline.html` est servie ; mise en cache des assets en tâche de fond (`waitUntil`), réponses 200 non redirigées seulement ; caches versionnés, anciens caches supprimés à l'activation, pas de `skipWaiting`. Hors ligne, le +1 est refusé avec « Pas de connexion : la progression n'a pas été enregistrée. » (aussi en cas de coupure pendant la requête). CSP : `worker-src 'self'` et `manifest-src 'self'`. Tests : Vitest (manifeste, service worker exécuté dans un faux scope, filtre `?statut=`, message hors ligne, enregistrement) et E2E Playwright (manifeste et icônes, activation du service worker, page hors ligne, +1 hors ligne, absence de violation CSP).

- Authentification (étape 24) : session par cookie `lfdc_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en production, 14 jours glissants), paquets officiels `@adonisjs/session` 8.4.0 (nouvelle dépendance, store en base, table `sessions`) et `@adonisjs/auth` (guard session). Endpoints `POST /api/auth/register` (sur invitation), `POST /api/auth/login` (pseudo ou e-mail), `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/reset-password`. Tables `invitations` et `password_resets` (jetons stockés en SHA-256 seulement, 7 jours et 1 heure, usage unique), colonne `users.email` et unicité sans casse du pseudo et de l'e-mail. Commandes `node ace user:invite` et `node ace user:reset-password <e-mail ou pseudo>` (options `--base-url`, `--json`) : pas d'envoi d'e-mail. Message de connexion refusée unique (« Identifiants invalides ») et hash factice si le compte n'existe pas. Jetons vérifiés avant tout hachage ; unicité du pseudo et de l'e-mail tranchée par les index après une invitation valide (pas d'énumération des comptes) ; la réinitialisation supprime les sessions du compte. Pages `/connexion`, `/inscription` et `/reinitialisation`, pseudo et bouton « Se déconnecter » dans l'en-tête, middleware de route global (redirection vers `/connexion?redirect=...`, cible validée, chemins normalisés en `//hote` refusés), état du compte résolu au rendu serveur, retour à la connexion sur toute `401`, alerte « Le serveur ne répond pas » sans redirection sur une autre erreur de `/api/auth/me`, jeton d'invitation ou de réinitialisation retiré de l'URL. Tests Japa (inscription, connexion, déconnexion, `me`, `401` sans session, réinitialisation, commandes), Vitest (pages, middleware, validation de `redirect`, cookies du proxy) et E2E (parcours complet ; tous les tests passent par un compte créé sur invitation, `storageState` global).

- Isolation des données et rôles (étape 25) : colonne `users.role` (`user` par défaut ou `admin`, contrainte `CHECK`) ; la migration donne `admin` au compte le plus ancien, et à lui seul, si aucun admin n'existe. Commande `node ace user:role <pseudo> <admin|user>` (le dernier admin ne peut pas être rétrogradé). Colonne `webtoons.created_by` (FK `users`, `ON DELETE SET NULL`, NULL pour les fiches existantes, jamais renvoyée par l'API). Middleware nommé `admin` (`403` `{ "message": "Forbidden" }`), sans nouvelle dépendance. `GET /api/auth/me`, `login` et `register` renvoient `role`. Frontend : `useAuth().isAdmin`, boutons Modifier, Supprimer et Corbeille masqués pour un compte `user`, middleware de route `admin` sur `/catalogue/corbeille` et `/catalogue/:id/edit` (retour au catalogue ou à la fiche), message « Action réservée à l'administrateur. » sur un `403`. Tests Japa d'isolation (deux comptes et un admin, chaque endpoint utilisateur), de droits (`403` et `2xx` sur chaque écriture réservée, fenêtre de couverture du créateur), de la migration et de la commande ; Vitest (affichage conditionnel, middleware) ; E2E avec un second compte invité.

### Modifié

- **Droits sur le catalogue partagé (étape 25)** : `PUT` et `DELETE /api/webtoons/:id` (titres alternatifs compris), `POST /api/webtoons/:id/restore`, `DELETE /api/webtoons/:id/cover`, `GET /api/trash` et `DELETE /api/trash/:id` sont réservés à l'admin (`403` sinon). `POST /api/webtoons` reste ouvert à tout compte ; `POST /api/webtoons/:id/cover` est permis à l'admin et au créateur de la fiche dans les 15 minutes qui suivent la création. Import : un webtoon présent seulement dans la corbeille n'est restauré que pour un admin ; pour un autre compte, c'est une erreur du rapport (rien n'est restauré ni recréé).
- Seeders : le compte de développement `mvth1s` et le compte propriétaire créé par `bootstrap_seeder.ts` sont `admin`. Compte E2E principal promu `admin` par `node ace user:role` (`E2E_ACE_COMMAND` pour lancer `node ace` autrement, par exemple avec Docker).
- **Toute route `/api/**` exige une session** (`401` `{ "message": "Unauthorized" }` sinon), catalogue et couvertures compris ; seuls `GET /health`, `POST /api/auth/login`, `/register` et `/reset-password` restent accessibles sans session. `X-Api-Key` reste exigé en production en plus. `getCurrentUser(ctx)` renvoie l'utilisateur de la session au lieu du premier utilisateur de la table : liste, tags, historique, import / export et statistiques sont ceux du compte connecté.
- Proxy Nitro : transmet au backend le seul cookie de session, relaie chaque `Set-Cookie` au navigateur sans attribut `Domain`, et ajoute `Cache-Control: no-store` aux réponses `/api` qui n'en ont pas (couvertures exceptées).
- Seeder de développement : le compte `mvth1s` reçoit l'e-mail `mvth1s@example.com` et un mot de passe aléatoire affiché une fois par `node ace db:seed` (compte existant inchangé : `node ace user:reset-password mvth1s`).
- `AppInput` : props `autocomplete` et `name`.
- Documentation : le cahier des charges remplace JWT par la session par cookie et indique le hachage réel des mots de passe (scrypt, et non bcrypt).

- Liste de lecture : l'onglet de statut est lu dans l'URL (`?statut=reading`...) et y est recopié au clic, sans entrée d'historique.

- Couleurs codées en dur remplacées par des tokens : dégradés des couvertures générées (`--cover-*`), couleurs des tags de genre (`--color-*-ink` sur `--color-*-tint`), ombre d'`AppCard` (`--shadow-soft`), voile des modales (`--color-overlay`), texte des boutons principal et secondaire (`--color-on-primary`, `--color-on-beige`). En clair, `--color-on-primary` passe à `#25231B` (5,24:1 sur l'olive, contre 3,75:1 avec `--color-text`) : le bouton principal en 14px de la page « Mes données » devient conforme AA.

- `deploy-backend.yml` : dossier partagé `<APP_DIR>/shared/covers` créé s'il manque, `COVERS_DIR` passé aux commandes du déploiement ; le nettoyage garde la release en service, la précédente et les 3 plus récentes (au lieu des deux premières seulement). Nouvelle variable de site alwaysdata `COVERS_DIR`, obligatoire en production (`docs/DEPLOIEMENT.md`, section 4.4).
- Bodyparser du backend : multipart activé pour `POST /api/webtoons/:id/cover` seulement. Les fichiers temporaires de l'envoi (toutes les parties) sont supprimés après chaque requête, et ceux abandonnés depuis plus d'une heure au démarrage. Proxy Nitro : 4 Mo et 30 s pour cette route, relais de `Cache-Control` (`public` réécrit en `private`, derrière la Basic Auth) et de `X-Content-Type-Options`.
- `PUT /api/webtoons/:id` accepte comme `coverUrl` le chemin local actuel du webtoon (renvoyé tel quel par le formulaire), `422` pour tout autre chemin local ; remplacer une couverture envoyée par une URL externe supprime le fichier. L'import accepte un chemin local exporté mais l'ignore (avertissement) : les images ne sont pas dans l'export.
- docker-compose : volume `covers_data` pour les couvertures du backend.

- Bodyparser du backend : limite JSON de 2 Mo pour `POST /api/user/import` seulement (100 ko ailleurs) ; proxy Nitro aligné (2 Mo et 30 s pour l'import) et relais de l'en-tête `Content-Disposition`.
- `AppButton` : prop `download` (lien de téléchargement ouvert sur place).
- **Comportement de `DELETE /api/webtoons/:id`** : le webtoon est mis en corbeille au lieu d'être supprimé. Ses entrées de liste, leur historique, leurs tags et ses titres alternatifs sont conservés mais masqués partout (catalogue, fiche en `404`, liste de lecture, statistiques, nombre d'entrées des tags, anti-doublon), et reviennent à l'identique à la restauration. La suppression définitive passe par `DELETE /api/trash/:id`.
- Schéma : la contrainte `UNIQUE` sur `webtoons.title` devient un index unique partiel (`WHERE deleted_at IS NULL`) ; un titre en corbeille peut être recréé. Le rollback de la migration supprime définitivement les webtoons en corbeille.
- **Règle métier** : atteindre `chapters_total` ne passe plus une entrée en `completed` que si le webtoon est `finished`. Une série en cours, en pause ou annulée reste « En cours » une fois à jour. La migration met `finished` aux webtoons existants dont `chapters_total` est renseigné (comportement inchangé pour eux) et `ongoing` aux autres ; les nouveaux webtoons sont `ongoing` par défaut. Pas de complétion rétroactive quand un webtoon passe ensuite à `finished`.
- **Règle métier** : `chapters_read` n'est plus borné par `chapters_total` que pour un webtoon `finished` (`422` au-delà). Pour une série en cours, en pause ou annulée, `chapters_total` devient le nombre de chapitres parus connus, informatif : le `+1` reste proposé et peut le dépasser, sans jamais modifier le catalogue. Affichage `Ch. 12 (10 parus)` sur la carte, le tableau du catalogue et la fiche ; barre de progression plafonnée à 100 % ; formulaire d'édition sans maximum pour ces séries. La borne n'est vérifiée que si `chaptersRead` change (une entrée déjà au-delà reste modifiable).
- Données de démonstration (seeder de développement) : statuts de publication, deux séries hebdomadaires et une série en pause ; « Garbage Time » apparaît dans « À lire cette semaine ».
- Réponses de `POST`, `PUT` et `PATCH /api/user/list` : champs additifs `newChapterLikely` et `tags`.
- Roadmap : Phases 2 et 3 détaillées étape par étape (#86).
- Nuxt 4.7.1 (#94).

### Corrigé

- `+1 chapitre` depuis un onglet pas à jour ne fait plus reculer la progression : `PATCH /api/user/list/:id/progress` accepte `{ "increment": true }`, calculé par le serveur sous verrou (#117). `{ "chaptersRead": N }` reste accepté.
- Retour arrière du backend : `webtoons.normalized_title` a une valeur par défaut, l'ancienne version peut de nouveau ajouter un webtoon (#120).
- `deploy-backend.yml` : l'accès à l'API alwaysdata est vérifié avant l'envoi et la migration (#114).
- `deploy-backend.yml` : base sauvegardée sur le serveur avant chaque migration, 3 derniers fichiers gardés.

### Sécurité

- Dépendances vulnérables corrigées dans les deux apps, override `tar ^8.1.9` côté frontend (#87).

## [0.1.3] - 2026-11-21

### Corrigé

- `GET /health` vérifie l'accès à la table `genres` (`SELECT 1 FROM genres LIMIT 1` avec `_app`) et non plus seulement la connexion. Réponses inchangées : `200` ou `503`, sans détail.

## [0.1.2] - 2026-11-20

Mises à jour de dépendances, PostgreSQL 17 et ajustements.

### Ajouté

- `GET /api/stats` : champ additif `distinctGenres` (nombre de genres distincts dans la liste de lecture).
- Page statistiques : tuile « Genres explorés » à la place de « En cours » (retour aux 4 tuiles du UI kit).

### Modifié

- PostgreSQL 16 -> 17 en local et en CI (`docker-compose.yml`, `ci.yml`). La base alwaysdata est déjà en 17 : local, CI et production sont alignés. Le volume local existant en 16 est illisible en 17 et doit être recréé (détruit les données locales) : `docker compose down && docker volume rm le-fil-des-chapitres_postgres_data && docker compose up -d`.
- `coverUrl` n'accepte plus que `https://` (création et mise à jour, `422` sinon) ; `link` est inchangé. Un `PUT` renvoyant un ancien `coverUrl` en http est rejeté ; si `coverUrl` est omis, la valeur en base est inchangée. Aucune ligne http en local, production non vérifiée.
- `happy-dom` 21.0.4 (alerte de sécurité, #55).
- Backend : `pg` 8.23.1, `@types/luxon` 3.7.6, `typescript` 6.0 (aligné sur le frontend, borne `~6.0` car typescript-eslint exige une version inférieure à 6.1).
- Frontend : `typescript` borné à `~6.0`, `vue-tsc` épinglé en version exacte 3.3.11.
- CI : `actions/checkout` v7.0.1 et `actions/setup-node` v7.1.0, toujours épinglées par SHA.

### Non retenu

- Avis picomatch GHSA-fc5q-39xc-vjpf : retiré par GitHub le 2026-11-18 ; il faisait échouer `deps-audit` sur des PR Dependabot (#56 à #59, fermées).
- `typescript` 7.0 : pas d'API programmatique stable, `vue-tsc` et typescript-eslint incompatibles. À reprendre avec la 7.1.
- `@types/node` 26 : les types suivent le runtime Node.js 24.
- `vitest` 5 (et `@nuxt/test-utils` 4.4 qui l'accepte) : publiés depuis moins de 14 jours ; montée à faire à la main plus tard, Dependabot ignorant les majeures npm.
- `vue-tsc` 3.3.12 à 3.3.14 : faux positifs TS2339 sur les handlers inline de `design-system.vue`. Version épinglée en exact 3.3.11 ; Dependabot ignore les versions >=3.3.12 <3.4.0.

## [0.1.1] - 2026-11-11

Refonte visuelle alignée sur le UI kit Claude Design.

### Ajouté

- Sources du UI kit dans `Maquette/ui-kit/` (#39).
- Tokens du UI kit, couleurs de statut et de genre, polices auto-hébergées (#40).
- Couvertures générées (9 dégradés, pile de livres), pastille de statut, tags de genre et carte webtoon (#41).
- Accueil en tableau de bord (#43).
- Données de démonstration plus riches pour le développement (#48).
- Respect de `prefers-reduced-motion` : transitions neutralisées sur demande du système.

### Modifié

- Header, recherche globale et menu mobile (#42).
- Catalogue (#44), liste de lecture avec onglets de statut et modale d'édition (#45), statistiques (#46), fiche webtoon et formulaires (#47).
- Polices servies depuis `/fonts` (plus de Google Fonts), taille minimale de 14 px (#40).

### Corrigé

- Séparateur de milliers visible et pistes de la barre de statistiques alignées (#49).

### Sécurité

- Tokens d'accessibilité (`--color-on-accent`, `--color-focus`, `--color-field-border`) pour le contraste AA (#40).
- CSP `font-src 'self'` : plus de ressource de police externe (#40).

## [0.1.0] - 2026-11-11

Première version (Phase 1, MVP). Les PR #1 et #2 portent les ressources du projet.

### Ajouté

- Projet full-stack Nuxt 4, AdonisJS et PostgreSQL, lancé par Docker Compose (#3).
- Schéma de base de données et migrations : utilisateurs, webtoons, genres, jonctions (#4).
- API CRUD des webtoons et endpoint des genres (#5).
- API de la liste de lecture (ajout, édition, progression, retrait) et des statistiques (#6).
- Design system et charte graphique (#7), logos et favicons (#13).
- Pages du catalogue, seeder de démonstration et Adminer (#8).
- Formulaires de création et de modification des webtoons (#9).
- Page de liste de lecture avec filtres et changement de statut (#10).
- Bouton +1 chapitre pour la progression rapide (#11).
- Page statistiques (#12) et page d'accueil en mini tableau de bord (#14).
- Intégration continue GitHub Actions (#15).
- Composant `AppModal` accessible et messages toast (#20).
- Ajout d'un webtoon à sa liste depuis la fiche (#22).
- Catalogue : recherche, filtres, tris et bascule grille / liste (#23).
- Liste : édition d'une entrée, saisie directe du chapitre et retrait (#24).
- Liste : recherche, filtre par note minimale et tris (#26).
- Déploiement : protection de l'instance, workflow alwaysdata, Vercel et guides (#25).
- Tests backend de la liste de lecture et des statistiques (#21).

### Modifié

- Identité de l'éditeur remplacée par le pseudo Mvth1s (#16).
- Migration vers AdonisJS 7 (#18).
- Agents au contrat et documentation alignée sur alwaysdata, Vercel et la sécurité (#19).
- `AppModal` et toasts remplacent `confirm` et `alert` (#20).

### Corrigé

- Réponse 404 au lieu de 500 pour un identifiant non UUID (#21).
- Couvertures, contrastes AA et vérification responsive (#27).

### Sécurité

- `link` et `coverUrl` limités aux protocoles http et https (#17).
- Socle de sécurité : secrets hors dépôt, trois rôles PostgreSQL (`_owner`, `_app`, `_ro`) (#18).
- Proxy Nitro avec `X-Api-Key`, HTTP Basic Auth sur le frontend, `GET /health` public (#25).

[Unreleased]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.18.1...HEAD
[0.18.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.18.0...v0.18.1
[0.18.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.16.2...v0.17.0
[0.16.2]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.16.1...v0.16.2
[0.16.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.15.1...v0.16.0
[0.15.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.15.0...v0.15.1
[0.15.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.12.1...v0.13.0
[0.12.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.9.1...v0.10.0
[0.9.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Mvth1s/Le-Fil-des-Chapitres/releases/tag/v0.1.0
