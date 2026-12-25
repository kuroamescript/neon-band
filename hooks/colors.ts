// neon-band: the colors of the band, by purpose.
import { NAVY } from './scene'

// The yellow, orange and red of the warnings are left out on purpose.
export const c = {
  ground: NAVY,
  bubble: 'rgba(33,19,63,0.62)',
  tip: '#21133f',
  track: '#3a2456',
  button: '#1c1233',
  hover: '#332057',
  edge: '#8e6cc8',
  line: '#c9a0f5',
  main: '#3fe8f4',
  second: '#ff98dc',
  high: '#d3a4ff',
  ready: '#d3a4ff',
  soft: '#c9c0e8',
  barEnd: '#ff7be0',
  rim: [[0, '#3fe8f4'], [0.16, '#6fa8f8'], [0.45, '#b98cf8'], [0.78, '#e07af2'], [1, '#ff5fd8']] as [number, string][],
  dots: ['#ff6fd0', '#ff8fdb', '#ffb0e6'],
}
