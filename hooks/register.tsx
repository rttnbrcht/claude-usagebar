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

  // Against the compaction window, as the app's context panel and /context count;
  // the model's whole window (the status line's figure) only without a breakdown.
  const percent = u.context.breakdown?.percentage ?? u.context.percent

  return {
    context: percent === undefined ? null : { percent },
    session: limit('five_hour'),
    weekly: limit('seven_day'),
  }
}

const refresh = async ($: EngineInterface) => {
  // `summary` estimates locally: no token-count requests.
  const u = toUsage(await $.session.usage({ breakdown: 'summary' }))
  await update($, usage, () => u)
}

const clamp = (percent: number) => Math.max(0, Math.min(100, percent))

const filledOf = (percent: number, width: number) =>
  Math.round((clamp(percent) / 100) * width)

// Room for a bar in one third of the band, after its label and reset.
const barWidth = (columns: number, label: string) =>
  Math.max(4, Math.floor(columns / 3) - label.length - 9)

const colorFor = (percent: number) =>
  percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'suggestion'

// The desktop draws the bar as an image, so it takes fixed colors, not the theme's.
// The markup has no viewBox: the image sizes it, and its parts are in percent, so
// the bar fills whatever its slot leaves, up to BAR_PX.max, with round ends at any width.
const BAR_PX = { max: 240, height: 6 }
// suggestion: the app's own accent blue (blue-450), as its plan usage bars use.
const BAR_FILL = { suggestion: '#2A78D6', warning: '#E0A030', error: '#D9443B', subtle: '#8A8A8A' }

const barSvg = (percent: number, color: keyof typeof BAR_FILL) => {
  const { max, height } = BAR_PX
  const r = height / 2

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${max}" height="${height}">` +
    `<clipPath id="c"><rect width="100%" height="100%" rx="${r}"/></clipPath>` +
    `<g clip-path="url(#c)">` +
    `<rect width="100%" height="100%" fill="#8A8A8A" fill-opacity="0.25"/>` +
    `<rect width="${percent}%" height="100%" fill="${BAR_FILL[color]}"/>` +
    `</g></svg>`
  )
}

const resetIn = (iso?: string) => {
  if (!iso) {
    return ''
  }
  const ms = new Date(iso).getTime() - Date.now()
  if (!(ms > 0)) {
    return ''
  }
  const minutes = Math.round(ms / 60000)
  if (minutes < 60) {
    return `${minutes}m`
  }
  const hours = Math.round(minutes / 60)

  return hours < 48 ? `${hours}h` : `${Math.round(hours / 24)}d`
}

const resetLabel = (iso?: string) => {
  const left = resetIn(iso)

  return left ? ` ↻${left}` : ''
}

// The desktop's reset mark: two arrows round a circle (Tabler's "refresh", MIT).
const RESET_PX = 12
const RESET_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" ` +
  `stroke="#8A8A8A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
  `<path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4"/>` +
  `<path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/></svg>`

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
        <Box flexDirection="row" width="100%" paddingY={0}>
          {meters.map(([label, m], i) => (
            <Box key={label} flexDirection="row" alignItems="center" gap={1} width="33%">
              <Box flexShrink={0}>
                <Text size="footnote" dimColor>
                  {label}
                </Text>
              </Box>
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Svg
                  source={barSvg(m ? clamp(m.percent) : 0, m ? colorFor(m.percent) : 'subtle')}
                  alt={m ? `${label} ${Math.round(m.percent)}%` : `${label} unknown`}
                  height={BAR_PX.height}
                />
              </Box>
              <Box
                flexDirection="row"
                alignItems="center"
                gap="xs"
                flexShrink={0}
                marginRight={i < meters.length - 1 ? 2 : 0}
              >
                {m && resetIn(m.resetsAt) ? (
                  <Box flexDirection="row" alignItems="center">
                    <Svg source={RESET_SVG} alt="resets in" width={RESET_PX} height={RESET_PX} />
                    <Text size="footnote" tabular dimColor>
                      {resetIn(m.resetsAt)}
                    </Text>
                  </Box>
                ) : null}
              </Box>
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
                <Text dimColor>{m ? resetLabel(m.resetsAt) : ''}</Text>
              </Text>
            </Box>
          )
        })}
      </Box>
    )
  })
}
