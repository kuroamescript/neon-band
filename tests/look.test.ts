import { expect, test } from 'claude-code/testing'

import { LOOK, problems, SCENE } from '../hooks/look'

test('Neon Night theme: desktop paints it, the background is pure vector and small enough', () => {
  expect(problems).toEqual([])
  expect(SCENE.length < 131072).toBe(true)
  expect(/data:|<image|href="(?!#)|NaN|undefined/.test(SCENE)).toBe(false)
  expect(SCENE).toContain('prefers-reduced-motion:reduce')
  // No blur: with a moving background it costs half a CPU core.
  expect(LOOK.backdrop).toEqual({ scene: 'neon-night', glass: { blur: 0, opacity: 0 } })
  // Without the glass of the app, the scene has to keep text readable by itself.
  expect(SCENE).toContain('<rect class="veil" width="1600" height="1000"/></svg>')
})

test('Scene stays cheap to draw: outlines only inside of tiles, apart from the two shooting stars', () => {
  const [defs, drawn] = SCENE.split('</defs>')
  expect((defs!.match(/<pattern /g) ?? []).length).toBe(4)
  expect((drawn!.match(/<path /g) ?? []).length).toBe(2)
})
