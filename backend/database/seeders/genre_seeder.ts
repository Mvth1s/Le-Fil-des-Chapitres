import { BaseSeeder } from '@adonisjs/lucid/seeders'
import Genre, { GENRE_KINDS, type GenreKind } from '#models/genre'
import string from '@adonisjs/core/helpers/string'

/**
 * Referentiel du catalogue (CLAUDE.md section 5). Le slug est derive du nom
 * (helper `string.slug`) : renommer une entree en cree une nouvelle.
 * Les slugs sont utilises par services/catalogue_sync.ts.
 */
const GENRES: Record<GenreKind, string[]> = {
  genre: [
    'Action',
    'Arts martiaux',
    'Aventure',
    "Boys' Love",
    'Comédie',
    'Crime',
    'Drame',
    'Fantasy',
    "Girls' Love",
    'Historique',
    'Horreur',
    'Isekai',
    'Mecha',
    'Mystère',
    'Psychologique',
    'Romance',
    'Science-Fiction',
    'Sports',
    'Super-héros',
    'Surnaturel',
    'Thriller',
    'Tragédie',
    'Tranche de vie',
  ],
  public: ['Ecchi', 'Josei', 'Mature', 'Seinen', 'Shojo', 'Shonen'],
  theme: [
    'Académie',
    'Animaux',
    'Assassins',
    'Chasseurs',
    'Cuisine',
    'Cultivation',
    'Délinquants',
    'Démons',
    'Dieux',
    'Donjons',
    'Dragons',
    'Extraterrestres',
    'Fantômes',
    'Gender bender',
    'Harem',
    'Harem inversé',
    'Jeux vidéo',
    'Mafia',
    'Magie',
    'Médical',
    'Militaire',
    'Monstres',
    'Murim',
    'Musique',
    'Nécromancie',
    'Noblesse',
    'Post-apocalyptique',
    'Réalité virtuelle',
    'Régression',
    'Réincarnation',
    'Survie',
    'Système',
    'Tour',
    'Vampires',
    'Vengeance',
    'Vie de bureau',
    'Vie scolaire',
    'Vilaine',
    'Voyage dans le temps',
    'Wuxia',
    'Zombies',
  ],
}

const genreSlug = (name: string) => string.slug(name, { lower: true, strict: true })

/**
 * Garantit la presence du referentiel. Exportee pour etre reutilisee par
 * bootstrap_seeder.ts (deploiement en production).
 */
export async function ensureGenres() {
  const genres = GENRE_KINDS.flatMap((kind) =>
    GENRES[kind].map((name) => ({ name, slug: genreSlug(name), kind }))
  )

  // updateOrCreateMany : idempotent, evite les doublons si le seeder est
  // relance (base sur l'unicite de "slug").
  await Genre.updateOrCreateMany('slug', genres)
}

export default class extends BaseSeeder {
  async run() {
    await ensureGenres()
  }
}
