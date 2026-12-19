# usagebar

A Claude Code mod that shows your usage in a thin bar above the prompt, in the desktop app and in the terminal.

![The usage bar above the prompt in the desktop app, with blue bars for Context, Session and Week](docs/usagebar.png)

- **Context**: how full the context is, measured against the point where Claude Code compacts the conversation
- **Session**: your 5-hour limit, with the time until it resets
- **Week**: your 7-day limit, with the time until it resets

The bars are blue, turn amber at 70% and red at 90%. They update after every turn and whenever a limit changes.

Session and Week need a Claude subscription. Without one, only Context fills up.

## Install

You need a recent version of Claude Code.

**Desktop app:** click + next to the prompt, choose Plugins, then Add marketplace. Enter `rttnbrcht/claude-usagebar` and choose Add plugin.

**Shell:**

```bash
claude plugin install usagebar --marketplace rttnbrcht/claude-usagebar
```

**Inside a Claude Code terminal session:**

```
/plugin install usagebar --marketplace rttnbrcht/claude-usagebar
```

Answer `y` to `Add marketplace?`, then pick a scope.

Start a new session afterwards to load the mod.

## Use

The bar is off at first. Type `/usagebar` to turn it on, and again to turn it off. Your choice is kept for later sessions.

## Update

```bash
claude plugin marketplace update claude-usagebar
claude plugin update usagebar@claude-usagebar
```

## Uninstall

```bash
claude plugin uninstall usagebar@claude-usagebar
```

## Development

The mod lives in `hooks/register.tsx`. Run the tests from the repository folder:

```bash
claude plugin test .
```

## License

[MIT](LICENSE)
