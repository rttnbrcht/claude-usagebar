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

const HINT = {
  plugin: 'usagebar',
  component: 'PromptHint',
  props: { isDraft: false, isWorking: false, hint: '' },
} as const

test('the meters show on the terminal and the desktop', async ($, on) => {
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

  // The terminal draws the band above the prompt; the desktop the hint line below.
  for (const site of [
    { ...BAND, surface: 'terminal' },
    { ...HINT, surface: 'desktop' },
  ] as const) {
    const ui = await $.ui.mount(site)
    expect((await ui.find({ type: 'Text', text: /42%/ }))?.text).toContain('42%')
    expect((await ui.find({ type: 'Text', text: /75%/ }))?.text).toContain('75%')
    await ui.unmount()
  }
})
