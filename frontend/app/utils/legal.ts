/*
| Pages legales. Obligations, sources et points a revoir :
| docs/PAGES_LEGALES.md. Changer LEGAL_UPDATED a chaque modification.
*/
export const CONTACT_EMAIL = 'mag.d3v+lefildeschapitres@pm.me'
export const LEGAL_UPDATED = '2026-12-25'

export const LEGAL_PAGES = [
  { to: '/mentions-legales', label: 'Mentions légales' },
  { to: '/confidentialite', label: 'Confidentialité' },
  { to: '/cookies', label: 'Cookies' },
  { to: '/conditions', label: "Conditions d'utilisation" },
  { to: '/signalement', label: 'Signaler un contenu' },
] as const

export function isLegalPage(path: string): boolean {
  const clean = path.replace(/\/$/, '')
  return LEGAL_PAGES.some((page) => page.to === clean)
}
