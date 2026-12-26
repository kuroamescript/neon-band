import { expect, test } from 'claude-code/testing'

import { LOOK, problems, SCENE, STILL_NIGHT } from '../hooks/look'

test('Neon Night theme: desktop paints it, the background is pure vector and small enough', () => {
  expect(problems).toEqual([])
  expect(SCENE.length < 131072).toBe(true)
  expect(/data:|<image|href="(?!#)|NaN|undefined/.test(SCENE)).toBe(false)
  expect(SCENE).toContain('prefers-reduced-motion:reduce')
  // No blur: with a moving background it costs half a CPU core.
  expect(LOOK.backdrop).toEqual({ scene: 'neon-night', glass: { blur: 0, opacity: 0.54 } })
})

test('Scene stays cheap to draw: outlines only inside of tiles, apart from the two shooting stars', () => {
  const [defs, drawn] = SCENE.split('</defs>')
  expect((defs!.match(/<pattern /g) ?? []).length).toBe(4)
  expect((drawn!.match(/<path /g) ?? []).length).toBe(2)
})

test('Still city fits the native path limits and has the shape of the scene', () => {
  const vector = STILL_NIGHT?.vector
  expect(vector?.viewBox).toEqual([250, 156.25])
  expect(SCENE).toContain('viewBox="0 0 1600 1000"')
  expect(!!vector && vector.paths.length > 0 && vector.paths.length <= 64).toBe(true)
  for (const path of vector?.paths ?? []) {
    const d = typeof path === 'string' ? path : path.d
    expect(d.length > 0 && d.length <= 16_384 && !/NaN|undefined|Infinity/.test(d)).toBe(true)
  }
})
