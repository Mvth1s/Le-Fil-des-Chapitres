import type { Webtoon } from '~/types/webtoon'

/**
 * Envoi et retrait d'une couverture (roadmap etape 21), toujours par le
 * proxy Nitro. FormData : le navigateur pose lui-meme le Content-Type
 * multipart et sa frontiere (boundary), il ne faut pas le fixer a la main.
 */
export function useCoverUpload() {
  const apiBase = useApiBase()

  function uploadCover(webtoonId: string, file: File) {
    const body = new FormData()
    body.append('cover', file)
    return $fetch<Webtoon>(`${apiBase}/webtoons/${webtoonId}/cover`, { method: 'POST', body })
  }

  function removeCover(webtoonId: string) {
    return $fetch(`${apiBase}/webtoons/${webtoonId}/cover`, { method: 'DELETE' })
  }

  return { uploadCover, removeCover }
}
