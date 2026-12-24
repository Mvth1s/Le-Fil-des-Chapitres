import { defineConfig, stores } from '@adonisjs/limiter'
import type { InferLimiters } from '@adonisjs/limiter/types'

/**
 * Compteurs en memoire : une seule instance du backend, et sa mise en veille
 * (30 min sans requete) est plus longue que la fenetre de blocage (15 min,
 * services/auth_throttle.ts). Avec plusieurs instances, passer au store
 * database (table a creer).
 */
const limiterConfig = defineConfig({
  default: 'memory',
  stores: { memory: stores.memory({}) },
})

export default limiterConfig

declare module '@adonisjs/limiter/types' {
  export interface LimitersList extends InferLimiters<typeof limiterConfig> {}
}
