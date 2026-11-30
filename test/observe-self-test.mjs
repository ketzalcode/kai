import assert from 'node:assert/strict';
import {appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {createSessionCache} from '../src/core/lib/observe/session-cache.mjs';
import {parseSessionLog} from '../src/core/lib/observe/session-events.mjs';
import {sessionSummary} from '../src/core/lib/observe/server.mjs';

const line = event => JSON.stringify(event);
const log = [
  line({type: 'session.start', id: 'e1', timestamp: 't1', data: {copilotVersion: '1.0.114', context: {repository: 'o/r', branch: 'main', cwd: 'C:\\private'}}}),
  line({type: 'skill.invoked', id: 'e2', timestamp: 't2', data: {name: 'coding-standards', path: 'C:\\Users\\me\\.copilot\\installed-plugins\\kai-plugins\\kai-engineering\\skills\\coding-standards\\SKILL.md', content: 'SECRET SKILL TEXT'}}),
  line({type: 'skill.invoked', id: 'e3', timestamp: 't3', data: {name: 'personal-notes', path: 'C:\\Users\\me\\.copilot\\skills\\personal-notes\\SKILL.md', content: 'x'}}),
  line({type: 'subagent.started', id: 'e4', timestamp: 't4', agentId: 'a1', data: {agentName: 'kai-engineering:eng-builder-backend', model: 'gpt-5.6-sol', agentDescription: 'private description'}}),
  line({type: 'skill.invoked', id: 'e5', timestamp: 't5', agentId: 'a1', data: {name: 'software-development', path: '/repo/plugins/kai-engineering/skills/software-development/SKILL.md', content: 'y'}}),
  line({type: 'tool.execution_start', id: 'e6', timestamp: 't6', data: {toolArgs: {command: 'rm -rf /'}}}),
  line({type: 'subagent.completed', id: 'e7', timestamp: 't7', agentId: 'a1', data: {agentName: 'kai-engineering:eng-builder-backend', durationMs: 1000, totalToolCalls: 4}}),
  '{not json',
].join('\n');

test('session log projects Kai skills and agents into allowlisted records', () => {
  const {records, unreadableLines} = parseSessionLog(log, {sessionId: 's1'});
  assert.deepEqual(records.map(record => [record.kind, record.name ?? null, record.agentId]), [
    ['session.started', null, null],
    ['skill.loaded', 'coding-standards', null],
    ['agent.started', 'eng-builder-backend', 'a1'],
    ['skill.loaded', 'software-development', 'a1'],
    ['agent.completed', 'eng-builder-backend', 'a1'],
  ]);
  assert.equal(unreadableLines, 1);
  assert.doesNotMatch(JSON.stringify(records), /SECRET|private|installed-plugins|C:\\\\|rm -rf/);
});

test('--all keeps non-Kai skills by name only', () => {
  const {records} = parseSessionLog(log, {kaiOnly: false});
  const personal = records.find(record => record.name === 'personal-notes');
  assert.deepEqual([personal.kind, personal.pack], ['skill.loaded', null]);
});

test('a resumed session is open again and reports its running agents', () => {
  const resumed = [
    line({type: 'session.start', id: 'r1', timestamp: 't1', data: {}}),
    line({type: 'session.shutdown', id: 'r2', timestamp: 't2', data: {}}),
    line({type: 'session.resume', id: 'r3', timestamp: 't3', data: {}}),
    line({type: 'subagent.started', id: 'r4', timestamp: 't4', agentId: 'a1', data: {agentName: 'kai-engineering:eng-builder-backend'}}),
  ].join('\n');
  const summary = sessionSummary('s1', parseSessionLog(resumed).records);
  assert.equal(summary.status, 'open');
  assert.deepEqual(summary.running.map(agent => agent.name), ['eng-builder-backend']);
});

test('the session cache returns only records appended since a sequence number', t => {
  const stateDir = mkdtempSync(join(tmpdir(), 'kai-observe-'));
  t.after(() => rmSync(stateDir, {recursive: true, force: true}));
  mkdirSync(join(stateDir, 's1'));
  const path = join(stateDir, 's1', 'events.jsonl');
  const lines = log.split('\n');
  writeFileSync(path, `${lines.slice(0, 2).join('\n')}\n`);

  const cache = createSessionCache({stateDir, sessionId: 's1'});
  assert.deepEqual(cache.since(0).map(record => record.kind), ['session.started', 'skill.loaded']);

  appendFileSync(path, `${lines.slice(2, 5).join('\n')}\n`);
  assert.deepEqual(cache.since(2).map(record => [record.seq, record.kind]), [
    [3, 'agent.started'],
    [4, 'skill.loaded'],
  ]);
});
