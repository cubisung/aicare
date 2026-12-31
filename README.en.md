# aicare — self-check tools for any AI

`aicare` is a zero-dependency Node.js MCP (Model Context Protocol) server (ESM, stdio by default, optional local HTTP) that helps any AI — Claude Code, Codex, Cursor, Antigravity, ChatGPT desktop — catch its own weak spots. Vietnamese docs: [README.md](README.md).

## Install once — no API key, no server to start

1. **Windows:** download the latest release from https://github.com/cubisung/aicare/releases, unzip it, double-click `cai-dat-aicare.bat`. Done. To keep it on the desktop: right-click the file → Send to → Desktop (create shortcut).
2. **Claude Code (one line):** paste `/plugin install aicare --marketplace cubisung/aicare` (older versions: `/plugin marketplace add cubisung/aicare` then `/plugin install aicare@aicare`). The plugin declares the MCP server and a Stop hook for **every project** — no `aicare hooks install`, no editing project `settings.json`.
3. **macOS / Linux / Node.js users:** unzip the release and run `node bin/aicare.js setup`, or `npm install -g aicare` (the postinstall script auto-installs).

Check anytime: `node bin/aicare.js setup --check`. Remove: `node bin/aicare.js setup --remove`. Turn off auto-install: `AICARE_SKIP_POSTINSTALL=1`.

The auto-installer detects Claude Code (`~/.claude`), Cursor (`~/.cursor`), Codex (`~/.codex`) and Antigravity (`~/.gemini/config`), then adds hooks, rules and MCP entries to the user folder. It never asks and never overwrites other settings — it only adds aicare entries, and leaves unreadable files untouched. Apps that are not installed are reported as not protected.

## Tools (all run locally, no network, no API key)

| Tool | Purpose |
|---|---|
| `guard_text` | Wrap outside text (email, web page, file, chat) as untrusted DATA, flag instruction-like lines (Vietnamese + English), keep the original text intact. |
| `verify_claim` | Check one claim: re-compute arithmetic, read workspace files, run check commands, test URLs, optional web search. Status: `verified` ("certain"), `unverified` ("could not check"), `contradicted` ("conflict"), with evidence and file:line citations. |
| `check_facts` | Same for a list of claims. Local checks run offline. |
| `task_state` | Durable work log in `.aicare/state.json`: goal, original request, steps, evidence, completion criteria; `review` flags drift and missing evidence. |
| `self_check` | Pre-finish checklist: commands, tests, file checks, git diff, per-requirement evidence. No evidence, no "done". |
| `vn_context` | Markdown knowledge base on Vietnamese user context (manual bookkeeping, paper documents, Zalo, cash/banking, large text/buttons, neighbours). Extensible via `AICARE_KNOWLEDGE_DIR`. |
| `effort_hint` | Keyword-based estimate (light / medium / heavy) with cheap-and-fast suggestions. |

A text-only skill lives in `skills/aicare/SKILL.md`.

## Plugin layout (Claude Code)

- `.claude-plugin/plugin.json` — manifest (`name: aicare`, version matches `package.json`, `hooks: "./hooks/hooks.json"`, `mcpServers: "./.mcp.json"`).
- `.claude-plugin/marketplace.json` — internal marketplace; plugin entry `aicare` with `source: "./"`.
- `hooks/hooks.json` — Stop hook in exec form: `command: "node"`, `args: ["${CLAUDE_PLUGIN_ROOT}/bin/aicare.js", "hook", "stop"]`.
- `.mcp.json` — MCP server `aicare`: `node ${CLAUDE_PLUGIN_ROOT}/bin/aicare.js serve`.
- `skills/aicare/SKILL.md` — text skill.

## Force the AI to use the tools (hook + optional API bridge)

- **`aicare hooks install [--platform claude|cursor|codex|antigravity|all] [--global]`**, `aicare hooks status`, `aicare hooks uninstall`.
  - Claude Code: official **Stop hook** (`decision: "block"` + Vietnamese reason) (only when `aicare mode chan` is on; the default mode `nhac` just shows you a reminder and costs no extra model turn) that runs `guard_text` on the reply and checks that a passing `self_check` was called; logged to `.aicare/hooks/blocked.log`. The plugin above already includes this hook for all projects.
  - Cursor: `stop` hook in `.cursor/hooks.json` (`followup_message`).
  - Codex / Antigravity: no blocking hook exists (documented honestly); installs mandatory rules into `AGENTS.md` / `.agent/rules/aicare.md`. Use the bridge for real enforcement.
- **`aicare bridge`** — optional local OpenAI-compatible server on `http://127.0.0.1:3612` for Open WebUI, Cherry Studio or any chat client. **No key needed in the common case:** it auto-detects existing env keys (`OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`), then Ollama on port 11434, then LM Studio on port 1234. `bridge --ensure` starts it in the background if a provider is found; if none is found it prints that the bridge is not needed — everything else keeps working locally. You can still configure it explicitly (`AICARE_BRIDGE_PROVIDER=openai|deepseek|gemini|groq|openrouter|ollama|lmstudio|custom`, `AICARE_BRIDGE_MODEL`, `.aicare/bridge.json`). It injects a mandatory system prompt, exposes the 8 tools as OpenAI function calling, runs tool calls, reviews every answer with `guard_text` / `check_facts` / `self_check`, asks the model to revise up to 2 times, returns `X-Aicare-Report` headers plus a hidden `<!-- aicare-report:... -->` block, logs to `.aicare/bridge.log`, and serves `/health` and a Vietnamese config page at `/`.

Test with `node bin/aicare.js bridge --check`. Never expose the bridge or HTTP MCP server to a public network: remote access requires `AICARE_HTTP_TOKEN`, and shell checks over these ports are off by default.

## Configure your AI manually (optional)

Replace `/PATH/TO/aicare` with the real path.

- **Claude Code**: install the plugin (above), or copy `templates/claude-code/.mcp.json` to your project as `.mcp.json` and add `templates/CLAUDE.md`.
- **Codex**: paste `templates/codex/config.toml` into `~/.codex/config.toml`; add `templates/AGENTS.md`.
- **Cursor**: copy `templates/cursor/mcp.json` to `.cursor/mcp.json`.
- **Antigravity**: copy `templates/antigravity/mcp_config.json` into `~/.gemini/config/mcp_config.json`.
- **ChatGPT desktop**: use the text skill, or run HTTP behind your own tunnel (see `templates/chatgpt-desktop.md`; set `AICARE_HTTP_TOKEN` first).

Optional web search: set `AICARE_SEARCH_PROVIDER` (`brave`, `tavily`, `searxng` or a generic `AICARE_SEARCH_URL` containing `{query}`) and `AICARE_SEARCH_KEY`.

## Development

```bash
node bin/aicare.js doctor
node --test          # 148 tests
node bin/aicare.js serve            # MCP over stdio
node bin/aicare.js serve --http     # local HTTP on 127.0.0.1:3611
```

## Honest limits

`aicare` helps an AI check itself and warn. It does not make an AI infallible. Pattern matching can miss clever injections and can flag harmless text. `verify_claim` is only as strong as the evidence it can reach; "unverified" does not mean "false". Completion criteria matching in `task_state` / `self_check` is keyword-based. HTTP mode and the bridge accept only local requests unless `AICARE_HTTP_TOKEN` is set. The MCP protocol, the hooks, the plugin manifests, postinstall and the bridge were tested locally (stdio, HTTP, fake upstream, fake user folders), not against real vendor apps, real provider keys, or `cmd.exe` on Windows (the `.bat` was checked statically and its Node part was run with spaces and Vietnamese in paths). An AI can still bypass the hook by using an app that does not run hooks, or bypass the bridge by calling the provider directly.

## Examples

```bash
node examples/prompt-injection/demo.mjs
node examples/long-task/demo.mjs
```

## License

MIT © 2026 Lê Hồng Sơn (cubisung).
