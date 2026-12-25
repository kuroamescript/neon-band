// neon-band: the little crab on the divider. Drawing and state only, no `$`.
import { c as colors } from './colors'
import { swing } from './scene'
import type { Crab, Mood } from '../types'

export const CRAB_H = 28
/** Once there and back, in ms. */
const LAP = 20_000
/** Frames per second while walking: one step is about one pixel. */
const WALK_FPS = 30
/** Negative delay: the animation is already this many seconds in, on a whole frame. */
const ticks = (s: number) => `calc(${-Math.round(s * WALK_FPS)}s/${WALK_FPS})`
/** It lives in the middle and paces through the middle third while thinking. */
export const CRAB_START: Crab = { mood: 'idle', since: 0, at: 0.25 }

/** New mood. It only walks while thinking; otherwise it stays where it just was. Same mood = same state, or the animation would start over. */
export function moveCrab(c: Crab, mood: Mood, now: number): Crab {
  if (c.mood === mood) return c
  return { ...c, mood, ...whereIs(c, now) }
}

/** Position on the lap and the last turn, for a drawing that starts at `now`; while it answers a click it stands still, even when thinking. */
function whereIs(c: Crab, now: number): Pick<Crab, 'since' | 'at' | 'turned'> {
  const walked = c.mood === 'think' && !c.poke ? Math.max(0, now - c.since) : 0
  const at = (c.at + walked / LAP) % 1
  const sinceEnd = Math.round((at % 0.5) * LAP)
  return { since: now, at, turned: walked > sinceEnd ? now - sinceEnd : c.turned }
}

/** Click: hearts and somersault in turn, dizzy from the fifth quick click on; waking it up startles it. */
export function pokeCrab(c: Crab, isAsleep: boolean, now: number): Crab {
  const n = c.poke && now < c.poke.until ? c.poke.n + 1 : 1
  const mood = isAsleep ? 'wake' : n >= 5 ? 'dizzy' : n % 2 ? 'love' : 'flip'
  return { ...c, ...whereIs(c, now), poke: { mood, n, until: now + (mood === 'dizzy' ? 3_000 : 1_600) } }
}

/** Click answer over: carry on as before. A newer click keeps it going. */
export function calmCrab(c: Crab, now: number): Crab {
  const { poke, ...rest } = c
  if (!poke || now < poke.until) return c
  return { ...rest, since: now }
}

/** More babies would crowd the line; the speech bubble has the exact number. */
const BABIES = 5

/** An agent starts or ends: a baby takes the next place in the row, or the last one leaves. */
export function countAgent(c: Crab, id: string, isRunning: boolean, now: number): Crab {
  const old = c.agents ?? []
  if (old.includes(id) === isRunning) return c
  const agents = isRunning ? [...old, id] : old.filter((a) => a !== id)
  const place = Math.min(old.length, agents.length)
  if (place >= BABIES) return { ...c, agents }
  const moved = [...(c.moved ?? [])]
  moved[place] = now
  return { ...c, agents, moved, ...whereIs(c, now) }
}

/** Mood for a tool call; null for calls that do nothing visible. */
export function moodOfTool(tool: string): Mood | null {
  if (tool === 'ToolSearch' || tool === 'TodoWrite' || tool.startsWith('mcp__ccd_turn__')) return null
  if (tool === 'AskUserQuestion' || tool === 'ExitPlanMode') return 'ask'
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') return 'write'
  if (['Read', 'Grep', 'Glob', 'WebSearch', 'WebFetch', 'Skill'].includes(tool)) return 'read'
  return 'run'
}

/** What is shown: the answer to a click comes first; sleep and warning only while Claude is not working; a working mood without work (app closed mid-turn) counts as idle. */
export function shownMood(c: Crab, isWorking: boolean, isCold: boolean, isWarning: boolean): Mood {
  if (c.poke) return c.poke.mood
  if (isWorking) return c.mood
  if (isCold) return 'sleep'
  if (isWarning) return 'warn'
  return c.mood === 'cheer' ? 'cheer' : 'idle'
}

const BODY = '#f5813f'
const INK = '#1f0f24'
/** A rectangle on the pixel grid (1 cell = 2 px). */
const px = (x: number, y: number, w: number, h: number, fill: string, cls = '') =>
  `<rect x="${x * 2}" y="${y * 2}" width="${w * 2}" height="${h * 2}" fill="${fill}"${cls && ` class="${cls}"`}/>`
const HEART = 'M0 2h2v-2h2v2h2v-2h2v2h2v2h-2v2h-2v2h-2v-2h-2v-2h-2z'

const LAPTOP = px(14, 7, 6, 1, '#b9a3c4') + px(18, 3, 1, 4, '#ebd2de') + px(15, 1, 1, 1, '#ff98c2', 'key k1') + px(16, 1, 1, 1, '#d3afff', 'key k2') + px(14, 2, 1, 1, '#78deb7', 'key k3')
const GLASS = `<g class="glass"><circle cx="33" cy="6" r="4.5" fill="#d3afff" fill-opacity=".35" stroke="#ffecf4" stroke-width="2"/><path d="M29.5 9.5L26 13" stroke="#ffecf4" stroke-width="2.5"/></g>`
const HAMMER = `<g class="hammer">${px(14, -1, 1, 5, '#e8c9a0')}${px(13, -2, 3, 2, '#c9aec3')}</g>${px(17, 7, 4, 1, '#8f7a9c')}${px(17, 4, 1, 1, '#ffdb9c', 'spark s1')}${px(21, 4, 1, 1, '#ffdb9c', 'spark s2')}`
const DOTS = [14, 16, 18].map((x, i) => px(x, 0, 1, 1, '#ffb1cf', `dot d${i}`)).join('')
const BANG = (fill: string) => `<g class="bang">${px(14, -4, 1, 3, fill)}${px(14, 0, 1, 1, fill)}</g>`
const ASK = `<g class="bang">${px(14, -4, 3, 1, '#ffdb9c')}${px(16, -3, 1, 1, '#ffdb9c')}${px(15, -2, 1, 1, '#ffdb9c')}${px(15, 0, 1, 1, '#ffdb9c')}</g>`
const ZZZ = ['z1', 'z2'].map((c) => `<path class="z ${c}" d="M27 2h5l-5 5h5" fill="none" stroke="#d3afff" stroke-width="1.5"/>`).join('')
const HEARTS = [[-12, 0, '#ff98c2'], [8, -8, '#ff69a0'], [29, 0, '#ffb1cf']].map(([x, y, f], i) => `<g transform="translate(${x} ${y})"><path class="heart h${i}" d="${HEART}" fill="${f}"/></g>`).join('')

const STARS = [0, 1, 2].map((i) => `<path class="star o${i}" d="M13-7h2v2h2v2h-2v2h-2v-2h-2v-2h2z" fill="#ffdb9c"/>`).join('')

/** Props and motion per mood. Only what shows an ongoing state loops forever; cheering, shock and warning end by themselves. */
const ACT: Record<Mood, { prop: string; css: string }> = {
  idle: { prop: '', css: '.r{animation:wave 9s steps(1) infinite}' },
  think: { prop: DOTS, css: '.a{animation:step .36s steps(1) infinite}.b{animation:step .36s steps(1) -.18s infinite}.dot{animation:dot 1.2s steps(1) infinite}.d1{animation-delay:.2s}.d2{animation-delay:.4s}' },
  read: { prop: GLASS, css: '.glass{animation:scan 2.4s ' + swing(18) + ' infinite}.eye{animation:look 2.4s steps(1) infinite}' },
  write: { prop: LAPTOP, css: '.l{animation:tap .3s steps(1) infinite}.r{animation:tap .3s steps(1) -.15s infinite}.key{animation:key .9s steps(27) infinite}.k2{animation-delay:.3s}.k3{animation-delay:.6s}' },
  run: { prop: HAMMER, css: '.hammer{transform-origin:29px 8px;animation:hit .7s ease-in infinite}.r{animation:tap .7s steps(1) infinite}.spark{animation:spark .7s steps(1) infinite}' },
  ask: { prop: ASK, css: '.r{animation:tap .6s steps(1) infinite}.bang{animation:hop 1.2s ' + swing(9) + ' infinite}' },
  oops: { prop: BANG('#ff8a8d') + `<path d="M4 1q3 5 0 6q-3-1 0-6" fill="#9fd8ff" class="sweat"/>`, css: '.body{animation:shake .24s linear 5}.sweat{animation:sweat 1.6s ease-in infinite}' },
  cheer: { prop: HEARTS, css: '.body{animation:jump .5s ease-in-out 6}.l,.r{animation:up 3s steps(1) 1}.heart{opacity:0;animation:rise 1.5s ease-out 2}.h1{animation-delay:.25s}.h2{animation-delay:.5s}' },
  sleep: { prop: ZZZ, css: '.body{transform:scaleY(.86);animation:breathe 3.6s ' + swing(9) + ' infinite}.z{opacity:0;animation:zzz 3.6s infinite}.z2{animation-delay:1.8s}' },
  love: { prop: HEARTS, css: '.body{animation:jump .4s ease-in-out 3}.l,.r{animation:up 1.4s steps(1) 1}.heart{opacity:0;animation:rise 1.2s ease-out 1}.h1{animation-delay:.12s}.h2{animation-delay:.24s}' },
  flip: { prop: '', css: '.body{transform-origin:50% 50%;animation:flip .8s ease-in-out 1}.l,.r{animation:up 1.4s steps(1) 1}' },
  dizzy: { prop: STARS, css: '.body{animation:sway .75s ease-in-out 4}.star{animation:orbit 1s linear infinite}.o1{animation-delay:-.33s}.o2{animation-delay:-.66s}' },
  wake: { prop: BANG('#ffcf70'), css: '.body{animation:jump .3s ease-out 1,shake .2s linear .3s 4}.l,.r{animation:up 1s steps(1) 1}.bang{animation:hop .4s ease-in-out 3}' },
  warn: { prop: BANG('#ffcf70'), css: '.bang{animation:hop .6s ease-in-out 5}.l,.r{animation:tap .6s steps(1) 5}' },
}

const FRAMES =
  '@keyframes step{50%{transform:translateY(-2px)}}@keyframes tap{50%{transform:translateY(-3px)}}@keyframes up{0%{transform:translateY(-5px)}100%{transform:none}}' +
  '@keyframes wave{0%,80%{transform:none}82%,90%{transform:translateY(-6px)}86%,94%{transform:translateY(-3px)}97%{transform:none}}' +
  '@keyframes blink{0%,94%{transform:none}95%,99%{transform:scaleY(.25)}}@keyframes look{0%{transform:translateX(-2px)}30%{transform:none}60%{transform:translateX(2px)}}' +
  '@keyframes scan{50%{transform:translate(4px,3px)}}@keyframes dot{0%,100%{opacity:.25}30%{opacity:1}60%{opacity:.25}}' +
  '@keyframes key{from{opacity:1;transform:none}to{opacity:0;transform:translate(4px,-9px)}}@keyframes hit{0%,55%{transform:rotate(0)}75%,85%{transform:rotate(75deg)}}@keyframes spark{0%,74%{opacity:0}75%,95%{opacity:1}96%{opacity:0}}' +
  '@keyframes hop{50%{transform:translateY(-2px)}}@keyframes shake{25%{transform:translateX(-2px)}75%{transform:translateX(2px)}}@keyframes sweat{0%,20%{opacity:1;transform:none}100%{opacity:0;transform:translateY(8px)}}' +
  '@keyframes jump{50%{transform:translateY(-8px)}}@keyframes rise{0%{opacity:0;transform:translateY(6px)}25%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}' +
  '@keyframes flip{50%{transform:translateY(-6px) rotate(180deg)}100%{transform:rotate(360deg)}}@keyframes sway{25%{transform:rotate(-9deg)}75%{transform:rotate(9deg)}}' +
  '@keyframes orbit{0%,100%{transform:translate(-13px,1px)}25%{transform:translate(0,3px)}50%{transform:translate(13px,1px)}75%{transform:translate(0,-1px)}}' +
  '@keyframes breathe{50%{transform:scaleY(.94)}}@keyframes zzz{0%{opacity:0;transform:translate(0,4px);animation-timing-function:steps(18)}33.3333%{opacity:1;transform:translate(2.6667px,-.3333px);animation-timing-function:steps(36)}100%{opacity:0;transform:translate(8px,-9px)}}'

/** Two identical eyes from [x, y, width, height]; without an entry it blinks with open ones. */
const pair = (...bits: [number, number, number, number][]) => [0, 5].map((dx) => bits.map(([x, y, w, h]) => px(x + dx, y, w, h, INK)).join('')).join('')
const HAPPY = pair([2.5, 2.5, 1, 1], [3.5, 1.5, 1, 1], [4.5, 2.5, 1, 1])
const EYES: Partial<Record<Mood, string>> = {
  sleep: pair([3, 3, 2, 0.5]),
  love: HAPPY,
  flip: HAPPY,
  dizzy: pair([2.5, 1.5, 1, 1], [4.5, 1.5, 1, 1], [3.5, 2.5, 1, 1], [2.5, 3.5, 1, 1], [4.5, 3.5, 1, 1]),
}

/** Lighter than the big crab, so the babies stay visible when they pass behind it. */
const BABY = '#ffa268'
const BABY_ART = [1, 4].map((x) => px(x, 3, 1, 1, BABY, 'a') + px(x + 1, 3, 1, 1, BABY, 'b')).join('') + px(1, 0, 5, 3, BABY) + px(0, 1, 1, 1, BABY) + px(6, 1, 1, 1, BABY) + px(2, 1, 1, 1, INK, 'eye') + px(4, 1, 1, 1, INK, 'eye')
const POP_MS = 600
const BYE_MS = 800

/**
 * One baby per running agent, in a row behind the crab. When it turns around, they run past it, the first one first.
 * If it stops in the middle of that, they still finish, so that none stays hidden behind it.
 * They share its clock (`delay`) and its classes for legs, eyes and jumps, so they hardly need frames of their own.
 */
function babiesSvg(c: Crab, delay: string, isWalking: boolean): { css: string; art: string } {
  // All in seconds: start of this half of the lap, and how long ago the crab turned, by its own way and by the clock.
  const half = c.at < 0.5 ? 0 : LAP / 2000
  const way = (c.at % 0.5) * LAP / 1000
  const clock = (c.since - (c.turned ?? -Infinity)) / 1000
  const rows = (c.moved ?? []).map((at, i) => {
    const isHere = i < (c.agents?.length ?? 0)
    const age = c.since - at
    if (!isHere && age >= BYE_MS) return null
    // Distance from the middle of the crab: half of it, half a baby and a gap. On the right they also keep clear of the laptop and the hammer.
    const left = -23 - 17 * i
    const right = 39 + 17 * i
    const turn = 1 + 0.7 * i
    const pct = Number(((turn * 100_000) / LAP).toFixed(2))
    const passed = Math.min(clock, turn)
    // Their own run goes by the clock. It rules until they are past the crab, or until the crab's way has caught up.
    const until = half + (isWalking ? passed + Math.max(0, turn - way) : turn)
    const run = `t${i} ${LAP / 1000}s steps(${Math.round(turn * WALK_FPS)})`
    const move = isHere ? (age < POP_MS ? 'pop' : '') : 'bye'
    return {
      css: `.t${i}{transform:translateX(${half ? right : left}px);animation:${isWalking ? `${run} ${delay} infinite,` : ''}${run} ${ticks(half + passed)} ${Number((until * 1000 / LAP).toFixed(5))}}@keyframes t${i}{0%,100%{transform:translateX(${right}px)}${pct}%,50%{transform:translateX(${left}px)}${50 + pct}%{transform:translateX(${right}px)}}`,
      art: `<g class="t t${i}"><g${move && ` class="${move}" style="animation-delay:${-age}ms"`}><g class="bob${i % 2 ? ' odd' : ''}"><g class="body">${BABY_ART}</g></g></g></g>`,
    }
  }).filter((row) => row !== null)
  return { css: rows.map((r) => r.css).join(''), art: rows.length ? `<g transform="translate(6 ${CRAB_H - 9})" shape-rendering="crispEdges">${rows.map((r) => r.art).join('')}</g>` : '' }
}
const BABY_CSS =
  '.pop,.bye{transform-box:fill-box;transform-origin:50% 100%}.pop{animation:pop .6s steps(9)}.bye{animation:bye .8s steps(12) forwards}.bob{animation:hop 1.2s steps(1) infinite}.odd{animation-delay:-.6s}' +
  '@keyframes pop{0%{transform:scale(0)}50%{transform:translateY(-6px) scale(1.2)}}@keyframes bye{50%{opacity:1;transform:translateY(-6px)}100%{opacity:0;transform:translateY(-12px) scale(.4)}}'

/**
 * The line above the footer with the crab on it, as wide as the band (100vw = width of this image).
 * The source depends only on mood, starting point, babies and click count (every click restarts): if they stay the same, the animation keeps running through a redraw.
 */
export function crabSvg(c: Crab, mood: Mood): string {
  const { prop, css } = ACT[mood]
  const x = (p: number) => `transform:translateX(calc(50vw - 13px + 33vw*${Number((p - 0.5).toFixed(4))}))`
  const eyes = EYES[mood] ?? px(3, 2, 1, 2, INK, 'eye') + px(9, 2, 1, 2, INK, 'eye')
  const delay = ticks(c.at * LAP / 1000)
  const walk = mood === 'think' ? `animation:walk ${LAP / 1000}s steps(${LAP / 2000 * WALK_FPS}) ${delay} infinite` : ''
  const babies = babiesSvg(c, delay, mood === 'think')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="${CRAB_H}" data-n="${c.poke?.n ?? 0}">` +
    `<style>.x{${x(Number((1 - Math.abs(1 - 2 * c.at)).toFixed(4)))};${walk}}@keyframes walk{0%,100%{${x(0)}}50%{${x(1)}}}` +
    `.body{transform-box:fill-box;transform-origin:50% 100%}.eye{transform-box:fill-box;transform-origin:50% 50%;animation:blink 4.3s steps(1) infinite}${css}${FRAMES}${babies.css && BABY_CSS + babies.css}` +
    `@media(prefers-reduced-motion:reduce){*{animation:none!important}.h1,.h2,.spark,.z2,.o1,.o2,.bye{opacity:0}.h0,.z1{opacity:1}}</style>` +
    `<rect y="${CRAB_H - 1}" width="100%" height="1" fill="${colors.line}" fill-opacity=".85"/>` +
    `<g class="x">${babies.art}<g transform="translate(0 ${CRAB_H - 17})" shape-rendering="crispEdges">` +
    `<g class="body">${[2, 8].map((i) => px(i, 6, 1, 2, BODY, 'a') + px(i + 2, 6, 1, 2, BODY, 'b')).join('')}${px(1, 0, 11, 6, BODY)}${px(0, 3, 1, 2, BODY, 'l')}${px(12, 3, 1, 2, BODY, 'r')}${eyes}</g>${prop}` +
    `</g></g></svg>`
  )
}
