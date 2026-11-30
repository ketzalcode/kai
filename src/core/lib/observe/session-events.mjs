// Reads the Copilot CLI session log and projects it into observation records.
//
// The host writes one append-only `events.jsonl` per session. Its format is not
// a documented contract, so this module is the only place that knows it. Each
// record keeps allowlisted metadata only: names, times, models, durations, and
// counts. Skill content, prompts, tool arguments, and absolute paths never leave
// this module.

import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

const LOCAL_SKILL_ROOTS = new Set(['.copilot', '.agents', '.github', '.claude']);

export function defaultSessionStateDir() {
  return join(homedir(), '.copilot', 'session-state');
}

export function sessionLogPath(stateDir, sessionId) {
  return join(stateDir, sessionId, 'events.jsonl');
}

export function listSessionIds(stateDir) {
  if (!existsSync(stateDir)) return [];
  return readdirSync(stateDir, {withFileTypes: true})
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .filter(id => existsSync(sessionLogPath(stateDir, id)));
}

export function latestSessionId(stateDir) {
  const sessions = listSessionIds(stateDir)
    .map(id => ({id, modified: statSync(sessionLogPath(stateDir, id)).mtimeMs}))
    .sort((a, b) => b.modified - a.modified);
  return sessions[0]?.id ?? null;
}

// `.../<pack>/skills/<skill>/SKILL.md` belongs to `<pack>`. Repository and
// personal skill roots have no package.
export function packFromSkillPath(path) {
  if (typeof path !== 'string') return null;
  const parts = path.split(/[\\/]/);
  const skillsIndex = parts.lastIndexOf('skills');
  if (skillsIndex < 1) return null;
  const owner = parts[skillsIndex - 1];
  return LOCAL_SKILL_ROOTS.has(owner) ? null : owner;
}

// Plugin agents are reported as `<plugin>:<agent>`; built-in agents have no prefix.
export function agentIdentity(agentName) {
  if (typeof agentName !== 'string') return {name: null, pack: null};
  const separator = agentName.indexOf(':');
  if (separator < 0) return {name: agentName, pack: null};
  return {name: agentName.slice(separator + 1), pack: agentName.slice(0, separator)};
}

export function isKaiRecord(record) {
  if (record.kind.startsWith('session.')) return true;
  return typeof record.pack === 'string' && record.pack.startsWith('kai-');
}

function agentRecord(kind, data) {
  const finished = kind !== 'agent.started';
  return {
    kind,
    ...agentIdentity(data.agentName),
    model: data.model ?? null,
    ...(finished ? {durationMs: data.durationMs ?? null, toolCalls: data.totalToolCalls ?? null} : {}),
  };
}

// `agentId` names the agent a record belongs to: the loader of a skill, or the
// agent that started or finished. `null` means the main session agent.
export function toRecord(event) {
  const data = event.data ?? {};
  const base = {id: event.id ?? null, time: event.timestamp ?? null, agentId: event.agentId ?? null};
  switch (event.type) {
    case 'session.start':
      return {
        ...base,
        kind: 'session.started',
        repository: data.context?.repository ?? null,
        branch: data.context?.branch ?? null,
        copilotVersion: data.copilotVersion ?? null,
      };
    case 'session.shutdown':
      return {...base, kind: 'session.ended'};
    case 'session.resume':
      return {...base, kind: 'session.resumed'};
    case 'skill.invoked':
      return {...base, kind: 'skill.loaded', name: data.name ?? null, pack: packFromSkillPath(data.path)};
    case 'subagent.started':
      return {...base, ...agentRecord('agent.started', data)};
    case 'subagent.completed':
      return {...base, ...agentRecord('agent.completed', data)};
    case 'subagent.failed':
      return {...base, ...agentRecord('agent.failed', data)};
    default:
      return null;
  }
}

export function projectLines(text, {kaiOnly = true} = {}) {
  const records = [];
  let unreadableLines = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      unreadableLines += 1;
      continue;
    }
    const record = toRecord(event);
    if (!record) continue;
    const kai = isKaiRecord(record);
    if (kaiOnly && !kai) continue;
    records.push({...record, kai});
  }
  return {records, unreadableLines};
}

export function parseSessionLog(text, {sessionId = null, kaiOnly = true} = {}) {
  const projected = projectLines(text, {kaiOnly});
  const records = projected.records.map((record, index) => ({seq: index + 1, sessionId, ...record}));
  return {sessionId, records, unreadableLines: projected.unreadableLines};
}

export function readSessionRecords(stateDir, sessionId, options = {}) {
  const text = readFileSync(sessionLogPath(stateDir, sessionId), 'utf8');
  return parseSessionLog(text, {...options, sessionId});
}
