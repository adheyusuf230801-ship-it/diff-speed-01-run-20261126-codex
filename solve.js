const FORMAT = 'makefun-diff/1';
const KEEP = '=';
const DELETE = '-';
const INSERT = '+';
const CONTEXT = 3;

function tokenize(text) {
  const parts = text.split('\n');
  if (parts[parts.length - 1] === '') parts.pop();
  return { parts, trailing: text.charCodeAt(text.length - 1) === 10 };
}

function editRuns(oldIds, newIds, oldStart, oldEnd, newStart, newEnd) {
  const oldLen = oldEnd - oldStart;
  const newLen = newEnd - newStart;
  const snapshots = [];

  // Snapshot zero is the initial snake on diagonal zero.
  let oldPos = -1;
  let newPos = -1;
  while (oldPos + 1 < oldLen && newPos + 1 < newLen &&
         oldIds[oldStart + oldPos + 1] === newIds[newStart + newPos + 1]) {
    oldPos++;
    newPos++;
  }
  const zero = new Int32Array(1);
  zero[0] = oldPos;
  snapshots.push(zero);
  if (oldPos + 1 >= oldLen && newPos + 1 >= newLen) {
    return oldPos >= 0 ? [{ kind: KEEP, count: oldPos + 1 }] : [];
  }

  let finishD = -1;
  let finishK = 0;
  for (let d = 1; d <= oldLen + newLen; d++) {
    const prev = snapshots[d - 1];
    const prevLength = prev.length;
    const current = new Int32Array(d + 1);
    current.fill(-2);
    const minK = Math.max(-d, d - 2 * newLen);
    const maxK = Math.min(d, 2 * oldLen - d);
    for (let k = minK; k <= maxK; k += 2) {
      const removeIndex = (k - 1 + (d - 1)) >> 1;
      const addIndex = (k + 1 + (d - 1)) >> 1;
      const removePos = removeIndex >= 0 && removeIndex < prevLength ? prev[removeIndex] : -2;
      const addPos = addIndex >= 0 && addIndex < prevLength ? prev[addIndex] : -2;
      const canRemove = removePos !== -2 && removePos + 1 < oldLen;
      const canAdd = addPos !== -2 && addPos - k < newLen;
      if (!canRemove && !canAdd) continue;

      const byDeletion = canRemove ? removePos + 1 : -2;
      const byInsertion = canAdd ? addPos : -2;
      let nextOldPos;
      if (byDeletion >= byInsertion) nextOldPos = removePos + 1;
      else nextOldPos = addPos;
      let nextNewPos = nextOldPos - k;
      let oldIndex = oldStart + nextOldPos + 1;
      let newIndex = newStart + nextNewPos + 1;
      while (nextOldPos + 1 < oldLen && nextNewPos + 1 < newLen &&
             oldIds[oldIndex] === newIds[newIndex]) {
        nextOldPos++;
        nextNewPos++;
        oldIndex++;
        newIndex++;
      }
      current[(k + d) >> 1] = nextOldPos;
      if (nextOldPos + 1 >= oldLen && nextNewPos + 1 >= newLen) {
        finishD = d;
        finishK = k;
        break;
      }
    }
    snapshots.push(current);
    if (finishD !== -1) break;
  }
  if (finishD === -1) throw new Error('makefun-diff: the search ended without reaching both ends');

  const backwardsKinds = [];
  const backwardsCounts = [];
  let k = finishK;
  for (let d = finishD; d > 0; d--) {
    const current = snapshots[d];
    const prev = snapshots[d - 1];
    const currentOldPos = current[(k + d) >> 1];
    const removeIndex = (k - 1 + (d - 1)) >> 1;
    const addIndex = (k + 1 + (d - 1)) >> 1;
    const removePos = removeIndex >= 0 && removeIndex < prev.length ? prev[removeIndex] : -2;
    const addPos = addIndex >= 0 && addIndex < prev.length ? prev[addIndex] : -2;
    const canRemove = removePos !== -2 && removePos + 1 < oldLen;
    const canAdd = addPos !== -2 && addPos - k < newLen;
    const byDeletion = canRemove ? removePos + 1 : -2;
    const byInsertion = canAdd ? addPos : -2;
    let preSnakeOldPos;
    if (byDeletion >= byInsertion) {
      preSnakeOldPos = removePos + 1;
      const snake = currentOldPos - preSnakeOldPos;
      if (snake > 0) {
        backwardsKinds.push(KEEP);
        backwardsCounts.push(snake);
      }
      backwardsKinds.push(DELETE);
      backwardsCounts.push(1);
      k--;
    } else {
      preSnakeOldPos = addPos;
      const snake = currentOldPos - preSnakeOldPos;
      if (snake > 0) {
        backwardsKinds.push(KEEP);
        backwardsCounts.push(snake);
      }
      backwardsKinds.push(INSERT);
      backwardsCounts.push(1);
      k++;
    }
  }
  const initialKeep = snapshots[0][0] + 1;
  if (initialKeep > 0) {
    backwardsKinds.push(KEEP);
    backwardsCounts.push(initialKeep);
  }
  backwardsKinds.reverse();
  backwardsCounts.reverse();

  const runs = [];
  for (let i = 0; i < backwardsKinds.length; i++) {
    const kind = backwardsKinds[i];
    const count = backwardsCounts[i];
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.count += count;
    else runs.push({ kind, count });
  }
  return runs;
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const oldText = tokenize(input.old);
  const newText = tokenize(input.new);
  const oldLines = oldText.parts;
  const newLines = newText.parts;
  const oldTrailing = oldText.trailing;
  const newTrailing = newText.trailing;
  const n = oldLines.length;
  const m = newLines.length;

  // Assign ids locally to this run; strings remain available for patch output.
  const newlineIds = new Map();
  const bareIds = new Map();
  let nextId = 0;
  const oldIds = new Int32Array(n);
  const newIds = new Int32Array(m);
  const oldNewlineEnd = oldTrailing ? n : n - 1;
  for (let i = 0; i < oldNewlineEnd; i++) {
    let id = newlineIds.get(oldLines[i]);
    if (id === undefined) { id = nextId++; newlineIds.set(oldLines[i], id); }
    oldIds[i] = id;
  }
  if (!oldTrailing && n > 0) {
    const i = n - 1;
    let id = bareIds.get(oldLines[i]);
    if (id === undefined) { id = nextId++; bareIds.set(oldLines[i], id); }
    oldIds[i] = id;
  }
  const newNewlineEnd = newTrailing ? m : m - 1;
  for (let i = 0; i < newNewlineEnd; i++) {
    let id = newlineIds.get(newLines[i]);
    if (id === undefined) { id = nextId++; newlineIds.set(newLines[i], id); }
    newIds[i] = id;
  }
  if (!newTrailing && m > 0) {
    const i = m - 1;
    let id = bareIds.get(newLines[i]);
    if (id === undefined) { id = nextId++; bareIds.set(newLines[i], id); }
    newIds[i] = id;
  }

  let prefix = 0;
  while (prefix < n && prefix < m && oldIds[prefix] === newIds[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && oldIds[n - 1 - suffix] === newIds[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix) runs.push({ kind: KEEP, count: prefix });
  runs.push(...editRuns(oldIds, newIds, prefix, n - suffix, prefix, m - suffix));
  if (suffix) runs.push({ kind: KEEP, count: suffix });

  const changes = [];
  let o = 0, p = 0, deleted = 0, inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (!c || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) { c.dels += r.count; o += r.count; deleted += r.count; }
    else { c.ins += r.count; p += r.count; inserted += r.count; }
  }

  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h && h[h.length - 1];
    if (prev && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) {
        const hasNewline = oldTrailing || at + 1 < n;
        out.push(KEEP, oldLines[at], hasNewline ? '\n' : '\n%\n');
      }
      for (let i = 0; i < c.dels; i++) {
        const at = c.o + i;
        const hasNewline = oldTrailing || at + 1 < n;
        out.push(DELETE, oldLines[at], hasNewline ? '\n' : '\n%\n');
      }
      for (let i = 0; i < c.ins; i++) {
        const at = c.p + i;
        const hasNewline = newTrailing || at + 1 < m;
        out.push(INSERT, newLines[at], hasNewline ? '\n' : '\n%\n');
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) {
      const hasNewline = oldTrailing || at + 1 < n;
      out.push(KEEP, oldLines[at], hasNewline ? '\n' : '\n%\n');
    }
  }
  return out.join('');
}
