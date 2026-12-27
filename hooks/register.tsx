// neon-band: band above the prompt with avatar, status (topic, plan, current step), limits, context, cache and a footer with live cost.
// On desktop the footer replaces Ponytail's own row, which only writes cost and time at the end of a turn and shows $0.00 until then.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { c } from './colors'
import { calmCrab, countAgent, CRAB_H, CRAB_START, crabSvg, moodOfTool, moveCrab, pokeCrab, shownMood } from './crab'
import { actionOf, AV_H, AV_W, avatarSvg, bandText, CACHE_TTL_MIN, cacheState, cardSvg, chatTip, chipOf, CODEX_ASK, codexBar, codexLimits, costText, dotsSvg, firstLine, fmtCountdown, fmtWhen, FULL, GIRL_START, iconSvg, judgeable, MOON_SVG, moveGirl, newestLimits, paceOf, parseTopic, petals, planFrom, ponyWarn, pulseSvg, savedLimits, statsH, statsSvg, STATS_W, statusLine, statusOf, tipSvg, topicPrompt, turnInfo, turnText, turnUsd, WHITE } from './logic'
import type { Icon, View } from './logic'
import { LOOK, OWN_LOOK, problems, SCENE, SCENE_ID } from './look'
import { cleanPath, ownScene, PHOTO_MAX, photoType } from './own'
import { photoScene, SCENE_SVG } from './scene'
import { languageOf, speak, t } from './texts'
import type { Mood } from '../types'

// Start of the main loop's last request: the cache lifetime runs from here.
const cacheAt = atom({ plugin: 'neon-band', key: 'cacheAt' } as const, 0)
// Account limits last measured, from $.store; loaded at the start and every minute, so drawing never waits for storage.
const lastLimits = atom({ plugin: 'neon-band', key: 'limits' } as const, [])
// Codex's limits, also from $.store. Empty without its plugin: then there is no bar.
const codex = atom({ plugin: 'neon-band', key: 'codex' } as const, [])
// Context of the last answer in the running turn: $.session.usage() only measures again at the end of the turn (session.measure).
const stepCtx = atom({ plugin: 'neon-band', key: 'stepCtx' } as const, null)
// Status line: topic (Haiku, otherwise first line of the message), plan from update_plan/TodoWrite, current tool call.
const topic = atom({ plugin: 'neon-band', key: 'topic' } as const, null)
const plan = atom({ plugin: 'neon-band', key: 'plan' } as const, [])
const doing = atom({ plugin: 'neon-band', key: 'doing' } as const, null)
// Running or last turn, for cost and duration in the footer.
const turn = atom({ plugin: 'neon-band', key: 'turn' } as const, null)
// The crab on the divider: mood and position.
const crab = atom({ plugin: 'neon-band', key: 'crab' } as const, CRAB_START)
// The girl's pace and how far her motion has run.
const girl = atom({ plugin: 'neon-band', key: 'girl' } as const, GIRL_START)
const ponyBand = { plugin: 'ponytail', key: 'band' } as const

// Pure decoration: if it fails, neither a tool call nor a turn may hang on it.
async function crabTo($: EngineInterface, mood: Mood) {
  try {
    const now = await $.clock.now()
    await update($, crab, (c) => moveCrab(c, mood, now))
  } catch {}
}
// Counted from the turns, because $.agent.list() leaves out the agents of a workflow. A stopped agent reports its end too.
async function agentTo($: EngineInterface, id: string, isRunning: boolean) {
  try {
    const now = await $.clock.now()
    await update($, crab, (c) => countAgent(c, id, isRunning, now))
  } catch {}
}
async function girlTo($: EngineInterface, working: boolean) {
  try {
    const now = await $.clock.now()
    await update($, girl, (g) => moveGirl(g, working, now))
  } catch {}
}

// Click on the line. The timer is not awaited, or the button would show a spinner for that long.
async function poke($: EngineInterface, isAsleep: boolean) {
  const now = await $.clock.now()
  const { poke } = await update($, crab, (c) => pokeCrab(c, isAsleep, now))
  if (poke) $.clock.after(poke.until - now + 20, async () => {
    const then = await $.clock.now()
    await update($, crab, (c) => calmCrab(c, then))
  })
}

// The limits belong to the account, and every open chat leaves its reading here.
async function loadLimits($: EngineInterface) {
  const saved = await $.store.get('limits')
  // Expired ones stay in: drawing turns them into "–" instead of a missing row.
  await update($, lastLimits, () => savedLimits(saved, 0))
}

// The same for Codex, with the time of the reading; null without its plugin.
async function loadCodex($: EngineInterface) {
  const plugins = await $.settings.read({ key: 'enabledPlugins' })
  if (!Object.entries(plugins ?? {}).some(([id, isOn]) => id.startsWith('codex@') && isOn)) return null
  const saved = (await $.store.get('codex')) as { at?: number; limits?: unknown } | undefined
  const limits = savedLimits(saved?.limits, 0)
  await update($, codex, () => limits)
  return { at: Number(saved?.at) || 0, limits }
}

// Codex answers itself, with its own sign-in: this starts it for about a second. Every two minutes at most, no matter how many chats are open.
async function askCodex($: EngineInterface) {
  const [saved, now] = await Promise.all([loadCodex($), $.clock.now()])
  if (!saved || now - saved.at < 120_000) return
  await $.store.set('codex', { ...saved, at: now })
  const { platform } = await $.session.info()
  const { token } = await $.process.open({ argv: [...(platform === 'windows' ? ['cmd', '/c'] : []), 'codex', 'app-server'], cwd: await homeOf($) })
  // Closing also ends a read that is still waiting.
  const close = () => $.process.close({ token }).catch(() => {})
  $.clock.after(15_000, close)
  try {
    await $.process.send({ token, text: CODEX_ASK })
    for (let out = ''; ; ) {
      const piece = await $.process.read({ token })
      if ('exit' in piece) return
      if (piece.stream === 'stdout' && 'text' in piece) out += piece.text
      const limits = codexLimits(out)
      if (!limits) continue
      await $.store.set('codex', { at: now, limits })
      return void (await update($, codex, () => limits))
    }
  } finally {
    await close()
  }
}

// Topic and cache time of the chat from $.store; whatever the band already shows stays.
async function loadChat($: EngineInterface) {
  const id = await $.session.id()
  const [at, top] = await Promise.all([$.store.get(`cache:${id}`), $.store.get(`topic:${id}`)])
  // parseTopic here too: older versions saved whole sentences from Haiku as the topic.
  if (typeof top === 'string') await update($, topic, (old) => old ?? parseTopic(top))
  const n = Number(at)
  if (n > 0) await update($, cacheAt, (old) => old || n)
}

// Chats idle for 30 days give up topic and cache time: every step of every chat rewrites the whole file, so it must not grow forever.
async function forgetOld($: EngineInterface) {
  const [keys, now] = await Promise.all([$.store.keys(), $.clock.now()])
  for (const key of keys.filter((k) => k.startsWith('cache:'))) {
    if (Number(await $.store.get(key)) > now - 30 * 24 * 3_600_000) continue
    await $.store.delete(key)
    await $.store.delete(key.replace('cache:', 'topic:'))
  }
}

// She moves from the start; if the app only reloads the mod, she simply carries on.
async function wakeGirl($: EngineInterface) {
  const now = await $.clock.now()
  await update($, girl, (g) => (g.since ? g : { ...g, since: now }))
}

// Haiku names the topic alongside sending: the prompt does not wait for it.
let asked = 0
let answered = 0
async function askTopic($: EngineInterface, text: string) {
  const n = ++asked
  const id = await $.session.id()
  const r = await $.model.complete({ model: 'haiku', system: t.topicSystem, prompt: topicPrompt(text), maxTokens: 30, effort: 'low', timeoutMs: 10_000 })
  const found = r.isAnswered ? parseTopic(r.text) : null
  // If a /clear came in between, the answer belongs to the old chat; if a newer topic is already there, it is outdated.
  if (!found || (await $.session.id()) !== id || n < answered) return
  answered = n
  await update($, topic, () => found)
  await $.store.set(`topic:${id}`, found)
}

// Windows sets neither LC_ALL nor LANG, macOS does not for apps started from Finder. Both answer with the language as the last word.
async function systemLocale($: EngineInterface) {
  const { platform } = await $.session.info()
  const argv = platform === 'windows' ? ['reg', 'query', 'HKCU\\Control Panel\\International', '/v', 'LocaleName'] : platform === 'macos' ? ['defaults', 'read', '-g', 'AppleLocale'] : null
  return argv ? (await $.process.run(argv)).stdout.trim().split(/\s+/).pop() : undefined
}

const homeOf = async ($: EngineInterface) => (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))

type Field = 'avatar' | 'panel' | 'background'
const isField = (x: string): x is Field => ['avatar', 'panel', 'background'].includes(x)

// Reads a custom picture and gets it ready to draw. If that fails, the error says why in one sentence.
async function loadOwn($: EngineInterface, field: Field, typed: string): Promise<{ file: string; svg: string }> {
  if (field === 'background' && typed === 'none') return { file: typed, svg: typed }
  const path = cleanPath(typed, await homeOf($))
  const name = path.split(/[\\/]/).pop()!
  const type = photoType(path)
  const { size, realPath: file = path } = await $.fs.stat(path, { resolve: true }).catch(() => {
    throw new Error(t.notFound(path))
  })
  if (field === 'background') {
    const svg = type === 'image/svg+xml' ? ownScene(await $.fs.read(file)) : null
    if (!svg) throw new Error(t.badBackdrop(name))
    return { file, svg }
  }
  if (!type) throw new Error(t.badPhoto(name))
  if (size > PHOTO_MAX) throw new Error(t.bigPhoto(name))
  const src = `data:${type};base64,${(await $.fs.read(file, { as: 'bytes' })).base64}`
  return { file, svg: field === 'panel' ? photoScene(src) : src }
}

// Ponytail rewrites its board after every turn; this only opens the finished file.
async function openBoard($: EngineInterface) {
  const home = await homeOf($)
  const file = `${(await $.env.get('XDG_CONFIG_HOME')) ?? `${home}/.config`}/ponytail/band/board.html`
  if (!(await $.fs.exists(file))) return $.ui.toast(t.noBoard)
  const { platform } = await $.session.info()
  const opener = platform === 'macos' ? ['open'] : platform === 'windows' ? ['cmd', '/c', 'start', ''] : ['xdg-open']
  // If the command is missing, the call throws; the hint should appear then too.
  const isOpen = await $.process.run([...opener, file]).then((r) => r.exitCode === 0, () => false)
  if (!isOpen) $.ui.toast(t.boardFailed)
}

export const register: Register = (on, options) => {
  const { language } = options
  const isFixed = language === 'de' || language === 'en'
  if (isFixed) speak(language)
  // Custom pictures, ready to draw: loaded at the start, changed by the /neon-band command. $.store only holds their paths.
  const own: Partial<Record<Field, string>> = {}
  let withCodex = false
  const look = () => {
    if (own.background === 'none') return { colors: LOOK.colors }
    // Always a scene, even if the app is slow to ask for it: over any other kind of backdrop it keeps the area around the prompt opaque, as a dark block.
    return own.background ? OWN_LOOK : LOOK
  }
  // Last message sent before there was a surface that could show a topic.
  let unnamed: string | null = null
  // Every image already has a rule for reduced motion; without animations it always applies, for stats and icons also while idle.
  const pic = (svg: string, moves = true) => (options.animations === false || !moves ? svg.replaceAll('@media(prefers-reduced-motion:reduce)', '@media all') : svg)

  on('session.start', async ($, e, next) => {
    if (!isFixed) {
      speak(languageOf((await $.env.get('LC_ALL')) || (await $.env.get('LANG')) || (await systemLocale($).catch(() => undefined))))
      // The band may already be there, still with the English texts.
      $.ui.invalidate('ui.render')
    }
    // Times left (5h window, cache) count down by the minute, and other chats use up the limits too.
    $.clock.every(60_000, async () => {
      await loadLimits($).catch(() => {})
      if (withCodex) await loadCodex($).catch(() => {})
      $.ui.invalidate('ui.render')
    })
    const unpainted = problems.find((line) => line.startsWith("Desktop won't paint"))
    if (unpainted) $.ui.toast(unpainted)
    const pictures = async () => {
      const saved = await $.store.get('pictures')
      if (!saved || typeof saved !== 'object') return
      await Promise.all(Object.entries(saved).map(async ([field, file]) => {
        if (!isField(field) || typeof file !== 'string') return
        // If the file is gone by now, a hint says so and the built-in picture is back.
        await loadOwn($, field, file).then(({ svg }) => (own[field] = svg), (e: Error) => $.ui.toast(e.message))
      }))
      $.ui.invalidate('ui.render')
    }
    // Pictures first, then the look: otherwise the skyline would flash up at the start. Broken storage must not hold up the start.
    // Agents counted before a restart never report their end.
    const noAgents = update($, crab, ({ agents, moved, ...rest }) => rest)
    await Promise.all([pictures(), loadLimits($), loadChat($), wakeGirl($), noAgents].map((p: Promise<unknown>) => p.catch(() => {})))
    if (options.theme !== false) await $.theme.set(look())
    // Runs on the side, the start does not wait for it.
    void forgetOld($).catch(() => {})
    await $.command.register({ name: 'neon-band', description: t.changeLook, argumentHint: 'avatar | panel | background' })
    return next(e)
  })

  // Change pictures from the chat at any time: applies here at once and in every session from the next start.
  on('command.run', { command: 'neon-band' }, async ($, e) => {
    const [, field = '', typed = ''] = /^(\S*)\s*([\s\S]*)$/.exec(e.args.trim()) ?? []
    if (!isField(field)) return { text: t.usage }
    const isBuiltIn = !typed || (field === 'background' && (typed === 'night' || typed === 'petals'))
    try {
      const picture = isBuiltIn ? undefined : await loadOwn($, field, typed)
      const saved = await $.store.get('pictures')
      await $.store.set('pictures', { ...(saved && typeof saved === 'object' ? saved : {}), [field]: picture?.file ?? null })
      own[field] = picture?.svg
    } catch (error) {
      return { text: error instanceof Error ? error.message : String(error) }
    }
    if (field === 'background' && options.theme === false) return { text: t.lookOff }
    if (field === 'background') await $.theme.set(look())
    $.ui.invalidate('ui.render')
    return { text: t.saved }
  })

  // /clear starts a new chat without session.start: topic, plan, cache, context and turn belong to the old one.
  on('session.end', async ($, e, next) => {
    unnamed = null
    await Promise.all([update($, topic, () => null), update($, plan, () => []), update($, doing, () => null), update($, cacheAt, () => 0), update($, stepCtx, () => null), update($, turn, () => null), update($, crab, () => CRAB_START), girlTo($, false)])
    return next(e)
  })

  // There is no session.start after /resume in the terminal either.
  on('session.load', async ($, e, next) => {
    const r = await next(e)
    await loadChat($).catch(() => {})
    return r
  })

  // The app may only attach after the first message.
  on('session.attach', ($, e, next) => {
    if (unnamed) void askTopic($, unnamed).catch(() => {})
    unnamed = null
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId) return next(e)
    const args = e as unknown as Record<string, unknown>
    if (e.tool === 'TodoWrite' || e.tool.startsWith('mcp__ccd_turn__')) await update($, plan, (old) => planFrom(old, e.tool, args))
    const a = actionOf(e.tool, args)
    if (a) await update($, doing, () => a)
    const mood = moodOfTool(e.tool)
    if (mood) await crabTo($, mood)
    const r = await next(e)
    if (mood && (r.deny !== undefined || r.isError)) await crabTo($, 'oops')
    return r
  })

  // Draw new readings (limits, context, cost) at once, not at the next minute.
  on('session.measure', async ($, e, next) => {
    // Only genuinely new readings: after /clear the old limits are still here and would overwrite the newer ones of another chat.
    if (e.rateLimits.length && e.changed.includes('rateLimits')) {
      await update($, lastLimits, () => e.rateLimits)
      await $.store.set('limits', e.rateLimits).catch(() => {})
    }
    // From now on usage().context is fresh again (after compacting too).
    await update($, stepCtx, () => null)
    $.ui.invalidate('ui.render')
    return next(e)
  })

  if (options.theme !== false) on('theme.set', (_, e, next) => {
    return next(options.lockTheme === true && next.origin.plugin !== 'neon-band' ? look() : e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== SCENE_ID || (e.props.plugin !== 'neon-band' && options.lockTheme !== true)) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={pic(own.background ?? SCENE)} alt={own.background ? t.ownBackdrop : t.night} isInteractive />
  })

  on('prompt.submit', async ($, e, next) => {
    // Messages added mid-turn and slash commands do not get a new topic.
    if (e.turnId || e.isMeta || !judgeable(e.text)) return next(e)
    const text = e.text
    // A finished plan belongs to the last task, not to the new one.
    await update($, plan, (old) => (old.length && old.every((s) => s.status === 'completed') ? [] : old))
    await update($, topic, (old) => old ?? firstLine(text))
    // When turned off, the first line stays and no message goes to Haiku.
    if (options.topics === false) return next(e)
    // Without a surface (claude -p) nobody sees the topic.
    if ((await $.session.surfaces()).length) void askTopic($, text).catch(() => {})
    else unnamed = text
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId) await agentTo($, e.agentId, true)
    else {
      const [startedAt, usage] = await Promise.all([$.clock.now(), $.session.usage()])
      await Promise.all([crabTo($, 'think'), girlTo($, true)])
      await update($, turn, () => ({ startedAt, baseUsd: usage.cost?.usd ?? 0, ms: null, usd: null }))
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.step', async function* ($, e, next) {
    if (e.agentId) return yield* next(e)
    // New request: the last tool call is over, Claude is thinking.
    await update($, doing, () => null)
    // It shows the shock of an error until the next tool runs; otherwise nobody would see it.
    if ((await read($, crab)).mood !== 'oops') await crabTo($, 'think')
    const startedAt = await $.clock.now()
    const r = yield* next(e)
    const u = r.usage
    if (u) {
      // Atoms redraw the band at once, in the middle of the turn.
      await update($, cacheAt, () => startedAt)
      await update($, stepCtx, () => u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens)
      // Also in $.store, so the cache time survives a restart of the app; the turn does not wait for it.
      void $.session.id().then((id) => $.store.set(`cache:${id}`, startedAt)).catch(() => {})
    }
    return r
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId) await agentTo($, e.agentId, false)
    else {
      await Promise.all([crabTo($, e.reason === 'answer' ? 'cheer' : 'idle'), girlTo($, false)])
      const usd = (await $.session.usage()).cost?.usd ?? null
      // Nobody reports the last plan step as done: the app ticks it off when the turn ends normally, so the band does too.
      if (e.reason === 'answer') await update($, plan, (old) => (old.some((s) => s.status === 'pending') ? old : old.map((s) => ({ ...s, status: 'completed' as const }))))
      await Promise.all([update($, doing, () => null), update($, turn, (t) => (t ? { ...t, ms: e.durationMs, usd: turnUsd(t, usd) } : null))])
      $.ui.invalidate('ui.render')
      // Claude may just have used Codex.
      if (withCodex) void askCodex($).catch(() => {})
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // Ponytail's row is part of our footer. Desktop only, elsewhere we draw no footer.
  on('ui.render', { component: 'AbovePromptList' }, ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const rows = e.props.rows.filter((r) => r.plugin !== 'ponytail')
    return next(rows.length === e.props.rows.length ? e : { ...e, props: { ...e.props, rows } })
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    // Asked from here and not at the start: without a surface (claude -p) nobody sees the bar.
    if (options.codex !== false && !withCodex) {
      withCodex = true
      $.clock.after(0, () => askCodex($).catch(() => {}))
    }

    const [model, usage, now, last, kept, codexKept, live, top, steps, act, lastTurn, pony, crabNow, kind] = await Promise.all([$.session.model(), $.session.usage(), $.clock.now(), read($, cacheAt), read($, lastLimits), read($, codex), read($, stepCtx), read($, topic), read($, plan), read($, doing), read($, turn), $.state.get(ponyBand).then((r) => r.value), read($, crab), read($, girl)])
    // Without an own reading (new chat before the first answer) only the saved ones, visibly marked as old.
    const stale = !usage.rateLimits.length
    const known = newestLimits(usage.rateLimits, kept)
    const limits = savedLimits(known, now)
    const five = limits.find((r) => r.kind === 'five_hour')
    const week = limits.find((r) => r.kind === 'seven_day')
    const weekResetMs = week?.resetsAt ? Date.parse(week.resetsAt) : NaN
    // No pace forecast from old values.
    const pace = week && !stale && !isNaN(weekResetMs) ? paceOf(week.percentUsed, weekResetMs, now) : null
    // The engine knows expiry and duration exactly; the saved start only counts after a restart, before the first answer.
    const pc = usage.promptCache
    const ttl = pc?.ttl === '5m' ? 5 : CACHE_TTL_MIN
    const cache = cacheState(pc ? (pc.expiresAt ? pc.expiresAt - ttl * 60_000 : 0) : last, now, ttl)
    const usd = usage.cost?.usd ?? null
    const ctxTokens = live ?? usage.context.tokens ?? null
    const ctx = live != null && usage.context.window > 0 ? Math.round((live / usage.context.window) * 100) : (usage.context.percent ?? null)
    // Cold cache or full chat, but not while Claude is working.
    const warn = e.props.isWorking ? null : chatTip(cache.kind, cache.left, ctxTokens, ctx)
    const v: View = {
      model,
      hasFive: known.some((r) => r.kind === 'five_hour'),
      five: five?.percentUsed ?? null,
      week: week?.percentUsed ?? null,
      ctx,
      ctxTokens,
      fiveLeft: five?.resetsAt ? fmtCountdown(Date.parse(five.resetsAt) - now) : null,
      weekReset: week?.resetsAt ? fmtWhen(week.resetsAt) : null,
      ahead: pace?.ahead ?? null,
      emptyAt: pace?.emptyAt ? fmtWhen(new Date(pace.emptyAt).toISOString()) : null,
      atReset: pace?.atReset ?? null,
      cache,
      codex: codexBar(codexKept, now),
      usd,
      turn: turnInfo(lastTurn, usd, now),
      warn,
      status: statusOf(top, steps, act, e.props.isWorking),
      working: e.props.isWorking,
      stale: stale && limits.length > 0,
    }

    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    if (e.surface === 'desktop' && 'Svg' in ui) {
      const { Button, Svg } = ui
      const chip = chipOf(!!v.warn, v.working)
      const st = v.status
      const note = pony ? ponyWarn(pony) : null
      const agents = crabNow.agents?.length ?? 0
      const mood = shownMood(crabNow, v.working, cache.kind === 'cold', !!v.warn)
      const turnLine = v.turn && turnText(v.turn)
      // An empty, freely placed child lifts its Box above the background images before it (the app then gives it a layer of its own).
      const lift = <Box position="absolute" />
      // Own colors on every button: the card is always dark, and the app's normal button colors would be unreadable on it in the light theme.
      const action = (key: Icon, color: string, text: string, onPress: () => unknown) => (
        <Button key={key} plain label={text} onPress={async () => void (await onPress())}>
          <Box key={`${key}-box`} flexDirection="row" alignItems="center" gap="xs" paddingX="md" paddingY="xs" backgroundColor={c.button} borderStyle="round" borderColor={c.edge} hover={{ backgroundColor: c.hover, borderColor: c.main }}>
            <Svg source={pic(iconSvg(key, color), v.working)} alt="" width={16} height={16} />
            <Text weight="semibold" color={WHITE}>{text}</Text>
          </Box>
        </Button>
      )
      // Avatar and stats have a fixed width, the speech bubble between them grows; when it gets too tight, the stats move to the next line.
      // Wrap all texts instead of cutting them off: unwrapped text makes the bubble wider than the band and pushes the stats out on the right.
      return (
        <Box flexDirection="column" width="100%">
          <Box position="absolute" top={0} left={0} right={0} bottom={0} flexDirection="column">
            <Svg source={pic(cardSvg(kind))} alt="" width={FULL} height={FULL} />
          </Box>
          <Box flexDirection="column">
            {lift}
            <Box flexDirection="column">
              <Box position="absolute" top={0} left={0} right={0} bottom={0} flexDirection="column">
                <Svg source={pic(own.panel ?? SCENE_SVG)} alt="" width={FULL} height={FULL} />
              </Box>
              <Box flexDirection="column">
                {lift}
                <Box flexDirection="row" flexWrap="wrap" alignItems="center" justifyContent="center" columnGap="lg" rowGap="sm" paddingX="lg" paddingTop="md">
                  <Box flexDirection="row" alignItems="center" flexGrow={1} flexShrink={1} width={46} gap="sm">
                    <Box flexShrink={0}>
                      <Svg source={pic(avatarSvg(v, kind, own.avatar))} alt={own.avatar ? t.avatar : 'Nazuna'} width={AV_W} height={AV_H} />
                    </Box>
                    {/* Reversed row: the tip is drawn after the bubble and so covers its border. */}
                    <Box flexDirection="row-reverse" alignItems="center" flexGrow={1} flexShrink={1} width={20}>
                      <Box flexGrow={1} flexShrink={1} width={18} flexDirection="column" paddingX="lg" paddingY="md" backgroundColor={c.bubble} borderStyle="round" borderColor={c.line}>
                        <Box position="absolute" top={0} right={0.6}>
                          <Svg source={pic(MOON_SVG)} alt="" width={56} height={48} />
                        </Box>
                        <Box flexDirection="column" gap="xs">
                          {lift}
                          <Box flexDirection="row" alignItems="center" gap="xs">
                            <Svg source={pic(pulseSvg(chip.color, v.working))} alt="" width={16} height={16} />
                            <Text weight="bold" color={chip.color}>{chip.label}</Text>
                            {agents > 0 && <Text color={c.soft} wrap="truncate-end">· {t.agents(agents)}</Text>}
                          </Box>
                          <Text weight="bold" size="heading" color={WHITE} wrap="wrap" maxLines={2}>{st.topic ?? (st.step || st.now ? t.noTopic : t.hello)}</Text>
                          {st.step && (
                            <Text color={c.soft} wrap="wrap" maxLines={2}>
                              <Text color={c.second}>{petals(st)}</Text> {st.step}
                            </Text>
                          )}
                          {st.now && (
                            <Box flexDirection="row" alignItems="center" gap="xs">
                              <Text color={c.high} wrap="truncate-end">{st.now.replace(/ …$/, '')}</Text>
                              <Box flexShrink={0}>
                                <Svg source={pic(dotsSvg())} alt="" width={20} height={8} />
                              </Box>
                            </Box>
                          )}
                          {v.warn && <Text color="#ffcf70" wrap="wrap">{v.warn.text}</Text>}
                        </Box>
                      </Box>
                      <Box flexShrink={0} marginRight={-0.2}>
                        {lift}
                        <Svg source={tipSvg()} alt="" width={15} height={24} />
                      </Box>
                    </Box>
                  </Box>
                  <Box flexShrink={0}>
                    <Svg source={pic(statsSvg(v), v.working)} alt={bandText(v)} width={STATS_W} height={statsH(v)} />
                  </Box>
                </Box>
                <Button key="crab" plain label={t.pokeCrab} onPress={() => poke($, mood === 'sleep')}>
                  <Svg source={pic(crabSvg(crabNow, mood))} alt="" width={FULL} height={CRAB_H} />
                </Button>
              </Box>
            </Box>
            <Box flexDirection="column" gap="sm" paddingX="lg" paddingTop="sm" paddingBottom="md">
              <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap="md" rowGap="xs">
                <Box flexDirection="row" alignItems="center" gap="xs">
                  <Svg source={pic(iconSvg('coins', c.second), v.working)} alt="" width={18} height={18} />
                  <Text weight="bold" size="heading" tabular color={c.main}>
                    {v.usd !== null && <Text color={c.second}>≈ </Text>}
                    {costText(v.usd).replace('≈ ', '')}
                  </Text>
                </Box>
                {turnLine && (
                  <Text tabular color={c.soft}>
                    {turnLine.label} <Text weight="semibold" color={WHITE}>{turnLine.usd}</Text> · {turnLine.time}
                  </Text>
                )}
                {note && <Text color="#f2a07a">{note}</Text>}
              </Box>
              {pony && (
                <Box flexDirection="row" flexWrap="wrap" gap="xs">
                  {action('review', c.main, 'Review', () => $.command.run({ command: 'ponytail:ponytail-review', args: '' }))}
                  {action('audit', c.second, 'Audit', () => $.command.run({ command: 'ponytail:ponytail-audit', args: '' }))}
                  {action('board', c.main, 'Board', () => openBoard($))}
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      )
    }
    const line = statusLine(v.status)
    return (
      <Box flexDirection="column">
        <Text wrap="truncate-end">{bandText(v)}</Text>
        {line && <Text wrap="truncate-end">{line}</Text>}
      </Box>
    )
  })
}
