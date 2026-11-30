// Local, read-only observation server. It binds to 127.0.0.1, answers GET
// requests that carry the per-launch token, and serves one page plus the
// observation records of one session.

import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {PAGE} from './page.mjs';
import {createSessionCache} from './session-cache.mjs';
import {listSessionIds} from './session-events.mjs';

export function sessionSummary(sessionId, records) {
  const started = records.find(record => record.kind === 'session.started');
  const ended = records.some(record => record.kind === 'session.ended');
  return {
    id: sessionId,
    repository: started?.repository ?? null,
    branch: started?.branch ?? null,
    copilotVersion: started?.copilotVersion ?? null,
    startedAt: started?.time ?? null,
    status: ended ? 'ended' : 'open',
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

// Without a `sessionId`, the server waits for the first session that starts
// after it does.
export function startObserveServer({stateDir, sessionId = null, kaiOnly = true, port = 0}) {
  const token = randomBytes(16).toString('hex');
  const existingSessions = new Set(listSessionIds(stateDir));
  let cache = sessionId ? createSessionCache({stateDir, sessionId, kaiOnly}) : null;

  function activeCache() {
    if (cache) return cache;
    const next = listSessionIds(stateDir).find(id => !existingSessions.has(id));
    if (next) cache = createSessionCache({stateDir, sessionId: next, kaiOnly});
    return cache;
  }

  const server = createServer((request, response) => {
    const boundPort = server.address().port;
    const allowedHosts = new Set([`127.0.0.1:${boundPort}`, `localhost:${boundPort}`]);
    if (request.method !== 'GET') return send(response, 405, 'text/plain', 'GET only');
    if (!allowedHosts.has(request.headers.host)) return send(response, 403, 'text/plain', 'forbidden');

    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.searchParams.get('token') !== token) return send(response, 403, 'text/plain', 'forbidden');

    if (url.pathname === '/') return send(response, 200, 'text/html; charset=utf-8', PAGE);
    if (url.pathname === '/api/session') {
      const active = activeCache();
      if (!active) return send(response, 200, 'application/json', JSON.stringify({session: null, records: []}));
      const since = Number(url.searchParams.get('since') ?? 0) || 0;
      const records = active.since(since);
      const body = JSON.stringify({session: sessionSummary(active.sessionId, active.records()), records});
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
