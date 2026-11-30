// Local, read-only observation server for one session. It binds to
// 127.0.0.1, answers GET requests that carry the per-launch token, and serves
// one page plus the session's observation records.

import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {PAGE} from './page.mjs';
import {createSessionCache} from './session-cache.mjs';

function runningAgents(records) {
  const running = new Map();
  for (const record of records) {
    if (record.kind === 'agent.started') running.set(record.agentId, record);
    if (record.kind === 'agent.completed' || record.kind === 'agent.failed') running.delete(record.agentId);
  }
  return [...running.values()].map(record => ({name: record.name, pack: record.pack, startedAt: record.time}));
}

export function sessionSummary(sessionId, records) {
  const started = records.find(record => record.kind === 'session.started');
  const lifecycle = records.filter(record => record.kind.startsWith('session.'));
  const ended = lifecycle.at(-1)?.kind === 'session.ended';
  return {
    id: sessionId,
    repository: started?.repository ?? null,
    branch: started?.branch ?? null,
    copilotVersion: started?.copilotVersion ?? null,
    startedAt: started?.time ?? null,
    status: ended ? 'ended' : 'open',
    running: ended ? [] : runningAgents(records),
  };
}

function send(response, status, contentType, body) {
  response.writeHead(status, {
    'content-type': contentType,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(body);
}

export function startObserveServer({stateDir, sessionId, port = 0}) {
  const token = randomBytes(16).toString('hex');
  const cache = createSessionCache({stateDir, sessionId, kaiOnly: false});

  const server = createServer((request, response) => {
    const boundPort = server.address().port;
    const allowedHosts = new Set([`127.0.0.1:${boundPort}`, `localhost:${boundPort}`]);
    if (request.method !== 'GET') return send(response, 405, 'text/plain', 'GET only');
    if (!allowedHosts.has(request.headers.host)) return send(response, 403, 'text/plain', 'forbidden');

    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.searchParams.get('token') !== token) return send(response, 403, 'text/plain', 'forbidden');

    if (url.pathname === '/') return send(response, 200, 'text/html; charset=utf-8', PAGE);
    if (url.pathname === '/api/session') {
      const since = Number(url.searchParams.get('since') ?? 0) || 0;
      const all = cache.records();
      const records = all.filter(record => record.seq > since);
      const body = JSON.stringify({session: sessionSummary(sessionId, all), records});
      return send(response, 200, 'application/json', body);
    }
    return send(response, 404, 'text/plain', 'not found');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}/?token=${token}`;
      resolve({server, url});
    });
  });
}
