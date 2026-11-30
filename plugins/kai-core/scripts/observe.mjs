#!/usr/bin/env node
import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);
import {
  defaultSessionStateDir,
  latestSessionId,
  readSessionRecords
} from "./runtime-core.mjs";

// src/core/observe.mjs
function option(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] ?? null : null;
}
function usage() {
  return "usage: observe.mjs --print [--session <id>] [--all] [--state-dir <dir>]";
}
function main(argv) {
  if (argv.includes("--help")) {
    console.log(usage());
    return 0;
  }
  if (!argv.includes("--print")) {
    console.error(usage());
    return 2;
  }
  const stateDir = option(argv, "--state-dir") ?? defaultSessionStateDir();
  const sessionId = option(argv, "--session") ?? latestSessionId(stateDir);
  if (!sessionId) {
    console.error(`no session log found under ${stateDir}`);
    return 1;
  }
  const { records, unreadableLines } = readSessionRecords(stateDir, sessionId, {
    kaiOnly: !argv.includes("--all")
  });
  for (const record of records) console.log(JSON.stringify(record));
  if (unreadableLines > 0) console.error(`skipped ${unreadableLines} unreadable line(s)`);
  return 0;
}
process.exitCode = main(process.argv.slice(2));
