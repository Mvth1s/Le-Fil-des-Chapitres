import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import sharp from 'sharp'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { MultipartFile } from '@adonisjs/core/bodyparser'
import type { HttpRequest } from '@adonisjs/core/http'
import env from '#start/env'

/*
|--------------------------------------------------------------------------
| Couvertures envoyees (roadmap etape 21)
|--------------------------------------------------------------------------
|
| Une couverture envoyee est convertie en WebP et stockee sous un nom
| genere (<uuid>.webp) dans COVERS_DIR. En production, ce dossier est
| partage entre les releases (<APP_DIR>/shared/covers, voir
| .github/workflows/deploy-backend.yml) : un deploiement ne l'efface pas.
|
| cover_url du webtoon vaut alors le chemin servi par le backend
| (/api/covers/<uuid>.webp), relaye au navigateur par le proxy Nitro.
| Une URL https externe reste acceptee a la place (validators).
|
| Budget disque (1 Go partage sur alwaysdata) : environ 100 Ko par
| couverture, d'ou la largeur de 600 px et la qualite adaptative.
*/

// Taille maximale du fichier envoye (avant conversion). 4 Mo : sous le
// plafond de 4,5 Mo que Vercel impose au corps d'une requete, multipart
// compris, avant meme le proxy Nitro.
export const COVER_MAX_INPUT_BYTES = 4 * 1024 * 1024

// Anti "zip bomb" : une petite image compressee peut annoncer des
// dimensions enormes. sharp refuse de decoder au-dela de ce nombre de
// pixels (16 Mpx, soit 4 000 x 4 000 ; 64 Mo une fois decode en RGBA).
// Le backend n'a que 256 Mo de RAM pour tout le compte.
export const COVER_MAX_INPUT_PIXELS = 16_000_000

// Sortie : largeur 600 px au plus, sans agrandissement. Hauteur bornee a
// 1 200 px (format 1:2) pour qu'une image tres haute (bandeau de webtoon)
// ne fasse pas exploser le budget disque.
export const COVER_MAX_WIDTH = 600
export const COVER_MAX_HEIGHT = 1200

// Qualites WebP essayees dans l'ordre : la premiere sous le budget gagne,
// sinon la derniere est gardee (toujours bien plus legere que l'entree).
export const COVER_TARGET_BYTES = 100 * 1024
const WEBP_QUALITIES = [80, 70, 60, 50]

// Formats acceptes, d'apres le CONTENU du fichier (signature lue par
// sharp), jamais d'apres l'extension ni le Content-Type envoyes. Pour
// l'AVIF, sharp renvoie "heif" (conteneur) avec la compression "av1" : un
// HEIC (compression hevc) est refuse.
export const ACCEPTED_COVER_FORMATS = ['jpeg', 'png', 'webp', 'gif', 'avif'] as const

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
// Nom d'un fichier de couverture : seul format jamais lu ou supprime sur
// le disque (aucune traversee de chemin possible).
export const COVER_FILE_PATTERN = new RegExp(`^${UUID}\\.webp$`)
export const COVER_URL_PREFIX = '/api/covers/'
// cover_url d'une couverture locale, chemin exact.
export const LOCAL_COVER_URL_PATTERN = new RegExp(`^/api/covers/${UUID}\\.webp$`)

// Memoire avant tout (256 Mo pour tout le compte alwaysdata) : pas de
// cache d'operations libvips entre deux requetes, un seul thread de
// traitement par image.
sharp.cache(false)
sharp.concurrency(1)

/*
| Une seule conversion a la fois dans le process : deux envois simultanes
| doubleraient le pic memoire. File d'attente par chainage de promesses
| (verrou en memoire, suffisant : une seule instance sur alwaysdata).
*/
let conversionQueue: Promise<unknown> = Promise.resolve()

function withConversionLock<T>(task: () => Promise<T>): Promise<T> {
  const run = conversionQueue.then(task, task)
  // La file continue meme si la tache echoue (l'erreur va a l'appelant).
  conversionQueue = run.catch(() => undefined)
  return run
}

/*
| Signature texte : un SVG (ou tout document XML/HTML) commence par "<",
| eventuellement apres un BOM UTF-8 et des espaces. libvips sait lire le
| SVG : il est refuse ici, avant toute analyse par sharp.
*/
const UTF8_BOM = [0xef, 0xbb, 0xbf]
const WHITESPACE = new Set([0x09, 0x0a, 0x0d, 0x20])

async function looksLikeMarkup(inputPath: string): Promise<boolean> {
  const handle = await open(inputPath, 'r')
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(1024), 0, 1024, 0)
    let index = UTF8_BOM.every((byte, i) => buffer[i] === byte) ? UTF8_BOM.length : 0
    while (index < bytesRead && WHITESPACE.has(buffer[index])) index++
    return index < bytesRead && buffer[index] === 0x3c // "<"
  } finally {
    await handle.close()
  }
}

/** Le fichier envoye n'est pas une image d'un format accepte (422). */
export class InvalidCoverImageError extends Error {
  constructor(message = 'The cover file must be a JPEG, PNG, WebP, GIF or AVIF image') {
    super(message)
  }
}

/** Dossier absolu des couvertures (relatif a la racine du backend sinon). */
export function coversDir(): string {
  const dir = env.get('COVERS_DIR')
  return isAbsolute(dir) ? dir : app.makePath(dir)
}

export function isLocalCoverUrl(value: string | null | undefined): boolean {
  return typeof value === 'string' && LOCAL_COVER_URL_PATTERN.test(value)
}

/** Nom du fichier (<uuid>.webp) d'un cover_url local, null sinon. */
export function coverFileNameOf(coverUrl: string | null | undefined): string | null {
  if (typeof coverUrl !== 'string' || !LOCAL_COVER_URL_PATTERN.test(coverUrl)) return null
  return coverUrl.slice(COVER_URL_PREFIX.length)
}

export function coverUrlOf(fileName: string): string {
  return `${COVER_URL_PREFIX}${fileName}`
}

/**
 * Lit, controle et convertit une image envoyee (chemin du fichier
 * temporaire du bodyparser). Leve InvalidCoverImageError si le contenu
 * n'est pas une image acceptee, illisible, ou trop grande en pixels.
 */
export function convertCover(inputPath: string): Promise<Buffer> {
  return withConversionLock(() => convert(inputPath))
}

async function convert(inputPath: string): Promise<Buffer> {
  if (await looksLikeMarkup(inputPath)) throw new InvalidCoverImageError()

  const input = () =>
    sharp(inputPath, {
      limitInputPixels: COVER_MAX_INPUT_PIXELS,
      // Lecture en flux : libvips ne garde pas toute l'image decodee.
      sequentialRead: true,
      // Image tronquee ou corrompue : erreur plutot qu'une image partielle.
      failOn: 'error',
    })

  let format: string | undefined
  try {
    // En-tete seul (rien n'est decode) : la limite de sharp est levee ici
    // pour que le controle ci-dessous renvoie un message explicite. Le
    // decodage (plus bas) garde limitInputPixels.
    const metadata = await sharp(inputPath, { limitInputPixels: false }).metadata()
    format = metadata.format === 'heif' && metadata.compression === 'av1' ? 'avif' : metadata.format
    const pixels = (metadata.width ?? 0) * (metadata.height ?? 0)
    if (pixels > COVER_MAX_INPUT_PIXELS) {
      throw new InvalidCoverImageError(
        `The cover image must not exceed ${COVER_MAX_INPUT_PIXELS / 1_000_000} megapixels`
      )
    }
  } catch (error) {
    if (error instanceof InvalidCoverImageError) throw error
    // Fichier non image (texte renomme en .jpg...) : sharp ne reconnait pas
    // de signature. Le detail de libvips n'est pas renvoye au client.
    throw new InvalidCoverImageError()
  }
  if (!format || !(ACCEPTED_COVER_FORMATS as readonly string[]).includes(format)) {
    throw new InvalidCoverImageError()
  }

  try {
    // rotate() sans argument : orientation EXIF appliquee aux pixels. Les
    // metadonnees (EXIF, GPS, ICC, XMP) ne sont pas recopiees : sharp ne
    // les garde que sur demande (keepMetadata / withMetadata).
    const resized = input().rotate().resize({
      width: COVER_MAX_WIDTH,
      height: COVER_MAX_HEIGHT,
      fit: 'inside',
      withoutEnlargement: true,
    })
    let output: Buffer | null = null
    for (const quality of WEBP_QUALITIES) {
      output = await resized.clone().webp({ quality }).toBuffer()
      if (output.length <= COVER_TARGET_BYTES) break
    }
    return output!
  } catch {
    throw new InvalidCoverImageError()
  }
}

/**
 * Ecrit une couverture convertie sous un nouveau nom et renvoie ce nom.
 * Ecriture atomique : fichier temporaire (cache, prefixe ".") dans le meme
 * dossier, puis rename(), une seule operation du systeme de fichiers. Un
 * lecteur ne voit jamais un fichier a moitie ecrit.
 */
export async function saveCover(data: Buffer): Promise<string> {
  const dir = coversDir()
  await mkdir(dir, { recursive: true })
  const fileName = `${randomUUID()}.webp`
  const tmpPath = join(dir, `.${fileName}.tmp`)
  try {
    // wx : echoue si le fichier existe deja (jamais d'ecrasement).
    await writeFile(tmpPath, data, { flag: 'wx' })
    await rename(tmpPath, join(dir, fileName))
  } catch (error) {
    await rm(tmpPath, { force: true })
    throw error
  }
  return fileName
}

/** Contenu d'une couverture, null si le nom est invalide ou le fichier absent. */
export async function readCover(fileName: string): Promise<Buffer | null> {
  if (!COVER_FILE_PATTERN.test(fileName)) return null
  try {
    return await readFile(join(coversDir(), fileName))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

/**
 * Supprime le fichier d'un cover_url local ; ne fait rien pour une URL
 * externe ou null. Jamais bloquant : un echec (fichier deja absent, droits)
 * est journalise, l'operation en base est deja faite. Au pire il reste un
 * fichier orphelin.
 */
export async function deleteLocalCover(coverUrl: string | null | undefined): Promise<void> {
  const fileName = coverFileNameOf(coverUrl)
  if (!fileName) return
  try {
    await rm(join(coversDir(), fileName), { force: true })
  } catch (error) {
    logger.warn({ err: error, fileName }, 'cover file could not be deleted')
  }
}

/*
| Fichiers temporaires de l'envoi (bodyparser, route de couverture
| seulement) : ecrits dans COVERS_DIR sous un nom cache .upload-<uuid>.tmp,
| meme systeme de fichiers que la destination, et rattrapes par le
| balayage au demarrage si le process s'arrete en cours de route.
*/
export function uploadTmpPath(): string {
  const dir = coversDir()
  mkdirSync(dir, { recursive: true })
  return join(dir, `.upload-${randomUUID()}.tmp`)
}

/**
 * Supprime TOUS les fichiers temporaires d'une requete multipart (chaque
 * partie fichier, quel que soit son nom de champ, tableaux et champs
 * imbriques compris). AdonisJS ne le fait pas : il ne supprime un fichier
 * temporaire qu'en cas d'erreur pendant son ecriture.
 */
export async function removeRequestTmpFiles(request: HttpRequest): Promise<void> {
  let files: unknown
  try {
    files = request.allFiles()
  } catch {
    return // requete non multipart : aucun fichier
  }
  const paths: string[] = []
  const collect = (value: unknown) => {
    if (value instanceof MultipartFile) {
      if (value.tmpPath) paths.push(value.tmpPath)
    } else if (Array.isArray(value)) {
      value.forEach(collect)
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(collect)
    }
  }
  collect(files)
  await Promise.all(paths.map((path) => rm(path, { force: true })))
}

// Age a partir duquel un fichier temporaire de COVERS_DIR est abandonne.
export const STALE_TMP_AGE_MS = 60 * 60 * 1000

/**
 * Supprime les fichiers temporaires (.*.tmp) de COVERS_DIR vieux de plus
 * d'une heure : restes d'un arret brutal pendant un envoi ou une ecriture.
 * Lance au demarrage (start/cover_tmp_cleanup.ts). Renvoie le nombre de
 * fichiers supprimes.
 */
export async function removeStaleCoverTmpFiles(now: number = Date.now()): Promise<number> {
  const dir = coversDir()
  let names: string[]
  try {
    names = await readdir(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0
    throw error
  }
  let removed = 0
  for (const name of names) {
    if (!/^\..+\.tmp$/.test(name)) continue
    const path = join(dir, name)
    try {
      const { mtimeMs } = await stat(path)
      if (now - mtimeMs < STALE_TMP_AGE_MS) continue
      await rm(path, { force: true })
      removed++
    } catch {
      // Fichier deja supprime entre-temps : rien a faire.
    }
  }
  return removed
}

/** Variante pour plusieurs webtoons supprimes definitivement (purge). */
export async function deleteLocalCovers(coverUrls: Array<string | null | undefined>) {
  for (const coverUrl of coverUrls) await deleteLocalCover(coverUrl)
}
