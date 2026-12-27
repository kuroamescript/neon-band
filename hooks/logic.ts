// neon-band: plain logic (topic, status, formatting, SVG). No `$`, so it can be tested without the engine.
import type { Girl, Limit, Pony, Step, Tip, Turn } from '../types'
import { GIRL } from './images'
import { c } from './colors'
import { fall, K, picture, STILL, swing, ticks } from './scene'
import { t } from './texts'

export type Tier = 1 | 2 | 3 | 4

/** 1 = Haiku, 2 = Sonnet, 3 = Opus, 4 = Fable; unknown counts as Sonnet. */
export function tierOf(model: string): Tier {
  const m = model.toLowerCase()
  if (m.includes('haiku')) return 1
  if (m.includes('fable')) return 4
  if (m.includes('opus')) return 3
  return 2
}

/** "claude-opus-5-5[1m]" → "Opus 5.5" */
export function prettyModel(model: string): string {
  // Two digits at most: a date may follow (claude-sonnet-4-20250514).
  const hit = /(opus|sonnet|haiku|fable)[- ]?(\d{1,2})(?!\d)(?:[-.](\d{1,2})(?!\d))?/i.exec(model)
  if (!hit) return model || '?'
  const word = hit[1] ?? ''
  const name = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  return hit[3] ? `${name} ${hit[2]}.${hit[3]}` : `${name} ${hit[2]}`
}

/** Message for Haiku, shortened to keep it cheap. */
export function topicPrompt(text: string): string {
  return `${t.message}:\n"""\n${text.slice(0, 2500)}\n"""`
}

/** Haiku's answer → topic; null for "-", nothing, and sentences about the message ("The message does not name …"). */
export function parseTopic(reply: string): string | null {
  const s = (reply.trim().split('\n')[0] ?? '').replace(/["„“”]/g, '').replace(/^((Das )?Thema( ist)?|(The )?topic( is)?):\s*/i, '').trim()
  if (!s || s === '-' || /^(Die Nachricht|Das Thema|Der Nutzer|Es geht|Kein (klar|konkret|eindeutig|erkennbar|spezifisch|Thema)|The message|The topic|The user (is|has|wants|asks)|There is no|No (clear|specific|topic))/i.test(s)) return null
  return cut(s, 60)
}

/** Should this message get a topic? No slash commands (a path like /home/u/image.png is not one), nothing empty, no automatic notices: their tags contain a hyphen (<task-notification>), HTML tags do not. */
export function judgeable(text: string): boolean {
  const s = text.trim()
  return s.length > 0 && !/^\/[^\s/]*(\s|$)/.test(s) && !/^<([a-z]+-[\w-]*|channel)[\s>]/.test(s)
}

export function moodOf(pcts: (number | null)[]): 'happy' | 'worried' | 'panic' {
  const top = Math.max(0, ...pcts.filter((p): p is number => p !== null))
  return top >= 85 ? 'panic' : top >= 60 ? 'worried' : 'happy'
}

export function fmtWhen(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '?'
  return `${t.days[d.getDay()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const MIN = 60_000
const WEEK = 7 * 24 * 60 * MIN

// --- Cache: how long the prompt cache of this chat stays warm ---
// Only until the first answer after a restart: from then on the engine reports the real duration (usage().promptCache.ttl).
export const CACHE_TTL_MIN = 60

export type CacheKind = 'unknown' | 'warm' | 'cooling' | 'cold'
export type CacheState = { kind: CacheKind; left: number; pct: number }
/** State from the start of the last request (`last`, 0 = none yet) and the time; `left` in ms, `pct` = what is left in % of the duration. */
export function cacheState(last: number, now: number, ttlMin = CACHE_TTL_MIN): CacheState {
  if (!last) return { kind: 'unknown', left: 0, pct: 0 }
  const left = ttlMin * MIN - (now - last)
  if (left <= 0) return { kind: 'cold', left, pct: 0 }
  // With a duration of 5 min, warn only in the last minute, or the warning would always be there.
  return { kind: left <= Math.min(5, ttlMin / 5) * MIN ? 'cooling' : 'warm', left, pct: (left / (ttlMin * MIN)) * 100 }
}

/** Time left, rounded down like a clock (59 min, not 1 h 00). */
export function fmtCountdown(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / MIN)
  if (m >= 60) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
  return m >= 1 ? `${m} min` : '<1 min'
}

export function fmtTokens(n: number | null): string {
  if (n === null) return '–'
  if (n >= 999_500) return `${Number((n / 1e6).toFixed(1))}M`
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

/** Is a new chat worth it? Cold cache or full context in a big chat. Null = all good. */
export function chatTip(kind: CacheKind, left: number, ctxTokens: number | null, ctxPct: number | null): Tip | null {
  const big = (ctxTokens ?? 0) >= 20_000
  if (kind === 'cold' && big)
    return { kind: 'warn', text: t.tipCold(fmtTokens(ctxTokens)) }
  if (ctxPct !== null && ctxPct >= 80) return { kind: 'warn', text: t.tipFull(pctText(ctxPct)) }
  if (kind === 'cooling' && big) return { kind: 'warn', text: t.tipCooling(fmtCountdown(left)) }
  return null
}

// --- Weekly pace: faster than an even one? And does the limit last until the reset? ---
/** `ahead`: percentage points above (+) or below (−) even use; `emptyAt`: when it hits 100%, null if it lasts until the reset or is already used up; `atReset`: expected level at the reset at the current pace. */
export function paceOf(weekPct: number, resetsAt: number, now: number): { ahead: number; emptyAt: number | null; atReset: number } | null {
  const elapsed = WEEK - (resetsAt - now)
  if (elapsed < 0.02 * WEEK || elapsed > WEEK) return null
  const ahead = weekPct - (elapsed / WEEK) * 100
  const atReset = Math.max(0, weekPct) * (WEEK / elapsed)
  if (weekPct <= 0 || weekPct >= 100) return { ahead, emptyAt: null, atReset }
  const emptyAt = now + ((100 - weekPct) / weekPct) * elapsed
  return { ahead, emptyAt: emptyAt < resetsAt ? emptyAt : null, atReset }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const WHITE = '#f6f2ff'
/** Gradient of the bars; `#b` is defined in the stats image. */
const CALM = 'url(#b)'
const barColor = (p: number) => (p >= 85 ? '#ff6b70' : p >= 60 ? '#f2c94c' : CALM)
const tierColor = (tier: Tier) => ({ 1: '#78deb7', 2: c.second, 3: c.high, 4: '#f2c879' })[tier]
const CACHE_COLOR: Record<CacheKind, string> = { unknown: CALM, warm: CALM, cooling: '#f2c94c', cold: '#ff6b70' }

export type View = {
  model: string
  /** The account reports a 5h window; `five` is still null once it has expired. */
  hasFive: boolean
  five: number | null
  week: number | null
  ctx: number | null
  ctxTokens: number | null
  fiveLeft: string | null
  weekReset: string | null
  /** Weekly pace in percentage points, null if unknown */
  ahead: number | null
  /** "Fri 12:30" if the weekly limit would run out before the reset */
  emptyAt: string | null
  /** Forecast: expected weekly level at the reset in %, null without fresh values */
  atReset: number | null
  cache: CacheState
  /** Codex's fullest limit window, null without the Codex plugin; `pct` is null once every window has expired */
  codex: { pct: number | null; reset: string | null } | null
  usd: number | null
  turn: TurnInfo | null
  /** Cold cache or full chat, otherwise null */
  warn: Tip | null
  status: Status
  working: boolean
  /** 5h/week are the last saved values, not yet confirmed by this chat */
  stale: boolean
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"'
// A Box only has solid fills with a 12 px radius. Gradients and the round card are therefore images behind it:
// requested far too wide, the app limits them to the width of the band.
export const FULL = 4096

/**
 * Base of the card with a neon rim and a light running around it. It is requested taller than the band and then fills it exactly:
 * in a column the app shrinks an image without its own size down to 150 px, and the band is never that low.
 * The light only runs while Claude is working and otherwise stops where it is: each of its frames redraws the whole band.
 */
export const cardSvg = (girl: Girl) =>
  `${SVG} width="100%" height="100%"><defs><linearGradient id="l" x2="1" y2=".12">${c.rim.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}</linearGradient></defs>` +
  `<style>rect{x:1px;y:1px;width:calc(100% - 2px);height:calc(100% - 2px);rx:20px}.r{animation:r ${ticks(30)} calc(${-Math.round((girl.busy % 30) * 15)}s/15) infinite${girl.working ? '' : ' paused'}}@keyframes r{from{stroke-dashoffset:calc(100px - var(--d))}to{stroke-dashoffset:calc(var(--d)*-1)}}${STILL}</style>` +
  `<rect fill="${c.ground}" stroke="url(#l)" stroke-width="2"/><g fill="none" stroke="#fff" stroke-linecap="round">${[[7, 3.6, 0.18], [4, 2, 0.35], [1.6, 2, 0.6]].map(([len, wide, a]) => `<rect class="r" pathLength="100" stroke-dasharray="${len} ${100 - len!}" stroke-width="${wide}" stroke-opacity="${a}" style="--d:${((7 - len!) / 2).toFixed(1)}px"/>`).join('')}</g></svg>`

/** Tip of the speech bubble towards the portrait; its right edge covers the border of the bubble. */
export const tipSvg = () => `${SVG} viewBox="0 0 15 24"><path d="M15 1.5 1.5 12 15 22.5Z" fill="${c.tip}"/><path d="M14 2.2 1.5 12 14 21.8" fill="none" stroke="${c.line}" stroke-width="1.2" stroke-linejoin="round"/></svg>`

/** Crescent moon at the top right of the bubble. */
export const MOON_SVG =
  `${SVG} viewBox="0 0 56 48"><defs><radialGradient id="h"><stop stop-color="#f3d9ff" stop-opacity=".6"/><stop offset="1" stop-color="#c48cff" stop-opacity="0"/></radialGradient></defs>` +
  `<style>.h{transform-origin:28px 24px;animation:h ${ticks(4.6, 5)} infinite alternate}@keyframes h{from{opacity:.45;transform:scale(.85)}to{opacity:1}}.m{transform-origin:28px 24px;animation:m ${ticks(6, 5)} infinite alternate}@keyframes m{from{transform:rotate(-5deg) translateY(.8px)}to{transform:rotate(5deg) translateY(-.8px)}}${STILL}</style>` +
  `<circle class="h" cx="28" cy="24" r="23" fill="url(#h)"/><path class="m" d="M29.3 11A12.6 12.6 0 1 1 17 30.9 11.9 11.9 0 0 0 29.3 11Z" fill="#fff6f0"/></svg>`

/** Line icons on the same grid (24 units). */
const ICONS = {
  coins: '<ellipse cx="9.5" cy="6" rx="7" ry="3"/><path d="M2.5 6v5c0 3.2 9 4.2 13.2 1.3M2.5 11v5c0 2 4.8 3.4 8.5 3M16.5 6v4.3"/><circle class="a" cx="16.5" cy="16" r="5.6"/>',
  review: '<path d="M2 12Q12-4 22 12 12 28 2 12Z"/><circle class="a" cx="12" cy="12" r="3.3"/>',
  audit: '<path d="M12 2 3.5 5v6Q4 18 12 22q8-4 8.5-11V5Z"/><path class="a" pathLength="1" d="M8.5 12l2.5 2.5 5-5"/>',
  board: '<rect x="3" y="3" width="18" height="18" rx="3"/><path class="a" d="M9 3v18M15 3v18"/>',
}
export type Icon = keyof typeof ICONS
/** Every icon moves briefly and then rests, each at a different time. About one pixel per step: nobody sees more steps, but they cost redraws. */
const ICON_MOVES: Record<Icon, string> = {
  coins: '.a{animation:i 4s steps(4) infinite}@keyframes i{0%,70%,100%{transform:none}80%{transform:translateY(-3px)}90%{transform:translateY(.6px)}}',
  review: '.a{animation:i 6s steps(4) infinite}@keyframes i{0%,40%,100%{transform:none}48%,62%{transform:translateX(-3px)}70%,84%{transform:translateX(3px)}}',
  audit: '.a{stroke-dasharray:1;animation:i 7s steps(6) infinite}@keyframes i{0%,60%{stroke-dashoffset:0}61%{stroke-dashoffset:1}72%,100%{stroke-dashoffset:0}}',
  board: '.a{animation:i 6.5s steps(4) infinite}@keyframes i{0%,55%,100%{transform:none}66%{transform:translateX(2px)}80%{transform:translateX(-2px)}}',
}
export const iconSvg = (name: Icon, color: string) => `${SVG} viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><style>${ICON_MOVES[name]}${STILL}</style>${ICONS[name]}</svg>`

/** Color and word of the state in the speech bubble; `color` has at least 4.5:1 on the dark bubble. */
export function chipOf(warn: boolean, working: boolean): { label: string; color: string } {
  return warn ? { label: t.warn, color: '#ffcf70' } : working ? { label: t.busy, color: c.main } : { label: t.ready, color: c.ready }
}

/** Four level bars in front of the state: they only move while Claude is working. */
export function pulseSvg(color: string, working: boolean): string {
  const bars = [[1.5, 5.5, 5], [5.8, 2, 12], [10.2, 0.5, 15], [14.5, 4, 8]].map(([x, y, h], i) => `<rect x="${x! - 1}" y="${y}" width="2.1" height="${h}" rx="1" style="animation-delay:${((-i * 4) / 15).toFixed(4)}s"/>`).join('')
  return `${SVG} viewBox="0 0 16 16" fill="${color}">${working ? `<style>rect{transform-box:fill-box;transform-origin:center;animation:p ${ticks(1)} infinite alternate}@keyframes p{to{transform:scaleY(.4)}}${STILL}</style>` : ''}${bars}</svg>`
}

/** Three dots behind what Claude is doing right now. */
export const dotsSvg = () =>
  `${SVG} viewBox="0 0 20 8"><style>circle{animation:d ${ticks(0.6)} infinite alternate}@keyframes d{to{opacity:.25}}${STILL}</style>` +
  c.dots.map((f, i) => `<circle cx="${3 + i * 7}" cy="4" r="2" fill="${f}" style="animation-delay:${i * 0.2}s"/>`).join('') +
  `</svg>`

export const AV_W = 118
export const AV_H = 114
export const STATS_W = 258
/** Squash rotated around a point: lids and mouth sit at an angle in the face. */
const squash = (deg: number, y: number) => `transform:rotate(${deg}deg) scaleY(${y}) rotate(${-deg}deg)`
/** Both eyes blink at the same time; `deg` is the slant of the eye. */
const blink = (name: string, deg: number) => `@keyframes ${name}{0%,54%{${squash(deg, 1)};opacity:1}55.6%{${squash(deg, 0.12)};opacity:1}55.7%,56.5%{${squash(deg, 0.12)};opacity:0}56.6%{${squash(deg, 0.12)};opacity:1}59%,93%{${squash(deg, 1)}}94.6%{${squash(deg, 0.12)};opacity:1}94.7%,95.3%{${squash(deg, 0.12)};opacity:0}95.4%{${squash(deg, 0.12)};opacity:1}98%,100%{${squash(deg, 1)};opacity:1}}`
export const GIRL_START: Girl = { working: false, since: 0, busy: 0, calm: 0 }
/** Work begins or ends: note how long she has moved at each pace. Same pace = same state, or the animation would start over. */
export function moveGirl(g: Girl, working: boolean, now: number): Girl {
  if (g.working === working) return g
  const ran = g.since ? Math.max(0, now - g.since) / 1000 : 0
  return { working, since: now, busy: g.busy + (g.working ? ran : 0), calm: g.calm + (g.working ? 0 : ran) }
}

/** Length of one swing in ticks, and ticks per second. */
type Pace = [ticks: number, fps: number]
/**
 * The girl, moved in layers: the head sways, braids and strands swing after it, she blinks and laughs.
 * While Claude works everything gets livelier and she talks. When a limit runs low, a drop of sweat falls. Units are pixels of the artwork.
 * When the pace changes, every motion continues where `girl` recorded it. 30 frames per second while working, 15 at rest: that keeps every step below one pixel.
 */
export function avatarSvg(v: View, girl: Girl, photo?: string): string {
  const mood = moodOf([v.five, v.week])
  const drop = mood === 'happy' ? '' : `<path class="drop" d="M286 82Q306 114 286 128 266 114 286 82Z" fill="#9fd8ff" stroke="#1f0f24" stroke-width="3"/>`
  const ring = mood === 'panic' ? '#ff6b70' : mood === 'worried' ? '#f2c94c' : '#dc8cff'
  const { working } = girl
  /** Position in the run in ticks, as a negative start time; `lead` in runs ahead. Two runs are once there and back. */
  const start = (busy: Pace, calm = busy, lead = 0) => {
    const [n, fps] = working ? busy : calm
    const runs = (girl.busy * busy[1]) / busy[0] + (girl.calm * calm[1]) / calm[0] + lead
    return `calc(${-Math.round((runs % 2) * n)}s/${fps})`
  }
  // Every staircase is in the image only once, even if several parts use it.
  const curves = new Map<string, string>()
  const soft = (n: number) => (curves.set(`--s${n}`, swing(n)), `var(--s${n})`)
  const run = (busy: Pace, calm = busy, lead = 0) => {
    const [n, fps] = working ? busy : calm
    return `calc(${n}s/${fps}) ${soft(n)} ${start(busy, calm, lead)} infinite alternate`
  }
  // One beat for everything attached to the head; the hair follows a fraction later.
  const wide = working ? 1 : 0.8
  const sway = (name: string, origin: string, from: number, to: number, lag: number, pace = 1) =>
    `.${name}{transform-origin:${origin};animation:${name} ${run([34 * pace, 30], [42 * pace, 15], (1 - lag) / pace)}}@keyframes ${name}{from{transform:rotate(${(from * wide).toFixed(2)}deg)}to{transform:rotate(${(to * wide).toFixed(2)}deg)}}`
  const talk = working ? [1, 0.45, 0.95, 0.6, 1, 0.38, 0.85, 0.5, 1] : [1, 0.84, 1]
  const TALK: [Pace, Pace] = [[64, 30], [52, 15]]
  const [talkN, talkFps] = TALK[working ? 0 : 1]
  const STAR: Pace = [44, 15]
  const TWINKLE: Pace = [28, 15]
  const DROP: Pace = [54, 30]
  // A blink is short and fast: it may use every frame, and between blinks it costs nothing.
  const lid = `${-((girl.busy + girl.calm) % 4.9).toFixed(3)}s infinite`
  const css =
    sway('head', '235px 300px', -2.6, 2.6, 0) + sway('braidL', '96px 212px', 4.5, -4, 0.28) + sway('braidR', '309px 130px', 3.4, -3, 0.28) + sway('lockL', '118px 222px', 2.2, -2.2, 0.2) + sway('lockR', '286px 160px', 1.6, -1.6, 0.2) + sway('tuftL', '90px 166px', 7, -7, 0.35, 0.5) + sway('tuftR', '309px 122px', -8, 8, 0.35, 0.5) +
    `.bob{animation:bob ${run([29, 30], [35, 15])}}@keyframes bob{from{transform:translateY(${working ? 4 : 2.5}px)}to{transform:translateY(-2px)}}` +
    `.collar{animation:breath ${run([45, 30], [55, 15])}}@keyframes breath{from{transform:none}to{transform:translateY(2.5px)}}` +
    `.mouth{transform-origin:216px 227px;animation:talk calc(${talkN}s/${talkFps}) ${soft(talkN / (talk.length - 1))} ${start(...TALK)} infinite}@keyframes talk{${talk.map((y, i) => `${(i / (talk.length - 1)) * 100}%{${squash(-23, y)}}`).join('')}}` +
    `.eyeL{transform-origin:156px 209px;animation:eyeL 4.9s ease-in-out ${lid}}.eyeR{transform-origin:238px 175px;animation:eyeR 4.9s ease-in-out ${lid}}${blink('eyeL', -27)}${blink('eyeR', -17)}` +
    `.lash{opacity:0;animation:lash 4.9s linear ${lid}}@keyframes lash{0%,55.1%{opacity:0}55.5%,56.7%{opacity:1}57.2%,94.1%{opacity:0}94.5%,95.5%{opacity:1}96%,100%{opacity:0}}` +
    `.glow{animation:glow ${run([56, 15])}}@keyframes glow{from{opacity:.25}to{opacity:.9}}.star{animation:star ${run(STAR)}}@keyframes star{from{opacity:.15}to{opacity:1}}` +
    `.moon{transform-origin:326px 324px;animation:moon ${run([54, 15])}}@keyframes moon{from{transform:rotate(-9deg)}to{transform:rotate(7deg)}}.tw{animation:tw ${run(TWINKLE)}}@keyframes tw{from{transform:scale(.55) rotate(-20deg);opacity:.85}to{transform:scale(1.1) rotate(12deg)}}` +
    (drop && `.drop{animation:drop 1.8s ${fall(36)} ${start(DROP)} infinite}@keyframes drop{0%,33.3333%{transform:none;opacity:1}100%{transform:translateY(42px);opacity:0}}`)
  // A custom picture is not split into layers, it bobs as a whole. It reaches far enough past the frame that no edge shows.
  const figure = photo
    ? `<rect x="60" y="61" width="297" height="279" fill="${c.ground}"/><g class="bob"><image href="${photo}" x="58" y="58" width="301" height="286" preserveAspectRatio="xMidYMid slice"/></g>`
    : `${picture(GIRL.back, ' preserveAspectRatio="none"')}` +
      `<g fill="#e9ddff">${[[84, 118, 1.8], [104, 90, 1.3], [334, 84, 1.6], [322, 200, 1.3], [74, 214, 1.5]].map(([x, y, r], i) => `<circle class="star" cx="${x}" cy="${y}" r="${r}" style="animation-delay:${start(STAR, STAR, (i * 20) / 44)}"/>`).join('')}</g>` +
      `<g class="bob"><g class="head">${(['tuftL', 'braidL', 'braidR', 'tuftR', 'lockL'] as const).map((n) => picture(GIRL[n], ` class="${n}"`)).join('')}${picture(GIRL.head)}` +
      `${(['mouth', 'eyeL', 'eyeR'] as const).map((n) => picture(GIRL[n], ` class="${n}"`)).join('')}<path class="lash" d="M133 213Q158 217 178 194M210 172Q239 183 261 161" fill="none" stroke="#1d1433" stroke-width="4.5" stroke-linecap="round"/>${picture(GIRL.lockR, ' class="lockR"')}</g></g>` +
      `${picture(GIRL.collar, ' class="collar"')}<rect class="glow" x="62" y="62" width="90" height="277" fill="url(#g)" style="mix-blend-mode:screen"/>`
  return (
    `${SVG} viewBox="0 0 ${AV_W} ${AV_H}" width="${AV_W}" height="${AV_H}"><style>svg{${[...curves].map(([k, c]) => `${k}:${c}`).join(';')}}${css}${STILL}</style>` +
    `<defs><clipPath id="c"><rect x="62.5" y="63" width="292" height="275" rx="46"/></clipPath><linearGradient id="g"><stop stop-color="#ff4fd0" stop-opacity=".5"/><stop offset="1" stop-color="#ff4fd0" stop-opacity="0"/></linearGradient></defs>` +
    `<g transform="translate(1.5 1.5) scale(${K}) translate(-60 -61)"><g clip-path="url(#c)">${figure}</g>` +
    `<rect x="62.5" y="63" width="292" height="275" rx="46" fill="none" stroke="${ring}" stroke-width="5"/>` +
    `<g fill="#ffe88f" stroke="#1a0f3c" stroke-width="4" paint-order="stroke" stroke-linejoin="round"><path class="moon" d="M326 298A26 26 0 1 0 349.5 334.5 22 22 0 1 1 326 298Z"/>` +
    `<g transform="translate(345 304)"><path class="tw" d="M0-13Q1.5-1.5 13 0 1.5 1.5 0 13-1.5 1.5-13 0-1.5-1.5 0-13Z"/></g><g transform="translate(355 322)"><path class="tw" d="M0-6Q.8-.8 6 0 .8.8 0 6-.8.8-6 0-.8-.8 0-6Z" style="animation-delay:${start(TWINKLE, TWINKLE, 0.5)}"/></g></g>` +
    `${drop}</g></svg>`
  )
}

const BAR_X = 62
const BAR_W = 82
/** One row of the stats: name, bar (0 to 100), then the value in bold and everything from " · " on quieter. `mark` puts a line into the bar. */
function bar(y: number, label: string, pct: number | null, color: string, text: string, stale = false, mark: number | null = null): string {
  const w = pct === null ? 0 : (Math.max(4, Math.min(100, pct)) / 100) * BAR_W
  const m = mark === null ? 0 : BAR_X + (Math.max(0, Math.min(100, mark)) / 100) * BAR_W
  const cutAt = text.indexOf(' · ')
  const [value, rest] = cutAt < 0 ? [text, ''] : [text.slice(0, cutAt), text.slice(cutAt)]
  return (
    `<text x="0" y="${y + 4}" fill="${WHITE}">${label}</text>` +
    `<rect x="${BAR_X}" y="${y - 3}" width="${BAR_W}" height="6" rx="3" fill="${c.track}"/>` +
    // Old values are paler, so they do not look freshly measured.
    (pct === null ? '' : `<rect x="${BAR_X}" y="${y - 3}" width="${w}" height="6" rx="3" fill="${color}"${stale ? ' fill-opacity=".45"' : ''}/><svg x="${BAR_X}" y="${y - 3}" width="${w}" height="6"><rect class="shine" width="12" height="6" rx="3" fill="#fff" fill-opacity=".6"/></svg>`) +
    (mark === null ? '' : `<rect x="${m - 1}" y="${y - 6}" width="2" height="12" rx="1" fill="#fff" class="mark"/>`) +
    `<text x="${BAR_X + BAR_W + 9}" y="${y + 4}" fill="#fff" font-weight="650">${esc(value)}<tspan fill="${c.soft}" font-weight="400" font-size="11.5">${esc(rest)}</tspan></text>`
  )
}

const pctText = (p: number | null, stale = false) => (p === null ? '–' : `${stale ? '~' : ''}${t.pct(Math.round(p))}`)

function cacheText(c: CacheState, tokens: number | null): string {
  const size = fmtTokens(tokens)
  if (c.kind === 'unknown') return tokens === null ? '–' : `– · ${size}`
  if (c.kind === 'cold') return `${t.cold} · ${size}`
  return `${fmtCountdown(c.left)} · ${size}`
}

const codexText = ({ pct, reset }: NonNullable<View['codex']>) => `${pctText(pct)}${reset ? ' · ' + reset : ''}`

const ROW = 22
/** Height of the stats: the rows for the 5h window (not every account reports one) and for Codex are only there when needed. */
export const statsH = (v: View) => 50 + ROW * (3 + (v.hasFive ? 1 : 0) + (v.codex ? 1 : 0))

/** Weekly limit used up: the reset it stays empty until, otherwise null. */
const emptyUntil = (v: View) => (v.week !== null && v.week >= 100 ? v.weekReset : null)

/** The stats on the right: model, 5h, week (the line and "pace" = even use), context, cache, Codex, weekly forecast. Costs are in the footer. */
export function statsSvg(v: View): string {
  const h = statsH(v)
  const until = emptyUntil(v)
  const alarm = until || v.emptyAt
  const [text, value] = until ? [t.weekEmptyUntil, until] : v.emptyAt ? [t.weekEmpty, t.about(v.emptyAt)] : !v.weekReset ? ['', ''] : v.atReset === null ? [t.weekResets, v.weekReset] : [t.forecastFor(v.weekReset), t.about(pctText(v.atReset))]
  const even = v.week === null || v.ahead === null ? null : v.week - v.ahead
  const tier = tierColor(tierOf(v.model))
  const name = prettyModel(v.model)
  const lineX = 32 + name.length * 8.5
  let y = 38 - ROW
  const next = () => (y += ROW)
  return (
    `${SVG} viewBox="0 0 ${STATS_W} ${h}" width="${STATS_W}" height="${h}" font-family="'Open Sans','Noto Sans','Liberation Sans',Arial,sans-serif" font-size="12">` +
    `<defs><linearGradient id="g"><stop stop-color="${tier}" stop-opacity=".8"/><stop offset="1" stop-color="${tier}" stop-opacity=".25"/></linearGradient><linearGradient id="b"><stop stop-color="${c.main}"/><stop offset="1" stop-color="${c.barEnd}"/></linearGradient></defs>` +
    `<style>.sun{animation:sun ${ticks(6)} infinite}@keyframes sun{to{transform:rotate(360deg)}}.shine{transform:translateX(-14px);animation:shine 4.2s steps(42) infinite}@keyframes shine{0%,33.3333%{transform:translateX(-14px)}100%{transform:translateX(${BAR_W + 4}px)}}` +
    `.mark{animation:mark ${ticks(2.2)} infinite alternate}@keyframes mark{from{opacity:.55}}.up{animation:up ${ticks(1.8)} infinite alternate}@keyframes up{to{transform:translate(1.5px,-2px)}}${STILL}</style>` +
    `<g transform="translate(9 10)"><path class="sun" stroke="${tier}" stroke-width="2.15" stroke-linecap="round" d="M0-8.6V8.6M-8.6 0H8.6M-7.45-4.3 7.45 4.3M-4.3-7.45 4.3 7.45M-7.45 4.3 7.45-4.3M-4.3 7.45 4.3-7.45"/></g>` +
    `<text x="26" y="15" font-size="14" font-weight="700" fill="${tier}">${esc(name)}</text>` +
    (lineX < STATS_W ? `<rect x="${lineX}" y="10" width="${STATS_W - lineX}" height="1" fill="url(#g)"/>` : '') +
    (!v.hasFive ? '' : bar(next(), '5h', v.five, v.five === null ? '' : barColor(v.five), `${pctText(v.five, v.stale)}${v.fiveLeft ? ' · ' + v.fiveLeft : ''}`, v.stale)) +
    bar(next(), t.week, v.week, v.week === null ? '' : barColor(v.week), `${pctText(v.week, v.stale)}${even === null ? '' : ` · ${t.target} ${pctText(even)}`}`, v.stale, even) +
    bar(next(), t.context, v.ctx, v.ctx === null ? '' : barColor(v.ctx), pctText(v.ctx)) +
    bar(next(), 'Cache', v.cache.kind === 'unknown' ? null : v.cache.kind === 'cold' ? 100 : v.cache.pct, CACHE_COLOR[v.cache.kind], cacheText(v.cache, v.ctxTokens)) +
    (!v.codex ? '' : bar(next(), 'Codex', v.codex.pct, v.codex.pct === null ? '' : barColor(v.codex.pct), codexText(v.codex))) +
    (text &&
      `<g transform="translate(0 ${h - 17}) scale(.667)"><path class="up" fill="none" stroke="${alarm ? '#f2a07a' : c.soft}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m2 17 7-7 5 5 8-9m-6 0h6v6"/></g>` +
        `<text x="22" y="${h - 5}" fill="${alarm ? '#f2a07a' : c.soft}">${esc(text)}<tspan dx="5" fill="#fff" font-weight="650">${esc(value)}</tspan></text>`) +
    `</svg>`
  )
}

/** One line of text for the terminal, VS Code and phone; on desktop the alt text of the stats. */
export function bandText(v: View): string {
  const five = !v.hasFive ? '' : ` · 5h ${pctText(v.five, v.stale)}`
  const until = emptyUntil(v)
  const week = until ? ` (${t.emptyUntil(until)})` : v.emptyAt ? ` (${t.emptyAbout(v.emptyAt)})` : v.atReset === null ? '' : ` (${t.forecast(pctText(v.atReset))})`
  return `✿ ${prettyModel(v.model)} · ${costText(v.usd)}${five} · ${t.week} ${pctText(v.week, v.stale)}${week} · ${t.context} ${pctText(v.ctx)} · Cache ${cacheText(v.cache, v.ctxTokens)}${v.codex ? ` · Codex ${codexText(v.codex)}` : ''}${v.warn ? ' │ ' + v.warn.text : ''}`
}

// --- Footer: cost and duration, live ---
export type TurnInfo = { live: boolean; usd: number; ms: number }

/** Running turn: cost since it started and time until now; finished turn: the recorded values. */
export function turnInfo(turn: Turn | null, usd: number | null, now: number): TurnInfo | null {
  if (!turn) return null
  if (turn.ms !== null) return { live: false, usd: turn.usd ?? 0, ms: turn.ms }
  return { live: true, usd: turnUsd(turn, usd), ms: Math.max(0, now - turn.startedAt) }
}

/** If the total is below the starting value, the engine has restarted its count: then the whole total counts. */
export function turnUsd(turn: Turn, usd: number | null): number {
  const total = usd ?? 0
  return total >= turn.baseUsd ? total - turn.baseUsd : total
}

export const costText = (usd: number | null) => (usd === null ? t.costUnknown : `≈ $${usd.toFixed(2)}`)
/** Label, amount and duration of the turn, kept apart because only the amount is bold. */
export const turnText = (turn: TurnInfo) => ({ label: turn.live ? t.thisTurn : t.lastTurn, usd: `$${turn.usd.toFixed(2)}`, time: fmtCountdown(turn.ms) })

/** The warnings Ponytail's own row would show; null = nothing to report. */
export function ponyWarn(p: Pony): string | null {
  const n = p.openCallers?.length ?? 0
  const tests = p.tests?.state
  return [n > 0 && t.openCallers(n), tests === 'fail' && t.testsFail, tests === 'stale' && t.testsStale].filter(Boolean).join(' · ') || null
}

/**
 * Limits belong to the whole account: until a new chat has its first answer, the band shows the last saved ones.
 * A window whose reset has passed is dropped ("–"): nobody knows how much has been used since.
 */
export function savedLimits(saved: unknown, now: number): Limit[] {
  if (!Array.isArray(saved)) return []
  return saved
    .filter((r): r is Limit => typeof r?.kind === 'string' && typeof r?.percentUsed === 'number')
    .filter((r) => !r.resetsAt || Date.parse(r.resetsAt) > now)
}

/** Per window, the newer of the own and the saved reading: the later reset, or within the same window the higher use, because that only grows. */
export function newestLimits(own: readonly Limit[], saved: readonly Limit[]): Limit[] {
  const isNewer = (a: Limit, b: Limit) => {
    const gap = Date.parse(a.resetsAt ?? '') - Date.parse(b.resetsAt ?? '')
    // Less than a minute apart is the same window, just rounded differently.
    return Math.abs(gap) > 60_000 ? gap > 0 : a.percentUsed > b.percentUsed
  }
  const all = [...own, ...saved]
  return all.filter((r) => !all.some((o) => o.kind === r.kind && isNewer(o, r)))
}

// --- Codex: its own limits, for people who use its plugin ---
/** What `codex app-server` has to be asked on its input, one message per line. */
export const CODEX_ASK = [{ id: 1, method: 'initialize', params: { clientInfo: { name: 'neon-band', title: null, version: '1' } } }, { method: 'initialized' }, { id: 2, method: 'account/rateLimits/read' }].map((m) => JSON.stringify(m) + '\n').join('')

/** Its output so far → the limit windows; null while the answer is not there yet, empty if Codex has none to report (not signed in, API key). */
export function codexLimits(out: string): Limit[] | null {
  // Whatever follows the last line break is not complete yet.
  for (const line of out.split('\n').slice(0, -1)) {
    if (!line.startsWith('{')) continue
    const { id, result } = JSON.parse(line)
    if (id !== 2) continue
    return [result?.rateLimits?.primary, result?.rateLimits?.secondary]
      .filter((w) => typeof w?.usedPercent === 'number')
      .map((w) => ({ kind: 'codex', percentUsed: w.usedPercent, ...(typeof w.resetsAt === 'number' && { resetsAt: new Date(w.resetsAt * 1000).toISOString() }) }))
  }
  return null
}

/** The window that is used up the most stops the work first, so that one gets the bar. */
export function codexBar(windows: Limit[], now: number): View['codex'] {
  if (!windows.length) return null
  const top = savedLimits(windows, now).sort((a, b) => b.percentUsed - a.percentUsed)[0]
  const left = Date.parse(top?.resetsAt ?? '') - now
  return { pct: top?.percentUsed ?? null, reset: isNaN(left) ? null : left < 24 * 60 * MIN ? fmtCountdown(left) : fmtWhen(top!.resetsAt!) }
}

// --- Status: topic, plan step and what Claude is doing ---
/** Plan after an update_plan, TodoWrite or wrap_up call. The model wrote the input, so it is checked. */
export function planFrom(old: Step[], tool: string, input: Record<string, unknown>): Step[] {
  if (tool.endsWith('__wrap_up')) return old.map((s) => ({ ...s, status: 'completed' }))
  const list = input.items ?? input.todos
  if (Array.isArray(list))
    return list
      .filter((s) => typeof s?.content === 'string')
      .map((s) => ({ content: s.content, status: s.status === 'completed' || s.status === 'in_progress' ? s.status : 'pending' }))
  const p = old.map((s) => ({ ...s }))
  if (input.advance === true) {
    const cur = p.find((s) => s.status === 'in_progress')
    if (cur) cur.status = 'completed'
    const nxt = p.find((s) => s.status === 'pending')
    if (nxt) nxt.status = 'in_progress'
  }
  if (Array.isArray(input.done)) for (const k of input.done) if (typeof k === 'number' && p[k - 1]) p[k - 1]!.status = 'completed'
  if (typeof input.start === 'number' && p[input.start - 1]) p[input.start - 1]!.status = 'in_progress'
  return p
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const base = (p: unknown) => (typeof p === 'string' && p ? (p.split(/[\\/]/).pop() ?? p) : t.aFile)

/** What a tool call is doing, in short; null for calls that do nothing visible (plan, wrap-up, ToolSearch). */
export function actionOf(tool: string, e: Record<string, unknown>): string | null {
  const str = (k: string) => (typeof e[k] === 'string' ? (e[k] as string) : '')
  let a: string
  if (tool === 'Read') a = t.reads(base(e.file_path))
  else if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') a = t.writes(base(e.file_path ?? e.notebook_path))
  else if (tool === 'Bash') a = str('description') || t.command(str('command'))
  else if (tool === 'Grep' || tool === 'Glob') a = t.searches(str('pattern'))
  else if (tool === 'WebSearch') a = t.searchesWeb(str('query'))
  else if (tool === 'WebFetch') a = t.readsPage
  else if (tool === 'Agent' || tool === 'Task') a = t.helper(str('description'))
  else if (tool === 'Skill') a = t.loadsSkill(str('skill'))
  else if (tool === 'AskUserQuestion') a = t.waits
  else if (tool === 'ToolSearch' || tool === 'TodoWrite' || tool.startsWith('mcp__ccd_turn__')) return null
  else if (tool.startsWith('mcp__')) {
    const [, server = tool, ...name] = tool.split('__')
    // Connectors from claude.ai have a UUID instead of a name in the app; then only the tool says something.
    a = t.uses(/^[\da-f]{8}-[\da-f-]{27}$/.test(server) && name.length ? name.join('__') : server)
  }
  else a = t.uses(tool)
  return cut(a.split('\n')[0]!, 90)
}

/** Stand-in topic until Haiku answers: the first line of text in the message, without Markdown marks and without the brackets around pasted text. */
export function firstLine(text: string): string | null {
  const l = text.replace(/<\/?pasted_content\b[^>]*>/g, '').split('\n').map((x) => x.replace(/^[#>*\-\s]+/, '').trim()).find(Boolean)
  return l ? cut(l, 60) : null
}

export type Status = { topic: string | null; step: string | null; done: number; total: number; now: string | null }

/** Topic, plan step and what is happening right now; all empty while nothing is known. */
export function statusOf(topic: string | null, plan: Step[], doing: string | null, working: boolean): Status {
  const total = plan.length
  const cur = plan.findIndex((s) => s.status === 'in_progress')
  const done = plan.filter((s) => s.status === 'completed').length
  const step = !total ? null : cur >= 0 ? t.step(cur + 1, total, cut(plan[cur]!.content, 140)) : done === total ? t.planDone(total) : t.stepsDone(done, total)
  return { topic, step, done, total, now: working ? (doing ?? t.thinks) : null }
}

/** The same as one line for the terminal, VS Code and phone. */
export const statusLine = (s: Status) => [s.topic, s.step, s.now].filter(Boolean).join(' · ')

/** One blossom per plan step: filled = done, open = pending. The text next to it gives the same numbers. */
export const petals = (s: Status) => (s.total > 12 ? '' : '✿'.repeat(s.done) + '❀'.repeat(s.total - s.done))
