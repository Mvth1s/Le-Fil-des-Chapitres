/*
| Sites officiels : seuls eux sont acceptes comme liens du catalogue partage
| (le reste va dans le lien personnel d'une entree de liste, visible de son
| seul proprietaire). Sous-domaines compris. Ajouter un site ici suffit.
| Verifies le 25/12/2026 : webtoons.com, ono.live, lezhin.fr, allskreen.com,
| tapas.io, tappytoon.com, manta.net, lezhin et toomics (guides et fiches de
| l'editeur) ; le 27/12/2026 : mangatoon.mobi, webcomicsapp.com, ac.qq.com. Les autres sont connus mais n'ont pas ete relus un a un.
*/
export const OFFICIAL_SITES = [
  'webtoons.com',
  'ono.live',
  'lezhin.fr',
  'lezhin.com',
  'lezhinus.com',
  'allskreen.com',
  'tapas.io',
  'tappytoon.com',
  'manta.net',
  'toomics.com',
  'pocketcomics.com',
  'webnovel.com',
  'inkr.com',
  'izneo.com',
  'mangas.io',
  'mangaplus.shueisha.co.jp',
  'crunchyroll.com',
  'comic.naver.com',
  'webtoon.kakao.com',
  'page.kakao.com',
  'mangatoon.mobi',
  'webcomicsapp.com',
  'ac.qq.com',
] as const

export function isOfficialLink(url: string): boolean {
  if (!URL.canParse(url)) return false
  const host = new URL(url).hostname.toLowerCase()
  return OFFICIAL_SITES.some((site) => host === site || host.endsWith(`.${site}`))
}
