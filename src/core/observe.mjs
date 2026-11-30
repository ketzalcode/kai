#!/usr/bin/env node

// Session observation for Kai. Reads the host's session log read-only.
//
//   node observe.mjs [--session <id>] [--all] [--port <n>] [--state-dir <dir>]
//   node observe.mjs --print [--session <id>] [--all] [--state-dir <dir>]
//
// The default starts a local page at http://127.0.0.1 and prints its URL.
// `--print` writes one observation record per line instead. Without
// `--session` it uses the most recently active session. `--all` includes
// non-Kai skills and agents by name only.

import {
  defaultSessionStateDir,
  latestSessionId,
  readSessionRecords,
} from './lib/observe/session-events.mjs';
import {startObserveServer} from './lib/observe/server.mjs';

const USAGE = [
  'usage: observe.mjs [--session <id>] [--all] [--port <n>] [--state-dir <dir>]',
  '       observe.mjs --print [--session <id>] [--all] [--state-dir <dir>]',
].join('\n');

function option(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] ?? null : null;
}

function printRecords({stateDir, sessionId, kaiOnly}) {
  const {records, unreadableLines} = readSessionRecords(stateDir, sessionId, {kaiOnly});
  for (const record of records) console.log(JSON.stringify(record));
  if (unreadableLines > 0) console.error(`skipped ${unreadableLines} unreadable line(s)`);
}

async function serve({stateDir, sessionId, kaiOnly, port}) {
  const {url} = await startObserveServer({stateDir, sessionId, kaiOnly, port});
  console.log(`Kai observation for session ${sessionId}`);
  console.log(url);
  console.log('Press Ctrl+C to stop.');
}

async function main(argv) {
  if (argv.includes('--help')) {
    console.log(USAGE);
    return 0;
  }
  const stateDir = option(argv, '--state-dir') ?? defaultSessionStateDir();
  const sessionId = option(argv, '--session') ?? latestSessionId(stateDir);
  if (!sessionId) {
    console.error(`no session log found under ${stateDir}`);
    return 1;
  }
  const kaiOnly = !argv.includes('--all');
  if (argv.includes('--print')) {
    printRecords({stateDir, sessionId, kaiOnly});
    return 0;
  }
  await serve({stateDir, sessionId, kaiOnly, port: Number(option(argv, '--port') ?? 0)});
  return undefined;
}

main(process.argv.slice(2)).then(code => {
  if (code !== undefined) process.exitCode = code;
});
