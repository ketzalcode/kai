// Local, read-only observation server. It binds to 127.0.0.1, answers GET
// requests that carry the per-launch token, and serves one page plus the
// observation records of one session.

import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {PAGE} from './page.mjs';
import {readSessionRecords} from './session-events.mjs';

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

export function startObserveServer({stateDir, sessionId, kaiOnly = true, port = 0}) {
  const token = randomBytes(16).toString('hex');
  const server = createServer((request, response) => {
    const boundPort = server.address().port;
    const allowedHosts = new Set([`127.0.0.1:${boundPort}`, `localhost:${boundPort}`]);
    if (request.method !== 'GET') return send(response, 405, 'text/plain', 'GET only');
    if (!allowedHosts.has(request.headers.host)) return send(response, 403, 'text/plain', 'forbidden');

    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.searchParams.get('token') !== token) return send(response, 403, 'text/plain', 'forbidden');

    if (url.pathname === '/') return send(response, 200, 'text/html; charset=utf-8', PAGE);
    if (url.pathname === '/api/session') {
      const {records} = readSessionRecords(stateDir, sessionId, {kaiOnly});
      const body = JSON.stringify({session: sessionSummary(sessionId, records), records});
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
