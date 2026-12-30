// https://nuxt.com/docs/api/configuration/nuxt-config
import { THEME_INIT_SCRIPT } from './app/utils/theme'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: [
    // typescript.tsconfigPath active les regles ESLint "type-aware"
    // (typescript-eslint), qui s'appuient sur les vrais types du projet
    // plutot que sur une simple analyse syntaxique.
    ['@nuxt/eslint', { config: { typescript: { tsconfigPath: './tsconfig.json' } } }],
  ],
  css: ['~/assets/css/main.css'],
  typescript: {
    // Rattache les tests, vitest.config.ts et les tests Playwright (e2e/) aux tsconfig generes par Nuxt
    // (chemins relatifs a .nuxt/) : alias '~', auto-imports et typed linting
    // ESLint sans passer par allowDefaultProject (plafonne a 8 fichiers).
    appTsConfig: { include: ['../tests/**/*'] },
    nodeTsConfig: { include: ['../vitest.config.ts', '../playwright.config.ts', '../e2e/**/*'] },
  },
  runtimeConfig: {
    // Tout est prive (serveur uniquement, jamais envoye au navigateur) et
    // surchargeable par variable d'environnement NUXT_<CLE_EN_SNAKE_CASE>.
    // URL du backend jointe par le proxy server/api/[...path].ts
    // (NUXT_API_UPSTREAM ; en Docker : http://backend:3333/api). Vide par
    // defaut : en production, server/plugins/check-env.ts refuse alors de
    // demarrer ; en dev, le proxy repond 502.
    apiUpstream: '',
    // Cle X-Api-Key ajoutee par le proxy (NUXT_API_KEY), exigee par le backend
    // quand son API_KEY est defini.
    apiKey: '',
  },
  // En-tetes de securite en production seulement : en dev, la CSP casserait
  // le HMR de Vite (websocket, scripts injectes).
  $production: {
    routeRules: {
      // Pages reunies avec d'autres (0.14.0) : les anciennes adresses restent.
      '/cookies': { redirect: { to: '/confidentialite#cookies', statusCode: 301 } },
      '/signalement': { redirect: { to: '/mentions-legales#signalement', statusCode: 301 } },
      '/**': {
        headers: {
          'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'same-origin',
          'X-Frame-Options': 'DENY',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
          'X-Robots-Tag': 'noindex, nofollow',
          // 'unsafe-inline' sur script-src : Nuxt injecte des scripts inline
          // (configuration runtime, payload SSR) sans nonce. Il couvre aussi
          // le script de theme du head (app.head ci-dessous). Pas de hash
          // sha256 pour ce script : des qu'une source contient un hash ou un
          // nonce, les navigateurs ignorent 'unsafe-inline', ce qui bloquerait
          // les scripts inline de Nuxt.
          'Content-Security-Policy': [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline'",
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self'",
            "img-src 'self' https: data:",
            "connect-src 'self'",
            // Application installable (roadmap etape 23) : service worker
            // public/sw.js et manifeste, de meme origine uniquement.
            "worker-src 'self'",
            "manifest-src 'self'",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
          ].join('; '),
        },
      },
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      // Catalogue public mais non reference (voir aussi public/robots.txt), tant
      // que le site n'a pas son propre domaine (choix de Mvth1s, 24/12/2026).
      meta: [
        { name: 'robots', content: 'noindex, nofollow' },
        // Preuve de propriete pour Google Search Console (valeur publique, pas
        // un secret). A garder : Google la reverifie regulierement.
        {
          name: 'google-site-verification',
          content: '5zhJNn15A8d8qpvTlUSImbWVRzqMpYwF38jF4oJMpL0',
        },
      ],
      // Theme (roadmap etape 22) : script bloquant, place en tete du head
      // (tagPriority critical), qui pose data-theme et la meta theme-color
      // avant le premier rendu du body : pas de flash au chargement. La meta
      // theme-color n'est pas declaree ici : elle est creee par ce script,
      // hors du controle d'unhead qui pourrait sinon la reecrire.
      script: [{ key: 'theme-init', innerHTML: THEME_INIT_SCRIPT, tagPriority: 'critical' }],
      link: [
        // Polices auto-hebergees (main.css) : precharge des deux fontes droites,
        // utilisees des le premier rendu. crossorigin est requis pour les fontes,
        // meme en meme origine, sinon le preload n'est pas reutilise.
        {
          rel: 'preload',
          href: '/fonts/dancing-script/DancingScript-Variable.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: '',
        },
        {
          rel: 'preload',
          href: '/fonts/playfair-display/PlayfairDisplay-Variable.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: '',
        },
        // favicon.ico reste servi par convention Nuxt (public/favicon.ico) ;
        // ce lien PNG est prefere par les navigateurs qui le supportent.
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        // Manifeste de l'application installable (roadmap etape 23).
        // use-credentials : precaution si ce fichier devenait protege
        // (Deployment Protection de Vercel, par exemple). Le navigateur le
        // charge par defaut en requete anonyme et recevrait alors une 401.
        { rel: 'manifest', href: '/manifest.webmanifest', crossorigin: 'use-credentials' },
      ],
    },
  },
})