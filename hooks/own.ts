// neon-band: checks the user's own pictures and prepares them so the app draws them. No `$`, so it can be tested without the engine.
import { STILL } from './scene'

/** An SVG may have 131072 characters. Base64 turns 3 bytes into 4 characters, the rest is left for frame and motion. */
export const PHOTO_MAX = 85_000
/** When standing still, the app writes the window background out longer; up to here it is sure to fit. */
const SCENE_MAX = 110_000
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' }

/** MIME type by file extension; undefined = not an image the app draws. */
export const photoType = (file: string): string | undefined => TYPES[file.split('.').pop()!.toLowerCase()]

/** A path the way people paste it: with quotes or "~". */
export const cleanPath = (typed: string, home: string | undefined) => typed.trim().replace(/^(["'])(.*)\1$/, '$2').replace(/^~(?=[\\/])/, home ?? '~')

/**
 * Turns a finished SVG into a window background that fills any window size; null = not suitable.
 * The app only accepts plain vector graphics here and would otherwise leave the window empty without a message.
 * shortcut: checks the common reasons for a rejection, not all of them; extend it from the list at `Backdrop` in the types if needed.
 */
export function ownScene(text: string): string | null {
  const svg = text.replace(/<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*>|<metadata[\s\S]*?<\/metadata>/gi, '').trim()
  const root = /^<svg\b([^>]*)>/.exec(svg)
  if (!root || !svg.endsWith('</svg>') || svg.length > SCENE_MAX) return null
  if (/data:|base64|<(?:image|feImage|foreignObject|script)\b|@import|@font-face|<!|<\?|href\s*=\s*["'][^#"']/i.test(svg)) return null
  const attrs = root[1]!
  const size = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)(?:px)?["']`).exec(attrs)?.[1]
  const [w, h] = [size('width'), size('height')]
  const hasBox = /\sviewBox\s*=/.test(attrs)
  if (!hasBox && !(w && h)) return null
  const rest = attrs.replace(/\s(?:width|height|preserveAspectRatio)\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
  return `<svg${rest}${hasBox ? '' : ` viewBox="0 0 ${w} ${h}"`} preserveAspectRatio="xMidYMid slice">${svg.slice(root[0].length, -6)}<style>${STILL}</style></svg>`
}
