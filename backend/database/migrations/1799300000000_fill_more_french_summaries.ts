import { BaseSchema } from '@adonisjs/lucid/schema'

/*
| Resumes francais rediges pour le site a partir de l'anglais (27/12/2026),
| pour les 12 fiches sans resume francais chez WEBTOON ni MangaDex. Cle :
| identifiant MangaUpdates ou MangaDex.
*/
const SUMMARIES: Record<string, string> = {
  'm85ad8d':
    "Orphelin recueilli par un père adoptif, Ash lui a voué sa vie. À l'instant de mourir, il découvre que tout lui a été volé, jusqu'au pouvoir suprême qui lui était destiné : les Sept Ailes. Cette fois, il compte bien reprendre son dû.",
  'nffmjfg':
    "Aiden vivotait de petites arnaques dans les ruelles, jusqu'au jour où la plus grande chevalière de l'empire l'enlève. Sa demande est inattendue : jouer le rôle de son mari pendant un an.",
  'ed79f71c-beb1-4133-9be5-37a45fc57895':
    "Blessé lors de son dernier combat, il s'est caché six ans dans la montagne. Il en redescend pour retrouver sa femme disparue, alors que ses ennemis rôdent toujours. Heureusement, il a la meilleure des assistantes : sa petite fille, aiguilles d'acupuncture en main.",
  'djq6i19':
    'Yu Jitae recommence sans cesse la même vie. Malgré sa puissance, il échoue toujours à empêcher la fin du monde, provoquée par quatre jeunes dragons venus sur Terre par ennui. Cette fois, il change de méthode : devenir leur gardien et les élever.',
  'bv0al5f':
    "S'amuser, oui ; croire aux serments d'amour éternel, jamais, surtout dans la bouche d'une jolie fille. C'était sa règle, jusqu'à ce qu'il se retrouve dans un autre monde, face à une princesse bien décidée à ne plus le lâcher.",
  '2exyena':
    "Les démons ont détruit le monde, et Bigang Sa a dû servir des siècles dans leur armée. Après une révolte manquée, il revient dix ans avant l'invasion. Il lui reste ce temps pour former, à la manière des démons, des guerriers du Murim capables de leur résister.",
  'm13i58t':
    "Des failles déversent de nouveau des monstres sur Terre, convoitée par des puissances venues d'ailleurs. Étudiant sans histoire, Sung Suho voit s'éveiller le pouvoir hérité de son père. Pour protéger son monde, il doit conquérir le donjon des ombres et découvrir la légende paternelle. Suite de Solo Leveling.",
  'rzmqjxr':
    "Dragons et magie ne sont plus que des légendes : les Constellations règnent à travers les Joueurs qu'elles ont choisis. Le dernier maître de l'épée ne demandait qu'à vivre en paix. Quand elles vont trop loin, il reprend les armes aux côtés des pires ennemies de l'humanité, les sept princesses du Culte démoniaque.",
  '569xbt4':
    "Le jour où chacun reçoit sa classe, Craig Yates hérite de la meilleure version de la pire : boucher de rang divin. Bonus contre les cochons, et rien d'autre. Tout le monde se moque de lui, mais Craig a un secret : à ses yeux, tout être vivant est un cochon.",
  'v2e55kb':
    "Cinq héros ont jadis sauvé le monde d'un mal ancestral. L'un d'eux renaît sous le nom de Leo Plove et découvre que l'histoire l'a effacé. Il entre à Lumerne, l'académie des héros, pour savoir qui a voulu faire disparaître son nom, et pourquoi.",
  'wpkzu09':
    "Loyal mais boiteux, un vieux porteur n'a jamais pu devenir escorteur. Il meurt en défendant un trésor contre des bandits et se réveille dans le corps de Li Zhenglong, jeune maître de l'agence du Dragon céleste, mort trente ans plus tôt. Son rêve est à portée de main, si la réputation désastreuse de Li ne gâche pas tout.",
  'b5youtq':
    "Pour venger son père, Jin-gwon s'est entraîné dix ans à l'écart du monde. Quand il redescend de la montagne, le Murim a disparu, remplacé par une ère de compétences et de systèmes. Il n'a que sa vieille tenue et ses poings, et il compte prouver que cela suffit.",
}

/** Textes repris d'un site de scans, a remplacer (debut du texte actuel). */
const REPLACED: Record<string, string> = {
  djq6i19: 'Par le studio qui vous a apport',
  m13i58t: 'Seong Sooho vivait comme un',
}

/** Donnees seules. Un texte retouche a la main n'est jamais remplace. */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      for (const [id, summary] of Object.entries(SUMMARIES)) {
        const column = id.includes('-') ? 'mangadex_id' : 'mangaupdates_id'
        await db
          .from('webtoons')
          .where(column, id)
          .where((query) => {
            query.whereNull('description_fr')
            if (REPLACED[id]) query.orWhereLike('description_fr', `${REPLACED[id]}%`)
          })
          .update({ description_fr: summary, description_fr_by_site: true })
      }
    })
  }

  async down() {}
}
