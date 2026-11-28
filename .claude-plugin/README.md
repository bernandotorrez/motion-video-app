# Gerak Studio — Claude Code Skill & MCP Integration

Gerak Studio integrates with Claude Code as a **Director's Skill (`SKILL.md` + `references/`)** backed by a **14-tool local MCP server (`--mcp`)**.

## Quick Install (1 Command from Repo)

```bash
pnpm --filter @gerak/desktop build
pnpm claude:install
```

That command:
1. Installs `SKILL.md` + `references/{styles-playbook,svg-artbook,code-mechanisms,visual-qa}.md` to `~/.claude/skills/gerak/`.
2. Registers the `gerak` MCP server in Claude Code (`claude mcp add --scope user gerak -- "<electron>" "<apps/desktop>" --mcp`).

Then restart Claude Code and prompt normally, e.g.:
> *"Buatkan video Shorts 9:16 30 detik gaya kawaii explainer tentang kenapa bulan mengikuti kita saat naik mobil."*

## Install from Packaged Gerak Studio App
Open **Gerak Studio → Settings → Claude Code**, click **Install Skill**, and copy-paste the displayed `claude mcp add --scope user gerak -- … --mcp` command into your terminal.
