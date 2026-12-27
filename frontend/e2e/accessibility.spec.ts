import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated } from './helpers'

/*
| Controle d'accessibilite : regles WCAG A et AA d'axe, dans les deux themes,
| et regles propres au projet : ordre des
| titres, zones de meme type nommees differemment, texte d'au moins 14px,
| boutons et champs d'au moins 40px de haut, champs avec un nom, rien qui
| deborde sur telephone. Il ne remplace pas un essai au lecteur d'ecran.
*/
function ownRules(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = []
    const visible = (el: Element) =>
      el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 1
    const name = (el: Element) =>
      el.getAttribute('aria-label') ??
      (el.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent.trim() ?? '')
        .join(' ')
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}.${el.classList[0] ?? ''} "${el.textContent.trim().slice(0, 30)}"`

    let level = 0
    for (const heading of document.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
      if (!heading.checkVisibility()) continue
      const next = Number(heading.tagName[1])
      if (next > level + 1) problems.push(`titre h${String(next)} apres h${String(level)} : ${describe(heading)}`)
      level = next
    }
    const titles = [...document.querySelectorAll('h1')].filter((h) => h.checkVisibility()).length
    if (titles !== 1) problems.push(`${String(titles)} titres h1`)

    for (const selector of ['nav', '[role="search"]', 'main']) {
      const names = [...document.querySelectorAll(selector)].filter((el) => el.checkVisibility()).map(name)
      if (new Set(names).size !== names.length) problems.push(`zones ${selector} de meme nom : ${names.join(' | ')}`)
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement
      if (!walker.currentNode.textContent?.trim() || !parent || !visible(parent)) continue
      const size = Number.parseFloat(getComputedStyle(parent).fontSize)
      if (size < 15) problems.push(`texte de ${String(size)}px : ${describe(parent)}`)
    }

    const controls =
      'button, select, textarea, summary, .app-button, input:not([type="checkbox"], [type="radio"], [type="hidden"], [type="file"], [tabindex="-1"])'
    for (const control of document.querySelectorAll<HTMLElement>(controls)) {
      if (!visible(control)) continue
      const height = Math.round(control.getBoundingClientRect().height)
      if (height < 40) problems.push(`hauteur de ${String(height)}px : ${describe(control)}`)
      const labels = (control as HTMLInputElement).labels?.length
      if (!labels && !name(control) && !control.textContent.trim())
        problems.push(`sans nom : ${control.outerHTML.slice(0, 80)}`)
    }

    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
    if (overflow > 0) problems.push(`debordement de ${String(overflow)}px`)
    return [...new Set(problems)]
  })
}

/** Regles du projet, puis axe en clair et en sombre (contrastes). */
async function audit(page: Page) {
  const problems = await ownRules(page)
  for (const theme of ['light', 'dark']) {
    // Contrastes mesures une fois les transitions de couleur finies.
    await page.evaluate(async (value) => {
      document.documentElement.dataset.theme = value
      await new Promise(requestAnimationFrame)
      await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
    }, theme)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .analyze()
    for (const { id, nodes } of violations) {
      problems.push(`axe ${id} (${theme}) : ${nodes.map((node) => node.target.join(' ')).join(', ')}`)
    }
  }
  return problems
}

const MEMBER_PAGES = [
  '/',
  '/catalogue',
  '/catalogue/new',
  '/catalogue/new?manuel=1',
  '/catalogue/corbeille',
  '/liste',
  '/liste/tags',
  '/liste/donnees',
  '/statistiques',
  '/compte',
  '/demandes',
  '/a-verifier',
  '/liste/sites',
]
const VISITOR_PAGES = [
  '/',
  '/catalogue',
  '/connexion',
  '/inscription',
  '/reinitialisation',
  '/mentions-legales',
  '/confidentialite',
  '/conditions',
  '/nulle-part',
]

for (const width of [390, 1280]) {
  test.describe(`${String(width)}px`, () => {
    test.use({ viewport: { width, height: 900 } })

    test('pages du membre', async ({ page }) => {
      test.slow()
      for (const path of MEMBER_PAGES) {
        await gotoHydrated(page, path)
        expect.soft(await audit(page), path).toEqual([])
      }
      await gotoHydrated(page, '/catalogue')
      const card = page.locator('main a[href^="/catalogue/"]:not([href$="/new"], [href$="/corbeille"])')
      if (await card.count()) {
        await gotoHydrated(page, (await card.first().getAttribute('href'))!)
        expect.soft(await audit(page), 'fiche').toEqual([])
      }
    })

    test.describe('visiteur', () => {
      test.use({ storageState: { cookies: [], origins: [] } })
      test('pages publiques', async ({ page }) => {
        test.slow()
        for (const path of VISITOR_PAGES) {
          await gotoHydrated(page, path)
          expect.soft(await audit(page), path).toEqual([])
        }
      })
    })
  })
}

// WCAG 1.4.4 et 1.4.12 : police du navigateur agrandie, puis texte espace.
for (const [label, width, css] of [
  ['police a 200 %', 1366, 'html{font-size:200%}'],
  ['police a 150 % sur telephone', 390, 'html{font-size:150%}'],
  [
    'texte espace sur telephone',
    390,
    '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}',
  ],
] as const) {
  test(`${label} : aucun debordement`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/', '/catalogue', '/liste', '/compte', '/mentions-legales']) {
      await gotoHydrated(page, path)
      await page.addStyleTag({ content: css })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), { message: path })
        .toBeLessThanOrEqual(0)
    }
  })
}
