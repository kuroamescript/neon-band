import { expect, test } from 'claude-code/testing'

import { LOOK, problems, SCENE } from '../hooks/look'

test('Sakura look: desktop paints it, the background is pure vector and small enough', () => {
  expect(problems.filter((l) => l.startsWith("Desktop won't paint"))).toEqual([])
  expect(SCENE.length < 131072).toBe(true)
  expect(/data:|<image|href/.test(SCENE)).toBe(false)
  expect(SCENE).toContain('prefers-reduced-motion:reduce')
  // No blur: with a moving background it costs half a CPU core.
  expect(LOOK.backdrop).toEqual({ scene: 'sakura', glass: { blur: 0, opacity: 0.45 } })
})
