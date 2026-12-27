export type Tip = { kind: 'ok' | 'warn'; text: string }
export type Step = { content: string; status: 'pending' | 'in_progress' | 'completed' }
/** A rate limit window as $.session.usage() returns it. */
export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
/** Running or last turn; `ms` and `usd` are only known once it is finished (null before). */
export type Turn = { startedAt: number; baseUsd: number; ms: number | null; usd: number | null }
/** What the crab is doing. The band derives sleep and warn while drawing, love to wake are answers to clicks, the rest comes from events. */
export type Mood = 'idle' | 'think' | 'read' | 'write' | 'run' | 'ask' | 'oops' | 'cheer' | 'sleep' | 'warn' | 'love' | 'flip' | 'dizzy' | 'wake'
/** `at`: position on the lap (0 to 1, 0.5 = right end) at the time `since`. `agents`: ids of the running agents; `moved`: when each place in the row of babies was last taken or left; `turned`: when it last turned around. */
export type Crab = { mood: Mood; since: number; at: number; poke?: Poke; agents?: string[]; moved?: number[]; turned?: number }
/** The girl's pace since `since`, and how many seconds she moved while working (`busy`) and at rest (`calm`) before that. */
export type Girl = { working: boolean; since: number; busy: number; calm: number }
/** Short answer to a click; `n` counts the clicks while it is still running. */
export type Poke = { mood: Mood; n: number; until: number }
/** The part of Ponytail's band that this band reads (contract: ponytail/hooks/band/types.d.ts, as of 5.4.0). */
export type Pony = { openCallers: string[]; tests: { state: 'none' | 'pass' | 'fail' | 'stale' } }

declare module 'claude-code' {
  interface PluginState {
    'neon-band': { cacheAt: number; limits: Limit[]; codex: Limit[]; stepCtx: number | null; topic: string | null; plan: Step[]; doing: string | null; turn: Turn | null; crab: Crab; girl: Girl }
    ponytail: { band: Pony }
  }
}
