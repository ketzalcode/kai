// The observation page. Plain HTML, CSS, and JavaScript with no external
// assets, served as one string by the local observation server.

export const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Kai session observation</title>
<style>
  body { font: 14px system-ui, sans-serif; margin: 24px; color: #1f2328; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  table { border-collapse: collapse; width: 100%; margin-top: 16px; }
  th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #d0d7de; }
  th { font-weight: 600; background: #f6f8fa; }
  .muted { color: #656d76; }
  .kind-skill { color: #0969da; }
  .kind-agent { color: #8250df; }
  .kind-session { color: #656d76; }
  .nested { padding-left: 24px; }
  footer { margin-top: 16px; font-size: 12px; color: #656d76; }
</style>
</head>
<body>
<h1>Kai session</h1>
<div id="summary" class="muted">Loading…</div>
<div id="live" class="muted"></div>
<table>
  <thead><tr><th>Time</th><th>Agent</th><th>Event</th><th>Name</th><th>Package</th><th>Detail</th></tr></thead>
  <tbody id="rows"></tbody>
</table>
<footer>Source: Copilot session log, read-only. The host does not document this format. Not shown does not mean it did not run.</footer>
<script>
const token = new URLSearchParams(location.search).get('token');
const LABELS = {
  'session.started': 'Session started',
  'session.ended': 'Session ended',
  'skill.loaded': 'Skill loaded',
  'agent.started': 'Agent started',
  'agent.completed': 'Agent completed',
  'agent.failed': 'Agent failed',
};

function cell(text, className) {
  const td = document.createElement('td');
  td.textContent = text ?? '';
  if (className) td.className = className;
  return td;
}

function detail(record) {
  const parts = [];
  if (record.model) parts.push(record.model);
  if (record.durationMs != null) parts.push((record.durationMs / 1000).toFixed(1) + ' s');
  if (record.toolCalls != null) parts.push(record.toolCalls + ' tool calls');
  if (record.copilotVersion) parts.push('Copilot ' + record.copilotVersion);
  return parts.join(' · ');
}

// Skills name the agent that loaded them; session and agent rows have no actor.
function actor(record, agentNames) {
  if (record.kind !== 'skill.loaded') return '';
  if (!record.agentId) return 'main';
  return agentNames.get(record.agentId) ?? 'agent ' + record.agentId.slice(0, 8);
}

function render({session, records}) {
  if (!session) {
    document.getElementById('summary').textContent = 'Waiting for the next Copilot session…';
    return 'waiting';
  }
  for (const record of records) {
    if (record.kind === 'agent.started') agentNames.set(record.agentId, record.name);
  }
  document.getElementById('summary').textContent = [
    session.repository ?? 'no repository',
    session.branch,
    'session ' + session.id.slice(0, 8),
    session.status,
  ].filter(Boolean).join(' · ');
  const rows = document.getElementById('rows');
  for (const record of records) {
    const row = document.createElement('tr');
    const group = record.kind.split('.')[0];
    const nested = record.kind === 'skill.loaded' && record.agentId;
    row.append(
      cell(new Date(record.time).toLocaleTimeString()),
      cell(actor(record, agentNames), nested ? 'nested' : ''),
      cell(LABELS[record.kind] ?? record.kind, 'kind-' + group),
      cell(record.name),
      cell(record.pack, 'muted'),
      cell(detail(record), 'muted'),
    );
    rows.append(row);
    lastSeq = record.seq;
  }
  const live = document.getElementById('live');
  live.textContent = session.status === 'ended'
    ? 'Session ended'
    : 'Live · updated ' + new Date().toLocaleTimeString();
  return session.status;
}

const agentNames = new Map();
let lastSeq = 0;

async function poll() {
  try {
    const response = await fetch('/api/session?since=' + lastSeq + '&token=' + encodeURIComponent(token));
    if (!response.ok) throw new Error(response.status);
    const status = render(await response.json());
    if (status === 'ended') return;
  } catch (error) {
    document.getElementById('live').textContent = 'Not updating: ' + error.message;
  }
  setTimeout(poll, 2000);
}

poll();
</script>
</body>
</html>
`;
