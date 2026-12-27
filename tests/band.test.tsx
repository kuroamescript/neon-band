import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

// The whole flow through the engine: start, drawing, new readings. The terminal shows the band as one line of text.
const NOW = Date.parse('2026-11-26T12:00:00Z')
const BAND = { plugin: 'neon-band', surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const
const SAVED = [
  { kind: 'five_hour', percentUsed: 40, resetsAt: '2026-11-26T14:00:00Z' },
  { kind: 'seven_day', percentUsed: 55, resetsAt: '2026-11-30T00:00:00Z' },
]

declare const setTimeout: (done: (value: unknown) => void, ms: number) => unknown

type Usage = { cost?: { usd: number }; rateLimits: typeof SAVED; context: { window: number; tokens?: number; percent?: number }; promptCache?: { isWarm: boolean; expiresAt?: number; ttl: '5m' | '1h' } }

// `now: null`: the test brings its own clock with mock.clock.
function engine(on: On, usage: () => Usage, store: Record<string, unknown>, now: (() => number) | null = () => NOW, themes: string[] = [], lang = 'en_US.UTF-8', { surfaces = ['terminal'], id = () => 's1' }: { surfaces?: string[]; id?: () => string } = {}) {
  on('env.get', (_, e) => ({ value: { HOME: '/home/u', LANG: lang }[e.name as string] }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.id', () => ({ value: id() }))
  on('session.surfaces', () => ({ value: surfaces }) as never)
  if (now) {
    on('clock.now', () => ({ value: now() }))
    on('clock.every', () => ({ value: undefined }))
  }
  on('session.usage', () => ({ value: { startedAt: NOW, cost: { usd: 0 }, ...usage() } }))
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', (_, e) => ((store[e.key] = e.value), { value: undefined }))
  on('store.keys', () => ({ value: Object.keys(store) }))
  on('store.delete', (_, e) => (delete store[e.key], { value: undefined }) as never)
  on('theme.set', (_, e) => (themes.push(JSON.stringify(e.backdrop)), { value: { isDrawn: false, reason: '' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
}

const line = async (ui: { find: (q: { type: 'Text' }) => Promise<{ text?: string } | undefined> }) => (await ui.find({ type: 'Text' }))?.text ?? ''

test('New chat before the first answer: saved limits at once, marked as old; context "–"', async ($, on) => {
  engine(on, () => ({ rateLimits: [], context: { window: 200_000 } }), { limits: SAVED })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  const t = await line(ui)
  expect(t).toContain('5h ~40%')
  // No forecast from old values, or "runs out ~…" would follow here.
  expect(t).toContain('Week ~55% · Context –')
  await ui.unmount()
})

test('First answer is in: live values replace the old ones, without "~", and are saved', async ($, on) => {
  const store: Record<string, unknown> = { limits: SAVED }
  let usage: Usage = { rateLimits: [], context: { window: 200_000 } }
  engine(on, () => usage, store)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  usage = { rateLimits: [{ ...SAVED[0]!, percentUsed: 42 }, SAVED[1]!], context: { window: 200_000, tokens: 30_000, percent: 15 } }
  await $.session.measure({ ...usage, changed: ['rateLimits', 'context'] })
  const t = await line(ui)
  expect(t).toContain('5h 42%')
  expect(t).toContain('Context 15%')
  expect((store.limits as typeof SAVED)[0]?.percentUsed).toBe(42)
  await ui.unmount()
})

test('Limit window expires in an open chat: "–" instead of the old use', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, () => ({ rateLimits: [{ ...SAVED[0]!, percentUsed: 90 }, SAVED[1]!], context: { window: 200_000 } }), {}, null)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  expect(await line(ui)).toContain('5h 90%')
  // Two hours after the reset, without this chat having asked anything.
  await clock.advance(4 * 3_600_000)
  const t = await line(ui)
  expect(t).not.toContain('90%')
  expect(t).toContain('5h –')
  expect(t).toContain('Week 55%')
  await ui.unmount()
})

test('New chat, saved 5h window long expired: the row is already there, without an old value', async ($, on) => {
  engine(on, () => ({ rateLimits: [], context: { window: 200_000 } }), { limits: [{ ...SAVED[0]!, resetsAt: '2026-11-26T08:00:00Z' }, SAVED[1]!] })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  expect(await line(ui)).toContain('5h – · Week ~55%')
  await ui.unmount()
})

test('Storage: after 30 idle days a chat loses topic and cache time, everything else stays', async ($, on) => {
  const DAY = 24 * 3_600_000
  const store: Record<string, unknown> = { 'cache:old': NOW - 31 * DAY, 'topic:old': 'Old', 'cache:young': NOW - 29 * DAY, 'topic:young': 'Young', 'topic:new': 'No answer yet', limits: SAVED, pictures: { avatar: null } }
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), store)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // The cleanup runs alongside the start.
  await new Promise((done) => setTimeout(done, 20))
  expect(Object.keys(store).sort()).toEqual(['cache:young', 'limits', 'pictures', 'topic:new', 'topic:young'])
})

test('A second chat uses up limits: the idle one shows it within a minute, old values overwrite nothing', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const store: Record<string, unknown> = {}
  const other = (percentUsed: number, resetsAt = SAVED[0]!.resetsAt) => (store.limits = [{ ...SAVED[0]!, percentUsed, resetsAt }, SAVED[1]!])
  const usage: Usage = { rateLimits: SAVED, context: { window: 200_000 } }
  engine(on, () => usage, store, null)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  expect(await line(ui)).toContain('5h 40%')
  const seen = other(65)
  await clock.advance(60_000)
  expect(await line(ui)).toContain('5h 65%')
  // A /clear only measures the context again; the limits of this chat are still the old ones.
  await $.session.measure({ ...usage, changed: ['context'] })
  expect(store.limits).toEqual(seen)
  other(30)
  await clock.advance(60_000)
  expect(await line(ui)).toContain('5h 40%')
  // Own window expired, the other chat is already in the next one.
  other(5, '2026-11-26T19:00:00Z')
  await clock.advance(3 * 3_600_000)
  expect(await line(ui)).toContain('5h 5%')
  // An own new reading counts at once, even if it is lower (after switching accounts, for example).
  usage.rateLimits = [{ ...SAVED[0]!, percentUsed: 3, resetsAt: '2026-11-26T19:00:00Z' }, SAVED[1]!]
  await $.session.measure({ ...usage, changed: ['rateLimits'] })
  expect(await line(ui)).toContain('5h 3%')
  await ui.unmount()
})

test('Broken storage and expired windows: "–" instead of wrong values, no crash', async ($, on) => {
  engine(on, () => ({ rateLimits: [], context: { window: 200_000 } }), { limits: '{broken', 'cache:s1': 'nope' })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  const t = await line(ui)
  expect(t).not.toContain('5h')
  expect(t).toContain('Week –')
  expect(t).toContain('Cache –')
  await ui.unmount()
})

test('Mid-turn: context and cache come from every step, not only at the end of the turn', async ($, on) => {
  const store: Record<string, unknown> = {}
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000, tokens: 20_000, percent: 10 } }), store)
  const usage = { input_tokens: 1_000, output_tokens: 500, cache_read_input_tokens: 40_000, cache_creation_input_tokens: 9_000 }
  on('turn.step', async function* () {
    return { turnId: 't1', index: 0, answer: '', toolUses: [], stopReason: 'tool_use' as const, usage: { ...usage, model: 'claude-opus-5-5' } }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  expect(await line(ui)).toContain('Context 10%')
  const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 3 })
  for await (const _ of s) void _
  await s.result
  // 1k + 40k + 9k = 50k of 200k, without session.measure
  expect(await line(ui)).toContain('Context 25%')
  expect(await line(ui)).not.toContain('Cache –')
  // End of turn: the measured value counts again
  await $.session.measure({ rateLimits: SAVED, context: { window: 200_000, tokens: 20_000, percent: 10 }, changed: ['context'] })
  expect(await line(ui)).toContain('Context 10%')
  await ui.unmount()
})

test('Status line: plan step and current tool call appear in the band, /clear empties them', async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  on('tool.call', () => ({ result: {} }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true } })
  const status = async () => (await ui.findAll({ type: 'Text' }))[1]?.text ?? ''
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: [{ content: 'Read', status: 'completed' }, { content: 'Build', status: 'in_progress' }] })
  await $.tool.call({ tool: 'Read', file_path: '/x/logic.ts' })
  expect(await status()).toBe('Step 2/2: Build · reading logic.ts')
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: {} as never })
  expect(await status()).toBe('thinking …')
  await ui.unmount()
})

test('New message after a finished plan: the old plan disappears, no model tip', async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  on('tool.call', () => ({ result: {} }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: 'Theme installer' } as never }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  const all = async () => (await ui.findAll({ type: 'Text' })).map((t) => t.text ?? '').join('\n')
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: [{ content: 'A', status: 'completed' }] })
  expect(await all()).toContain('Plan done')
  await $.prompt.submit({ text: 'Install the theme' } as never)
  const t = await all()
  expect(t).not.toContain('Plan done')
  expect(t).not.toContain('/model')
  expect(t).toContain('Theme installer')
  await ui.unmount()
})

test('End of turn: the last plan step counts as done; if something is still pending, the plan stays', async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('model.complete', () => ({ value: { isAnswered: true, text: 'New topic' } as never }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(BAND)
  const all = async () => (await ui.findAll({ type: 'Text' })).map((t) => t.text ?? '').join('\n')
  const run = async (reason: string, ...items: { content: string; status: string }[]) => {
    await $.turn.start({ text: 'x', turnId: 't1' })
    await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items } as never)
    await $.turn.complete({ turnId: 't1', answer: '', durationMs: 1, isAborted: reason === 'aborted', reason } as never)
  }
  const A = { content: 'A', status: 'completed' }
  const B = { content: 'B', status: 'in_progress' }
  await run('answer', A, B, { content: 'C', status: 'pending' })
  expect(await all()).toContain('Step 2/3: B')
  await run('aborted', A, B)
  expect(await all()).toContain('Step 2/2: B')
  await run('answer', A, B)
  expect(await all()).toContain('Plan done (2/2)')
  await $.prompt.submit({ text: 'A very different task' } as never)
  expect(await all()).not.toContain('Plan done')
  expect(await all()).not.toContain('Step')
  await ui.unmount()
})

// Another color mod that sets its theme at the start.
const OTHER = {
  name: 'other',
  register(on: On) {
    on('session.start', async ($, e, next) => {
      await $.theme.set({ backdrop: { color: '#123456' } })
      return next(e)
    })
  },
}
for (const [lockTheme, want] of [[false, 1], [true, 0]] as const)
  test(`Another theme: ${lockTheme ? 'Neon Night stays when locked' : 'comes through without the setting'}`, { plugins: [OTHER], options: { lockTheme } }, async ($, on) => {
    const seen: string[] = []
    engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, () => NOW, seen)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    expect(seen).toHaveLength(2)
    expect(seen.filter((b) => b.includes('#123456'))).toHaveLength(want)
  })

test('Look off: the app keeps its colors, and locking no longer counts', { plugins: [OTHER], options: { theme: false, lockTheme: true } }, async ($, on) => {
  const seen: string[] = []
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, () => NOW, seen)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(seen).toEqual([JSON.stringify({ color: '#123456' })])
})

for (const topics of [true, false])
  test(`Topic by Haiku ${topics ? 'on: one call per message' : 'off: first line, nothing is sent'}`, { options: { topics } }, async ($, on) => {
    engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
    on('prompt.submit', (_, e) => ({ text: e.text }))
    let asked = 0
    on('model.complete', () => (asked++, { value: { isAnswered: true, text: 'Theme installer' } as never }))
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    const ui = await $.ui.mount(BAND)
    await $.prompt.submit({ text: 'Install the theme' } as never)
    expect((await ui.findAll({ type: 'Text' }))[1]?.text).toBe(topics ? 'Theme installer' : 'Install the theme')
    expect(asked).toBe(topics ? 1 : 0)
    await ui.unmount()
  })

/** Band in the terminal where the test triggers every answer from Haiku itself. `status` only works once no answer is pending: drawing waits until then. */
async function topics($: Parameters<TestBody>[0], on: On, surfaces: string[] = ['terminal']) {
  const chat = { id: 's1' }
  const store: Record<string, unknown> = {}
  const answers: ((text: string) => void)[] = []
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), store, () => NOW, [], undefined, { surfaces, id: () => chat.id })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', () => ({ result: {} }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  // Only the engine itself may answer `{ id }`, hence `skip` here.
  on('session.load', (_, e) => ((chat.id = e.id!), { skip: 'test' }))
  on('model.complete', () => new Promise((done) => answers.push((text) => done({ value: { isAnswered: true, text } } as never))))
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: true } })
  const status = async () => (await ui.findAll({ type: 'Text' }))[1]?.text ?? ''
  const say = (text: string, turnId?: string) => $.prompt.submit({ text, ...(turnId && { turnId }) } as never)
  const answer = async (n: number, text: string) => {
    answers[n]!(text)
    // The answer runs alongside sending: wait until it is processed.
    await new Promise((done) => setTimeout(done, 20))
  }
  const end = (reason: 'clear' | 'resume') => $.session.end({ reason, sessionId: chat.id, resume: {} as never })
  return { chat, store, answers, status, say, answer, end, unmount: () => ui.unmount() }
}

test('Topic: a late answer from Haiku does not replace a newer one', async ($, on) => {
  const band = await topics($, on)
  await band.say('Do the old one')
  await band.say('Do the new one')
  await band.answer(1, 'New topic')
  await band.answer(0, 'Old topic')
  expect(await band.status()).toContain('New topic')
  expect(band.store['topic:s1']).toBe('New topic')
  await band.say('continue')
  await band.say('Do the third one')
  // If the newer message names none, a later answer to the older one counts too.
  await band.answer(3, '-')
  await band.answer(2, 'Third topic')
  expect(await band.status()).toContain('Third topic')
  await band.unmount()
})

test('Topic: after /clear the answer belongs to the old chat', async ($, on) => {
  const band = await topics($, on)
  await band.say('Do the old one')
  await band.end('clear')
  band.chat.id = 's2'
  await band.answer(0, 'Old topic')
  expect(await band.status()).toBe('thinking …')
  expect(Object.keys(band.store).filter((key) => key.startsWith('topic:'))).toEqual([])
  await band.unmount()
})

test('Messages mid-turn and tools of subagents change neither topic nor status', async ($, on) => {
  const band = await topics($, on)
  await band.say('Build the band')
  await band.say('And one more thing', 't1')
  expect(band.answers).toHaveLength(1)
  await $.tool.call({ tool: 'Read', file_path: '/x/logic.ts' })
  await $.tool.call({ tool: 'Read', file_path: '/x/helper.ts', agentId: 'a1' } as never)
  await band.answer(0, '-')
  expect(await band.status()).toBe('Build the band · reading logic.ts')
  await band.unmount()
})

test('Without a surface Haiku is not asked; if the app attaches later, it is', async ($, on) => {
  const band = await topics($, on, [])
  await band.say('Build the band')
  expect(band.answers).toHaveLength(0)
  await $.session.attach({ surface: 'desktop', clientId: 'app' })
  await $.session.attach({ surface: 'mobile', clientId: 'phone' })
  expect(band.answers).toHaveLength(1)
  await band.answer(0, 'Status bar')
  expect(await band.status()).toContain('Status bar')
  // After /clear the open question is settled.
  await band.say('One more thing')
  await band.end('clear')
  await $.session.attach({ surface: 'desktop', clientId: 'app2' })
  expect(band.answers).toHaveLength(1)
  await band.unmount()
})

test('/resume in the terminal: topic and cache time of the opened chat are there', async ($, on) => {
  const band = await topics($, on)
  await band.say('Do the old one')
  await band.answer(0, 'Old topic')
  Object.assign(band.store, { 'topic:s2': 'Opened chat', 'cache:s2': NOW - 30 * 60_000 })
  await band.end('resume')
  expect(await band.status()).toBe('thinking …')
  await $.session.load({ id: 's2' })
  expect(await band.status()).toContain('Opened chat')
  const ui = await $.ui.mount(BAND)
  expect(await line(ui)).toContain('Cache 30 min')
  await ui.unmount()
  await band.unmount()
})

test('Cache: expiry and duration come from the engine; with 5 minutes only the last one warns', async ($, on) => {
  let promptCache: Usage['promptCache'] = { isWarm: true, expiresAt: NOW + 30 * 60_000, ttl: '1h' }
  // The saved start is older and must not count.
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000, tokens: 50_000, percent: 25 }, promptCache }), { 'cache:s1': NOW - 50 * 60_000 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const shows = async (next: Usage['promptCache']) => {
    promptCache = next
    const ui = await $.ui.mount(BAND)
    const text = await line(ui)
    await ui.unmount()
    return text.slice(text.indexOf('Cache'))
  }
  expect(await shows(promptCache)).toBe('Cache 30 min · 50k')
  expect(await shows({ isWarm: true, expiresAt: NOW + 4 * 60_000, ttl: '5m' })).toBe('Cache 4 min · 50k')
  expect(await shows({ isWarm: true, expiresAt: NOW + 50_000, ttl: '5m' })).toContain('│ Cache expires in <1 min')
  expect(await shows({ isWarm: false, expiresAt: NOW - 1, ttl: '5m' })).toContain('Cache cold · 50k │ Cache expired')
  expect(await shows({ isWarm: false, ttl: '1h' })).toBe('Cache – · 50k')
})

for (const animations of [true, false])
  test(`Animations ${animations ? 'on: only reduced motion stops them' : 'off: every moving image stands still'}`, { options: { animations } }, async ($, on) => {
    engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking: true } })
    const moving = (await ui.findAll({ type: 'Svg' })).map((s) => String(s.props?.source)).filter((s) => s.includes('@keyframes'))
    expect(moving.length > 5).toBe(true)
    for (const s of moving) expect(s).toContain(animations ? '@media(prefers-reduced-motion:reduce){*{animation:none' : '@media all{*{animation:none')
    await ui.unmount()
  })

test('While idle the rim light, stats and icons rest, portrait, moon and city do not; while working everything moves', async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  on('state.get', { plugin: 'ponytail' }, () => ({ value: { value: PONY, version: 1 } }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const moving = async (isWorking: boolean) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking } })
    const all = (await ui.findAll({ type: 'Svg' })).map((s) => String(s.props?.source)).filter((s) => !s.includes('@media all') && !s.includes(' paused'))
    await ui.unmount()
    return Object.entries({ rim: 'pathLength="100"', stats: '@keyframes sun', icons: '@keyframes i{', portrait: '@keyframes head', moon: '@keyframes h{', city: '@keyframes dusk' }).map(([name, part]) => [name, all.filter((s) => s.includes(part)).length])
  }
  expect(await moving(false)).toEqual([['rim', 0], ['stats', 0], ['icons', 0], ['portrait', 1], ['moon', 1], ['city', 1]])
  await $.turn.start({ text: 'x', turnId: 't1' })
  expect(await moving(true)).toEqual([['rim', 1], ['stats', 1], ['icons', 4], ['portrait', 1], ['moon', 1], ['city', 1]])
})

for (const [language, lang, want] of [['auto', 'en_US.UTF-8', 'Week'], ['auto', 'de_AT.UTF-8', 'Woche'], ['en', 'de_DE.UTF-8', 'Week'], ['de', 'C.UTF-8', 'Woche']] as const)
  test(`Language ${language} with ${lang}: ${want}`, { options: { language } }, async ($, on) => {
    engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, () => NOW, [], lang)
    // The band is already there before the language is known.
    const ui = await $.ui.mount(BAND)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    expect(await line(ui)).toContain(want === 'Week' ? 'Week 55%' : 'Woche 55 %')
    await ui.unmount()
  })

for (const [platform, stdout, want, command] of [
  ['windows', '\r\nHKEY_CURRENT_USER\\Control Panel\\International\r\n    LocaleName    REG_SZ    de-DE\r\n\r\n', 'Woche', 'reg'],
  ['windows', '\r\nHKEY_CURRENT_USER\\Control Panel\\International\r\n    LocaleName    REG_SZ    en-GB\r\n\r\n', 'Week', 'reg'],
  ['macos', 'de_AT\n', 'Woche', 'defaults'],
  ['windows', null, 'Week', 'reg'],
  ['linux', 'de_DE', 'Week', undefined],
] as const)
  test(`Language auto without LANG, ${platform} reports ${stdout?.trim().split(/\s+/).pop() ?? 'nothing'}: ${want}`, { options: { language: 'auto' } }, async ($, on) => {
    const themes: string[] = []
    engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, () => NOW, themes, '')
    on('session.info', () => ({ value: { platform } }) as never)
    const ran: string[] = []
    on('process.run', (_, e) => {
      ran.push(e.argv[0]!)
      if (stdout === null) throw new Error('ENOENT')
      return { value: { exitCode: 0, stdout, stderr: '' } } as never
    })
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    const ui = await $.ui.mount(BAND)
    expect(await line(ui)).toContain(want === 'Week' ? 'Week 55%' : 'Woche 55 %')
    expect(ran).toEqual(command ? [command] : [])
    // The start carries on even if the system does not answer.
    expect(themes).toHaveLength(1)
    await ui.unmount()
  })

test('Girl: the pace changes only with the turn, and the motion continues instead of starting over', async ($, on) => {
  let now = NOW
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, () => now)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const head = async () => String((await ui.findAll({ type: 'Svg' })).map((s) => s.props?.source).find((s) => String(s).includes('class="head"'))).match(/\.head\{[^}]*?animation:head ([^}]*)\}/)?.[1]
  // One swing takes 42 ticks of 1/15 s at rest and 34 of 1/30 s while working; her head starts one run ahead.
  expect(await head()).toBe('calc(42s/15) var(--s42) calc(-42s/15) infinite alternate')
  now += 1_400
  await $.turn.start({ text: 'x', turnId: 't1' })
  expect(await head()).toBe('calc(34s/30) var(--s34) calc(-51s/30) infinite alternate')
  // Half a run and one and a half, plus the one ahead: she is at the end of a run again.
  now += 1_700
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 1, isAborted: false, reason: 'answer' } as never)
  expect(await head()).toBe('calc(42s/15) var(--s42) calc(-42s/15) infinite alternate')
  await ui.unmount()
})

const PONY = { level: 'full', spent: 0, openCallers: [], tests: { state: 'none' } }

test('Desktop: cost and time are there in the middle of the first turn, while Ponytail still reports $0', async ($, on) => {
  let usd = 1
  let now = NOW
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 }, cost: { usd } }), {}, () => now)
  on('state.get', { plugin: 'ponytail' }, () => ({ value: { value: PONY, version: 1 } }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }) as never)
  const ran: string[] = []
  on('command.run', (_, e) => (ran.push(e.command), { text: '' }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'x', turnId: 't1' })
  usd = 3.86
  now += 12 * 60_000
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking: true } })
  const all = async () => (await ui.findAll({ type: 'Text' })).map((t) => t.text ?? '')
  expect(await all()).toContain('≈ $3.86')
  expect(await all()).toContain('This turn $2.86 · 12 min')
  // Ponytail's level is left out of the band on purpose.
  expect((await all()).join(' ')).not.toContain('Ponytail')
  await ui.press({ key: 'review' })
  await ui.press({ key: 'audit' })
  expect(ran).toEqual(['ponytail:ponytail-review', 'ponytail:ponytail-audit'])
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 13 * 60_000, isAborted: false, reason: 'answer' } as never)
  expect(await all()).toContain('Last turn $2.86 · 13 min')
  await ui.unmount()
})

test('Desktop: the row from Ponytail is hidden; three buttons with Ponytail, none without', async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  let pony: unknown = PONY
  on('state.get', { plugin: 'ponytail' }, () => ({ value: { value: pony, version: 1 } }) as never)
  on('ui.render', { component: 'AbovePromptList' }, (_, e) => ({ type: 'Box', props: {}, children: e.props.rows.map((r) => r.tree) }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const row = (plugin: string) => ({ plugin, tree: { type: 'Text', props: {}, children: [`row-${plugin}`] } })
  const list = async (surface: 'desktop' | 'terminal') => {
    const l = await $.ui.mount({ ...BAND, component: 'AbovePromptList', surface, props: { ...BAND.props, rows: [row('ponytail'), row('sidekick')] } } as never)
    const t = (await l.findAll({ type: 'Text' })).map((x) => x.text ?? '').join(' ')
    await l.unmount()
    return t
  }
  expect(await list('desktop')).toBe('row-sidekick')
  expect(await list('terminal')).toContain('row-ponytail')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Crab, Review, Audit and Board.
  expect(await ui.findAll({ type: 'Button' })).toHaveLength(4)
  await ui.unmount()
  pony = undefined
  const bare = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // Only the crab stays clickable.
  expect(await bare.findAll({ type: 'Button' })).toHaveLength(1)
  await bare.unmount()
})

test('Board button: opens the file from Ponytail; if it is missing, a hint says why', { options: { language: 'en' } }, async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  on('state.get', { plugin: 'ponytail' }, () => ({ value: { value: PONY, version: 1 } }) as never)
  let there = false
  on('fs.exists', () => ({ value: there }))
  let platform = 'linux'
  let isBroken = false
  on('session.info', () => ({ value: { platform } }) as never)
  const toasts: string[] = []
  on('ui.toast', (_, e) => (toasts.push(e.text), { value: undefined }) as never)
  const ran: string[][] = []
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    // This is how the engine answers when the command does not exist.
    if (isBroken) throw new Error('ENOENT')
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'board' })
  expect(ran).toEqual([])
  expect(toasts[0]).toContain('No board yet')
  there = true
  await ui.press({ key: 'board' })
  expect(ran).toEqual([['xdg-open', '/home/u/.config/ponytail/band/board.html']])
  platform = 'macos'
  await ui.press({ key: 'board' })
  expect(ran[1]?.[0]).toBe('open')
  platform = 'windows'
  await ui.press({ key: 'board' })
  expect(ran[2]?.slice(0, 4)).toEqual(['cmd', '/c', 'start', ''])
  expect(toasts).toHaveLength(1)
  isBroken = true
  await ui.press({ key: 'board' })
  expect(toasts[1]).toContain('Could not open')
  await ui.unmount()
})

test('Crab reacts: thinks, hammers, is shocked by errors until the next tool, cheers at the end', async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  let isError = false
  on('tool.call', () => (isError ? { result: 'broken', isError: true } : { result: {} }) as never)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('turn.step', async function* () {
    return { turnId: 't1', index: 0, answer: '', toolUses: [], stopReason: 'tool_use' as const, usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'claude-opus-5-5' } }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // Every mood has its own mark in the drawing.
  const shows = async (sign: string, isWorking = true) => {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking } })
    expect(JSON.stringify(await ui.drawn())).toContain(sign)
    await ui.unmount()
  }
  const step = async () => {
    const s = $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-5', messageCount: 3 })
    for await (const _ of s) void _
    await s.result
  }
  await $.turn.start({ text: 'x', turnId: 't1' })
  await shows('dot d0')
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await shows('class=\\"hammer')
  await step()
  await shows('dot d0')
  isError = true
  await $.tool.call({ tool: 'Edit', file_path: '/x/a.ts' } as never)
  await step()
  await shows('class=\\"sweat')
  isError = false
  await $.tool.call({ tool: 'Edit', file_path: '/x/a.ts' } as never)
  await shows('key k1')
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 1, isAborted: false, reason: 'answer' } as never)
  await shows('heart h0', false)
})

test('Clicking the crab: reacts at once, calms down by itself, another click extends it', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, null)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking: true } })
  // Only the crab: other parts, such as the pace mark, move on with the clock.
  const drawn = async () => JSON.stringify(await ui.find({ key: 'crab' }))
  const rest = await drawn()
  await ui.press({ key: 'crab' })
  expect(await drawn()).toContain('heart h0')
  await clock.advance(1_000)
  await ui.press({ key: 'crab' })
  expect(await drawn()).toContain('animation:flip .8s')
  await clock.advance(1_000)
  expect(await drawn()).toContain('animation:flip .8s')
  await clock.advance(1_000)
  expect(await drawn()).toBe(rest)
  await ui.unmount()
})

const FILES: Record<string, string> = { '/home/u/me.png': 'PICTURE', '/city.webp': 'CITY', '/forest.svg': '<svg viewBox="0 0 9 9"><path d="M0 0h9"/></svg>', '/photo.svg': '<svg viewBox="0 0 9 9"><image href="data:,"/></svg>', '/big.png': 'X' }
/** Starts the band on desktop with saved custom pictures. `see` reads what band and window show, `run` types /neon-band. */
async function ownPictures($: Parameters<TestBody>[0], on: On, pictures: unknown, more: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { pictures, ...more }
  const themes: string[] = []
  const toasts: string[] = []
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), store, () => NOW, themes)
  on('fs.stat', (_, e) => {
    if (!FILES[e.path]) throw new Error('ENOENT')
    return { value: { kind: 'file', size: e.path === '/big.png' ? 3_000_000 : 4, mtimeMs: 0, isLink: false, realPath: e.path } } as never
  })
  on('fs.read', (_, e) => ({ value: e.as === 'bytes' ? { base64: FILES[e.path] } : FILES[e.path] }) as never)
  on('ui.toast', (_, e) => (toasts.push(e.text), { value: undefined }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const window = await $.ui.mount({ plugin: 'neon-band', surface: 'desktop', component: 'Backdrop', props: { scene: 'neon-night', plugin: 'neon-band', glass: false } } as never)
  const see = async () => {
    const svgs = async (ui: Pick<typeof band, 'findAll'>) => (await ui.findAll({ type: 'Svg' })).map((s) => ({ alt: String(s.props?.alt), source: String(s.props?.source) }))
    const [b, w] = [await svgs(band), await svgs(window)]
    return { avatar: b.find((s) => s.alt === 'Profile picture')?.source, isNazuna: b.some((s) => s.alt === 'Nazuna'), isCity: b.some((s) => s.source.includes('id="town"')), isCityPhoto: b.some((s) => s.source.includes('data:image/webp;base64,CITY')), window: w[0], names: b.map((s) => s.alt), all: b.map((s) => s.source).join() }
  }
  const run = async (args: string) => (await $.command.run({ command: 'neon-band', args } as never)).text
  const labels = async () => (await band.findAll({ type: 'Button' })).map((b) => String(b.props?.label))
  return { store, themes, toasts, see, run, labels, end: async () => void (await Promise.all([band.unmount(), window.unmount()])) }
}

test('Custom pictures: saved ones replace avatar, city and the night skyline at the start', async ($, on) => {
  const own = await ownPictures($, on, { avatar: '/home/u/me.png', panel: '/city.webp', background: '/forest.svg' })
  const now = await own.see()
  expect(own.toasts).toEqual([])
  expect(now.avatar).toContain('data:image/png;base64,PICTURE')
  expect([now.isNazuna, now.isCity, now.isCityPhoto]).toEqual([false, false, true])
  expect(now.window?.alt).toBe('Custom background')
  expect(now.window?.source).toContain('M0 0h9')
  await own.end()
})

for (const [name, pictures, hints] of [
  ['files gone or unusable by now', { avatar: '/gone.png', panel: '/big.png', background: '/photo.svg' }, 3],
  ['broken storage', '{broken', 0],
  ['unknown entries', { nonsense: '/x', avatar: 7 }, 0],
] as const)
  test(`Custom pictures, ${name}: built-in pictures, ${hints} hints, no crash`, async ($, on) => {
    const own = await ownPictures($, on, pictures)
    const now = await own.see()
    expect(own.toasts).toHaveLength(hints)
    expect([now.isNazuna, now.isCity]).toEqual([true, true])
    expect(now.window?.alt).toBe('City under the moon')
    await own.end()
  })

test('/neon-band: a picture applies at once and stays saved, without a file the built-in one comes back', async ($, on) => {
  const own = await ownPictures($, on, undefined)
  expect(await own.run('avatar ~/me.png')).toContain('Saved')
  expect((await own.see()).avatar).toContain('PICTURE')
  expect(await own.run('panel "/city.webp"')).toContain('Saved')
  expect((await own.see()).isCityPhoto).toBe(true)
  expect(own.store.pictures).toEqual({ avatar: '/home/u/me.png', panel: '/city.webp' })
  await own.run('avatar')
  expect((await own.see()).isNazuna).toBe(true)
  expect((await own.see()).isCityPhoto).toBe(true)
  await own.end()
})

test('/neon-band background: drawing, nothing, the night skyline again', async ($, on) => {
  const own = await ownPictures($, on, undefined)
  await own.run('background /forest.svg')
  expect((await own.see()).window?.source).toContain('M0 0h9')
  await own.run('background none')
  await own.run('background petals')
  expect((await own.see()).window?.alt).toBe('City under the moon')
  // Start, drawing, nothing (colors only), the night skyline.
  expect(own.themes.map((x) => x !== undefined)).toEqual([true, true, false, true])
  // The veil of the app only for the person's own drawing: the city brings its own.
  expect(own.themes.map((x) => x && JSON.parse(x).glass.opacity)).toEqual([0, 0.54, undefined, 0])
  await own.end()
})

test('/neon-band with wrong input: says why and changes nothing', async ($, on) => {
  const own = await ownPictures($, on, { avatar: '/home/u/me.png' })
  for (const [args, want] of [['', '/neon-band avatar <file>'], ['nonsense', '/neon-band avatar <file>'], ['avatar /gone.png', 'Could not open /gone.png'], ['avatar /big.png', 'big.png is too large'], ['panel /forest.txt', 'Could not open'], ['background /city.webp', 'city.webp won\'t work as the window background'], ['background /photo.svg', 'photo.svg won\'t work as the window background']] as const) expect(await own.run(args)).toContain(want)
  expect(own.store.pictures).toEqual({ avatar: '/home/u/me.png' })
  expect((await own.see()).avatar).toContain('PICTURE')
  await own.end()
})

test('/neon-band background with the look turned off: saved, but with a hint', { options: { theme: false } }, async ($, on) => {
  const own = await ownPictures($, on, undefined)
  expect(await own.run('background none')).toContain('Neon Night theme')
  expect(own.themes).toEqual([])
  expect(own.store.pictures).toEqual({ background: 'none' })
  await own.end()
})

test('Agents: babies and number appear with each start and leave with each end, also while Claude itself is done', { options: { language: 'en' } }, async ($, on) => {
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {})
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const seen = async () => {
    const texts = (await ui.findAll({ type: 'Text' })).map((x) => x.text ?? '')
    return [texts.find((x) => /agent/.test(x)), (JSON.stringify(await ui.find({ key: 'crab' })).match(/class=\\"t t\d/g) ?? []).length]
  }
  const start = (agentId: string) => $.turn.start({ text: 'x', turnId: agentId, agentId })
  const end = (agentId: string, reason: 'answer' | 'aborted') => $.turn.complete({ turnId: agentId, agentId, answer: '', durationMs: 1, isAborted: reason === 'aborted', reason } as never)
  expect(await seen()).toEqual([undefined, 0])
  await start('a1')
  expect(await seen()).toEqual(['· 1 agent', 1])
  await start('a2')
  await $.turn.start({ text: 'x', turnId: 't1' })
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 1, isAborted: false, reason: 'answer' } as never)
  expect(await seen()).toEqual(['· 2 agents', 2])
  await end('a1', 'answer')
  await end('a2', 'aborted')
  expect((await seen())[0]).toBe(undefined)
  // Left over from a session that broke off: the next start clears them.
  await start('a3')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(await seen()).toEqual([undefined, 0])
  await ui.unmount()
})

test('Desktop is slow to ask for the night scene: it stays the backdrop, because only a scene gets the glass', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const themes: string[] = []
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, null, themes)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.advance(30_000)
  expect(themes.map((x) => JSON.parse(x))).toEqual([{ scene: 'neon-night', glass: { blur: 0, opacity: 0 } }])
  const scene = await $.ui.mount({ plugin: 'neon-band', surface: 'desktop', component: 'Backdrop', props: { scene: 'neon-night', plugin: 'neon-band', glass: false } } as never)
  expect((await scene.find({ type: 'Svg' }))?.props?.alt).toBe('City under the moon')
  await scene.unmount()
  await ui.unmount()
})

test('Locked Neon Night keeps its skyline even when mac-glas sets a theme', { plugins: [{ ...OTHER, name: 'mac-glas' }], options: { lockTheme: true } }, async ($, on) => {
  const seen: string[] = []
  engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), {}, () => NOW, seen)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(seen).toHaveLength(2)
  expect(seen.every(s => s.includes('neon-night'))).toBe(true)
})

for (const [name, plugins, options, asks, shows] of [
  ['with its plugin', { 'codex@openai-codex': true }, {}, 1, true],
  ['plugin switched off', { 'codex@openai-codex': false }, {}, 0, false],
  ['without its plugin', {}, {}, 0, false],
  ['bar switched off', { 'codex@openai-codex': true }, { codex: false }, 0, false],
] as const)
  test(`Codex, ${name}: ${shows ? 'asked once, bar below the cache' : 'not asked, no bar'}`, { options }, async ($, on) => {
    const store: Record<string, unknown> = {}
    const clock = mock.clock(on, { now: NOW })
    engine(on, () => ({ rateLimits: SAVED, context: { window: 200_000 } }), store, null)
    on('settings.read', () => ({ value: { enabledPlugins: plugins } }) as never)
    on('session.info', () => ({ value: { platform: 'linux' } }) as never)
    const opened: string[] = []
    let sent = ''
    let closed = 0
    on('process.open', (_, e) => (opened.push(e.argv.join(' ')), { value: { token: 'child', pid: 1 } }) as never)
    on('process.send', (_, e) => ((sent += e.text), { value: undefined }) as never)
    on('process.read', () => ({ value: { stream: 'stdout', text: `{"id":2,"result":{"rateLimits":{"primary":{"usedPercent":3,"resetsAt":${NOW / 1000 + 7230}},"secondary":null}}}\n` } }) as never)
    on('process.close', () => (closed++, { value: undefined }) as never)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    const ui = await $.ui.mount(BAND)
    await clock.advance(10)
    await new Promise((done) => setTimeout(done, 50))
    expect(opened).toEqual(asks ? ['codex app-server'] : [])
    const t = await line(ui)
    if (shows) {
      expect(sent).toContain('account/rateLimits/read')
      expect(closed >= 1).toBe(true)
      expect(t).toContain('Codex 3% · 2 h 00')
      // The reading is shared: another chat within two minutes does not start Codex again.
      expect((store.codex as { limits: unknown[] }).limits).toHaveLength(1)
    } else expect(t).not.toContain('Codex')
    await ui.unmount()
  })
