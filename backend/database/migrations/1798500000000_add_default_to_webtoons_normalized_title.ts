import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Valeur par defaut '' sur webtoons.normalized_title (#120).
 *
 * La colonne (etape 16) est NOT NULL sans defaut. Apres un retour arriere
 * vers une release qui ne la connait pas (docs/DEPLOIEMENT.md, 11.2 : les
 * migrations ne sont pas annulees), chaque ajout de webtoon echouerait.
 * Le code actuel remplit toujours la colonne (hook du modele, import) : ce
 * defaut ne sert qu'a l'ancien code. Une fiche restee a '' est seulement
 * absente de l'anti-doublon, jusqu'a son prochain enregistrement.
 *
 * SQL brut : .alter() de Knex redefinirait aussi le type et NOT NULL.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw("ALTER TABLE webtoons ALTER COLUMN normalized_title SET DEFAULT ''")
  }

  async down() {
    this.schema.raw('ALTER TABLE webtoons ALTER COLUMN normalized_title DROP DEFAULT')
  }
}
