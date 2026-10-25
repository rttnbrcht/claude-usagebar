import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionUsage } from 'claude-code'

import type { Meter, Usage } from '../types'

const isShown = atom({ plugin: 'usagebar', key: 'isShown' } as const, false)
const usage = atom({ plugin: 'usagebar', key: 'usage' } as const, null)

const toUsage = (u: SessionUsage): Usage => {
  const limit = (kind: string): Meter | null => {
    const found = u.rateLimits.find(one => one.kind === kind)

    return found ? { percent: found.percentUsed, resetsAt: found.resetsAt } : null
  }

  return {
    context: u.context.percent === undefined ? null : { percent: u.context.percent },
    session: limit('five_hour'),
    weekly: limit('seven_day'),
  }
}

const refresh = async ($: EngineInterface) => {
  const u = toUsage(await $.session.usage())
  await update($, usage, () => u)
}

const clamp = (percent: number) => Math.max(0, Math.min(100, percent))

const filledOf = (percent: number, width: number) =>
  Math.round((clamp(percent) / 100) * width)

// Room for a bar in one third of the band, after its label, percent and reset.
const barWidth = (columns: number, label: string) =>
  Math.max(4, Math.floor(columns / 3) - label.length - 14)

const colorFor = (percent: number) =>
  percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'claude'

const resetLabel = (iso?: string) => {
  if (!iso) {
    return ''
  }
  const ms = new Date(iso).getTime() - Date.now()
  if (!(ms > 0)) {
    return ''
  }
  const minutes = Math.round(ms / 60000)
  if (minutes < 60) {
    return ` ↻${minutes}m`
  }
  const hours = Math.round(minutes / 60)

  return hours < 48 ? ` ↻${hours}u` : ` ↻${Math.round(hours / 24)}d`
}

const readMeters = async ($: EngineInterface) => {
  const u = await read($, usage)
  const meters: [string, Meter | null | undefined][] = [
    ['Context', u?.context],
    ['Sessie', u?.session],
    ['Week', u?.weekly],
  ]

  return meters
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'usagebar',
      description: 'Toon of verberg de usage-balk boven het invoerveld',
    })
    if ((await $.store.get('isShown')) === true) {
      await update($, isShown, () => true)
    }
    await refresh($)

    return next(e)
  })

  on('command.run', { command: 'usagebar' }, async $ => {
    const shown = !(await read($, isShown))
    await update($, isShown, () => shown)
    await $.store.set('isShown', shown)
    if (shown) {
      await refresh($)
    }

    return { text: shown ? 'Usage-balk aan.' : 'Usage-balk uit.' }
  })

  on('session.measure', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // On the desktop the band sits in a grey frame; the hint line below has none.
    const isGraphical = e.surface === 'desktop' || e.surface === 'vscode'
    if (isGraphical || e.props.hasSurvey || !(await read($, isShown))) {
      return next(e)
    }

    const meters = await readMeters($)
    const columns = e.props.bodyColumns || e.viewport?.columns || 90

    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" width="100%">
        {meters.map(([label, m]) => {
          const width = barWidth(columns, label)
          const filled = m ? filledOf(m.percent, width) : 0

          return (
            <Box key={label} width="33%" flexShrink={1}>
              <Text wrap="truncate">
                <Text dimColor>{label} </Text>
                <Text color={m ? colorFor(m.percent) : 'subtle'}>{'━'.repeat(filled)}</Text>
                <Text dimColor>{'─'.repeat(width - filled)}</Text>
                <Text dimColor={!m}> {m ? `${Math.round(m.percent)}%` : '–'}</Text>
                <Text dimColor>{m ? resetLabel(m.resetsAt) : ''}</Text>
              </Text>
            </Box>
          )
        })}
      </Box>
    )
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const isGraphical = e.surface === 'desktop' || e.surface === 'vscode'
    if (!isGraphical || !(await read($, isShown))) {
      return next(e)
    }

    const meters = await readMeters($)
    const columns = e.viewport?.columns || 90

    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="row" justifyContent="space-between" width="100%" paddingY={0}>
        {meters.map(([label, m]) => {
          const width = barWidth(columns, label)
          const filled = m ? filledOf(m.percent, width) : 0

          return (
            <Box key={label} flexShrink={1}>
              <Text size="footnote" tabular wrap="truncate">
                <Text dimColor>{label} </Text>
                <Text size="caption" mono color={m ? colorFor(m.percent) : 'subtle'}>
                  {'█'.repeat(filled)}
                </Text>
                <Text size="caption" mono color="subtle">
                  {'█'.repeat(width - filled)}
                </Text>
                <Text dimColor={!m}> {m ? `${Math.round(m.percent)}%` : '–'}</Text>
                <Text dimColor>{m ? resetLabel(m.resetsAt) : ''}</Text>
              </Text>
            </Box>
          )
        })}
      </Box>
    )
  })
}
