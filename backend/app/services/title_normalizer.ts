/**
 * Forme canonique d'un titre, utilisee pour la recherche et l'anti-doublon
 * (roadmap etape 16). Stockee dans les colonnes normalized_title de
 * webtoons et webtoon_titles, remplies par les hooks des modeles et par la
 * migration de l'etape 16 pour les lignes existantes.
 *
 * Etapes, dans cet ordre :
 * 1. NFD : chaque lettre accentuee devient lettre de base + signe
 *    diacritique combinant. On retire seulement les diacritiques du bloc
 *    U+0300 a U+036F (accents latins) : "Heroine" = "Héroïne". Pas \p{M} :
 *    il retirerait aussi les marques de voisement japonaises ("バ" deviendrait
 *    "ハ"). NFC recompose ensuite ce que NFD a decompose (syllabes hangul,
 *    kana voises).
 * 2. Minuscules.
 * 3. Apostrophes retirees sans espace : "Hero's" = "Heros".
 * 4. Toute autre ponctuation ou symbole devient un espace :
 *    "Tower-of-God" = "Tower of God", "Solo Leveling: Ragnarok" =
 *    "Solo Leveling Ragnarok". Les lettres de toutes les ecritures (coreen,
 *    japonais...), leurs signes combinants restants et les chiffres sont
 *    conserves.
 * 5. Espaces multiples reduits a un seul, puis trim.
 *
 * Le resultat ne contient donc jamais "%" ni "_" : il peut etre insere tel
 * quel dans un motif LIKE sans echappement.
 *
 * Toute modification de cette fonction rend obsoletes les valeurs deja
 * stockees : il faut alors une migration qui recalcule les deux colonnes.
 */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['\u2019`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}
