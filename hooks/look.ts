// neon-band: colors for the conversation and the city behind it.
import type { ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
export { SCENE } from './sky'

const ROLES = { danger: '#e5484d', success: '#3fa56b', warning: '#d9a441', pro: '#b57edc' }
export const { theme, problems } = makeColors({
  label: 'Neon Night',
  roles: { accent: '#58daf5', ...ROLES },
  light: {
    gray: {
      anchors: {
        'surface-0': '#f9f8ff',
        'surface-1': '#fcfcff',
        'surface-2': '#ffffff',
        'text-primary': '#060414',
        'text-secondary': '#443d69',
        'text-muted': '#554e74',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#090923',
        'surface-1': '#11112e',
        'surface-2': '#1b183c',
        'surface-3': '#1d1c3e',
        'text-primary': '#f8f8ff',
        'text-secondary': '#dedafa',
        'text-muted': '#cfc7ec',
      },
    },
  },
})

export const SCENE_ID = 'neon-night'

export const LOOK: ThemeSetArgs = {
  colors: theme,
  // blur 0: a blur over the city would be recomputed for every frame and costs more than everything else combined.
  // opacity 0: the desktop app lays this veil behind the chat column only, a dark stripe across the city. The scene has a veil of its own.
  backdrop: { scene: SCENE_ID, glass: { blur: 0, opacity: 0 } },
}
/** A person's own drawing has no veil of its own, so text over it needs the one of the app. */
export const OWN_LOOK: ThemeSetArgs = { ...LOOK, backdrop: { scene: SCENE_ID, glass: { blur: 0, opacity: 0.54 } } }
