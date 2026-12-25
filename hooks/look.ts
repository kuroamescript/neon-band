// neon-band: the Sakura look for the whole window: colors, and falling cherry blossoms as the background.
import type { ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { STILL } from './scene'

const ROLES = { danger: '#e5484d', success: '#3fa56b', warning: '#d9a441', pro: '#b57edc' }
export const { theme, problems } = makeColors({
  label: 'Sakura',
  roles: { accent: '#ff69a0', ...ROLES },
  light: {
    gray: {
      anchors: {
        'surface-0': '#f8e4ec',
        'surface-1': '#fcecf2',
        'surface-2': '#fff5f8',
        'text-primary': '#341626',
        'text-secondary': '#5f3349',
        'text-muted': '#74495f',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#1c0e18',
        'surface-1': '#24121f',
        'surface-2': '#2e1626',
        'surface-3': '#361a2d',
        'text-primary': '#ffecf4',
        'text-secondary': '#ebd2de',
        'text-muted': '#c8a0b4',
      },
    },
  },
})

export const SCENE_ID = 'sakura'

// Fixed random sequence, so the background looks the same on every load.
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const COLORS = ['#ff8fb8', '#ffb3cf', '#ff69a0', '#ffd0e2', '#ffc4d8']

const PETAL = 'M0 -12 C 9 -8 9 6 0 12 C -9 6 -9 -8 0 -12 Z'
// Five-petaled blossom with a yellow center.
const BLOSSOM =
  [0, 72, 144, 216, 288].map((r) => `<path d="M0 0 C 6 -5 7 -13 0 -16 C -7 -13 -6 -5 0 0 Z" transform="rotate(${r})"/>`).join('') +
  `<circle r="2.6" fill="#f7d78c"/>`

const falling = Array.from({ length: 46 }, (_, i) => {
  const x = Math.round(rnd() * 1000)
  const s = (0.8 + rnd() * 1.1).toFixed(2)
  const dur = (13 + rnd() * 13).toFixed(1)
  const delay = (-rnd() * 26).toFixed(1)
  const sway = (40 + rnd() * 90).toFixed(0)
  const fill = COLORS[Math.floor(rnd() * COLORS.length)]
  const op = (0.45 + rnd() * 0.4).toFixed(2)
  const shape = i % 6 === 0 ? `<g fill="${fill}" fill-opacity="${op}" transform="scale(${s})">${BLOSSOM}</g>` : `<path d="${PETAL}" transform="scale(${s})" fill="${fill}" fill-opacity="${op}"/>`
  // Resting place in the markup (y), so the background looks finished without animation too.
  const y = Math.round(rnd() * 1000)
  return (
    `<g transform="translate(${x} ${y})"><g class="f" style="--y:${y};animation-duration:${dur}s;animation-delay:${delay}s">` +
    `<g class="w" style="--sw:${sway}px;animation-duration:${(4 + rnd() * 4).toFixed(1)}s">${shape}</g></g></g>`
  )
}).join('')

// A cherry branch at the top right, still, away from text and input field.
const BRANCH =
  `<svg x="0" y="0" width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="xMaxYMin meet">` +
  `<path d="M1000 40 C 900 60 840 110 780 120 C 730 128 700 170 650 180 M840 95 C 830 140 800 160 790 200" stroke="#5a2a3e" stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"/>` +
  [[780, 118], [700, 168], [652, 182], [792, 198], [880, 72], [940, 50], [830, 150]]
    .map(([x, y], i) => `<g transform="translate(${x} ${y}) scale(${i % 2 ? 1.5 : 1.9})" fill="#ffa6c9" fill-opacity=".85">${BLOSSOM}</g>`)
    .join('') +
  `</svg>`

export const SCENE =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">` +
  `<style>.f{animation-name:fall;animation-timing-function:linear;animation-iteration-count:infinite}` +
  `.w{animation-name:sway;animation-timing-function:ease-in-out;animation-iteration-count:infinite;animation-direction:alternate}` +
  `@keyframes fall{from{transform:translateY(calc(var(--y) * -1px - 60px)) rotate(0deg)}to{transform:translateY(calc(1060px - var(--y) * 1px)) rotate(300deg)}}` +
  `@keyframes sway{from{transform:translateX(calc(var(--sw) * -1))}to{transform:translateX(var(--sw))}}${STILL}</style>` +
  `${BRANCH}${falling}</svg>`

export const LOOK: ThemeSetArgs = {
  colors: theme,
  // blur 0: a blur over moving blossoms would be recomputed for every frame and costs more than everything else combined.
  backdrop: { scene: SCENE_ID, glass: { blur: 0, opacity: 0.45 } },
}
