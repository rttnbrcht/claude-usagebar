# usagebar

Een Claude Code-mod die een dunne balk boven het invoerveld toont met in één oogopslag:

- **Context**: hoe vol het contextvenster is
- **Sessie**: de limiet per 5 uur, met de tijd tot de reset (↻)
- **Week**: de limiet per 7 dagen, met de tijd tot de reset

De lijnen kleuren donkergroen, amber vanaf 70% en rood vanaf 90%. De balk werkt bij na elke beurt en zodra een limiet verschuift. Sessie en Week zijn alleen beschikbaar met een Claude-abonnement.

## Gebruik

Typ `/usagebar` om de balk aan of uit te zetten. De keuze blijft bewaard voor volgende sessies.

## Installeren

Dit is een privé repository: je hebt leestoegang op GitHub nodig, en git op je computer moet al kunnen inloggen bij github.com (een SSH-sleutel, of `gh auth login` en daarna `gh auth setup-git`).

In een terminalsessie van Claude Code:

```
/plugin install usagebar --marketplace rttnbrcht/claude-usagebar
```

Beantwoord `Add marketplace?` met `y` en kies daarna een scope.

Vanuit een shell:

```bash
claude plugin install usagebar --marketplace rttnbrcht/claude-usagebar
```

In de desktop-app: klik op + naast het invoerveld, dan Plugins, Add marketplace met `rttnbrcht/claude-usagebar`, en daarna Add plugin.
