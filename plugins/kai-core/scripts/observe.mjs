#!/usr/bin/env node
import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);
import {
  defaultSessionStateDir,
  latestSessionId,
  readSessionRecords,
  startObserveServer
} from "./runtime-core.mjs";

// src/core/observe.mjs
var USAGE = [
  "usage: observe.mjs [--session <id> | --next] [--all] [--port <n>] [--state-dir <dir>]",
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
async function serve({ stateDir, sessionId, kaiOnly, port }) {
  const { url } = await startObserveServer({ stateDir, sessionId, kaiOnly, port });
  console.log(sessionId ? `Kai observation for session ${sessionId}` : "Kai observation: waiting for the next Copilot session");
  console.log(url);
  console.log("Press Ctrl+C to stop.");
}
async function main(argv) {
  if (argv.includes("--help")) {
    console.log(USAGE);
    return 0;
  }
  const stateDir = option(argv, "--state-dir") ?? defaultSessionStateDir();
  const kaiOnly = !argv.includes("--all");
  const port = Number(option(argv, "--port") ?? 0);
  if (argv.includes("--next")) {
    await serve({ stateDir, sessionId: null, kaiOnly, port });
    return void 0;
  }
  const sessionId = option(argv, "--session") ?? latestSessionId(stateDir);
  if (!sessionId) {
    console.error(`no session log found under ${stateDir}`);
    return 1;
  }
  if (argv.includes("--print")) {
    printRecords({ stateDir, sessionId, kaiOnly });
    return 0;
  }
  await serve({ stateDir, sessionId, kaiOnly, port });
  return void 0;
}
main(process.argv.slice(2)).then((code) => {
  if (code !== void 0) process.exitCode = code;
});
