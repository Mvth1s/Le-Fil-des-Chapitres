# Format d'export et d'import

Roadmap, étape 20. Ce document décrit les fichiers produits par `GET /api/user/export`
et le fichier accepté par `POST /api/user/import`.

- **JSON, version 1** : sauvegarde complète de la liste de lecture. C'est le seul format
  réimportable.
- **CSV** : vue à plat pour un tableur (Excel, LibreOffice Calc). Il ne se réimporte pas.

Dans l'application : page « Mes données » (`/liste/donnees`), lien depuis « Ma liste ».

---

## 1. Ce qui est exporté

Uniquement les données de l'utilisateur courant :

- les entrées **visibles** de sa liste de lecture (une entrée dont le webtoon est dans la
  corbeille n'est pas exportée) ;
- pour chaque entrée, la fiche du webtoon telle qu'elle est dans le catalogue ;
- tous ses tags, y compris ceux qui ne sont posés sur aucune entrée ;
- l'historique de progression (`reading_logs`) de chaque entrée.

Ne sont pas exportés : les identifiants internes (UUID), les dates de création et de
modification des lignes, les webtoons du catalogue absents de la liste, les images.

Nom du fichier : `le-fil-des-chapitres-AAAA-MM-JJ.json` (ou `.csv`), date du jour à Paris.

### 1.1 Couvertures envoyées (étape 21)

Les **images ne sont pas dans l'export**, ni en JSON ni en CSV. Pour une couverture
envoyée depuis l'application, `coverUrl` contient seulement son chemin sur l'instance
(`/api/covers/<uuid>.webp`). Une URL `https://` externe est exportée telle quelle.

À l'import, un chemin `/api/covers/<uuid>.webp` est accepté (un export se réimporte
toujours) mais **ignoré** : un webtoon créé par l'import reçoit `coverUrl = null` et
l'aperçu affiche l'avertissement « Couverture envoyée non incluse dans l'export :
ignorée, à renvoyer depuis la fiche. ». Raison : le chemin ne désigne aucun fichier
d'une autre instance, et sur la même instance il pourrait désigner le fichier d'un
autre webtoon (sa suppression effacerait alors l'image des deux). Un webtoon déjà
présent dans le catalogue n'est jamais modifié par l'import, sa couverture reste.
Tout autre chemin (relatif, autre extension) est refusé comme avant.

Sauvegarder les images : copier le dossier `COVERS_DIR` (`docs/DEPLOIEMENT.md`,
section 4.4).

---

## 2. JSON, version 1

Encodage UTF-8, JSON compact (sans indentation). Les entrées sont triées par titre, les
tags par nom.

### 2.1 Racine

| Champ | Type | Obligatoire à l'import | Description |
|---|---|---|---|
| `version` | nombre | oui, exactement `1` | Version du format. Toute évolution incompatible passera à `2`. |
| `exportedAt` | chaîne | non | Date de l'export, ISO 8601 en UTC (`2026-12-19T10:00:00.000Z`). Ignorée à l'import. |
| `entries` | tableau | oui (vide permis) | Entrées de la liste, 2 000 au plus. |
| `tags` | tableau | non | Tags de l'utilisateur (nom et couleur). |

### 2.2 Entrée (`entries[]`)

| Champ | Type | Obligatoire | Règles |
|---|---|---|---|
| `webtoon` | objet | oui | Voir 2.3. |
| `status` | chaîne | oui | `reading`, `completed`, `on_hold`, `dropped` ou `plan_to_read`. |
| `chaptersRead` | entier | oui | De 0 à 1 000 000. |
| `readingLanguage` | chaîne | non | Langue de lecture, `fr` ou `en`. Absente : `fr` pour une nouvelle entrée, inchangée sinon. Appliquée avec la progression importée. |
| `rating` | nombre ou `null` | non | De 0 à 10, par pas de 0,5. |
| `comment` | chaîne ou `null` | non | 10 000 caractères au plus. |
| `personalLink` | chaîne ou `null` | non | Lien de lecture personnel, `http(s)://`, 500 caractères au plus. Ne remplace jamais un lien déjà noté. |
| `startedAt` | chaîne ou `null` | non | Jour civil `AAAA-MM-JJ`, pas après aujourd'hui (heure de Paris). |
| `finishedAt` | chaîne ou `null` | non | Jour civil `AAAA-MM-JJ`, pas après aujourd'hui (heure de Paris). |
| `tags` | tableau de chaînes | non | Noms des tags de l'entrée (1 à 40 caractères), 50 au plus. |
| `history` | tableau | non | Historique de progression, du plus ancien au plus récent, 5 000 lignes au plus. Voir 2.4. |

### 2.3 Webtoon (`entries[].webtoon`)

| Champ | Type | Obligatoire | Règles |
|---|---|---|---|
| `title` | chaîne | oui | 1 à 255 caractères. Sert à retrouver le webtoon (voir 4.1). |
| `author` | chaîne | oui | 1 à 255 caractères. |
| `descriptionFr`, `descriptionEn` | chaîne ou `null` | non | Résumé par langue, 10 000 caractères au plus chacun. |
| `mangaupdatesId`, `mangadexId` | chaîne ou `null` | non | Sources suivies : identifiants tirés de leur adresse. |
| `description` | chaîne ou `null` | non | Exports antérieurs à la 0.9.0. Lue à l'import : langue reconnue, ligne « Source : » convertie en identifiant. Plus jamais écrite. |
| `coverUrl` | chaîne ou `null` | non | URL `https://` (500 caractères au plus), ou chemin d'une couverture envoyée `/api/covers/<uuid>.webp`. Voir 1.1. |
| `links` | tableau | non | Liens officiels du catalogue (liste dans `backend/app/services/official_sites.ts`). À l'import, un lien d'un autre site devient le lien personnel de l'entrée. `[{ "url", "language" }]`, 10 au plus, le premier est le lien principal ; `language` parmi `fr`, `en`, `ko`, `ja`, `zh`, `other`. |
| `link` | chaîne ou `null` | non | Exports antérieurs à la 0.4.0 : un seul lien. Lu à l'import si `links` est absent (langue `other`), plus jamais écrit. |
| `artist` | chaîne ou `null` | non | 255 caractères au plus. |
| `originCountry` | chaîne ou `null` | non | `KR`, `CN`, `JP`, `TW`, `TH`, `ID`, `VN`, `FR`, `BE`, `ES`, `IT`, `GB`, `US` ou `CA`. |
| `releaseStart`, `releaseEnd` | chaîne ou `null` | non | `AAAA`, `AAAA-MM` ou `AAAA-MM-JJ` ; la fin ne précède pas le début. |
| `latestChapterFr`, `latestChapterEn` | entier ou `null` | non | De 1 à 1 000 000. |
| `chaptersTotal` | entier ou `null` | non | De 1 à 1 000 000. |
| `genres` | tableau de chaînes | non | Slugs des genres (`action`, `romance`, `tranche-de-vie`...), 50 au plus. |
| `alternativeTitles` | tableau | non | `[{ "title", "language" }]`, 100 au plus ; `language` parmi `fr`, `en`, `ko`, `ja`, `other`. |
| `publicationStatus` | chaîne | non | `ongoing` (défaut), `hiatus`, `finished` ou `cancelled`. |
| `releaseDay` | entier ou `null` | non | 0 = lundi à 6 = dimanche. |
| `releaseFrequency` | chaîne ou `null` | non | `weekly`, `biweekly`, `monthly` ou `irregular`. |

### 2.4 Ligne d'historique (`entries[].history[]`)

| Champ | Type | Règles |
|---|---|---|
| `before` | entier | Chapitres lus avant la progression (0 à 1 000 000). |
| `after` | entier | Chapitres lus après la progression (0 à 1 000 000). |
| `createdAt` | chaîne | Date et heure ISO 8601 **avec fuseau** (`2026-03-01T10:00:00.000Z`), pas dans le futur (tolérance de 5 minutes pour l'écart d'horloge). L'export écrit toujours en UTC. |

### 2.5 Tag (`tags[]`)

| Champ | Type | Règles |
|---|---|---|
| `name` | chaîne | 1 à 40 caractères. |
| `color` | chaîne ou `null` | `primary`, `blue`, `rose`, `beige` ou `accent`. Toute autre valeur est remplacée par `primary` à l'import (ce n'est pas une erreur). |

### 2.6 Exemple

Indenté ici pour la lecture.

```json
{
  "version": 1,
  "exportedAt": "2026-12-19T10:00:00.000Z",
  "entries": [
    {
      "webtoon": {
        "title": "Garbage Time",
        "author": "2sung",
        "descriptionFr": null,
        "descriptionEn": null,
        "mangaupdatesId": null,
        "mangadexId": null,
        "coverUrl": null,
        "links": [],
        "artist": null,
        "originCountry": "KR",
        "releaseStart": "2021",
        "releaseEnd": null,
        "latestChapterFr": null,
        "latestChapterEn": null,
        "chaptersTotal": 75,
        "genres": ["comedie", "drame", "sports"],
        "alternativeTitles": [{ "title": "가비지타임", "language": "ko" }],
        "publicationStatus": "ongoing",
        "releaseDay": 1,
        "releaseFrequency": "weekly"
      },
      "status": "reading",
      "chaptersRead": 75,
      "readingLanguage": "fr",
      "rating": 8,
      "comment": null,
      "personalLink": null,
      "startedAt": "2026-05-30",
      "finishedAt": null,
      "tags": ["Relecture"],
      "history": [{ "before": 70, "after": 75, "createdAt": "2026-12-01T19:12:44.000Z" }]
    }
  ],
  "tags": [{ "name": "Relecture", "color": "rose" }]
}
```

---

## 3. CSV

Une ligne par entrée, dans le même ordre que le JSON.

- **Encodage** : UTF-8 précédé du BOM (`EF BB BF`). Sans BOM, Excel lit le fichier en
  Windows-1252 et casse les accents.
- **Séparateur** : point-virgule `;`. C'est le séparateur attendu par Excel et LibreOffice
  Calc en français, où la virgule est le séparateur décimal.
- **Fin de ligne** : CRLF. Première ligne : en-têtes.
- **Guillemets** (RFC 4180) : une cellule qui contient `;`, `"`, un retour à la ligne ou des
  espaces en bordure est entourée de guillemets ; ses guillemets sont doublés (`""`).
- **Formules neutralisées** : une cellule texte qui commence par `=`, `+`, `-`, `@`, une
  tabulation ou un retour chariot est précédée d'une apostrophe (`'=SOMME(...)`), pour que le
  tableur ne l'exécute pas.

| Colonne | Contenu |
|---|---|
| Titre | Titre principal du webtoon |
| Auteur | Auteur |
| Statut | `En cours`, `Terminé`, `En pause`, `Abandonné` ou `À lire` |
| Chapitres lus | Entier |
| Chapitres total | Entier, vide si inconnu |
| Note | Virgule décimale (`8,5`), vide si aucune |
| Tags | Noms séparés par `\|` |
| Genres | Noms des genres séparés par `\|` |
| Date de début | `AAAA-MM-JJ` |
| Date de fin | `AAAA-MM-JJ` |
| Commentaire | Texte libre (peut contenir des retours à la ligne) |

Ouverture dans LibreOffice Calc : jeu de caractères `Unicode (UTF-8)`, séparateur
`Point-virgule`, séparateur de chaîne `"` (valeurs proposées par défaut grâce au BOM).

---

## 4. Import

`POST /api/user/import`, corps JSON au format 2, en deux temps :

1. `?mode=preview` (par défaut) : analyse sans rien écrire ;
2. `?mode=apply` : applique dans **une seule transaction**. La moindre erreur annule tout.

Limites : corps de 2 Mo au plus (`413` au-delà, proxy Nitro compris), 2 000 entrées au plus
(`422`). Un fichier qui ne respecte pas le format (version, types, longueurs, valeurs
inconnues, dates dans le futur) est refusé en `422` au format des erreurs de validation,
champ par champ (`entries.3.status`, `entries.0.history.2.createdAt`...). Une date dans le
futur a la règle `notFuture` : jours `startedAt` / `finishedAt` après aujourd'hui (heure de
Paris), ou ligne d'historique datée de plus de 5 minutes après l'heure du serveur.

### 4.1 Correspondance avec le catalogue

Pour chaque entrée, le webtoon est cherché par la **forme normalisée** de son titre
principal, puis de ses titres alternatifs (sans casse, accents, apostrophes ni ponctuation :
même règle que l'anti-doublon), parmi les webtoons **actifs** (titre principal ou titre
alternatif du catalogue).

- Trouvé : le webtoon existant est utilisé. **Le catalogue n'est jamais modifié** (sauf les
  liens de lecture absents de la fiche, ajoutés à la suite quand l'administrateur importe) par
  l'import (genres, total de chapitres, rythme... restent ceux du catalogue).
- Non trouvé, mais un webtoon **en corbeille** correspond : l'aperçu l'indique
  (`webtoon: "restore"`, « restauré depuis la corbeille ») et il est restauré seulement à
  l'application. Son entrée de liste éventuelle, masquée avec lui, redevient visible : elle
  compte toujours comme une **mise à jour** (`toUpdate`), même si sa progression ne change
  pas, jamais comme « inchangée ». Si l'un de ses titres appartient entre-temps à un webtoon
  actif, l'entrée est en erreur. **Restaurer est réservé à l'administrateur** (étape 25) :
  pour un autre compte, l'entrée est en erreur (« seul l'administrateur peut le
  restaurer »), l'application est donc refusée en entier ; le webtoon n'est ni restauré ni
  recréé. Retirer l'entrée du fichier, ou demander à l'administrateur de le restaurer.
- Sinon : le webtoon est créé dans le catalogue avec les données du fichier ; le compte qui
  importe en est enregistré comme créateur. Les genres inconnus sont ignorés et signalés
  (avertissement, pas d'erreur).

Deux entrées du fichier qui désignent le même webtoon sont une erreur (« Ce titre apparaît
déjà dans le fichier »).

### 4.2 Titre déjà dans la liste (conflit)

La **progression la plus avancée** est gardée :

- `chaptersRead` du fichier strictement plus grand : le statut, les chapitres, la note, le
  commentaire et les dates du fichier remplacent ceux de la liste ;
- sinon (égalité comprise) : la liste actuelle est gardée.
- une note, un commentaire ou une date vide dans le fichier n'efface jamais la valeur en place.

Les tags du fichier s'ajoutent aux tags de l'entrée (aucun n'est retiré). Chaque différence
est listée dans `conflicts` avec la version gardée.

### 4.3 Règles métier

- **Pas de borne** : `chaptersRead` peut dépasser `chaptersTotal`, série terminée comprise.
  L'administrateur confirme ou refuse ensuite ce nombre pour la fiche.
- **Passage en `completed`** : seulement quand l'import **change** `chaptersRead` d'une
  entrée existante et atteint le total d'une série `finished` (date de fin du jour si
  absente). Une entrée créée par l'import est restaurée telle qu'exportée : sa création
  n'est pas une progression.
- **Historique** : les lignes `history` du fichier sont réinsérées pour les entrées
  **créées** seulement. Pour une entrée existante, aucun historique n'est fusionné ; si
  l'import change sa progression, une seule ligne `avant -> après` est ajoutée, datée de
  l'import.

### 4.4 Tags

Recréés par nom, sans tenir compte de la casse (« relecture » = « Relecture » : le tag
existant est réutilisé, son nom et sa couleur ne changent pas). Couleur du fichier si elle
fait partie de la charte, sinon `primary`. Si l'import ferait dépasser 50 tags à
l'utilisateur, c'est une erreur globale (`index: null`).

### 4.5 Réponse

`200` en aperçu (même avec des erreurs) et en application réussie ; `422` en application
refusée (même corps, `applied: false`, rien n'est écrit) ; `409` si les données ont changé
pendant l'application (titre créé au même moment) : relancer l'aperçu.

```json
{
  "mode": "preview",
  "applied": false,
  "summary": {
    "toCreate": 1, "toUpdate": 0, "unchanged": 10, "conflicts": 0, "errors": 0,
    "webtoonsToCreate": 1, "webtoonsToRestore": 0, "tagsToCreate": 0
  },
  "toCreate": [{ "index": 0, "title": "...", "webtoon": "create", "warnings": [] }],
  "toUpdate": [],
  "unchanged": [],
  "conflicts": [],
  "errors": [{ "index": 3, "title": "...", "message": "..." }],
  "tagsToCreate": []
}
```

- `index` : position de l'entrée dans le fichier (0 = première).
- `webtoon` : `existing` (déjà au catalogue), `create` (créé) ou `restore` (restauré).
- `conflicts` est informatif : chaque conflit figure aussi dans `toUpdate` (fichier gardé)
  ou `unchanged` (liste gardée).

### 4.6 Idempotence

Importer deux fois le même fichier ne change rien la seconde fois : toutes les entrées sont
`unchanged`, aucun tag ni webtoon n'est créé, aucune ligne d'historique n'est ajoutée.
Après export, suppression définitive puis import, un nouvel export est identique au premier
(hors `exportedAt`).

### 4.7 Limites connues

- **Taille de l'export.** En production, la réponse traverse une fonction Vercel, dont la
  réponse est limitée à **4,5 Mo** : au-delà, le téléchargement échoue. Ordre de grandeur
  mesuré : environ 3,6 Ko par entrée avec 50 lignes d'historique (2 000 entrées et 100 000
  lignes = 7,2 Mo, hors limite), quelques centaines d'octets par entrée sans historique. Une
  liste personnelle de quelques centaines de titres reste très en dessous.
- Un export dépassant 2 Mo (très longue liste avec un historique abondant) ne peut pas
  être réimporté en une fois : le découper en plusieurs fichiers (même `version`).
- Les images de couverture ne sont pas dans l'export (seule l'URL `coverUrl` l'est).
