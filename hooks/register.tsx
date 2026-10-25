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

// The desktop draws the bar as an image, so it takes fixed colors, not the theme's.
const BAR_PX = { min: 24, max: 120, height: 6 }
const BAR_FILL = { claude: '#D97757', warning: '#E0A030', error: '#D9443B', subtle: '#8A8A8A' }

// The bars take what one third of the band leaves after the longest label and the
// percent, so no text gets cut; a cell is a code-font character, about 7 px.
const barPx = (columns: number) =>
  Math.max(BAR_PX.min, Math.min(BAR_PX.max, (Math.floor(columns / 3) - 'Session'.length - 12) * 7))

const barSvg = (percent: number, color: keyof typeof BAR_FILL, width: number) => {
  const { height } = BAR_PX
  const r = height / 2
  const filled = (percent / 100) * width

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<clipPath id="c"><rect width="${width}" height="${height}" rx="${r}"/></clipPath>` +
    `<g clip-path="url(#c)">` +
    `<rect width="${width}" height="${height}" fill="#8A8A8A" fill-opacity="0.25"/>` +
    `<rect width="${filled}" height="${height}" fill="${BAR_FILL[color]}"/>` +
    `</g></svg>`
  )
}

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

  return hours < 48 ? ` ↻${hours}h` : ` ↻${Math.round(hours / 24)}d`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'usagebar',
      description: 'Show or hide the usage bar above the prompt',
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

    return { text: shown ? 'Usage bar on.' : 'Usage bar off.' }
  })

  on('session.measure', async ($, e, next) => {
    await refresh($)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, isShown))) {
      return next(e)
    }

    const u = await read($, usage)
    const meters: [string, Meter | null | undefined][] = [
      ['Context', u?.context],
      ['Session', u?.session],
      ['Week', u?.weekly],
    ]

    const columns = e.props.bodyColumns || e.viewport?.columns || 90

    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Box, Text, Svg } = $.ui.resolve(e)

      return (
        <Box flexDirection="row" justifyContent="space-between" width="100%" paddingY={0}>
          {meters.map(([label, m]) => (
            <Box key={label} flexDirection="row" alignItems="center" gap={1} flexShrink={1}>
              <Text size="footnote" dimColor>
                {label}
              </Text>
              <Svg
                source={barSvg(
                  m ? clamp(m.percent) : 0,
                  m ? colorFor(m.percent) : 'subtle',
                  barPx(columns),
                )}
                alt={m ? `${label} ${Math.round(m.percent)}%` : `${label} unknown`}
                width={barPx(columns)}
                height={BAR_PX.height}
              />
              <Text size="footnote" tabular wrap="truncate">
                <Text dimColor={!m}>{m ? `${Math.round(m.percent)}%` : '–'}</Text>
                <Text dimColor>{m ? resetLabel(m.resetsAt) : ''}</Text>
              </Text>
            </Box>
          ))}
        </Box>
      )
    }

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
}
