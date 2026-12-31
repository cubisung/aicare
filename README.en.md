# aicare — self-check tools for any AI

`aicare` is a zero-dependency Node.js MCP (Model Context Protocol) server (ESM, stdio by default, optional local HTTP) that helps any AI — Claude Code, Codex, Cursor, Antigravity, ChatGPT desktop — catch its own weak spots. Vietnamese docs: [README.md](README.md).

## Tools

| Tool | Purpose |
|---|---|
| `guard_text` | Wrap outside text (email, web page, file, chat) as untrusted DATA, flag instruction-like lines (Vietnamese + English), keep the original text intact. |
| `verify_claim` | Check one claim: re-compute arithmetic, read workspace files, run check commands, test URLs, optional web search. Status: `verified` ("certain"), `unverified` ("could not check"), `contradicted` ("conflict"), with evidence and file:line citations. |
| `check_facts` | Same for a list of claims. |
| `task_state` | Durable work log in `.aicare/state.json`: goal, original request, steps, evidence, completion criteria; `review` flags drift and missing evidence. |
| `self_check` | Pre-finish checklist: commands, tests, file checks, git diff, per-requirement evidence. No evidence, no "done". |
| `vn_context` | Markdown knowledge base on Vietnamese user context (manual bookkeeping, paper documents, Zalo, cash/banking, large text/buttons, neighbours). Extensible via `AICARE_KNOWLEDGE_DIR`. |
| `effort_hint` | Keyword-based estimate (light / medium / heavy) with cheap-and-fast suggestions. |

A text-only skill lives in `skills/aicare/SKILL.md`.

## Install and run

Requires Node.js >= 18.17. No `npm install` needed.

```bash
node bin/aicare.js doctor
node --test          # 106 tests
node bin/aicare.js serve            # MCP over stdio
node bin/aicare.js serve --http     # local HTTP on 127.0.0.1:3611
```

## Force the AI to use the tools (hook + API bridge)

- **`aicare hooks install [--platform claude|cursor|codex|antigravity|all] [--global]`**, `aicare hooks status`, `aicare hooks uninstall`.
  - Claude Code: installs an official **Stop hook** in `.claude/settings.json` that checks the reply with `guard_text` and checks that `self_check` passed; risky or unverified "done" replies are **blocked** with a Vietnamese reason and logged to `.aicare/hooks/blocked.log`.
  - Cursor: installs a `stop` hook in `.cursor/hooks.json` (`followup_message`).
  - Codex / Antigravity: no blocking hook exists (documented honestly); installs mandatory rules into `AGENTS.md` / `.agent/rules/aicare.md`. Use the bridge for real enforcement.
- **`aicare bridge`**: local OpenAI-compatible server on `http://127.0.0.1:3612` for Open WebUI, Cherry Studio or any chat client. Configure with env vars (`AICARE_BRIDGE_PROVIDER=openai|deepseek|gemini|groq|openrouter|ollama|custom`, `AICARE_BRIDGE_API_KEY`, `AICARE_BRIDGE_MODEL`, `AICARE_BRIDGE_BASE_URL`) or `.aicare/bridge.json`; no key is stored in the repo and bad keys are rejected. It injects a mandatory system prompt, exposes the 7 tools as OpenAI function calling, runs tool calls, reviews every answer with `guard_text` / `check_facts` / `self_check`, asks the model to revise up to 2 times, returns an `X-Aicare-Report` header plus a hidden `<!-- aicare-report:... -->` block, logs to `.aicare/bridge.log`, and serves `/health` and a Vietnamese config page at `/`.

Test with `node bin/aicare.js bridge --check`. Never expose the bridge or HTTP MCP server to a public network: they have no authentication.

## Configure your AI

Replace `/PATH/TO/aicare` with the real path.

- **Claude Code**: copy `templates/claude-code/.mcp.json` to your project as `.mcp.json`; add `templates/CLAUDE.md`.
- **Codex**: paste `templates/codex/config.toml` into `~/.codex/config.toml`; add `templates/AGENTS.md`.
- **Cursor**: copy `templates/cursor/mcp.json` to `.cursor/mcp.json`.
- **Antigravity**: copy `templates/antigravity/mcp_config.json` into its `mcp_config.json`.
- **ChatGPT desktop**: use the text skill, or run HTTP behind your own tunnel (see `templates/chatgpt-desktop.md`; the HTTP server has no authentication).

Optional web search: set `AICARE_SEARCH_PROVIDER` (`brave`, `tavily`, `searxng` or a generic `AICARE_SEARCH_URL` containing `{query}`) and `AICARE_SEARCH_KEY`.

## Honest limits

`aicare` helps an AI check itself and warn. It does not make an AI infallible. Pattern matching can miss clever injections and can flag harmless text. `verify_claim` is only as strong as the evidence it can reach; "unverified" does not mean "false". Completion criteria matching in `task_state` / `self_check` is keyword-based. HTTP mode and the bridge have no auth and should stay on localhost. The MCP protocol, the hooks and the bridge were tested locally (stdio, HTTP, fake upstream), not against real vendor apps or live provider keys. An AI can still bypass the hook by using an app that does not run hooks, or bypass the bridge by calling the provider directly.

## Examples

```bash
node examples/prompt-injection/demo.mjs
node examples/long-task/demo.mjs
```

## License

MIT © 2026 Lê Hồng Sơn (cubisung).
