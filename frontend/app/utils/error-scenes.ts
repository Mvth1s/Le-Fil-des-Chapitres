/*
| Pages d'erreur (error.vue, ErrorScene.vue). Chaque scene a un jeu de mots et
| une replique courte, creditee : personnage, oeuvre, version. N'ajouter une
| replique que si une source la confirme ; les sources sont ici. La version
| francaise est une traduction du site, annoncee comme telle a l'ecran.
*/
export interface ErrorScene {
  title: string
  text: string
  /** Traduction affichee en francais ; la version d'origine est dans quoteEn. */
  quote: string
  quoteEn: string
  character: string
  work: string
  medium: string
}

const SCENES = {
  // https://www.goodreads.com/quotes/tag/orv (relevee le 25/12/2026)
  notFound: {
    title: 'Tu as perdu le fil',
    text: "Ce chapitre n'existe pas, ou il a été retiré du catalogue. Même en faisant défiler jusqu'en bas, tu ne le trouveras pas.",
    quote: 'Va te perdre ailleurs, Kim Dokja.',
    quoteEn: 'Get lost, Kim Dokja.',
    character: 'Yoo Joonghyuk',
    work: "Omniscient Reader's Viewpoint",
    medium: 'roman',
  },
  // https://quotetheanime.com/quotes/tower-of-god-quotes/ (saison 1, episode 4)
  forbidden: {
    title: 'Chapitre réservé',
    text: "Cette page n'est pas pour ton compte. Aucun ticket ne la débloque, même demain à minuit.",
    quote: "Si quelqu'un remarque l'as dans ta manche, c'est fini.",
    quoteEn: "If anyone notices the ace up your sleeve, it's over.",
    character: 'Khun Aguero Agnes',
    work: 'Tower of God',
    medium: 'anime, épisode 4',
  },
  // https://solo-leveling.fandom.com/wiki/Chapter_45
  unavailable: {
    title: 'Pause entre deux saisons',
    text: "Le serveur ne répond pas. On tente de le relever : réessaie dans un instant. Ta liste n'a pas bougé.",
    quote: 'Lève-toi.',
    quoteEn: 'Arise.',
    character: 'Sung Jinwoo',
    work: 'Solo Leveling',
    medium: 'webtoon, chapitre 45',
  },
  // https://quotetheanime.com/quotes/noblesse/
  broken: {
    title: 'Rebondissement non prévu au scénario',
    text: "Quelque chose a cassé de notre côté, pas du tien. Recharge la page : l'épisode suivant devrait mieux se passer.",
    quote: "Oubliez tout ce qui s'est passé ici, et tout ce que j'ai dit.",
    quoteEn: "Forget everything that has happened here, and everything I've said.",
    character: 'Regis',
    work: 'Noblesse',
    medium: 'anime',
  },
} satisfies Record<string, ErrorScene>

export function errorScene(status: number): ErrorScene {
  if (status === 401 || status === 403) return SCENES.forbidden
  if (status >= 502 && status <= 504) return SCENES.unavailable
  if (status >= 400 && status < 500) return SCENES.notFound
  return SCENES.broken
}
