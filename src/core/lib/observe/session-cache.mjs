// In-memory observation state for one session. Each refresh reads only the
// complete lines appended since the previous refresh.

import {closeSync, fstatSync, openSync, readSync} from 'node:fs';
import {projectLines, sessionLogPath} from './session-events.mjs';

const NEWLINE = 0x0a;

export function createSessionCache({stateDir, sessionId, kaiOnly = true}) {
  const path = sessionLogPath(stateDir, sessionId);
  const records = [];
  let offset = 0;

  function readAppendedText() {
    const fd = openSync(path, 'r');
    try {
      const size = fstatSync(fd).size;
      if (size <= offset) return '';
      const buffer = Buffer.alloc(size - offset);
      readSync(fd, buffer, 0, buffer.length, offset);
      const lastNewline = buffer.lastIndexOf(NEWLINE);
      if (lastNewline < 0) return '';
      offset += lastNewline + 1;
      return buffer.subarray(0, lastNewline + 1).toString('utf8');
    } finally {
      closeSync(fd);
    }
  }

  function refresh() {
    const text = readAppendedText();
    for (const record of projectLines(text, {kaiOnly}).records) {
      records.push({seq: records.length + 1, sessionId, ...record});
    }
  }

  return {
    sessionId,
    records() {
      refresh();
      return records;
    },
    since(seq) {
      refresh();
      return records.filter(record => record.seq > seq);
    },
  };
}
