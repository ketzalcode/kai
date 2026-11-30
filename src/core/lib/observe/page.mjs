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
  .toolbar { display: flex; gap: 16px; align-items: center; margin-top: 12px; }
  .running { display: inline-block; padding: 2px 10px; border-radius: 12px; background: #ddf4ff; color: #0969da; margin-right: 6px; }
  table { border-collapse: collapse; width: 100%; margin-top: 16px; }
  th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #d0d7de; }
  th { font-weight: 600; background: #f6f8fa; }
  .muted { color: #656d76; }
  .kind-skill { color: #0969da; }
  .kind-agent { color: #8250df; }
  .kind-session { color: #656d76; }
  .nested { padding-left: 28px; }
  footer { margin-top: 16px; font-size: 12px; color: #656d76; }
</style>
</head>
<body>
<h1>Kai session</h1>
<div id="summary" class="muted">Loading…</div>
<div class="toolbar">
  <label><input type="checkbox" id="kai-only" checked> Kai only</label>
  <span id="running"></span>
  <span id="live" class="muted"></span>
</div>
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
  'session.resumed': 'Session resumed',
  'skill.loaded': 'Skill loaded',
  'agent.started': 'Agent started',
  'agent.completed': 'Agent completed',
  'agent.failed': 'Agent failed',
};

const state = {records: [], lastSeq: 0};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function elapsed(time) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(time)) / 60000));
  return minutes < 60 ? minutes + 'm' : Math.round(minutes / 60) + 'h';
}

function detail(record) {
  const parts = [];
  if (record.model) parts.push(record.model);
  if (record.durationMs != null) parts.push((record.durationMs / 1000).toFixed(1) + ' s');
  if (record.toolCalls != null) parts.push(record.toolCalls + ' tool calls');
  if (record.copilotVersion) parts.push('Copilot ' + record.copilotVersion);
  return parts.join(' · ');
}

function agentNames() {
  return new Map(state.records
    .filter(record => record.kind === 'agent.started')
    .map(record => [record.agentId, record.name]));
}

// An agent stays visible under "Kai only" when it loaded a Kai skill.
function visibleRecords() {
  if (!document.getElementById('kai-only').checked) return state.records;
  const kaiAgents = new Set(state.records
    .filter(record => record.kai && record.kind === 'skill.loaded' && record.agentId)
    .map(record => record.agentId));
  return state.records.filter(record => record.kai
    || (record.kind.startsWith('agent.') && kaiAgents.has(record.agentId)));
}

function actor(record, names) {
  if (record.kind !== 'skill.loaded') return '';
  if (!record.agentId) return 'main';
  return names.get(record.agentId) ?? 'agent ' + record.agentId.slice(0, 8);
}

function renderRows() {
  const names = agentNames();
  const rows = document.getElementById('rows');
  rows.replaceChildren();
  for (const record of visibleRecords()) {
    const row = document.createElement('tr');
    const nested = record.kind === 'skill.loaded' && record.agentId;
    row.append(
      element('td', new Date(record.time).toLocaleTimeString()),
      element('td', actor(record, names), nested ? 'nested' : ''),
      element('td', LABELS[record.kind] ?? record.kind, 'kind-' + record.kind.split('.')[0]),
      element('td', record.name),
      element('td', record.pack, 'muted'),
      element('td', detail(record), 'muted'),
    );
    rows.append(row);
  }
}

function renderSummary(session) {
  document.getElementById('summary').textContent = [
    session.repository ?? 'no repository',
    session.branch,
    'session ' + session.id.slice(0, 8),
    session.status,
  ].filter(Boolean).join(' · ');
  document.getElementById('running').replaceChildren(...session.running.map(agent =>
    element('span', '● ' + agent.name + ' · ' + elapsed(agent.startedAt), 'running')));
  document.getElementById('live').textContent = session.status === 'ended'
    ? 'Session ended'
    : 'Live · updated ' + new Date().toLocaleTimeString();
}

async function poll() {
  try {
    const response = await fetch('/api/session?since=' + state.lastSeq + '&token=' + encodeURIComponent(token));
    if (!response.ok) throw new Error(response.status);
    const {session, records} = await response.json();
    if (records.length) {
      state.records.push(...records);
      state.lastSeq = records[records.length - 1].seq;
      renderRows();
    }
    renderSummary(session);
    if (session.status === 'ended') return;
  } catch (error) {
    document.getElementById('live').textContent = 'Not updating: ' + error.message;
  }
  setTimeout(poll, 2000);
}

document.getElementById('kai-only').onchange = renderRows;
poll();
</script>
</body>
</html>
`;
