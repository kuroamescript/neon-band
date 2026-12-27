import { expect, test } from 'claude-code/testing'

import { avatarSvg, bandText, cacheState, cardSvg, chatTip, chipOf, codexBar, codexLimits, fmtCountdown, fmtTokens, GIRL_START, moveGirl, newestLimits, paceOf, parseTopic, prettyModel, savedLimits, statsH, statsSvg, tierOf } from '../hooks/logic'
import { costText, petals, statusOf, turnInfo, turnText } from '../hooks/logic'
import type { View } from '../hooks/logic'
import { SCENE_SVG, STILL } from '../hooks/scene'
import { languageOf, speak } from '../hooks/texts'

const MIN = 60_000
speak('en')

test('Read the topic from Haiku, Fable is tier 4', () => {
  expect(parseTopic('„neon-band Statusanzeige“\nmehr')).toBe('neon-band Statusanzeige')
  expect(parseTopic(' - ')).toBe(null)
  expect(tierOf('claude-fable-5-2')).toBe(4)
  expect(parseTopic('The topic is: “Password reset”')).toBe('Password reset')
  expect(parseTopic('The message does not name a topic.')).toBe(null)
  expect(parseTopic('No specific topic')).toBe(null)
  expect(parseTopic('Notification sounds')).toBe('Notification sounds')
})

test('Cache: warm, cooling, cold → tip for a new chat only in a big chat', () => {
  const now = 1_000_000_000
  expect(cacheState(0, now).kind).toBe('unknown')
  expect(fmtCountdown(cacheState(now - 20_000, now).left)).toBe('59 min')
  expect(fmtCountdown(30_000)).toBe('<1 min')
  expect(cacheState(now - 10 * MIN, now).kind).toBe('warm')
  expect(cacheState(now - 57 * MIN, now).kind).toBe('cooling')
  const cold = cacheState(now - 61 * MIN, now)
  expect(cold.kind).toBe('cold')
  expect(chatTip(cold.kind, cold.left, 135_000, 40)?.text).toContain('new chat')
  expect(chatTip(cold.kind, cold.left, 5_000, 3)).toBe(null)
  expect(chatTip('warm', 30 * MIN, 150_000, 85)?.text).toContain('/compact')
  expect(chatTip('cooling', 20_000, 150_000, 40)?.text).toContain('Cache expires in <1 min')
  expect([20_000, 60_000, 65 * MIN - 1, 130 * MIN].map(fmtCountdown)).toEqual(['<1 min', '1 min', '1 h 04', '2 h 10'])
})

test('Weekly pace and forecast', () => {
  const now = Date.parse('2026-11-26T12:00:00Z')
  const reset = now + 3.5 * 24 * 60 * MIN // half the week is over
  const p = paceOf(70, reset, now)!
  expect(Math.round(p.ahead)).toBe(20)
  expect(p.emptyAt !== null && p.emptyAt < reset).toBe(true)
  expect(paceOf(30, reset, now)!.emptyAt).toBe(null)
  // Half the week is over, 30% used → ~60% at the reset
  expect(Math.round(paceOf(30, reset, now)!.atReset)).toBe(60)
  expect(paceOf(0, reset, now)!.atReset).toBe(0)
  // Already used up: no time that would be in the present or past.
  expect(paceOf(100, reset, now)!.emptyAt).toBe(null)
  expect(paceOf(104, reset, now)!.emptyAt).toBe(null)
})

test('SVG: avatar, cache row, escaping, size', () => {
  expect(prettyModel('claude-sonnet-5-5[1m]')).toBe('Sonnet 5.5')
  // The date at the end is not a version number.
  expect(prettyModel('claude-sonnet-4-20250514')).toBe('Sonnet 4')
  expect(prettyModel('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  const v: View = { model: 'claude-<b>-5-5', hasFive: true, five: 42, week: 90, ctx: 18, ctxTokens: 135_000, fiveLeft: '2 h 10', weekReset: 'Sat 10:00', ahead: 11, emptyAt: 'Fri 12:30', atReset: 130, cache: { kind: 'warm', left: 59 * MIN, pct: 98 }, codex: null, usd: 1.5, turn: null, warn: null, status: statusOf('Band', [], null, true), working: true, stale: false }
  const av = avatarSvg(v, GIRL_START)
  expect(av).toContain('data:image/webp;base64,')
  expect(av.length < 131072).toBe(true)
  const stats = statsSvg(v)
  expect(stats).toContain('59 min<tspan')
  expect(stats).toContain('&lt;b&gt;')
  expect(statsSvg({ ...v, cache: { kind: 'cold', left: -1, pct: 0 } })).toContain('>cold<tspan')
  expect(stats).toContain('>~Fri 12:30<')
  expect(statsSvg({ ...v, emptyAt: null, week: 30, atReset: 60 })).toContain('Forecast for Sat 10:00<')
  expect(bandText({ ...v, emptyAt: null, week: 30, atReset: 60 })).toContain('Week 30% (forecast ~60%)')
  // Weekly limit used up: until when, instead of "runs out ~now".
  const empty = { ...v, emptyAt: null, week: 100, atReset: 175 }
  expect(statsSvg(empty)).toContain('Week used up until<tspan')
  expect(statsSvg(empty)).toContain('>Sat 10:00<')
  expect(bandText(empty)).toContain('Week 100% (used up until Sat 10:00)')
  expect(chipOf(true, true).label).toBe('Warning')
  // Without a 5h window the row goes away instead of showing "–" forever.
  expect(statsSvg({ ...v, hasFive: false, five: null })).not.toContain('>5h<')
  // Expired means unknown, not gone: the row stays, or the band would jump.
  expect(statsSvg({ ...v, five: null, fiveLeft: null })).toContain('>5h<')
  expect(statsH({ ...v, five: null })).toBe(statsH(v))
  expect(stats).toContain(' · pace 79%')
  // Codex only gets a row, and room for it, when its plugin is there.
  expect(stats).not.toContain('>Codex<')
  const both = { ...v, codex: { pct: 3, reset: 'Sat 10:00' } }
  expect(statsSvg(both)).toContain('>Codex<')
  expect(statsH(both) - statsH(v)).toBe(22)
  expect(bandText(both)).toContain('Codex 3% · Sat 10:00')
  expect(stats).not.toContain('NaN')
  // No model tip in the band anymore.
  expect(bandText(v)).not.toContain('/model')
  expect(bandText({ ...v, warn: { kind: 'warn', text: 'Cache cold' } })).toContain('│ Cache cold')
})

test('New chat: show saved limits at once, leave out expired ones', () => {
  const now = Date.parse('2026-11-26T12:00:00Z')
  const got = savedLimits([
    { kind: 'five_hour', percentUsed: 40, resetsAt: '2026-11-26T11:00:00Z' },
    { kind: 'seven_day', percentUsed: 55, resetsAt: '2026-11-30T00:00:00Z' },
    { kind: 7 },
  ], now)
  // An expired 5h window is dropped ("–") instead of wrongly showing 0%.
  expect(got).toEqual([{ kind: 'seven_day', percentUsed: 55, resetsAt: '2026-11-30T00:00:00Z' }])
  expect(savedLimits(null, now)).toEqual([])
})

test('Two readings: the later window wins, within the same window the higher use', () => {
  const five = (percentUsed: number, resetsAt?: string) => ({ kind: 'five_hour', percentUsed, ...(resetsAt && { resetsAt }) })
  const week = { kind: 'seven_day', percentUsed: 55, resetsAt: '2026-11-30T00:00:00Z' }
  expect(newestLimits([five(90, '2026-11-26T14:00:00Z')], [five(5, '2026-11-26T19:00:00Z'), week])).toEqual([five(5, '2026-11-26T19:00:00Z'), week])
  // One second of difference is not a new window.
  expect(newestLimits([five(60, '2026-11-26T14:00:00Z')], [five(40, '2026-11-26T14:00:01Z')])).toEqual([five(60, '2026-11-26T14:00:00Z')])
  expect(newestLimits([five(40)], [five(60)])).toEqual([five(60)])
})

test('Cost: a running turn counts live from its start, a finished turn stands still', () => {
  const t = { startedAt: 0, baseUsd: 1, ms: null, usd: null }
  expect(turnText(turnInfo(t, 3.5, 12 * MIN)!)).toEqual({ label: 'This turn', usd: '$2.50', time: '12 min' })
  expect(turnText(turnInfo({ ...t, ms: 14 * MIN, usd: 2.75 }, 9, 99 * MIN)!)).toEqual({ label: 'Last turn', usd: '$2.75', time: '14 min' })
  // The engine restarted its count: never negative.
  expect(turnInfo(t, 0.25, 1)!.usd).toBe(0.25)
  expect(turnInfo(null, 1, 1)).toBe(null)
  expect(costText(null)).toBe('cost unknown')
})

test('Cache with a duration of 5 minutes: warm until the last minute', () => {
  expect(cacheState(1, 1 + 3 * MIN, 5).kind).toBe('warm')
  expect(cacheState(1, 1 + 4.5 * MIN, 5).kind).toBe('cooling')
  expect(Math.round(cacheState(1, 1 + 2.5 * MIN, 5).pct)).toBe(50)
  expect(petals(statusOf(null, [], null, false))).toBe('')
})

test('Avatar: moves smoothly, faster while working, stands still with reduced motion and stays below the SVG limit', () => {
  const v = { five: null, week: 90, working: true } as View
  const busy = { ...GIRL_START, working: true }
  const av = avatarSvg(v, busy)
  expect(av.length < 131072).toBe(true)
  // Real motion instead of single frames: every layer has its own run, nothing switches abruptly.
  for (const part of ['head', 'braidL', 'braidR', 'lockL', 'lockR', 'tuftL', 'tuftR', 'collar', 'mouth', 'eyeL', 'eyeR']) expect(av).toContain(`class="${part}"`)
  expect(av).toContain('animation:head calc(34s/30)')
  expect(av).not.toContain('steps(')
  // Every staircase in use is also defined, or the motion would not run at all.
  for (const [, name] of av.matchAll(/var\((--s\d+)\)/g)) expect(av).toContain(`${name}:linear(`)
  expect(avatarSvg({ ...v, working: false }, GIRL_START)).toContain('animation:head calc(42s/15)')
  expect(av).toContain(STILL)
  expect(avatarSvg({ ...v, week: 10 }, busy)).not.toContain('class="drop"')
})

test('Rim light: stops where it is and continues from there', () => {
  const at = (working: boolean, busy: number) => cardSvg({ ...GIRL_START, working, busy })
  expect(at(false, 0)).toContain('calc(0s/15) infinite paused')
  // Ran for 40 s, one lap takes 30 s: 10 s into the second.
  expect(at(false, 40)).toContain('calc(-150s/15) infinite paused')
  expect(at(true, 40)).toContain('calc(-150s/15) infinite}')
})

test('Girl: remembers the running time per pace; the same pace changes nothing', () => {
  const calm = { ...GIRL_START, since: 1_000 }
  expect(moveGirl(calm, false, 9_000)).toBe(calm)
  const busy = moveGirl(calm, true, 4_000)
  expect(busy).toEqual({ working: true, since: 4_000, busy: 0, calm: 3 })
  expect(moveGirl(busy, false, 6_000)).toEqual({ working: false, since: 6_000, busy: 2, calm: 3 })
  // Clock set back: never backwards.
  expect(moveGirl(calm, true, 0).calm).toBe(0)
})

test('Language: detect the system language, short big numbers', () => {
  expect(['de_DE.UTF-8', 'de', 'de-CH', 'en_US.UTF-8', 'C', '', undefined].map(languageOf)).toEqual(['de', 'de', 'de', 'en', 'en', 'en', 'en'])
  expect([999, 135_000, 999_400, 999_600, 1_000_000, 1_250_000].map(fmtTokens)).toEqual(['999', '135k', '999k', '1M', '1M', '1.3M'])
})

test('Night scene: below the SVG limit, stands still with reduced motion, the city is wide enough for wide bands', () => {
  expect(SCENE_SVG.length < 131072).toBe(true)
  expect(SCENE_SVG).toContain(STILL)
  expect(SCENE_SVG.split('href="#more"').length - 1).toBe(4)
})

test('Codex: finds the limits in its output, shows the fullest window', () => {
  const now = Date.parse('2026-11-26T12:00:00Z')
  const at = (h: number) => now / 1000 + h * 3600
  const reply = (rateLimits: unknown) => `${JSON.stringify({ id: 1, result: {} })}\n${JSON.stringify({ method: 'skills/changed' })}\n${JSON.stringify({ id: 2, result: { rateLimits } })}\n`
  const full = reply({ primary: { usedPercent: 40, resetsAt: at(2) }, secondary: { usedPercent: 12, resetsAt: at(90) } })
  // The answer arrives in pieces: nothing is read before its line is complete.
  expect(codexLimits(full.slice(0, -1))).toBeNull()
  const both = codexLimits(full)!
  expect(both.map((l) => l.percentUsed)).toEqual([40, 12])
  expect(codexBar(both, now)).toEqual({ pct: 40, reset: '2 h 00' })
  // The short window has expired: the long one counts.
  expect(codexBar(both, now + 3 * 3_600_000)?.pct).toBe(12)
  // All expired: unknown, the row stays.
  expect(codexBar(both, now + 100 * 3_600_000)).toEqual({ pct: null, reset: null })
  // Not signed in, or nothing to report: no bar.
  expect(codexLimits('{"id":2,"error":{"code":-32600,"message":"no account"}}\n')).toEqual([])
  expect(codexLimits(reply({ primary: null, secondary: null }))).toEqual([])
  expect(codexBar([], now)).toBeNull()
})
