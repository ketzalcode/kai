#!/usr/bin/env node
import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);
import {
  claimObserverLock,
  defaultSessionStateDir,
  latestSessionId,
  observerLockPath,
  readSessionRecords,
  runningObserver,
  sessionLogPath,
  startObserveServer
} from "./runtime-core.mjs";

// src/core/observe.mjs
import { existsSync } from "node:fs";
var USAGE = [
  "usage: observe.mjs [--session <id>] [--port <n>] [--state-dir <dir>]",
  "       observe.mjs --print [--session <id>] [--all] [--state-dir <dir>]"
].join("\n");
function option(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] ?? null : null;
}
function printRecords({ stateDir, sessionId, kaiOnly }) {
  const { records, unreadableLines } = readSessionRecords(stateDir, sessionId, { kaiOnly });
  for (const record of records) console.log(JSON.stringify(record));
  if (unreadableLines > 0) console.error(`skipped ${unreadableLines} unreadable line(s)`);
}
async function serve({ stateDir, sessionId, port }) {
  const lockPath = observerLockPath();
  const running = runningObserver(lockPath);
  if (running) {
    console.error(`Kai observation is already running for session ${running.sessionId} (process ${running.pid}):`);
    console.error(running.url);
    console.error("Only one observer runs at a time. Stop it with Ctrl+C in its terminal before starting another.");
    return 1;
  }
  const { url } = await startObserveServer({ stateDir, sessionId, port });
  claimObserverLock(lockPath, { sessionId, url, startedAt: (/* @__PURE__ */ new Date()).toISOString() });
  console.log(`Kai observation for session ${sessionId}`);
  console.log(url);
  console.log("Press Ctrl+C to stop.");
  return void 0;
}
async function main(argv) {
  if (argv.includes("--help")) {
    console.log(USAGE);
    return 0;
  }
  const stateDir = option(argv, "--state-dir") ?? defaultSessionStateDir();
  const sessionId = option(argv, "--session") ?? latestSessionId(stateDir);
  if (!sessionId) {
    console.error(`no session log found under ${stateDir}`);
    return 1;
  }
  if (!existsSync(sessionLogPath(stateDir, sessionId))) {
    console.error(`no session log for session ${sessionId} under ${stateDir}`);
    return 1;
  }
  if (argv.includes("--print")) {
    printRecords({ stateDir, sessionId, kaiOnly: !argv.includes("--all") });
    return 0;
  }
  return serve({ stateDir, sessionId, port: Number(option(argv, "--port") ?? 0) });
}
main(process.argv.slice(2)).then((code) => {
  if (code !== void 0) process.exitCode = code;
});
