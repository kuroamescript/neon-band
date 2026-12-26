// neon-band: the city of the band as the background of the whole window. SCENE moves, STILL_NIGHT is for clients that never ask for a scene.
// The desktop app copies SCENE into a canvas about 60 times a second, even while nothing in it changes. Paths are what costs time there: each one is
// cut into triangles again every time. So town and clouds are <pattern> tiles, which stay on the GPU as textures, and everything small is a circle or a rect.
import type { ThemeColor, ThemeSetArgs } from 'claude-code'

import { BANK, PUFF, TOWER, TOWN } from './city'
import { BEACONS, GROUND, SKY, STILL, ticks, WINDOWS } from './scene'

/** Shared beat of every motion in here, so the picture itself changes only this often per second. */
export const FPS = 10
const beat = (seconds: number) => ticks(seconds, FPS)

/** The scene is 1600 × 1000. The town stands on FLOOR and is SCALE times as large as in the artwork. */
const SCALE = 1.53
const FLOOR = 912

/** Parts that blink together share a group, and with it one animation. */
const groups = (name: string, n: number, parts: string[]) =>
  Array.from({ length: n }, (_, g) => `<g class="${name} ${name}${g}">${parts.filter((_, i) => i % n === g).join('')}</g>`).join('')

// Fixed random sequence, so the sky looks the same on every load.
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const STARS = Array.from({ length: 170 }, (_, i) => ({ x: Math.round(rnd() * 1600), y: Math.round(rnd() ** 1.3 * 700), r: +(0.75 + (i % 5) * 0.2).toFixed(2) }))

/** Tiles [width, height] with a transparent edge, otherwise the opposite side shines through at the border. */
const TILES = { town: [860, 124], bank: [266, 52], puff: [180, 40], tower: [189, 66] } as const
type Tile = keyof typeof TILES
const shape = (paths: typeof TOWN) => paths.map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('')
const tile = (id: Tile, inner: string) => `<pattern id="${id}" width="${TILES[id][0]}" height="${TILES[id][1]}" patternUnits="userSpaceOnUse">${inner}</pattern>`
const filled = (id: Tile, rest: string) => `<rect width="${TILES[id][0] - 1}" height="${TILES[id][1] - 1}" fill="url(#${id})" ${rest}/>`

/** A cloud drifts across the scene once and starts again on the left. While everything stands still, it rests where it starts. */
const cloud = (id: Tile, y: number, size: number, seconds: number, start: number, opacity: number) =>
  `<g class="c" style="transform:translateX(${Math.round(2240 * start)}px);animation:c ${beat(seconds)} -${Math.round(seconds * start)}s infinite">${filled(id, `transform="translate(-620 ${y}) scale(${size})" fill-opacity="${opacity}"`)}</g>`

export const SCENE =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice"><style>` +
  `.s{fill:#cbbcf0;fill-opacity:.8}.b{fill:#ff4a6c}` +
  [[3.4, 0], [2.2, 1], [4.6, 3.8], [5.8, 2], [3, 2.4]].map(([d, at], i) => `.s${i}{animation:s ${beat(d!)} -${at}s infinite alternate}`).join('') +
  `@keyframes s{from{fill-opacity:.9}to{fill-opacity:.12}}` +
  `@keyframes c{from{transform:none}to{transform:translateX(2240px)}}` +
  `.w{fill:#1b1850;fill-opacity:0;animation:w0 13s step-end infinite}.w1{animation:w1 17s step-end infinite}.w2{animation:w2 19s step-end infinite}.w3{animation:w0 23s step-end -12s infinite}.w4{animation:w1 27s step-end -20s infinite}.w5{animation:w2 29s step-end -9s infinite}` +
  `@keyframes w0{0%{fill-opacity:0}40%{fill-opacity:.92}72%{fill-opacity:0}}@keyframes w1{0%{fill-opacity:0}61%{fill-opacity:.92}93%{fill-opacity:0}}@keyframes w2{0%{fill-opacity:.92}34%{fill-opacity:0}80%{fill-opacity:.92}}` +
  `.b{animation:b ${beat(1.2)} infinite alternate}.b1{animation-delay:-.8s}.b2{animation-delay:-1.6s}@keyframes b{from{opacity:1}to{opacity:.18}}` +
  `.dusk{opacity:.5;animation:dusk ${beat(7)} infinite alternate}@keyframes dusk{from{opacity:.15}to{opacity:.85}}` +
  `.halo{animation:halo ${beat(6)} infinite alternate}@keyframes halo{from{opacity:1}to{opacity:.6}}` +
  `.tube{animation:tube 9s step-end infinite}@keyframes tube{0%{opacity:1}62%{opacity:.25}63%{opacity:.9}64%{opacity:.15}66%{opacity:1}89%{opacity:.3}90%{opacity:1}}` +
  `.off{opacity:0;animation:off 9s step-end infinite}@keyframes off{0%{opacity:0}62%{opacity:.6}63%{opacity:.1}64%{opacity:.7}66%{opacity:0}89%{opacity:.55}90%{opacity:0}}` +
  `.m{opacity:0;animation:m 20s steps(${FPS}) infinite}.m1{animation-duration:33s;animation-delay:-9s}@keyframes m{0%,70%{opacity:0;transform:none}70.5%{opacity:.9;transform:translate(34px,11px)}75%{opacity:0;transform:translate(340px,110px)}100%{opacity:0;transform:translate(340px,110px)}}` +
  // In the light theme the same night shines through a pale haze, so dark text stays readable.
  `.day{display:none}@media(prefers-color-scheme:light){.day{display:inline}}${STILL}</style><defs>` +
  `<linearGradient id="sky" x2="0" y2="1">${[...SKY.slice(0, 13), [GROUND, '#ff78e4'] as const].map(([y, color]) => `<stop offset="${((y - 18) / 412).toFixed(4)}" stop-color="${color}"/>`).join('')}</linearGradient>` +
  `<linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#ff5fdc" stop-opacity="0"/><stop offset="1" stop-color="#ff5fdc" stop-opacity=".7"/></linearGradient>` +
  `<linearGradient id="tail"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
  `<radialGradient id="halo"><stop stop-color="#d9b8ff" stop-opacity=".36"/><stop offset="1" stop-color="#c48cff" stop-opacity="0"/></radialGradient>` +
  `<radialGradient id="tube"><stop stop-color="#3fd6ea" stop-opacity=".28"/><stop offset="1" stop-color="#22c9e8" stop-opacity="0"/></radialGradient>` +
  // The crescent is one circle; this gradient leaves out the second one.
  `<radialGradient id="moon" gradientUnits="userSpaceOnUse" cx="21.289" cy="19.8" r="12"><stop offset=".984" stop-color="#b7a3cf" stop-opacity="0"/><stop offset=".999" stop-color="#b7a3cf"/></radialGradient>` +
  // Two clouds are cut off in the artwork. Mirrored, and with a second one in front, the straight edges do not show.
  tile('puff', `<g id="small">${shape(PUFF)}</g>`) + tile('bank', `<g transform="matrix(1 0 0 -1 0 43)">${shape(BANK)}</g><use href="#small" transform="translate(76 17) scale(1.05 .85)"/>`) +
  tile('tower', `<g id="half">${shape(TOWER)}</g><use href="#half" transform="matrix(-.8 0 0 .78 187 12.5)"/>`) + tile('town', shape(TOWN)) + `</defs>` +
  `<rect width="1600" height="1000" fill="#080735"/><rect y="${FLOOR - 760}" width="1600" height="760" fill="url(#sky)"/>` +
  groups('s', 5, STARS.map(({ x, y, r }) => `<circle cx="${x}" cy="${y}" r="${r}"/>`)) +
  `<circle class="halo" cx="1392" cy="310" r="180" fill="url(#halo)"/><circle transform="translate(1262 188) scale(4.8)" cx="27.134" cy="23.412" r="12.6" fill="url(#moon)"/>` +
  `<g class="m"><path d="M360 170l92 30" stroke="url(#tail)" stroke-width="2.4" stroke-linecap="round"/></g><g class="m m1"><path d="M980 130l80 26" stroke="url(#tail)" stroke-width="2" stroke-linecap="round"/></g>` +
  cloud('bank', 175, 2.1, 300, 0.36, 0.55) + cloud('puff', 330, 1.7, 230, 0.8, 0.5) + cloud('tower', 420, 1.9, 260, 0.52, 0.55) + cloud('puff', 560, 2.4, 190, 0.3, 0.6) + cloud('bank', 480, 1.6, 340, 0.93, 0.5) +
  `<rect class="dusk" y="${FLOOR - 220}" width="1600" height="220" fill="url(#dusk)"/>` +
  `<g transform="translate(-34 ${FLOOR - GROUND * SCALE}) scale(${SCALE})">${filled('town', 'transform="translate(20 277) scale(1.2494 1.2541)"')}` +
  groups('w', 6, WINDOWS.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`)) +
  [[517, 347, 15], [358, 362, 13], [852, 360, 12], [1018, 320, 8]].map(([x, y, h]) => `<rect x="${x! - 0.8}" y="${y}" width="1.6" height="${h}" fill="#1e155d"/>`).join('') +
  groups('b', 3, BEACONS.map(([x, y]) => [[7.5, 0.2], [4.5, 0.35], [2.2, 1]].map(([r, a]) => `<circle cx="${x}" cy="${y}" r="${r}" fill-opacity="${a}"/>`).join(''))) +
  `<g transform="rotate(5.5 155 371)"><rect x="128" y="364" width="54" height="10" rx="4" fill="#35a5be"/><ellipse class="tube" cx="155" cy="384" rx="92" ry="62" fill="url(#tube)"/><rect class="off" x="124" y="361" width="62" height="19" rx="8" fill="#14375f"/></g></g>` +
  // Below the town it stays dark, as in the band: the prompt sits there.
  `<rect y="${FLOOR - 1}" width="1600" height="${1001 - FLOOR}" fill="#04051f"/><rect class="day" width="1600" height="1000" fill="#f9f8ff" fill-opacity=".8"/></svg>`

// A still ground takes no gradient and no glass, and only the names of the theme follow light and dark. So it is the same view, tone on tone.
/** Scene units per unit of the still drawing, which may be 256 wide at most. */
const UNIT = 6.4
const short = (n: number) => +(n / UNIT).toFixed(3)
/** Moves and scales one of the relative outlines from city.ts. */
const place = (d: string, x: number, y: number, sx: number, sy = sx) =>
  `M${short(x)} ${short(y)}` + d.replace(/m(-?\d+) ?(-?\d+)|([hv])(-?\d+)/g, (_, dx, dy, axis, n) => (axis ? `${axis}${short(n * (axis === 'h' ? sx : sy))}` : `m${short(dx * sx)} ${short(dy * sy)}`))
const town = (layer: number) => place(TOWN[layer]![1], -34 + 20 * SCALE, FLOOR + (277 - GROUND) * SCALE, 1.2494 * SCALE, 1.2541 * SCALE)
const disc = (x: number, y: number, r: number) => `M${short(x - r)} ${short(y)}a${short(r)} ${short(r)} 0 1 0 ${short(2 * r)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-2 * r)} 0z`
const below = (y: number) => `M0 ${short(y)}H250V${short(FLOOR)}H0z`

const layers: { d: string; color: ThemeColor }[] = [
  { d: 'M0 0H250V156.25H0z', color: 'surface-0' },
  ...[[240, '#6a4fe0'], [360, '#7a48dc'], [470, '#8a45d8'], [565, '#a046d0'], [645, '#b848c6'], [710, '#d04cbe'], [765, '#e050b8'], [810, '#ee55b4'], [845, '#fb5ab2']].map(([y, color]) => ({ d: below(+y!), color: `${color}0a` as ThemeColor })),
  { d: STARS.map(({ x, y, r }) => disc(x, y, r)).join(''), color: '#a99be060' },
  { d: `M218.5 ${short(240.8)}a9.45 9.45 0 1 1 -9.225 14.925a8.925 8.925 0 0 0 9.225 -14.925z`, color: '#b7a3cf60' },
  { d: [[190, 150, 2.2], [1172, 330, 1.7], [545, 420, 1.9], [52, 560, 2.4]].map(([x, y, size]) => place(PUFF[0]![1], x!, y!, size!)).join(''), color: '#8e5dcc26' },
  { d: town(0), color: 'surface-0' },
  { d: town(9), color: '#7a4fc01f' },
  { d: town(12), color: '#409fbc44' },
  { d: town(13), color: '#d391ee33' },
  { d: BEACONS.map(([x, y]) => disc(-34 + x! * SCALE, FLOOR + (y! - GROUND) * SCALE, 3.4)).join(''), color: '#ff4a6c70' },
]

export const STILL_NIGHT: ThemeSetArgs['backdrop'] = { vector: { viewBox: [250, 156.25], paths: layers } }
