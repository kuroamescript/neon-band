import { expect, test } from 'claude-code/testing'

import { avatarSvg } from '../hooks/logic'
import type { View } from '../hooks/logic'
import { cleanPath, ownScene, PHOTO_MAX, photoType } from '../hooks/own'
import { photoScene } from '../hooks/scene'

test('Custom pictures: paths as pasted, type by extension', () => {
  expect(cleanPath(' ~/Pictures/me.png ', '/home/u')).toBe('/home/u/Pictures/me.png')
  expect(cleanPath('"C:\\Users\\u\\My Picture.JPG"', undefined)).toBe('C:\\Users\\u\\My Picture.JPG')
  expect(cleanPath('~x/a.png', '/home/u')).toBe('~x/a.png')
  expect(photoType('/a/My Picture.JPG')).toBe('image/jpeg')
  expect(photoType('/a.png/file')).toBe(undefined)
  expect(photoType('/a/film.mp4')).toBe(undefined)
})

test('The largest allowed picture still fits into portrait and band', () => {
  const src = `data:image/svg+xml;base64,${'A'.repeat(Math.ceil(PHOTO_MAX / 3) * 4)}`
  // Low limit and working: the longest case, with a drop of sweat.
  const view = { five: 99, week: 99, working: true } as View
  const own = avatarSvg(view, { working: true, since: 0, busy: 1234.567, calm: 987.654 }, src)
  expect(own.length < 131072).toBe(true)
  expect(own).toContain(src)
  expect(own).not.toContain('class="braidL"')
  expect(photoScene(src).length < 131072).toBe(true)
})

test('Custom drawing for the window: fills any size, unsuitable ones are detected', () => {
  const inkscape = '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Inkscape -->\n<svg xmlns="http://www.w3.org/2000/svg" width="800px" height="600" stroke-width="2"><metadata><a/></metadata><rect width="800" height="600" fill="#123"/></svg>\n'
  const scene = ownScene(inkscape)!
  expect(scene).toContain('<svg xmlns="http://www.w3.org/2000/svg" stroke-width="2" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice"><rect width="800" height="600" fill="#123"/>')
  expect(scene).toContain('prefers-reduced-motion:reduce')
  expect(ownScene('<svg viewBox="0 0 9 9" preserveAspectRatio="none"><use href="#a"/></svg>')).toContain('<svg viewBox="0 0 9 9" preserveAspectRatio="xMidYMid slice"><use href="#a"/>')
  for (const bad of ['not an SVG', '<svg><rect/></svg>', '<svg viewBox="0 0 9 9"><image href="data:image/png;base64,AA"/></svg>', '<svg viewBox="0 0 9 9"><use href="https://example.com/a.svg"/></svg>', `<svg viewBox="0 0 9 9">${'<g/>'.repeat(30_000)}</svg>`]) expect(ownScene(bad)).toBe(null)
})
