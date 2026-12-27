// neon-band: town and clouds of the artwork in images.ts as shapes, because the app allows no embedded pictures behind the window.
// The town keeps the measures of the artwork, so the warning lights from scene.ts fit. The outlines of the clouds are traced.
type Box = readonly [x: number, y: number, w: number, h: number]

/** Coordinates as short as possible, the app takes no more than 131,072 characters. */
const n = (v: number) => `${+v.toFixed(1)}`.replace(/^(-?)0\./, '$1.')
const box = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`
const poly = (x: number, y: number, ...at: number[]) => `M${n(x)} ${n(y)}L${at.map(n).join(' ')}z`
const line = (...at: number[]) => `M${at.map(n).join(' ')}`

// Fixed random sequence, so the town looks the same on every load.
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const between = (a: number, b: number) => a + rnd() * (b - a)

/** Closed shapes start relative to the one before, and a minus needs no space in front: a quarter less text. */
const tight = (d: string) => {
  let last: [number, number] | null = null
  return d.replace(/M(-?[\d.]+) (-?[\d.]+)([^M]*)/g, (all, x: string, y: string, rest: string) => {
    const start = last ? `m${n(+x - last[0])} ${n(+y - last[1])}${rest}` : all
    last = rest.endsWith('z') ? [+x, +y] : null
    return start
  }).replace(/ -/g, '-')
}

/** One layer of the picture. Shapes of the same look share one path: the app redraws the scene 60 times a second, and what counts is the number of paths. */
const sheet = <K extends string>(looks: Record<K, string>) => {
  const paths = {} as Record<K, string>
  return {
    add: (look: K, ...d: string[]) => void (paths[look] = (paths[look] ?? '') + d.join('')),
    svg: () => (Object.keys(looks) as K[]).filter((look) => paths[look]).map((look) => `<path ${looks[look]} d="${tight(paths[look])}"/>`).join(''),
  }
}
const flat = (color: string, opacity = 1) => `fill="${color}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''}`
const stroke = (color: string, width: number, opacity = 1) => `fill="none" stroke="${color}" stroke-width="${width}"${opacity < 1 ? ` stroke-opacity="${opacity}"` : ''}`

/** Everything the houses consist of, from the wall to the light of the evening sky on their edges. They never overlap within the sheet, only the front roofs cover others. */
const facade = () =>
  sheet({
    mid: 'fill="url(#mid)"', near: 'fill="url(#near)"', side: flat('#05042a', 0.36), tone: flat('#7a58e0', 0.11), dirt: flat('#04031f', 0.2), seam: flat('#05042a', 0.42),
    haze: flat('#d96cf0', 0.1), bloom: flat('#ea86f6', 0.16), pane: flat('#0c0938'), sheen: flat('#8b78ec', 0.17),
    pink: flat('#d08ce8'), violet: flat('#9563d8'), dusk: flat('#6a3fb6'), cyan: flat('#4aa4bf'), blind: flat('#2a1170', 0.36), bar: flat('#130d47'), sill: flat('#7a5ed6', 0.4),
    front: 'fill="url(#dark)"', gear: flat('#0f0b41'), shine: flat('#6a50c8', 0.55), rim: 'fill="url(#rim)"',
  })
type Facade = ReturnType<typeof facade>

/** Lit windows whose light goes on and off in sky.ts. */
export const LAMPS: Box[] = []

/** Rows of windows. Two neighbors belong to one flat and are lit together. */
const windows = (s: Facade, [x, y, w, h]: Box, cols: number, rows: number, dx: number, dy: number, lit: number) => {
  for (let row = 0; row < rows; row++)
    for (let col = 0, light = ''; col < cols; col++) {
      if (col % 2 === 0) light = rnd() < lit ? ['pink', 'pink', 'pink', 'violet', 'dusk', 'cyan'][Math.floor(rnd() * 6)]! : ''
      const [left, top] = [x + col * dx, y + row * dy]
      const pane = box(left, top, w, h)
      if (!light || rnd() < 0.18) {
        s.add('pane', pane)
        if (rnd() < 0.45) s.add('sheen', poly(left, top, left + w * between(0.4, 0.9), top, left + w * 0.2, top + h, left, top + h))
      } else {
        s.add(light as 'pink', pane)
        if (rnd() < 0.55) s.add('blind', rnd() < 0.6 ? box(left, top, w, h * between(0.25, 0.6)) : box(left, top, w * 0.35, h))
        if (light !== 'dusk' && rnd() < 0.2) LAMPS.push([+left.toFixed(1), +top.toFixed(1), w, h])
        else if (light !== 'dusk') s.add('bloom', box(left - 0.7, top - 0.7, w + 1.4, h + 1.4)), s.add('haze', box(left - 1.8, top - 1.8, w + 3.6, h + 3.6))
      }
      if (w > 5 || (light && w > 2.4)) s.add('bar', box(left + w / 2 - 0.2, top, 0.4, h))
      if (h > 5) s.add('bar', box(left, top + h * 0.36, w, 0.44))
      if (w > 3) s.add('seam', box(left - 0.3, top - 0.5, w + 0.6, 0.5))
      s.add('sill', box(left - 0.5, top + h, w + 1, 0.5))
    }
}

/** A house: wall with panels, darker side on the right, edge of the roof and the glow of the sky around it, which ends at `foot`. */
const house = (s: Facade, wall: 'mid' | 'near' | 'front', x: number, y: number, w: number, side = 0, floor = 0, foot = 431) => {
  const h = foot - y
  s.add(wall, box(x, y, w, 431 - y))
  s.add('gear', box(x - 0.7, y - 1.5, w + 1.4, 2.6))
  s.add('rim', box(x - 0.7, y - 1.9, w + 1.4, floor ? 0.6 : 0.3))
  if (!floor) return
  if (side) s.add('side', box(x + w - side, y, side, h)), s.add('shine', box(x + w - side - 0.2, y + 1, 0.4, h - 1))
  for (let top = y + 2; top < foot - 3; top += floor) {
    s.add('seam', box(x, top, w, 0.4))
    for (let left = x; left < x + w - 4; left += between(8, 24)) s.add(rnd() < 0.5 ? 'tone' : 'dirt', box(left, top, Math.min(between(5, 16), x + w - left), floor))
  }
  for (let i = 0; i < w / 14; i++) s.add('dirt', box(between(x + 1, x + w - 2), y + 1, between(0.5, 1.4), between(8, h)))
  s.add('dirt', box(x, y + 1.1, w, 1.3))
  s.add('rim', box(x - 0.2, y + 1, 0.6, h - 1), box(x + w - 0.4, y + 1, 0.6, h - 1))
}

// What stands on the roofs; y is always the roof.
const block = (s: Facade, x: number, y: number, w: number, h: number) => (s.add('gear', box(x, y - h, w, h), box(x - 0.6, y - h - 0.9, w + 1.2, 1.3)), s.add('shine', box(x + 1, y - h + 1.4, w * 0.6, 0.4)), s.add('rim', box(x - 0.6, y - h - 1.2, w + 1.2, 0.5), box(x - 0.2, y - h, 0.5, h), box(x + w - 0.3, y - h, 0.5, h)))
const cooler = (s: Facade, x: number, y: number) => (s.add('gear', box(x, y - 3.4, 5, 3.4)), s.add('shine', box(x + 0.6, y - 2.8, 1.8, 0.3), box(x + 0.6, y - 2.1, 1.8, 0.3), box(x + 0.6, y - 1.4, 1.8, 0.3), box(x + 3, y - 2.7, 1.4, 1.4)), s.add('rim', box(x, y - 3.7, 5, 0.4)))
const tank = (s: Facade, x: number, y: number) => (s.add('gear', `M${x} ${y - 4}v-6q4 -2.6 8 0v6z`, box(x + 0.6, y - 4, 0.8, 4), box(x + 6.6, y - 4, 0.8, 4), box(x + 0.6, y - 2.4, 7, 0.5)), s.add('shine', box(x + 1.2, y - 9, 0.5, 4.6), box(x, y - 7.4, 8, 0.35)), s.add('rim', `M${x} ${y - 10}q4 -2.6 8 0v.5q-4 -2.6 -8 0z`))
const vent = (s: Facade, x: number, y: number, h: number) => (s.add('gear', box(x, y - h, 1.4, h), box(x - 0.6, y - h - 0.8, 2.6, 1)), s.add('rim', box(x - 0.6, y - h - 1, 2.6, 0.3)))
const aerial = (s: Facade, x: number, y: number, h: number) => s.add('gear', box(x - 0.3, y - h, 0.7, h), box(x - 2.6, y - h + 1, 5.2, 0.6), box(x - 1.8, y - h + 2.6, 3.6, 0.6), box(x - 2.2, y - h + 4.2, 4.4, 0.6))
const fence = (s: Facade, x: number, y: number, w: number) => (s.add('gear', box(x, y - 3.4, w, 0.5), box(x, y - 1.9, w, 0.3), ...Array.from({ length: Math.floor(w / 4) + 1 }, (_, i) => box(x + (i * w) / Math.floor(w / 4) - 0.2, y - 3.4, 0.4, 3.4))), s.add('rim', box(x, y - 3.6, w, 0.3)))

/** The skyline far away: the paler, the farther. */
const skyline = (wall: string, dots: string, high: number, low: number, from: number, to: number) => {
  let walls = ''
  let lights = ''
  for (let x = from; x < to; ) {
    const [w, y] = [between(7, 19), between(high, low)]
    walls += box(x, y, w + 0.6, 431 - y)
    if (rnd() < 0.5) walls += box(x + w * 0.25, y - between(1.4, 3.4), w * 0.4, 4)
    if (rnd() < 0.35) walls += box(x + w * 0.6, y - between(4, 8), 0.5, 9)
    for (let i = 0; i < w * 0.12; i++) lights += box(x + 1.4 + Math.floor(rnd() * (w - 3) * 0.5) * 2, y + 2.6 + Math.floor(rnd() * 4) * 3, 0.9, 1.2)
    x += w
  }
  return `<path fill="url(#${wall})" d="${tight(walls)}"/><path fill="${dots}" fill-opacity=".6" d="${tight(lights)}"/>`
}
const mist = (y: number, id: string) => `<path fill="url(#${id})" d="${box(19, y, 1074, 431 - y)}"/>`

const STEEL = '#140b42'
/** Everything on the roof in front: crane, railing, hut and the stairs. The town is behind it. */
const roof = () =>
  sheet({
    back: stroke('#2c1a72', 0.6), wire: stroke('#1d1152', 0.45), brace: stroke(STEEL, 0.7), beam: stroke(STEEL, 1.3), ledge: 'fill="url(#ledge)"', glass: 'fill="url(#glass)"', gloss: flat('#d58cff', 0.16), coping: flat('#4a3cb0', 0.7), steel: flat(STEEL), cabin: flat('#4f9fc0'), light: flat('#d86cee', 0.55),
    wall: 'fill="url(#lamp)"', dark: 'fill="url(#gable)"', groove: flat('#04082c', 0.34), ridge: flat('#9fe6f6', 0.09), stain: flat('#04082c', 0.12), frame: flat('#0a1040'), door: 'fill="url(#door)"', inset: flat('#050a30', 0.3), glint: flat('#7fd3ea', 0.4),
    pipe: 'fill="url(#pipe)"', shadow: 'fill="url(#eaves)"', roof: 'fill="url(#roof)"', joint: flat('#070a30', 0.55), edge: flat('#6b7fe0', 0.6), lamp: flat('#ff6a88'),
  })
type Roof = ReturnType<typeof roof>

/** Tower crane on `x`: the jib reaches to the left up to `tip`, the counterweight hangs on the right. */
export const CRANE = { x: 418, top: 299, tip: 326, jib: 318 } as const
const crane = (s: Roof) => {
  const { x, top, tip, jib } = CRANE
  // Mast: two rails, crossed braces in front and a paler back.
  s.add('beam', line(x - 3.5, 418, x - 3.5, jib), line(x + 3.5, 418, x + 3.5, jib))
  for (let y = jib + 4; y < 417; y += 7) s.add('brace', line(x - 3.5, y, x + 3.5, y), line(x - 3.5, y, x + 3.5, y + 7)), s.add('back', line(x + 3.5, y, x - 3.5, y + 7), line(x - 1.6, y, x - 1.6, y + 7))
  s.add('light', box(x - 4.4, jib + 3, 0.4, 95), box(x + 4, jib + 3, 0.4, 95))
  // Platform under the turntable, cabin with a slanted windshield.
  s.add('steel', box(x - 6, jib + 2.4, 12, 1.4), box(x - 4.4, jib - 0.6, 8.8, 3.2), poly(x - 14, jib + 3, x - 6, jib + 3, x - 6, jib + 12, x - 12, jib + 12, x - 14, jib + 8))
  s.add('cabin', poly(x - 13.3, jib + 4, x - 10.2, jib + 4, x - 10.2, jib + 8.4, x - 13.2, jib + 7.6), box(x - 9.5, jib + 4, 2.8, 3.6))
  s.add('light', box(x - 14, jib + 2.7, 8, 0.4), box(x - 6, jib + 3.7, 12, 0.3))
  // Jib: upper and lower beam, zigzag in between, a paler second beam behind.
  s.add('beam', line(tip, jib, x + 33, jib), line(tip, jib - 1, tip + 9, jib - 6.5, x - 3, jib - 6.5))
  s.add('back', line(tip + 2, jib - 1.4, x - 4, jib - 1.4))
  for (let i = 0, from = tip + 9; from + i * 5 < x - 6; i++) s.add('brace', line(from + i * 5, i % 2 ? jib : jib - 6.5, from + i * 5 + 5, i % 2 ? jib - 6.5 : jib)), s.add('back', line(from + i * 5 + 2.5, jib - 6.5, from + i * 5 + 2.5, jib))
  s.add('light', box(tip + 2, jib + 0.6, x - tip - 8, 0.4), box(tip + 9, jib - 7.4, x - tip - 13, 0.4))
  // Head of the crane with the stays, walkway, winch and counterweights on the right.
  s.add('beam', line(x - 3.5, jib, x - 0.6, top, x + 0.6, top, x + 3.5, jib))
  s.add('brace', line(x - 2.4, jib - 7, x + 2.4, jib - 7), line(x - 1.6, jib - 12, x + 1.6, jib - 12), line(x - 2.4, jib - 7, x + 1.6, jib - 12), line(x + 6, jib - 3.6, x + 33, jib - 3.6), ...[8, 14, 20, 26, 32].map((at) => line(x + at, jib, x + at, jib - 3.6)))
  s.add('wire', line(x, top + 1, tip + 22, jib - 6.5), line(x, top + 1, tip + 56, jib - 6.5), line(x, top + 1, x + 31, jib - 1))
  s.add('steel', box(x + 10, jib - 5, 6, 5), ...[21, 25, 29].map((at) => box(x + at, jib - 1.4, 3.4, 11.4)))
  s.add('light', ...[21, 25, 29].map((at) => box(x + at, jib - 1.6, 0.4, 11.4)))
  // Trolley, ropes, hook and a bundle of steel beams.
  const at = tip + 52
  s.add('steel', box(at - 4, jib + 0.4, 8, 1.8), box(at - 2, jib + 21, 4, 3.6), box(at - 12, jib + 32, 24, 1.1), box(at - 11, jib + 33.6, 23, 1.1), box(at - 12.6, jib + 35.2, 24, 1.1))
  s.add('wire', line(at - 1.4, jib + 2, at - 1.4, jib + 21), line(at + 1.4, jib + 2, at + 1.4, jib + 21), line(at - 9, jib + 32, at, jib + 25, at + 9, jib + 32))
  s.add('light', box(at - 12, jib + 31.8, 24, 0.3))
}

/** Wall of the roof in front with the railing on it. */
const ledge = (s: Roof) => {
  s.add('ledge', box(247, 418, 230, 13))
  s.add('coping', box(247, 417.2, 230, 0.7))
  s.add('joint', box(247, 420.2, 230, 0.6), ...Array.from({ length: 9 }, (_, i) => box(262 + i * 25, 418, 0.4, 13)))
  s.add('steel', box(247, 381.4, 196, 2.6), box(247, 387.6, 194, 0.9), box(247, 412, 194, 1.1))
  for (let x = 253; x < 440; x += 25) s.add('steel', box(x, 383, 2.2, 35), box(x - 1.2, 415.8, 4.6, 1.6)), s.add('light', box(x - 0.2, 385, 0.4, 31))
  for (let x = 257.6; x < 440; x += 4.17) s.add('steel', box(x, 388, 0.55, 24.4))
  s.add('light', box(247, 381, 196, 0.5))
}

/** Hut on the roof in front. The neon tube is in sky.ts, because it flickers. */
const hut = (s: Roof) => {
  const slope = (x: number) => 332 + Math.max(0, x - 76) * 0.18
  /** Rectangle that follows the slope of the roof, `y` measured from its upper edge. */
  const under = (x: number, y: number, w: number, h: number) => poly(x, slope(x) + y, x + w, slope(x + w) + y, x + w, slope(x + w) + y + h, x, slope(x) + y + h)
  /** The same down to the ground. */
  const down = (x: number, y: number, w: number) => poly(x, slope(x) + y, x + w, slope(x + w) + y, x + w, 431, x, 431)
  s.add('wall', down(76, 10, 171))
  for (let x = 79; x < 246; x += 5.2) s.add('groove', down(x, 12, 1.1)), s.add('ridge', down(x + 1.3, 12, 0.7))
  for (let i = 0; i < 10; i++) s.add('stain', box(between(80, 236), between(376, 400), between(2, 9), between(10, 50)))
  // Two doors with panels, hinges and handles; bright upper edges, the lamp hangs above them.
  s.add('frame', down(122, 53, 57), down(189, 41, 36))
  s.add('door', down(125, 56, 51), down(192, 44, 30))
  s.add('inset', down(130, 61, 18), down(153, 61, 18), under(196, 49, 22, 14), under(196, 67, 22, 40), down(150, 56, 0.8))
  s.add('groove', ...Array.from({ length: 5 }, (_, i) => under(197.5, 51 + i * 2.4, 19, 0.9)))
  s.add('glint', under(122, 52.4, 57, 0.6), under(189, 40.4, 36, 0.6), under(125, 56, 51, 0.4), box(172, 413, 1, 5), box(194, 416, 0.9, 5), box(125.6, 404, 1.2, 3), box(125.6, 422, 1.2, 3))
  // Cable from the lamp to a box, small vent.
  s.add('frame', under(184, 34, 48, 0.7), box(231, 372, 7, 11), box(234, 383, 0.8, 48), box(98, 388, 12, 9))
  s.add('glint', box(231, 371.8, 7, 0.4), ...[0, 1, 2, 3].map((i) => box(99, 389.4 + i * 2, 10, 0.35)))
  s.add('lamp', box(233, 374.6, 1.2, 1.2))
  // Dark gable with the drainpipe.
  s.add('dark', box(18, 345, 58, 86))
  s.add('groove', ...Array.from({ length: 9 }, (_, i) => box(22 + i * 6, 346, 0.7, 85)))
  s.add('pipe', box(56, 346, 5, 85), box(66, 346, 3, 85))
  s.add('joint', box(55, 361, 7, 2), box(55, 391, 7, 2), box(55, 418, 7, 2))
  // Roof: shadow below, front with joints, sheet metal edge with the light of the sky.
  s.add('shadow', under(76, 14, 171, 21))
  s.add('roof', box(18, 332, 58.2, 14), under(76, 0, 180, 14))
  s.add('joint', box(18, 343.6, 58, 2.4), under(76, 11.6, 180, 2.4), ...Array.from({ length: 9 }, (_, i) => under(92 + i * 19, 2, 0.5, 12)), box(38, 334, 0.5, 12), box(57, 334, 0.5, 12))
  s.add('edge', box(18, 331.6, 58.2, 0.9), under(76, -0.4, 180, 0.9), under(76, 10.8, 180, 0.4))
}

/** Glass top of the stairs at the left edge. */
const stairs = (s: Roof) => {
  s.add('glass', poly(18, 280, 53, 287, 53, 333, 18, 333))
  s.add('gloss', poly(20, 282, 26, 283, 20, 326), poly(37, 285, 46, 287, 37, 330), poly(48, 287, 50, 287.4, 41, 332, 38, 332))
  s.add('steel', poly(18, 276.6, 56, 284.6, 56, 287.6, 18, 280), box(29.6, 280, 4.6, 53), box(50.6, 286, 3.2, 47), poly(18, 298.6, 52, 302.4, 52, 304, 18, 300.2), box(18, 329, 38, 4))
  s.add('light', poly(18, 276.2, 56, 284.2, 56, 284.7, 18, 276.7), box(53.6, 288, 0.5, 42))
}

const onRoof = () => {
  const s = roof()
  crane(s), ledge(s), stairs(s), hut(s)
  return s.svg()
}

const gradient = (id: string, y1: number, y2: number, stops: readonly (readonly [string, number?])[]) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x2="0" y1="${y1}" y2="${y2}">${stops.map(([color, opacity = 1], i) => `<stop offset="${+(i / (stops.length - 1)).toFixed(2)}" stop-color="${color}"${opacity < 1 ? ` stop-opacity="${opacity}"` : ''}/>`).join('')}</linearGradient>`

const houses = () => {
  const s = facade()
  // Paler houses in the second row.
  house(s, 'mid', 341, 382, 40, 9, 7.6), windows(s, [344.6, 387, 2.8, 4], 5, 5, 5.4, 7.6, 0.5), windows(s, [374, 387, 2.2, 4], 1, 5, 5, 7.6, 0.4), block(s, 348, 380.6, 19, 5), cooler(s, 369.5, 380.6), vent(s, 343.4, 380.6, 3)
  house(s, 'mid', 585, 397, 42, 9, 7), windows(s, [588.6, 401.6, 3, 3.6], 5, 4, 5.8, 7, 0.45), block(s, 597, 395.6, 15, 4.4), cooler(s, 616, 395.6), aerial(s, 591, 395.6, 8)
  house(s, 'mid', 640, 414, 27, 0, 8), windows(s, [643.4, 418, 3.4, 4], 4, 1, 6, 8, 0.4), fence(s, 641, 412.6, 16), cooler(s, 659, 412.6)
  house(s, 'mid', 667, 390, 22, 6, 5.4), windows(s, [669, 393.6, 2, 2.8], 4, 6, 3.6, 5.4, 0.5), block(s, 671, 388.6, 13, 3.4), aerial(s, 686, 388.6, 7)
  house(s, 'mid', 689, 408, 39, 0, 7.4), windows(s, [692, 412, 3.4, 3.8], 6, 2, 6, 7.4, 0.4), block(s, 699, 406.6, 17, 3.6), cooler(s, 719, 406.6), vent(s, 693, 406.6, 3)
  house(s, 'mid', 836, 377, 33, 9, 6, 394), windows(s, [839, 381, 2.4, 3], 5, 2, 4.4, 6, 0.6), windows(s, [862.4, 381, 2, 3], 1, 2, 4, 6, 0.6), block(s, 846, 375.6, 14, 3.8), vent(s, 864, 375.6, 2.6)
  // Block with the flat roof next to the crane.
  house(s, 'near', 475, 372, 68, 13, 8.4), windows(s, [479, 376.8, 3.4, 4.6], 8, 6, 6.2, 8.4, 0.42), windows(s, [533, 376.8, 2.8, 4.6], 2, 6, 5, 8.4, 0.4)
  block(s, 509, 370.6, 24, 7.6), tank(s, 485, 370.6), cooler(s, 498, 370.6), fence(s, 476, 370.6, 8), aerial(s, 538, 370.6, 9)
  // Long flat block.
  house(s, 'near', 728, 395.5, 145, 0, 15), windows(s, [735, 401, 8, 7.4], 10, 2, 13.6, 14, 0.42)
  block(s, 755, 394, 32, 11), cooler(s, 795, 394), cooler(s, 802, 394), vent(s, 740, 394, 5), vent(s, 814, 394, 4), aerial(s, 746, 394, 10), fence(s, 820, 394, 14)
  // Slim tower with the mast.
  house(s, 'near', 919, 365, 12.6, 0, 6.6, 416), windows(s, [920.8, 369.2, 2.8, 3.6], 2, 7, 5, 6.6, 0.55), cooler(s, 923, 363.6)
  house(s, 'near', 885, 358, 34, 0, 6.6, 416), windows(s, [888.4, 362.6, 2.6, 3.6], 6, 8, 5, 6.6, 0.5), block(s, 890, 356.6, 26, 5.4), s.add('gear', box(900.2, 331, 1.6, 21), box(898.6, 338, 4.8, 0.6), box(899, 343, 4, 0.5)), s.add('rim', box(900, 331, 0.4, 20))
  house(s, 'near', 944, 390, 40, 8, 9), windows(s, [948.6, 395, 4, 5], 4, 4, 7, 9, 0.35), block(s, 956, 388.6, 9, 4), cooler(s, 970, 388.6), vent(s, 948, 388.6, 3.4)
  // Tower at the right edge.
  house(s, 'near', 997, 342, 93, 17, 14.4, 396), windows(s, [1002.6, 347.6, 7.6, 7.4], 6, 4, 11.8, 14.4, 0.52), windows(s, [1076.6, 347.6, 5, 7.4], 2, 3, 7, 14.4, 0.45), windows(s, [1014.4, 405.2, 7.6, 6], 4, 1, 11.8, 14.4, 0.5)
  block(s, 1018, 340.6, 50, 13), tank(s, 1005, 340.6), cooler(s, 1072, 340.6), cooler(s, 1079, 340.6), aerial(s, 1040, 326.6, 7), fence(s, 1019, 326.6, 14)
  s.add('gear', box(1046.2, 311, 1.6, 17), box(1044, 317, 6, 0.6), box(1065.3, 320, 1.4, 8), box(1017.3, 320, 1.4, 8)), s.add('shine', ...[1023, 1032, 1055].map((x) => box(x, 331, 5, 6)))
  // Dark roofs in front of the towers.
  house(s, 'front', 870, 418, 75), cooler(s, 880, 416.6), cooler(s, 888, 416.6), vent(s, 902, 416.6, 4), fence(s, 912, 416.6, 30)
  house(s, 'front', 984, 405, 25), cooler(s, 989, 403.6), vent(s, 1000, 403.6, 5)
  house(s, 'front', 1009, 415, 56), cooler(s, 1030, 413.6), vent(s, 1042, 413.6, 3)
  house(s, 'front', 1065, 396, 28), tank(s, 1074, 394.6), cooler(s, 1067, 394.6)
  // Mist lies in front of the second row.
  return `${s.svg()}<path fill="url(#veil)" d="${[[341, 382, 40], [585, 397, 42], [640, 414, 27], [667, 390, 22], [689, 408, 39]].map(([x, y, w]) => box(x!, y!, w!, 431 - y!)).join('')}"/>`
}

/** The town in the measures of the artwork, from x = 20 to 1092 and y = 277 to 430. */
export const TOWN =
  gradient('far', 392, 431, [['#8a37c4'], ['#d64ad6']]) + gradient('back', 396, 431, [['#5527a0'], ['#9a35b8']]) + gradient('mid', 372, 431, [['#2b1b7c'], ['#4a2797']]) + gradient('near', 340, 431, [['#1a1460'], ['#21156a']]) + gradient('dark', 392, 431, [['#0f0c44'], ['#0a0836']]) +
  gradient('rim', 326, 424, [['#8f5ae0', 0.5], ['#c45cec', 0.6], ['#ff84e6', 0.75]]) + gradient('ledge', 418, 431, [['#0f0d42'], ['#060622']]) + gradient('mist', 384, 431, [['#ff6fe0', 0], ['#f062dc', 0.5]]) + gradient('veil', 376, 431, [['#a33fd0', 0], ['#a83cc8', 0.34]]) + gradient('foot', 408, 431, [['#04051f', 0], ['#04051f', 0.85]]) +
  gradient('roof', 332, 378, [['#222a72'], ['#141a54']]) + gradient('gable', 345, 431, [['#0a0a38'], ['#04051f']]) + gradient('door', 390, 431, [['#2b6d98'], ['#173a72']]) + gradient('glass', 280, 333, [['#4a23a0'], ['#7a35c4']]) +
  `<linearGradient id="eaves" gradientUnits="userSpaceOnUse" x1="76" y1="346" x2="72.5" y2="366"><stop stop-color="#030524" stop-opacity=".85"/><stop offset=".4" stop-color="#030524" stop-opacity=".4"/><stop offset="1" stop-color="#030524" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="pipe"><stop stop-color="#141650"/><stop offset=".3" stop-color="#3f4796"/><stop offset="1" stop-color="#0d0e3c"/></linearGradient>` +
  `<radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="155" cy="380" r="92"><stop stop-color="#48a9c2"/><stop offset=".18" stop-color="#3288ab"/><stop offset=".42" stop-color="#245c8d"/><stop offset=".72" stop-color="#1a3470"/><stop offset="1" stop-color="#121a55"/></radialGradient>` +
  skyline('far', '#ffb3f2', 393, 408, 247, 1092) + mist(384, 'mist') + skyline('back', '#e58cf0', 399, 414, 247, 1092) + houses() + mist(408, 'foot') + onRoof()

/** Outline and brighter parts of a cloud, one above the other. The lower, the more they dissolve in the sky. */
const cloud = (id: string, h: number, paths: readonly (readonly [string, string])[]) =>
  paths.map(([color, d], i) => `<linearGradient id="${id}${i}" gradientUnits="userSpaceOnUse" x2="0" y2="${h}"><stop offset=".25" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="${i ? 0 : 0.12}"/></linearGradient><path fill="url(#${id}${i})" d="${d}"/>`).join('')
export const CLOUDS = {
  bank: cloud('bank', 43, [
  ['#5f42b6', 'M84.9 1.5Q83.9 1.8 84.3 3.1Q84.8 4.5 85.9 5.1Q87 5.7 89 5.5Q91 5.2 92.5 7Q94 8.8 95.3 9.4Q96.6 10 96.7 10.6Q96.7 11.3 95.8 11.9Q95 12.5 94.9 13.6Q94.7 14.8 95.6 16.4Q96.5 18.1 98.1 18.8Q99.8 19.5 101.1 20.6Q102.5 21.6 104.8 22.1Q107 22.6 109.1 22Q111.3 21.5 111.9 20.9Q112.5 20.2 114 20.1Q115.5 20 117.4 22.2Q119.3 24.3 122 25.1Q124.8 25.8 124.9 27Q125.1 28.3 125.6 29.5Q126 30.8 125.5 31.2Q125 31.7 123.9 31.3Q122.8 30.8 121.3 31.7Q119.9 32.5 119.8 34Q119.6 35.5 120.2 36.1Q120.8 36.7 123.6 37Q126.5 37.3 129.8 38.7Q133 40.1 134.5 40.6Q136 41.2 137.8 41.3Q139.5 41.4 141.4 40.9Q143.3 40.5 146.8 40.2Q150.3 39.9 154.1 40.3Q158 40.7 160.8 40.3Q163.5 39.9 167.6 38.3Q171.8 36.7 173.9 36.7Q176 36.7 180 38.3Q184 39.8 185.4 40.1Q186.8 40.4 189 40.3Q191.3 40.3 193.5 40Q195.8 39.7 197.6 39.7Q199.5 39.6 202.5 40.2Q205.6 40.8 207.8 40.8Q210 40.8 212.4 39.9Q214.7 39 214.9 38.5Q215.1 38 213.7 37.3Q212.3 36.5 211.5 35.5Q210.7 34.5 210.7 34Q210.8 33.5 212 32.5Q213.1 31.5 212.9 29.9Q212.7 28.3 213.8 27.6Q215 27 217 27.5Q219 28.1 220.6 28.2Q222.3 28.2 222.8 27.9Q223.3 27.5 222.9 27Q222.5 26.5 220.8 25.6Q219 24.8 218.6 23.9Q218.1 23 217.4 22.6Q216.8 22.2 215.1 21.9Q213.5 21.5 211.7 20.6Q210 19.8 209.1 18.9Q208.2 18 206.7 17.2Q205.3 16.4 203.5 16.2Q201.8 16 201.5 16.8Q201.2 17.5 198.5 17.4Q195.8 17.2 192.1 15.9Q188.5 14.5 185.5 13.7Q182.5 12.9 181.5 13.2Q180.4 13.5 180.4 14Q180.4 14.5 182.9 16Q185.3 17.5 186.4 19.3Q187.5 21 187.4 21.5Q187.3 22 186.4 22Q185.5 22 184 21.4Q182.5 20.8 180.9 20.9Q179.3 20.9 178 21.5Q176.8 22 174.9 21.1Q173 20.3 171.5 20Q170 19.7 168.8 18.2Q167.5 16.8 166.5 16.3Q165.5 15.8 163.4 15.1Q161.3 14.5 159.3 14.5Q157.3 14.5 155.1 14.1Q153 13.6 151.4 13.6Q149.8 13.5 148.3 12.5Q146.8 11.5 145.7 10.3Q144.7 9 145.2 8.6Q145.8 8.2 147.3 8.5Q148.8 8.7 149.1 8.1Q149.4 7.5 146.5 5.5Q143.5 3.4 142.8 3.2Q142 3 140.1 3.2Q138.3 3.3 136.5 2.7Q134.8 2 132.6 1.8Q130.5 1.6 127.5 2Q124.5 2.3 123.5 3.3Q122.6 4.3 122.6 4.8Q122.5 5.3 121.6 5.3Q120.8 5.4 117.5 4.9Q114.3 4.4 113.1 4.5Q112 4.5 111 5Q110 5.5 109 5.3Q108 5.1 106.9 4.2Q105.8 3.4 104.3 3Q102.8 2.6 99.6 2.4Q96.5 2.2 94.9 1.9Q93.3 1.7 89.6 1.5Q86 1.3 84.9 1.5zM25 9.8Q24.3 9.8 23.4 10.5Q22.5 11.1 21 11.4Q19.5 11.8 17.9 11.2Q16.3 10.7 15.1 10.6Q14 10.6 13.5 10.9Q12.9 11.3 14.2 12.7Q15.5 14.1 17.4 14.9Q19.2 15.8 19.4 17.4Q19.6 19 19.9 19.5Q20.2 20 22.2 21.5Q24.3 23.1 27 23.5Q29.8 23.9 30.8 23.7Q31.8 23.5 32.5 21.9Q33.3 20.2 35.1 20Q37 19.7 37.8 19.4Q38.5 19 39.3 19.2Q40 19.3 41.9 20.6Q43.8 21.8 44.9 22.1Q46 22.4 46.7 21.2Q47.4 20 47.3 19.6Q47.2 19.3 45.5 18.3Q43.8 17.4 41.9 16.8Q40 16.2 38.8 16.4Q37.5 16.6 35 15.7Q32.5 14.8 31.7 14.1Q30.9 13.5 30.1 12.3Q29.3 11.2 27.5 10.4Q25.8 9.7 25 9.8zM70.1 31.8Q69.5 32.8 68.9 33Q68.3 33.2 66.6 33.1Q65 33 64.3 33.5Q63.5 34 63.9 34.8Q64.2 35.5 65.2 36.6Q66.3 37.6 67.3 37.8Q68.3 37.9 70.4 37.5Q72.5 37 74.5 36.9Q76.4 36.8 74.5 34.1Q72.5 31.4 71.6 31.1Q70.8 30.9 70.1 31.8zM87.1 39Q84.8 38.8 84.8 39.1Q84.9 39.5 86.8 40.4Q88.8 41.3 90.3 41.1Q91.9 41 90.7 40.1Q89.5 39.3 87.1 39z'],
  ['#7a58ce', 'M84.6 1.8Q84.3 2.3 85.1 3.3Q86 4.3 87 4.5Q88 4.8 89.5 4.5Q91 4.2 93.1 6.3Q95.3 8.5 96.6 9Q98 9.5 98.2 10Q98.5 10.5 97 12.3Q95.6 14 95.9 15.1Q96.2 16.3 97 17.1Q97.8 17.9 98.6 18.1Q99.5 18.2 101 19.5Q102.5 20.7 105.1 21.2Q107.8 21.7 109.9 20.2Q112 18.8 113.4 18.6Q114.8 18.3 116.3 19.5Q117.8 20.8 118.6 22Q119.4 23.3 120.6 23.8Q121.8 24.3 123.4 24.1Q125 23.9 125.7 24.2Q126.4 24.5 126.4 26.5Q126.3 28.5 126.9 30.3Q127.6 32 126.5 32.7Q125.5 33.3 124.3 32.8Q123 32.3 121.9 32.8Q120.8 33.2 120.9 34.5Q121 35.8 123.9 36.2Q126.8 36.7 129.9 38.1Q133.1 39.5 135.3 40Q137.5 40.5 141.6 39.6Q145.8 38.7 152.1 39.3Q158.5 39.8 160.1 39.7Q161.7 39.5 163.3 39Q164.8 38.5 166.8 37.5Q168.7 36.5 169.1 36Q169.5 35.5 168.3 34Q167.1 32.5 166.6 30.5Q166.2 28.5 167 27.4Q167.8 26.3 168.2 24.3Q168.6 22.3 167.3 21.5Q166 20.8 164.4 19.1Q162.7 17.5 161.4 17.1Q160 16.7 156.9 16.3Q153.8 15.9 152.3 15.9Q150.8 15.8 150 15.5Q149.3 15.2 147.1 13.5Q145 11.9 143.8 10.4Q142.6 9 142.5 7.4Q142.5 5.8 142.1 5.3Q141.8 4.8 139.9 4.8Q138 4.7 135.8 3.7Q133.5 2.8 131.3 2.5Q129 2.2 127.6 2.6Q126.2 3 125.7 3.5Q125.2 4 126.8 5Q128.3 6 127.7 7.1Q127 8.2 126 8.3Q125 8.3 123 7.6Q121 6.8 117.6 6.2Q114.3 5.6 112.6 6.3Q111 6.9 109.8 7Q108.5 7.1 107.1 6.6Q105.8 6 101.8 5.4Q97.8 4.8 95.3 3.5Q92.8 2.3 90.7 1.9Q88.5 1.5 86.8 1.4Q85 1.3 84.6 1.8zM26.4 12Q25.3 11.5 23.9 12.3Q22.5 13 20.6 12.9Q18.8 12.7 17.8 12.2Q16.8 11.8 15.9 11.8Q15 11.8 15.4 12.5Q15.8 13.3 17.6 13.9Q19.5 14.6 20.1 15.4Q20.6 16.3 20.6 17.3Q20.5 18.3 20.9 19Q21.2 19.8 23 21Q24.8 22.2 25.5 22.3Q26.3 22.3 27.6 21.8Q29 21.2 30.1 21.1Q31.3 21 32.3 19.9Q33.3 18.7 34.8 18.6Q36.3 18.5 36.2 18.1Q36.2 17.8 33.7 16.7Q31.3 15.6 30 14.8Q28.8 14 28.2 13.3Q27.5 12.5 26.4 12z'],
  ['#9a78e2', 'M98 6.5Q96.8 6.5 96.6 7Q96.5 7.5 97.9 8.5Q99.3 9.5 99.4 10.1Q99.5 10.8 98.3 12.4Q97.1 14 97 14.9Q97 15.8 97.5 16.4Q98 17 99.3 17.3Q100.5 17.5 102.3 18.9Q104 20.2 105.3 20.2Q106.5 20.3 107.3 19.3Q108 18.3 112 17.7Q116 17.2 116.9 18.1Q117.9 19 119.1 20.9Q120.3 22.7 121.3 23Q122.3 23.3 123.8 23Q125.3 22.6 126.3 22.7Q127.3 22.8 127.7 23.5Q128.2 24.3 127.8 26.1Q127.4 28 127.6 28.8Q127.7 29.5 128.5 30.4Q129.3 31.3 129.2 32.1Q129 33 127.8 34Q126.6 35 126.7 35.3Q126.8 35.5 130.1 37.1Q133.4 38.8 134.8 39.1Q136.3 39.4 137 38.8Q137.8 38.2 139.3 38.1Q140.8 38.1 144 36.9Q147.3 35.7 148.4 36.2Q149.5 36.7 151.3 36.3Q153 36 154.1 34.8Q155.2 33.5 155.1 31.8Q155 30 154.1 29.3Q153.3 28.6 152.1 28.5Q151 28.5 149.6 28Q148.3 27.6 146.9 27.7Q145.5 27.9 144.4 28.9Q143.3 29.8 140.6 30.1Q138 30.4 136.3 29.6Q134.6 28.8 134.7 28.3Q134.8 27.8 136.3 26.9Q137.9 26 137.9 25.5Q138 25 137.3 24.3Q136.6 23.5 136.3 22.6Q136.1 21.8 136.7 20.5Q137.3 19.3 136.5 18.4Q135.8 17.6 134.4 17Q133 16.3 131.8 16.1Q130.5 15.9 129.3 16.2Q128 16.5 126.2 16.1Q124.4 15.8 122.7 13.7Q121 11.6 119.1 10.9Q117.3 10.2 116.3 10.2Q115.3 10.1 113.1 11Q111 12 110.1 12Q109.3 12.1 108.2 11.7Q107.2 11.3 106.1 10.4Q104.9 9.5 102.1 8Q99.3 6.5 98 6.5zM22.8 15.2Q21.9 15.5 22 17.3Q22 19 23.8 19.8Q25.5 20.6 27.3 19.4Q29 18.3 27.6 17.6Q26.3 17 25 16Q23.8 15 22.8 15.2z'],
]),
  puff: cloud('puff', 38, [
  ['#7f52c4', 'M100.9 4Q98.5 4.2 95.1 6Q91.8 7.7 91 9.1Q90.2 10.5 88.2 11.4Q86.3 12.2 84.4 11.4Q82.5 10.5 80.5 10.3Q78.5 10 77.4 10.2Q76.3 10.4 74.8 11.2Q73.3 11.9 70.6 13.7Q67.9 15.5 68.1 16.5Q68.3 17.5 70.1 17.7Q71.9 18 72.1 19Q72.2 20 69.2 21.5Q66.3 23.1 64.3 22.7Q62.3 22.3 61 22.9Q59.7 23.5 59.2 24.3Q58.8 25 57.3 26Q55.8 27 53.5 27.6Q51.3 28.3 50.6 28.8Q50 29.3 50.4 29.6Q50.9 30 52.5 30.4Q54 30.7 57.6 30.5Q61.3 30.2 62.9 30.4Q64.5 30.7 66.8 30Q69 29.4 69.9 29.6Q70.9 29.8 72.4 30.7Q74 31.7 75.5 31.7Q77 31.8 78.8 31.4Q80.5 30.9 82.6 30.7Q84.8 30.6 85.3 30.2Q85.9 29.8 86.2 28.8Q86.5 27.8 88.2 27.9Q90 28 92 27.9Q94 27.7 95.8 27.9Q97.5 28.1 99.1 27.5Q100.8 26.9 101.5 27.3Q102.2 27.8 101.9 28.1Q101.6 28.5 99.9 29.4Q98.1 30.3 98.4 30.9Q98.6 31.5 100.8 32Q103 32.5 104 32.5Q105 32.5 106.3 32Q107.5 31.5 110.4 32Q113.3 32.5 115.6 31.8Q118 31 119.8 31Q121.5 30.9 122.8 30.2Q124.2 29.5 124 28.7Q123.8 28 122.1 27.9Q120.5 27.8 120.7 27Q120.9 26.3 121.7 25.7Q122.5 25.2 124 25.2Q125.5 25.2 129.4 24.7Q133.3 24.1 134.9 23.6Q136.5 23 137.6 24Q138.8 24.9 140.9 25Q143 25 145.8 24.8Q148.5 24.6 149 24.4Q149.4 24.3 150.4 22.9Q151.3 21.5 152.3 21.2Q153.3 20.8 154.8 21Q156.3 21.1 158.1 20.6Q159.9 20 159.7 19.3Q159.6 18.5 158.9 18.1Q158.3 17.7 156 17.5Q153.8 17.2 152 16.1Q150.3 14.9 149.3 14.7Q148.3 14.5 146.4 14.9Q144.5 15.2 143.6 16Q142.8 16.8 141.5 17.1Q140.3 17.5 138.1 17.4Q136 17.2 135.1 16.3Q134.3 15.5 132.6 15.3Q130.9 15 130.9 14.5Q131 14 131.8 13Q132.6 12 132.6 11.3Q132.7 10.5 131.7 9.9Q130.8 9.3 129.3 8Q127.8 6.6 126.4 6.2Q125 5.9 122.5 6.3Q120 6.7 118.6 7.9Q117.3 9.2 115 9.7Q112.8 10.2 112.3 10.1Q111.8 10 111.3 9Q110.8 8 109.1 6.7Q107.5 5.4 105.4 4.6Q103.3 3.8 100.9 4zM47.3 21.6Q46.2 22 45.7 22.9Q45.2 23.8 45.7 24Q46.3 24.2 48.4 24.2Q50.5 24.3 51.6 24Q52.8 23.8 53.1 22.9Q53.4 22 52.3 21.6Q51.3 21.1 49.9 21.2Q48.5 21.2 47.3 21.6zM25.3 23.9Q22.3 25 20.4 26.3Q18.6 27.5 18.7 27.8Q18.9 28 21.6 28Q24.3 28.1 25.5 28.5Q26.8 28.9 28.9 28.2Q31 27.5 32.9 27.5Q34.8 27.4 36.2 27Q37.7 26.5 37.5 26.1Q37.3 25.6 35.6 25.2Q34 24.8 32.6 24.8Q31.3 24.7 29.8 23.7Q28.3 22.8 25.3 23.9z'],
  ['#a06cda', 'M100.8 4.9Q98.5 5.1 95.5 6.7Q92.5 8.3 92.1 8.8Q91.6 9.3 91.6 10.1Q91.7 11 89.5 12.1Q87.3 13.1 85.6 13Q84 12.9 83 12.1Q82 11.4 79.8 11.2Q77.5 11 75.4 12.1Q73.2 13.3 71.4 14.5Q69.6 15.8 69.6 16Q69.6 16.3 72.7 16Q75.8 15.8 76.1 16.5Q76.5 17.3 75.9 17.9Q75.3 18.5 75.8 20Q76.3 21.5 74.4 21.5Q72.5 21.5 71.6 21.8Q70.8 22 69.5 22.8Q68.3 23.7 67.1 24Q66 24.4 64.3 24.1Q62.5 23.7 61.9 23.9Q61.3 24 59.7 25.9Q58.2 27.8 58.9 28.1Q59.6 28.5 61.6 28.8Q63.5 29.1 65.4 28.5Q67.3 27.9 69.1 27.7Q71 27.5 73.9 27.9Q76.8 28.2 77.6 28.5Q78.5 28.8 80.3 28.6Q82 28.5 82.8 27Q83.5 25.6 84.7 25Q85.9 24.5 83.4 23Q81 21.5 81.5 20.4Q82 19.3 83.7 18.4Q85.5 17.5 86.5 17.4Q87.5 17.3 88.4 17.8Q89.3 18.3 89.3 19.1Q89.4 20 90.2 20.4Q91 20.8 92.8 20.5Q94.5 20.1 96.4 19.4Q98.3 18.8 99.3 18.8Q100.3 18.8 102.4 19.7Q104.5 20.6 106.8 22.7Q109.1 24.8 109.5 25.8Q109.8 26.8 110.4 27.1Q111 27.5 112.6 27.5Q114.3 27.5 116.9 26Q119.6 24.5 120.5 23.8Q121.5 23 124.4 23.1Q127.3 23.2 129.6 23Q132 22.8 133.9 22Q135.8 21.2 138.1 21Q140.5 20.8 141.5 21Q142.5 21.1 144 20.8Q145.5 20.5 146.5 21.4Q147.5 22.3 149 21.3Q150.5 20.3 152.8 19.8Q155 19.3 156.3 19.5Q157.5 19.7 157.8 19.4Q158 19 156.1 19Q154.3 18.9 151.3 17.2Q148.3 15.5 146.5 15.8Q144.8 16.1 144.1 16.8Q143.5 17.4 142.3 18Q141 18.6 139.8 18.3Q138.5 18.1 137 18.2Q135.5 18.3 134.1 17.4Q132.8 16.5 130.8 16.3Q128.8 16.2 128.3 15.8Q127.8 15.5 127.8 14.8Q127.9 14 129 13.4Q130.1 12.8 130.4 12.3Q130.6 11.8 129.3 9.8Q127.9 7.8 126.3 7.2Q124.8 6.7 122.5 7.1Q120.3 7.5 119.6 8Q118.9 8.5 118.5 9.5Q118 10.5 116.6 10.5Q115.3 10.5 113.6 11Q112 11.6 111 11Q110 10.5 109.9 9.6Q109.8 8.8 108.3 7.4Q106.8 6 104.9 5.4Q103 4.8 100.8 4.9z'],
  ['#c88cf2', 'M100.4 5.5Q98 5.8 95.4 7.4Q92.9 9 93.5 9.6Q94.1 10.3 93.7 10.9Q93.2 11.5 91.1 12.1Q89 12.8 88.3 13.2Q87.5 13.7 86.3 13.8Q85 13.9 83.3 12.9Q81.5 11.9 79.6 11.8Q77.8 11.6 76.3 12.6Q74.8 13.5 76.7 14.1Q78.5 14.7 79.5 16.1Q80.5 17.6 81.5 17.5Q82.5 17.4 83.9 16.8Q85.3 16.2 87.5 16.3Q89.8 16.4 90.9 17Q92 17.7 92.8 17.5Q93.5 17.4 97 14.8Q100.5 12.3 102 12.2Q103.5 12.2 104.9 11Q106.3 9.7 107.3 9.7Q108.3 9.6 108.4 9.2Q108.6 8.8 107.7 7.8Q106.9 6.8 104.8 6Q102.8 5.3 100.4 5.5zM122.3 7.6Q120.3 8 119.4 9.5Q118.6 11 117.9 11.3Q117.3 11.5 115.9 11.4Q114.5 11.2 113.8 11.7Q113 12.2 111.4 12.2Q109.8 12.2 107.5 12.4Q105.3 12.7 104.7 13.5Q104.2 14.3 104.1 15.5Q104 16.8 105 17.5Q106 18.3 108.1 18.3Q110.3 18.3 111.4 19.4Q112.5 20.5 113.6 20.6Q114.8 20.7 115.5 19.8Q116.3 19 116 18.2Q115.8 17.4 114 17.1Q112.3 16.8 112.6 16.3Q113 15.9 114.4 15.9Q115.8 15.9 118 15.4Q120.3 14.8 121.8 13.9Q123.3 13 125.8 12.5Q128.3 12 128.5 11Q128.8 10 128 9Q127.3 7.9 125.8 7.5Q124.3 7.1 122.3 7.6zM147 16.3Q145.5 16.4 143.6 17.8Q141.8 19.3 142.1 19.5Q142.5 19.7 144 19.3Q145.5 18.9 146.8 19.3Q148 19.7 149.5 19.2Q150.9 18.8 149.7 17.5Q148.5 16.3 147 16.3z'],
]),
  heap: cloud('heap', 64, [
  ['#7c50c2', 'M93.5 24.4Q90.5 24.7 89 25.5Q87.5 26.3 86.3 28.3Q85.1 30.3 85.3 31.4Q85.5 32.5 84.4 33.2Q83.3 33.9 81.9 33.6Q80.5 33.3 79.3 32.3Q78 31.4 77.3 31.2Q76.5 30.9 73.6 31.4Q70.8 31.9 69.9 32.4Q69 33 67.8 34.3Q66.6 35.5 66.2 36.5Q65.9 37.5 66.1 38.5Q66.4 39.5 65.7 40.3Q65 41 63.5 41.1Q62 41.1 61.1 41.6Q60.3 42.1 59.4 43.1Q58.5 44.2 57.5 44.2Q56.6 44.3 56.2 42.9Q55.8 41.6 54 41.6Q52.3 41.5 50.8 40.3Q49.3 39.1 48.3 39Q47.3 38.8 45.3 39.1Q43.3 39.4 42.3 39.9Q41.3 40.4 40.3 41.4Q39.3 42.3 37.9 42.9Q36.5 43.5 35.8 44.7Q35 46 35.3 46.6Q35.5 47.2 36.4 47.7Q37.3 48.3 37.5 49Q37.6 49.8 36.6 50.1Q35.5 50.4 34 51.4Q32.5 52.3 30.8 52.5Q29 52.7 27.3 54.1Q25.6 55.5 27.4 56Q29.3 56.6 31.1 56.5Q33 56.3 34 56.7Q35 57.1 37.5 56.9Q40 56.7 41.9 55.3Q43.8 53.9 45.1 53.7Q46.5 53.6 47.8 53Q49 52.4 49.9 52.3Q50.8 52.3 52.3 52.8Q53.8 53.2 54.8 53.2Q55.8 53.1 56.9 52.3Q58 51.4 59.3 51.3Q60.5 51.1 63.1 52.2Q65.6 53.3 65.1 54Q64.6 54.8 62.6 55.9Q60.6 57 59.8 58.1Q59 59.2 58 59.4Q57 59.7 56.6 60.2Q56.3 60.8 57 61Q57.8 61.3 59.3 60.9Q60.8 60.6 62.4 60.8Q64 61 65.4 60.5Q66.8 60 68.8 59.7Q70.8 59.4 71.6 58.8Q72.5 58.3 76.3 57.6Q80 57 80.4 57.9Q80.7 58.8 79.2 59.9Q77.7 61 77.2 61.8Q76.8 62.5 80.4 63.1Q84.1 63.8 84.8 63.4Q85.5 63 86.6 63Q87.8 62.9 88.5 63.3Q89.3 63.8 90.5 63.8Q91.6 63.8 92.9 62.8Q94.3 61.9 95.4 61.7Q96.5 61.5 97 61Q97.5 60.5 97.3 59.5Q97.1 58.5 99.6 57.2Q102 55.8 103.6 55.9Q105.3 55.9 107 56.9Q108.7 58 108.8 59.3Q108.9 60.5 111 61.5Q113 62.5 114.8 62.1Q116.5 61.8 119.4 61.9Q122.3 62.1 122.5 61.8Q122.7 61.5 121.6 60.4Q120.5 59.3 121 58.6Q121.5 57.9 125.9 60.2Q130.3 62.4 134.1 62.8Q138 63.3 139 63.2Q140 63.1 142.9 62.2Q145.8 61.3 144.3 60.4Q142.8 59.5 140.7 59.3Q138.7 59 138.5 58.8Q138.3 58.5 140.6 57.3Q143 56 144.1 55.7Q145.3 55.3 146.5 55.6Q147.8 55.8 149.8 55.1Q151.8 54.3 153.5 54.8Q155.3 55.3 156.1 56Q157 56.7 158.4 57.2Q159.8 57.7 161.6 58Q163.5 58.3 164.3 58.2Q165.1 58 164.3 56.9Q163.5 55.8 162.6 55.3Q161.8 54.9 160.5 53.8Q159.2 52.8 159.7 51.5Q160.2 50.3 160 49.8Q159.8 49.3 158.3 47.9Q156.8 46.5 156 46.1Q155.3 45.8 153.6 45.8Q152 45.8 150.8 46.8Q149.5 47.8 148.5 48.1Q147.5 48.4 147 49.5Q146.5 50.5 145.9 50.6Q145.3 50.7 143.8 50.3Q142.3 49.8 139.9 50.1Q137.5 50.5 137.2 49.4Q137 48.3 136.5 47.7Q136 47.2 131.5 45.2Q127 43.2 124.8 41.6Q122.5 39.9 120.6 39.5Q118.8 39 117.9 38Q117.1 37 117.1 35.9Q117.1 34.8 116.6 33.3Q116.1 31.8 114.9 30Q113.8 28.2 111.6 26.9Q109.5 25.6 107.6 26.1Q105.8 26.6 104.8 26.3Q103.8 26 102.9 26.2Q102 26.4 101 26.2Q100 25.9 99.3 25.3Q98.5 24.7 97.5 24.4Q96.5 24.2 93.5 24.4zM16.8 54.2Q14.5 54.3 13 55.6Q11.5 56.9 10.4 56.8Q9.3 56.6 9 57.1Q8.7 57.5 10.2 57.3Q11.8 57.2 14 57.4Q16.3 57.7 17.5 57Q18.7 56.3 18.8 55.2Q19 54.1 16.8 54.2z'],
  ['#9c69d8', 'M94.4 25.3Q91 25.3 89.4 26.2Q87.8 27.1 86.9 28.7Q86 30.3 86.3 31.3Q86.6 32.3 86.4 32.8Q86.1 33.3 84.8 34Q83.5 34.7 81.8 34.5Q80 34.3 79.2 33.4Q78.5 32.5 77.6 32Q76.8 31.6 74.4 31.9Q72 32.2 71 32.6Q70 33 68.8 34.3Q67.5 35.5 67.1 36.4Q66.7 37.3 67 38.3Q67.4 39.3 66.8 40.4Q66.3 41.6 64.3 41.7Q62.3 41.7 61.2 42.4Q60.2 43 58.8 44.5Q57.4 46 56.8 46.9Q56.3 47.9 55.5 48Q54.8 48.2 54.4 47.6Q54 47 54.8 45.1Q55.6 43.3 55.4 42.9Q55.3 42.5 53.6 42.6Q52 42.8 51.3 41.9Q50.6 41 49.4 40.3Q48.3 39.5 45.9 39.8Q43.5 40.1 41.6 41.5Q39.8 42.8 38.2 43.7Q36.7 44.5 36.4 45.1Q36.1 45.8 37.5 47Q38.9 48.3 38.7 49.5Q38.5 50.8 36.9 51.1Q35.3 51.5 33.8 52.4Q32.3 53.3 31.1 53.3Q30 53.3 29.2 54.1Q28.4 55 29 55.3Q29.5 55.5 33.6 55.2Q37.8 54.8 38.8 54Q39.9 53.3 40.7 52.1Q41.5 51 42.5 50.6Q43.5 50.2 47.3 50Q51 49.7 53.1 50.5Q55.3 51.3 56.3 50.7Q57.3 50.1 60.4 49.6Q63.5 49.2 65.9 49.3Q68.3 49.5 69.6 50.2Q71 50.8 72.9 50.9Q74.8 50.9 76.4 50.1Q78 49.3 78.7 48.6Q79.3 48 79.6 47.1Q79.9 46.3 79.8 45.3Q79.7 44.3 80.3 43.6Q80.9 43 81.7 42.9Q82.5 42.7 84.5 43Q86.5 43.2 86.7 45.2Q86.9 47.3 88.6 46.5Q90.3 45.8 91.5 46Q92.8 46.1 95.5 45.2Q98.3 44.3 98.9 42.7Q99.5 41.2 100.9 41.3Q102.3 41.3 103.1 41.1Q104 40.8 105.5 41.1Q107 41.5 107.9 43.3Q108.8 45.1 110.5 46Q112.3 46.9 113.8 47.3Q115.3 47.7 115.8 46.8Q116.3 46 117.5 46.1Q118.8 46.2 119.7 47.5Q120.7 48.8 120.8 50Q121 51.3 123.2 53.3Q125.5 55.4 127.4 56Q129.3 56.6 130.6 56.6Q132 56.6 134.9 56.3Q137.8 56.1 140.3 55.3Q142.8 54.6 145.5 54.3Q148.3 54 149.2 53.4Q150 52.9 151.1 52.7Q152.3 52.5 154.4 53.1Q156.5 53.6 157.9 54.9Q159.3 56.2 161.2 56.6Q163.1 57 161.8 55.9Q160.4 54.8 159.4 54.3Q158.4 53.8 158.2 53Q157.9 52.3 158.6 51.4Q159.3 50.5 158.9 49.8Q158.6 49 157.3 47.9Q156 46.7 154.6 46.4Q153.3 46.1 152.5 46.4Q151.7 46.8 151 47.6Q150.3 48.5 149.2 48.8Q148.2 49 148 49.5Q147.8 50 148.2 51.2Q148.5 52.4 147.9 52.5Q147.3 52.6 145.5 51.7Q143.8 50.7 142.4 50.6Q141 50.4 138.9 50.8Q136.8 51.2 136.1 50.6Q135.5 50 135.7 49.3Q136 48.5 135.5 48Q135.1 47.5 130.9 45.6Q126.8 43.7 125.4 42.5Q124 41.4 122.1 40.9Q120.3 40.4 119 39.7Q117.8 39.1 117 37.8Q116.2 36.5 116 34.5Q115.8 32.5 114.4 30.4Q113 28.3 111.3 27.4Q109.5 26.5 108.1 27Q106.8 27.6 105.1 27.3Q103.5 27 101.6 27Q99.8 27.1 98.8 26.2Q97.8 25.3 94.4 25.3zM74.1 54.3Q72.5 54.5 70.5 54.3Q68.5 54.1 65.4 55.7Q62.4 57.3 62.1 58.1Q61.8 59 63.1 59.2Q64.5 59.5 66 59.1Q67.5 58.6 69 58.4Q70.5 58.3 71.6 57.5Q72.8 56.8 74.9 56.4Q77 56 77.2 55.6Q77.4 55.3 76.6 54.7Q75.8 54.2 74.1 54.3zM82.6 58.2Q82.1 59.5 81.5 60.5Q80.9 61.5 82.2 61.8Q83.5 62.1 85.7 60.4Q87.9 58.8 88 58.3Q88.1 57.8 87.3 57.3Q86.5 56.9 84.8 56.9Q83 56.9 82.6 58.2zM124.9 57.5Q125.3 58.1 127.7 59.7Q130.1 61.3 131 61.5Q132 61.8 135.7 61.9Q139.5 62 140.5 61.4Q141.6 60.8 139.9 60.6Q138.3 60.4 136 59.7Q133.8 59.1 130.9 58.8Q128 58.6 126.3 57.8Q124.5 57 124.9 57.5z'],
  ['#c88cf2', 'M93.8 25.8Q91.5 25.7 89.6 26.9Q87.8 28 87.3 29.3Q86.8 30.5 87.1 31.5Q87.5 32.5 87.3 33Q87 33.5 85.6 34.4Q84.3 35.3 83.1 35.2Q82 35 80.3 35.1Q78.6 35.3 78.5 34.4Q78.4 33.5 77.7 32.8Q77 32.2 74.5 32.5Q72 32.7 71.1 33.1Q70.2 33.5 68.9 35Q67.5 36.5 67.9 37.9Q68.3 39.3 67.8 40.6Q67.3 42 66.4 42.3Q65.5 42.6 64 42.4Q62.5 42.2 61.8 42.6Q61.1 43 59.8 44.8Q58.5 46.5 59.1 46.8Q59.8 47.1 61 46.7Q62.3 46.2 65.1 46Q68 45.7 69.8 46.4Q71.5 47.1 72.5 46.3Q73.4 45.5 72.9 44.5Q72.3 43.5 72.4 42.8Q72.6 42 73.3 41.6Q74 41.1 76.1 41.2Q78.3 41.3 79.3 40.9Q80.3 40.6 82.3 40.6Q84.3 40.6 85.6 39.2Q87 37.7 88.9 36.2Q90.7 34.8 91 33.6Q91.3 32.5 91.8 31.5Q92.4 30.5 94.1 30Q95.8 29.5 96.5 28Q97.2 26.5 96.6 26.1Q96 25.8 93.8 25.8zM109.5 28.3Q109.3 29 109.6 29.9Q110 30.8 111.2 32Q112.5 33.2 113.2 35.6Q113.9 38 115.8 40.9Q117.8 43.7 118.8 44.2Q119.8 44.7 121.7 46.2Q123.6 47.8 125 48.6Q126.5 49.5 127 50.4Q127.5 51.3 127.3 51.9Q127 52.5 128 53.3Q129 54 133.5 53.9Q138 53.9 141.3 53.3Q144.5 52.8 144 52Q143.5 51.3 142.7 51.1Q142 50.9 139.3 51.4Q136.5 51.9 135.4 51.3Q134.3 50.8 134.4 49.4Q134.5 48 132.7 47Q130.9 46 128.8 45.1Q126.8 44.2 125.1 42.8Q123.5 41.5 122.4 41.6Q121.3 41.6 119.5 40.7Q117.8 39.8 116.6 38.2Q115.4 36.5 115.6 35.4Q115.7 34.3 114.9 32.3Q114 30.3 113.1 29.4Q112.3 28.5 111 28Q109.8 27.6 109.5 28.3zM98.6 36.2Q96.3 36.6 95.1 38.2Q93.9 39.8 93.7 40.6Q93.5 41.5 94.4 41.8Q95.3 42.2 97.1 40.2Q98.9 38.3 99.9 37Q100.9 35.8 98.6 36.2zM45.1 40.7Q42.5 41.2 41.4 42.3Q40.3 43.3 39 44Q37.8 44.8 37.8 45.3Q37.9 45.8 39.2 46.2Q40.5 46.7 43.5 45.5Q46.5 44.2 47.8 44.2Q49 44.1 49.2 42.6Q49.4 41 48.6 40.6Q47.8 40.1 45.1 40.7z'],
]),
} as const
