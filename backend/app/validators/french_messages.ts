/**
 * Messages de validation par defaut, en francais (issue #122), par nom de
 * regle. Le frontend les affiche tels quels sous le champ concerne : ils ne
 * citent donc pas son nom technique. Poses pour tous les validators par
 * start/validator.ts ; un validator garde ses messages propres
 * (account_rules.ts, tags).
 */
export const FRENCH_MESSAGES = {
  'required': 'Ce champ est obligatoire.',
  'string': 'Ce champ doit être un texte.',
  'number': 'Ce champ doit être un nombre.',
  'boolean': 'Ce champ doit valoir vrai ou faux.',
  'object': 'Le contenu de ce champ est invalide.',
  'array': 'Ce champ doit être une liste.',
  'date': 'Cette date est invalide.',
  'email': "Cette adresse e-mail n'est pas valide.",
  'url': 'Cette adresse est invalide. Elle doit commencer par https://.',
  'regex': "Ce champ n'a pas le bon format.",
  'uuid': 'Cet identifiant est invalide.',
  'enum': "Ce choix n'est pas proposé.",
  'literal': 'La valeur attendue est {{ expectedValue }}.',
  'minLength': 'Ce champ fait au moins {{ min }} caractère(s).',
  'maxLength': 'Ce champ ne dépasse pas {{ max }} caractères.',
  'array.minLength': 'Il faut au moins {{ min }} élément(s).',
  'array.maxLength': 'Il y a au plus {{ max }} éléments.',
  'distinct': 'La même valeur apparaît deux fois.',
  'min': 'La valeur minimale est {{ min }}.',
  'max': 'La valeur maximale est {{ max }}.',
  'range': 'La valeur doit être comprise entre {{ min }} et {{ max }}.',
  'positive': 'La valeur doit être supérieure à zéro.',
  'withoutDecimals': 'La valeur doit être un nombre entier.',
  'union': 'Cette valeur est invalide.',
  'unionGroup': 'Cette valeur est invalide.',
  'unionOfTypes': 'Cette valeur est invalide.',
  'database.unique': 'Cette valeur est déjà prise.',
  'title.database.unique': 'Ce titre est déjà dans le catalogue.',
  'alternativeTitles.*.title.database.unique': 'Ce titre appartient déjà à un autre webtoon.',
  // Regles propres au projet.
  'isoDay': 'Cette date est invalide (format attendu : AAAA-MM-JJ).',
  'isoDateTime': 'Cette date est invalide (date et heure avec fuseau attendues).',
  'notFuture': 'Cette date est dans le futur.',
  'halfStep': 'La note avance par demi-point.',
}
