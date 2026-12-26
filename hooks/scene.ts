// neon-band: the night over the city behind portrait and speech bubble. All measures are pixels of the artwork, K converts them to CSS pixels.
import { NIGHT } from './images'
import type { Layer } from './images'

export const K = 0.3825
export const NAVY = '#03041c'
/** Narrower than this (CSS pixels), the stats move below the speech bubble. */
const WRAP_AT = 680
export const STILL = '@media(prefers-reduced-motion:reduce){*{animation:none!important}}'
/**
 * Duration in shared ticks (`fps` per second): nothing changes between two ticks, and the browser redraws nothing.
 * Every new frame costs about the same, however small the change. That is why durations and start times must also fall on ticks (multiples of 1/15 s).
 */
export const ticks = (seconds: number, fps = 15) => `${seconds}s steps(${Math.round(seconds * fps)})`
/** Runs a curve in `n` steps: like `steps()`, but easing in and out. */
const stairs = (n: number, curve: (t: number) => number) =>
  `linear(${Array.from({ length: n }, (_, i) => `${+curve((i + 0.5) / n).toFixed(4)} ${+((i / n) * 100).toFixed(3)}% ${+(((i + 1) / n) * 100).toFixed(3)}%`).join()})`
/** Cubic Bézier curve as in CSS: finds the `y` for an `x` by bisection. */
const bezier = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
  const at = (a: number, b: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3
  let lo = 0
  let hi = 1
  for (let i = 0; i < 30; i++) at(x1, x2, (lo + hi) / 2) < x ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2)
  return at(y1, y2, lo)
}
/** `ease-in-out` and `ease-in` in `n` steps. With several keyframes, `n` applies to each section. */
export const swing = (n: number) => stairs(n, bezier(0.42, 0, 0.58, 1))
export const fall = (n: number) => stairs(n, bezier(0.42, 0, 1, 1))
export const picture = (l: Layer, rest = '') => `<image href="${l.src}" x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}"${rest}/>`

/** Divider in the artwork: the city stands on it, everything hangs on this height. */
export const GROUND = 430
/** The city of the artwork reaches this far; on wide bands the part from EAST on repeats. */
const END = 1092
const EAST = 547

export const SKY = [[18, '#080735'], [96, '#130c45'], [168, '#1f1258'], [240, '#29166a'], [288, '#331a77'], [322, '#471d8c'], [342, '#562096'], [352, '#65229c'], [362, '#8125a9'], [372, '#a726b8'], [382, '#ca2fc5'], [392, '#ef34d1'], [400, '#fb55df'], [408, '#ff78e4'], [430, '#ff8fe8']] as const

/** Groups that blink together, a single path per group: on every redraw each element counts, even the smallest. */
const groups = (n: number, parts: string[], draw: (d: string, g: number) => string) => Array.from({ length: n }, (_, g) => draw(parts.filter((_, i) => i % n === g).join(''), g)).join('')

// Fixed random sequence, so the sky looks the same on every load.
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const STARS = groups(5, Array.from({ length: 90 }, () => `M${Math.round(rnd() * 1500)} ${((-20 - rnd() ** 0.7 * 290) * K).toFixed(1)}h0`), (d, g) => `<path class="s s${g}" d="${d}" stroke-width="${0.8 + g * 0.22}"/>`)

/** Windows where the light goes on and off: [x, y, width, height]. */
export const WINDOWS = [[1036, 351, 14, 15], [1053, 351, 15, 15], [1070, 351, 11, 15], [1054, 372, 15, 14], [1036, 391, 14, 17], [1053, 391, 15, 17], [785, 405, 13, 15], [801, 405, 13, 15], [754, 406, 12, 14], [509, 392, 9, 9], [502, 377, 15, 8], [502, 407, 15, 10], [904, 367, 7, 13], [904, 381, 7, 7], [915, 389, 6, 8], [605, 402, 6, 7], [609, 420, 14, 9], [1005, 371, 12, 8], [350, 385, 9, 9], [1005, 391, 13, 10]]
/** Red warning lights on roofs and masts. */
export const BEACONS = [[517, 347], [531, 359], [475, 371], [541, 372], [358, 362], [852, 360], [837, 377], [887, 350], [900, 329], [917, 347], [929, 363], [999, 342], [1018, 320], [1066, 320], [1087, 341]]

const TOWN =
  picture(NIGHT.town) +
  groups(6, WINDOWS.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h-${w}z`), (d, g) => `<path class="w w${g}" d="${d}"/>`) +
  groups(3, BEACONS.map(([x, y]) => `M${x} ${y}h0`), (d, g) => `<g class="b b${g}">${[[15, 0.2], [9, 0.35], [4.4, 1]].map(([w, a]) => `<path d="${d}" stroke-width="${w}" stroke-opacity="${a}"/>`).join('')}</g>`)

/** A cloud drifts across the image once (100vw = width of this image) and starts again on the left. */
const cloud = (l: Layer, y: number, seconds: number, start: number, opacity = 1) =>
  `<g class="c" style="animation:c ${ticks(seconds)} -${Math.round(seconds * start)}s infinite"><g transform="translate(0 ${y * K}) scale(${K})" opacity="${opacity}">${picture({ ...l, x: -l.w, y: 0 })}</g></g>`

// Shape of the card and the shading behind the stats, the same for the city and for a custom picture.
const FADE = `<linearGradient id="fade"><stop stop-color="${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${NAVY}"/></linearGradient>`
const CARD = `<clipPath id="card"><rect x="2" y="2" rx="18" style="width:calc(100% - 4px);height:calc(100% + 40px)"/></clipPath>`
const DIM = `.dim{display:none}@media(max-width:${WRAP_AT}px){.dim{display:inline}.right{display:none}}`
const SHADE = `<g class="right"><svg x="100%" overflow="visible"><rect x="-372" width="96" height="100%" fill="url(#fade)"/><rect x="-277" width="277" height="100%" fill="${NAVY}"/></svg></g><rect class="dim" width="100%" height="100%" fill="${NAVY}" fill-opacity=".62"/>`

/** Custom picture instead of sky and city; slightly darkened, so the texts stay readable on a bright photo too. */
export const photoScene = (src: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>${FADE}${CARD}</defs><style>${DIM}</style><g clip-path="url(#card)">` +
  `<image href="${src}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/><rect width="100%" height="100%" fill="${NAVY}" fill-opacity=".5"/>${SHADE}</g></svg>`

/**
 * Sky, clouds, city. Flush with the divider at the bottom, fading into the dark on the right so the stats stay readable.
 * The source is fixed: when the band is redrawn, everything runs on without a jump.
 */
export const SCENE_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs>` +
  `<linearGradient id="sky" x2="0" y2="1">${SKY.map(([y, c]) => `<stop offset="${((y - 18) / (GROUND - 18)).toFixed(4)}" stop-color="${c}"/>`).join('')}</linearGradient>` +
  `<linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#ff5fdc" stop-opacity="0"/><stop offset="1" stop-color="#ff9df0" stop-opacity=".75"/></linearGradient>` +
  FADE +
  `<linearGradient id="tail"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
  `<radialGradient id="tube"><stop stop-color="#6ff6ff" stop-opacity=".55"/><stop offset="1" stop-color="#22c9e8" stop-opacity="0"/></radialGradient>` +
  CARD +
  `<clipPath id="east"><path d="M${EAST} 260H${END}V${GROUND}H${EAST}Z"/></clipPath>` +
  `<g id="town">${TOWN}</g><g id="more" clip-path="url(#east)"><use href="#town"/></g></defs>` +
  `<style>.s,.b{fill:none;stroke:#e9ddff;stroke-linecap:round}.b{stroke:#ff4a6c}${[[3.4, 0], [2.2, 1], [4.6, 3.8], [5.8, 2], [3, 2.4]].map(([d, at], i) => `.s${i}{animation:s ${ticks(d!)} -${at}s infinite alternate}`).join('')}@keyframes s{from{opacity:.95}to{opacity:.12}}` +
  `@keyframes c{from{transform:none}to{transform:translateX(calc(100vw + 130px))}}` +
  `.w{fill:#1b1850;opacity:0;animation:w0 13s step-end infinite}.w1{animation:w1 17s step-end infinite}.w2{animation:w2 19s step-end infinite}.w3{animation-duration:23s;animation-delay:-12s}.w4{animation:w1 27s step-end -20s infinite}.w5{animation:w2 29s step-end -9s infinite}@keyframes w0{0%{opacity:0}40%{opacity:.92}72%{opacity:0}}@keyframes w1{0%{opacity:0}61%{opacity:.92}93%{opacity:0}}@keyframes w2{0%{opacity:.92}13%{opacity:0}67%{opacity:.92}68%{opacity:0}69%{opacity:.92}}` +
  `.b{animation:b ${ticks(1.2)} infinite alternate}.b1{animation-delay:-.8s}.b2{animation-delay:-1.6s}@keyframes b{from{opacity:1}to{opacity:.18}}` +
  `.dusk{animation:dusk ${ticks(7)} infinite alternate}@keyframes dusk{from{opacity:.15}to{opacity:.85}}` +
  `.tube{animation:tube 9s step-end infinite}@keyframes tube{0%{opacity:1}62%{opacity:.25}63%{opacity:.9}64%{opacity:.15}66%{opacity:1}89%{opacity:.3}90%{opacity:1}}` +
  `.off{opacity:0;animation:off 9s step-end infinite}@keyframes off{0%{opacity:0}62%{opacity:.6}63%{opacity:.1}64%{opacity:.7}66%{opacity:0}89%{opacity:.55}90%{opacity:0}}` +
  `.m{opacity:0;animation:m 13s ease-in infinite}@keyframes m{0%,70%{opacity:0;transform:translate(0,0)}71%{opacity:1}75%{opacity:0;transform:translate(190px,62px)}100%{opacity:0;transform:translate(190px,62px)}}` +
  // When the stats move below the speech bubble, the city is behind them: then the whole image is dimmed instead of the right side.
  // Do not even draw repeats of the city that would still be in the dark.
  `@media(max-width:890px){.n2{display:none}}@media(max-width:1100px){.n3{display:none}}@media(max-width:1310px){.n4{display:none}}` +
  `${DIM}${STILL}</style>` +
  `<g clip-path="url(#card)"><rect width="100%" height="100%" fill="#080735"/><svg y="100%" overflow="visible">` +
  `<rect y="${-(GROUND - 18) * K}" width="100%" height="${(GROUND - 18) * K}" fill="url(#sky)"/><rect class="dusk" y="${-90 * K}" width="100%" height="${90 * K}" fill="url(#dusk)"/>` +
  `${STARS}<g class="m"><path d="M80-158l46 15" stroke="url(#tail)" stroke-width="1.3" stroke-linecap="round"/></g>` +
  cloud(NIGHT.cloud1, -416, 150, 0.52) + cloud(NIGHT.cloud3, -262, 105, 0.12) + cloud(NIGHT.cloud2, -300, 120, 0.68) + cloud(NIGHT.cloud3, -196, 90, 0.5) + cloud(NIGHT.cloud1, -330, 170, 0.16, 0.7) +
  `<g transform="translate(2 0) scale(${K}) translate(-20 ${-GROUND})"><use href="#town"/>${[1, 2, 3, 4].map((n) => `<use class="n${n}" href="#more" x="${n * (END - EAST)}"/>`).join('')}` +
  `<g transform="rotate(5.5 155 371)"><ellipse class="tube" cx="155" cy="384" rx="92" ry="62" fill="url(#tube)"/><rect class="off" x="124" y="361" width="62" height="19" rx="8" fill="#14375f"/></g></g></svg>` +
  `${SHADE}</g></svg>`
