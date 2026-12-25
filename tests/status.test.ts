import { expect, test } from 'claude-code/testing'

import { actionOf, firstLine, judgeable, parseTopic, petals, planFrom, statusLine, statusOf } from '../hooks/logic'
import { speak } from '../hooks/texts'

const PLAN = 'mcp__ccd_turn__update_plan'
speak('en')

test('Plan: items, advance, done/start, TodoWrite and wrap_up', () => {
  let p = planFrom([], PLAN, { items: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'pending' }, { content: 'C', status: 'broken' }, { nope: 1 }] })
  expect(p.map((s) => s.status)).toEqual(['in_progress', 'pending', 'pending'])
  p = planFrom(p, PLAN, { advance: true })
  expect(statusLine(statusOf(null, p, null, true))).toBe('Step 2/3: B · thinking …')
  expect(petals(statusOf(null, p, null, true))).toBe('✿❀❀')
  p = planFrom(p, PLAN, { done: [2], start: 3 })
  expect(statusLine(statusOf(null, p, 'reading a.ts', true))).toBe('Step 3/3: C · reading a.ts')
  expect(statusLine(statusOf('Band', planFrom(p, 'mcp__ccd_turn__wrap_up', {}), null, false))).toBe('Band · Plan done (3/3)')
  expect(planFrom([], 'TodoWrite', { todos: [{ content: 'X', status: 'completed', activeForm: 'x' }] })[0]?.status).toBe('completed')
  // Without topic and plan the line stays empty instead of making something up.
  expect(statusLine(statusOf(null, [], null, false))).toBe('')
})

test('Action per tool, stand-in topic from the first line', () => {
  expect(actionOf('Edit', { file_path: '/a/b/register.tsx' })).toBe('writing register.tsx')
  expect(actionOf('Read', { file_path: 'C:\\Users\\x\\proj\\foo.ts' })).toBe('reading foo.ts')
  expect(actionOf('Bash', { command: 'ls', description: 'Running the tests' })).toBe('Running the tests')
  expect(actionOf('mcp__blender__look', {})).toBe('using blender')
  // Connectors from claude.ai are named by their UUID in the app.
  expect(actionOf('mcp__9afbf053-57f2-440d-8aad-f26189de518a__query-docs', {})).toBe('using query-docs')
  expect(actionOf(PLAN, {})).toBe(null)
  expect(actionOf('AskUserQuestion', {})).toBe('waiting for your answer')
  expect(firstLine('\n# Handoff: neon-band\nmore')).toBe('Handoff: neon-band')
  expect(firstLine('<pasted_content id="7f">\nTypeError in band.tsx\n</pasted_content id="7f">\nfix this')).toBe('TypeError in band.tsx')
  expect(firstLine('<pasted_content id="7f"></pasted_content>')).toBe(null)
})

test('Topic: sentences about the message and automatic notices are not a topic', () => {
  expect(parseTopic('Die Nachricht enthält kein erkennbares Thema.')).toBe(null)
  expect(parseTopic('Das Thema ist: Passwort ändern')).toBe('Passwort ändern')
  expect(judgeable('<task-notification>\nfertig')).toBe(false)
  expect(judgeable('<pasted_content id="1">x</pasted_content>')).toBe(true)
  // "No …" and HTML at the start are real tasks, "no topic" is not.
  expect(['Kein Ton im Spiel', 'No sound in game'].map(parseTopic)).toEqual(['Kein Ton im Spiel', 'No sound in game'])
  expect(['Kein Thema erkennbar', 'Kein klares Thema', 'Kein konkreter Auftrag', 'No clear topic'].map(parseTopic)).toEqual([null, null, null, null])
  expect(['<div class="x">\nslides down', '<button>Go</button> does nothing', '<h1>Title</h1> too big'].map(judgeable)).toEqual([true, true, true])
  // A file dragged into the input field is a path at the start.
  expect(['/home/u/image.png is distorted', '/tmp/a.log\nwhat does this mean?'].map(judgeable)).toEqual([true, true])
  expect(['/ponytail:ponytail-audit', '/neon-band avatar /home/u/ich.png', '/'].map(judgeable)).toEqual([false, false, false])
  expect(['<system-reminder>x', '<local-command-stdout>x', '<channel source="chat">x', '/clear', ' '].map(judgeable)).toEqual([false, false, false, false, false])
})
