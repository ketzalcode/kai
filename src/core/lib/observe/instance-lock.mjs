// One observer at a time. The running observer records itself in the Kai
// home directory; a second observer reads that record and stops.

import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {defaultKaiHome} from '../workspace-resolve.mjs';

export function observerLockPath(env = process.env) {
  return join(defaultKaiHome(env), 'observe.lock');
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

// Returns the running observer's record, or null when none is running.
export function runningObserver(path) {
  if (!existsSync(path)) return null;
  try {
    const lock = JSON.parse(readFileSync(path, 'utf8'));
    return Number.isInteger(lock.pid) && isAlive(lock.pid) ? lock : null;
  } catch {
    return null;
  }
}

export function claimObserverLock(path, details) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify({pid: process.pid, ...details})}\n`);

  const release = () => {
    const current = runningObserver(path);
    if (current?.pid === process.pid) rmSync(path, {force: true});
  };
  process.once('exit', release);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      release();
      process.exit(0);
    });
  }
}
