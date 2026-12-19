import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THEME_COLORS } from '~/utils/theme'
import { STATUS_QUERY_KEY } from '~/utils/reading-list'

// Manifeste de l'application installable (roadmap etape 23).
const publicDir = resolve(process.cwd(), 'public') + '/'

interface ManifestIcon {
  src: string
  sizes: string
  type: string
  purpose?: string
}
interface Manifest {
  name: string
  short_name: string
  start_url: string
  scope: string
  display: string
  background_color: string
  theme_color: string
  icons: ManifestIcon[]
  shortcuts: Array<{ name: string; url: string; icons?: ManifestIcon[] }>
}

const manifest = JSON.parse(readFileSync(`${publicDir}manifest.webmanifest`, 'utf8')) as Manifest

// Dimensions lues dans l'en-tete IHDR du PNG (octets 16 a 23).
function pngSize(src: string): string {
  const png = readFileSync(`${publicDir}${src.slice(1)}`)
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')
  return `${String(png.readUInt32BE(16))}x${String(png.readUInt32BE(20))}`
}

describe('manifest.webmanifest', () => {
  it('declare une app standalone sur toute l origine, ouverte sur la liste', () => {
    expect(manifest.name).toBe('Le Fil des Chapitres')
    expect(manifest.short_name.length).toBeLessThanOrEqual(18)
    expect(manifest.start_url).toBe('/liste')
    expect(manifest.scope).toBe('/')
    expect(manifest.display).toBe('standalone')
  })

  it('reprend la couleur du theme clair', () => {
    expect(manifest.background_color).toBe(THEME_COLORS.light)
    expect(manifest.theme_color).toBe(THEME_COLORS.light)
  })

  it('fournit 192, 512 et 512 maskable, aux bonnes dimensions', () => {
    const byPurpose = (purpose: string) =>
      manifest.icons.filter((icon) => (icon.purpose ?? 'any') === purpose).map((icon) => icon.sizes)
    expect(byPurpose('any')).toEqual(['192x192', '512x512'])
    expect(byPurpose('maskable')).toEqual(['512x512'])
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png')
      expect(pngSize(icon.src)).toBe(icon.sizes)
    }
  })

  it('raccourci "Reprendre ma lecture" vers la liste filtree sur reading', () => {
    const [shortcut] = manifest.shortcuts
    expect(shortcut?.name).toBe('Reprendre ma lecture')
    expect(shortcut?.url).toBe(`/liste?${STATUS_QUERY_KEY}=reading`)
    for (const icon of shortcut?.icons ?? []) expect(existsSync(`${publicDir}${icon.src.slice(1)}`)).toBe(true)
  })

  it('apple-touch-icon present (iOS ignore les icones du manifeste)', () => {
    expect(pngSize('/apple-touch-icon.png')).toBe('180x180')
  })
})
