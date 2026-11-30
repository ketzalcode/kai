[kai](../README.md) / [Docs](README.md) / Session observation

# Session observation

`kai-core` ships a local, read-only page that shows which Kai skills and agents
a Copilot CLI session used, live while it runs.

```text
node "<kai-core-plugin>/scripts/observe.mjs" [--session <id>] [--port <n>]
```

It prints a `http://127.0.0.1:<port>/?token=…` URL and runs until Ctrl+C.
Without `--session` it follows the most recently active session, which is the
current one when started from inside Copilot.

```text
~/.copilot/session-state/<id>/events.jsonl ──read appended lines──► observe.mjs
   (written by Copilot, append-only)                                   │ in-memory records
                                                                       ▼
                                          browser ◄── poll every 2 s ── 127.0.0.1 server
```

## What it shows

| Record | Shown as |
| --- | --- |
| `session.started` / `session.resumed` / `session.ended` | Session boundary, repository, branch, Copilot version |
| `skill.loaded` | Skill name and package, under the agent that loaded it |
| `agent.started` / `agent.completed` / `agent.failed` | Agent name, model, duration, tool calls; running agents appear as a pill |

"Kai only" is on by default: Kai packages (`kai-*`) and session boundaries. A
non-Kai agent stays visible when it loaded a Kai skill. Turning the filter off
shows other skills and agents by name only.

`observe.mjs --print [--session <id>] [--all]` writes the same records as JSON
lines for inspection.

## Boundaries

- **Read-only.** It never writes the session log, `.kai/` workspace state, or
  Core Task state. The only file it writes is `~/.kai/observe.lock`, which
  records the running observer.
- **One observer.** A second start reports the running observer's session and
  URL and exits. Stop the first with Ctrl+C.
- **Local.** The server binds to `127.0.0.1`, accepts only GET requests with
  the per-launch token and a loopback `Host`, and loads no external assets.
- **Metadata only.** Records keep names, times, models, durations, and counts.
  Skill text, prompts, tool arguments, descriptions, and absolute paths are
  dropped when the log is read.
- **Honest absence.** The session log format is not documented by the host.
  Anything not shown is unknown, not evidence that it did not run.

## Source choice

The session log is always written and appends events as they happen, so the
page is live with no setup. Copilot's OpenTelemetry export is documented and
includes `gen_ai.skill.name`, but it is opt-in per session and writes spans
only when they finish. It remains the fallback if the session log changes;
only `src/core/lib/observe/session-events.mjs` knows the log format.

Not included: multiple sessions in one page, Core Task state, hooks, and a
persisted cache. Add them only when real use needs them.
