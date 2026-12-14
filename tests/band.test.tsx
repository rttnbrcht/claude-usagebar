import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usagebar',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
    title: '',
    isFocused: false,
  },
} as const

test('the band shows the three meters on every surface, without percents', async ($, on) => {
  on('command.register', () => ({ value: { command: 'usagebar' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 42000, window: 100000, percent: 42 },
      rateLimits: [
        { kind: 'five_hour', percentUsed: 23, resetsAt: new Date(Date.now() + 3 * 3600e3).toISOString() },
        { kind: 'seven_day', percentUsed: 75 },
      ],
    },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({
    command: 'usagebar',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /Session/ }))?.text).toContain('Session')
    // The bars alone say how full a limit is: no percent figures.
    expect(await ui.find({ type: 'Text', text: /%/ })).toBeFalsy()
    if (surface === 'desktop') {
      // The desktop draws smooth bars, no block characters.
      expect(await ui.find({ type: 'Svg' })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /█/ })).toBeFalsy()
      // The reset shows as a drawn mark, not the ↻ character.
      expect(await ui.find({ type: 'Text', text: /↻/ })).toBeFalsy()
      expect((await ui.find({ type: 'Text', text: /^3h$/ }))?.text).toBe('3h')
    }
    await ui.unmount()
  }
})

test('context counts against the compaction window, as the app does', async ($, on) => {
  let asked: unknown
  on('command.register', () => ({ value: { command: 'usagebar' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('session.usage', (_, e) => {
    asked = e
    // 301K of a 1M model window is 30%; of the 400K compaction window, 75%.
    return {
      value: {
        startedAt: 0,
        context: { tokens: 301400, window: 1000000, percent: 30, breakdown: { percentage: 75 } },
        rateLimits: [],
      },
    }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({
    command: 'usagebar',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 100 },
  })

  expect(asked).toMatchObject({ breakdown: 'summary' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe('Context 75%')
  await ui.unmount()
})
