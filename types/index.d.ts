export type Meter = { percent: number; resetsAt?: string }

export type Usage = {
  context: Meter | null
  session: Meter | null
  weekly: Meter | null
}

declare module 'claude-code' {
  interface PluginState {
    usagebar: { isShown: boolean; usage: Usage | null }
  }
}
