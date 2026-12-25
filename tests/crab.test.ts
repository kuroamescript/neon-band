import { expect, test } from 'claude-code/testing'

import { calmCrab, countAgent, CRAB_START, crabSvg, moodOfTool, moveCrab, pokeCrab, shownMood } from '../hooks/crab'
import type { Crab, Mood } from '../types'

test('Crab: only walks while thinking and carries on where it stopped', () => {
  const walking = moveCrab({ ...CRAB_START, at: 0 }, 'think', 1_000)
  // The same mood changes nothing, or the animation would start over with every step.
  expect(moveCrab(walking, 'think', 9_000)).toBe(walking)
  const typing = moveCrab(walking, 'write', 6_000)
  expect(typing.at).toBe(0.25)
  expect(moveCrab(typing, 'run', 99_000).at).toBe(0.25)
  expect(crabSvg(typing, 'write')).toContain('33vw*0)')
  expect(crabSvg(moveCrab(typing, 'think', 99_000), 'think')).toContain('calc(-150s/30) infinite')
})

test('Crab: mood per tool, sleep and warning only at rest', () => {
  expect(['Edit', 'Read', 'Bash', 'AskUserQuestion', 'ToolSearch', 'mcp__blender__look'].map(moodOfTool)).toEqual(['write', 'read', 'run', 'ask', null, 'run'])
  const c = { ...CRAB_START, mood: 'write' as Mood }
  expect(shownMood(c, true, true, true)).toBe('write')
  expect(shownMood(c, false, true, true)).toBe('sleep')
  expect(shownMood(c, false, false, true)).toBe('warn')
  expect(shownMood(c, false, false, false)).toBe('idle')
  expect(shownMood({ ...c, mood: 'cheer' }, false, false, false)).toBe('cheer')
})

test('Crab: every mood is a valid, small SVG and stands still with reduced motion', () => {
  for (const m of ['idle', 'think', 'read', 'write', 'run', 'ask', 'oops', 'cheer', 'sleep', 'warn', 'love', 'flip', 'dizzy', 'wake'] as const) {
    const s = crabSvg(CRAB_START, m)
    expect(/NaN|undefined/.test(s)).toBe(false)
    expect(s.length < 9000).toBe(true)
    expect(s).toContain('prefers-reduced-motion:reduce')
  }
})

test('Crab: clicks alternate, quick ones make it dizzy, then it walks on from the same spot', () => {
  let c = moveCrab({ ...CRAB_START, at: 0 }, 'think', 0)
  const seen = []
  for (let i = 0; i < 5; i++) {
    c = pokeCrab(c, false, 5_000 + i * 200)
    seen.push(shownMood(c, true, false, false))
  }
  expect(seen).toEqual(['love', 'flip', 'love', 'flip', 'dizzy'])
  // The same mood twice in a row still needs a new image, or the old animation would keep running.
  expect(crabSvg(pokeCrab(c, false, 6_000), 'dizzy')).not.toBe(crabSvg(c, 'dizzy'))
  // It stopped at the first click; a tool in the meantime only changes what comes after.
  expect(c.at).toBe(0.25)
  expect(moveCrab(c, 'write', 16_000)).toEqual({ ...c, mood: 'write', since: 16_000 })
  expect(calmCrab(c, 7_000)).toBe(c)
  expect(calmCrab(c, 18_000)).toEqual({ mood: 'think', since: 18_000, at: 0.25 })
  expect(pokeCrab(CRAB_START, true, 0).poke?.mood).toBe('wake')
})

test('Crab: every running agent adds a baby, five at most, and joining does not move the crab', () => {
  let c = moveCrab({ ...CRAB_START, at: 0 }, 'think', 0)
  const babies = (now: Crab, mood: Mood = 'think') => (crabSvg(now, mood).match(/class="t t\d"/g) ?? []).length
  expect(babies(c)).toBe(0)
  for (let i = 1; i <= 7; i++) c = countAgent(c, `a${i}`, true, i * 1_000)
  expect(c.agents).toHaveLength(7)
  expect(babies(c)).toBe(5)
  // The sixth and seventh only change the number: the drawing stays the same, so nothing restarts.
  expect(c.since).toBe(5_000)
  expect(c.at).toBe(0.25)
  // Heard twice, or the end of an agent nobody saw start: no change.
  expect(countAgent(c, 'a7', true, 9_000)).toBe(c)
  expect(countAgent(c, 'x', false, 9_000)).toBe(c)
  // Any agent may end first, the baby in the last place leaves.
  for (const [i, id] of ['a1', 'a2', 'a3'].entries()) c = countAgent(c, id, false, 10_000 + i)
  expect(c.agents).toEqual(['a4', 'a5', 'a6', 'a7'])
  expect(crabSvg(c, 'think')).toContain('class="bye"')
  expect(babies(moveCrab(c, 'write', 12_000), 'write')).toBe(4)
})

test('Crab: a baby pops up once, and a click or a new mood keeps the babies', () => {
  const born = countAgent(CRAB_START, 'a1', true, 1_000)
  expect(crabSvg(born, 'idle')).toContain('class="pop" style="animation-delay:0ms"')
  // Next mood in the middle of it: the motion goes on instead of starting over; later it is over.
  expect(crabSvg(moveCrab(born, 'run', 1_200), 'run')).toContain('animation-delay:-200ms')
  expect(crabSvg(moveCrab(born, 'run', 3_000), 'run').includes('class="pop"')).toBe(false)
  const poked = pokeCrab(born, false, 5_000)
  expect(calmCrab(poked, 9_000)).toEqual({ ...born, since: 9_000 })
})

test('Crab: the babies trail behind it and only move while it walks', () => {
  const c = countAgent(moveCrab(CRAB_START, 'think', 0), 'a1', true, 0)
  expect(crabSvg(c, 'think')).toContain('animation:t0 20s steps(30) calc(-150s/30) infinite}')
  expect(crabSvg(c, 'write')).toContain('animation:t0 20s steps(30) calc(-150s/30) infinite paused}')
})
