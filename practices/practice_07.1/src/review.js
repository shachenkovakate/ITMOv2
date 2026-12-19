'use strict';

// Shared between local tests and the generated n8n Code nodes.
function normalizeEvent(event, config) {
  const b = event.body ?? event;
  if (b.repository?.full_name !== config.repository) return null;
  let pr, mode;
  if (b.action === 'opened' && b.pull_request) {
    pr = b.pull_request; mode = 'primary';
  } else if (b.action === 'created' && b.issue?.pull_request && b.comment?.user?.type !== 'Bot') {
    const command = b.comment.body.trim();
    if (!['/make_ai_review', '/make_other_ai_review'].includes(command)) return null;
    pr = b.issue; mode = command === '/make_other_ai_review' ? 'other' : 'primary';
  } else return null;
  if (!Number.isSafeInteger(pr.number) || pr.number < 1) throw Error('Invalid PR number');
  if (!config.primaryModel || !config.otherModel || config.primaryModel === config.otherModel) {
    throw Error('Configure two different model IDs');
  }
  return {repository: config.repository, number: pr.number, pr_id: String(pr.id),
    pr_key: `${config.repository}#${pr.number}`, mode,
    model: mode === 'other' ? config.otherModel : config.primaryModel};
}

function parseDiff(diff) {
  const hunks = [];
  let path, oldPath, hunk, oldLine, newLine;
  const decodePath = s => {
    if (s.startsWith('"')) {
      // Git quotes UTF-8 bytes with octal escapes.
      const bytes = [];
      for (let i = 1; i < s.length - 1; i++) {
        if (s[i] === '\\') {
          const oct = s.slice(i + 1).match(/^[0-7]{3}/);
          if (oct) { bytes.push(parseInt(oct[0], 8)); i += 3; continue; }
          i++; bytes.push(...Buffer.from(({t:'\t', n:'\n', r:'\r'}[s[i]] ?? s[i])));
        } else bytes.push(...Buffer.from(s[i]));
      }
      s = Buffer.from(bytes).toString('utf8');
    }
    return s.replace(/^[ab]\//, '');
  };
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) { hunk = null; path = null; oldPath = null; continue; }
    if (!hunk && line.startsWith('--- ')) { oldPath = decodePath(line.slice(4)); continue; }
    if (!hunk && line.startsWith('+++ ')) {
      path = line.slice(4) === '/dev/null' ? oldPath : decodePath(line.slice(4)); continue;
    }
    const match = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (match) {
      if (!path) throw Error('Missing file path');
      oldLine = Number(match[1]); newLine = Number(match[2]);
      hunk = {path, patch: line, anchor: null}; hunks.push(hunk); continue;
    }
    if (!hunk) continue;
    hunk.patch += '\n' + line;
    if (line.startsWith('+')) {
      // Prefer an added line, fall back to a deleted line for deletion-only hunks.
      if (!hunk.anchor || hunk.anchor.side === 'LEFT') hunk.anchor = {line:newLine, side:'RIGHT'};
      newLine++;
    } else if (line.startsWith('-')) {
      if (!hunk.anchor) hunk.anchor = {line:oldLine, side:'LEFT'};
      oldLine++;
    } else if (line.startsWith(' ')) { oldLine++; newLine++; }
  }
  return hunks.filter(h => h.anchor).map((h,i) => ({...h, hunk_id:i+1}));
}

// Keep the full raw diff intact. The catalogue only maps IDs to text hunks.
function prepareWholeDiff(diff) {
  if (typeof diff !== 'string' || !diff.trim()) throw Error('Empty diff');
  if (diff.length > 60000) throw Error('PR too large: maximum 60000 characters. Split the PR; nothing was truncated.');
  if (/^(?:GIT binary patch|Binary files .* differ)$/m.test(diff)) throw Error('Binary changes are unsupported; separate them from this text review.');
  const hunks = parseDiff(diff);
  if (!hunks.length) throw Error('No text hunks to review');
  if (hunks.length > 60) throw Error('PR too large: maximum 60 hunks. Split the PR.');
  const catalogue = hunks.map(h => ({hunk_id:h.hunk_id, path:h.path, header:h.patch.split('\n')[0]}));
  return {hunks, prompt:JSON.stringify({hunks:catalogue, diff})};
}

// Model-provided paths and line numbers are forbidden. Only trusted anchors are used.
function validateModelReview(raw, hunks) {
  const fail = message => { throw Error('Invalid model review: '+message); };
  if (typeof raw !== 'string' || raw.length > 100000) fail('expected a JSON string up to 100000 characters');
  let value;
  try { value = JSON.parse(raw); } catch { fail('response is not valid JSON'); }
  const exactKeys = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
  if (!exactKeys(value,['summary','comments'])) fail('expected only summary and comments');
  if (typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 2000) fail('invalid summary');
  if (!Array.isArray(value.comments) || value.comments.length !== hunks.length || !hunks.length) fail('one comment per hunk is required');
  const expected = new Set(hunks.map(h => h.hunk_id));
  if (expected.size !== hunks.length) fail('duplicate trusted hunk IDs');
  const byId = new Map();
  let size = value.summary.length;
  for (const comment of value.comments) {
    if (!exactKeys(comment,['hunk_id','body'])) fail('comment must contain only hunk_id and body');
    if (!Number.isSafeInteger(comment.hunk_id) || !expected.has(comment.hunk_id)) fail('unknown or invalid hunk ID');
    if (byId.has(comment.hunk_id)) fail('duplicate hunk ID');
    if (typeof comment.body !== 'string' || !comment.body.trim() || comment.body.length > 4000) fail('empty or oversized comment');
    size += comment.body.length;
    byId.set(comment.hunk_id,comment.body.trim());
  }
  if (size > 50000) fail('total response is too large');
  // Reorder by our catalogue, never by model response order.
  return {summary:value.summary.trim(), comments:hunks.map(h=>({hunk_id:h.hunk_id,body:byId.get(h.hunk_id)}))};
}

function assembleReview(context, hunks, raw) {
  const result = validateModelReview(raw,hunks);
  const comments = hunks.map((h,i) => ({path:h.path, ...h.anchor,
    body:`### 🔎 Блок ${h.hunk_id}\n\n${result.comments[i].body}\n\n---\n*AI-ревью · ${context.model} · whole-diff-v2*`}));
  return {commit_id:context.head_sha, event:'COMMENT',
    body:`## 🔎 Ревью всего diff\n\n${result.summary}\n\n| Параметр | Значение |\n|---|---|\n| Модель | ${context.model} |\n| Блоков проверено | ${hunks.length} |\n| Анализ | Весь diff одним запросом |\n| Коммит | \`${context.head_sha.slice(0,7)}\` |\n\nАдреса комментариев определены кодом по ID блоков. Рекомендации требуют проверки человеком.\n\n*whole-diff-v2*`, comments};
}
module.exports = {normalizeEvent, parseDiff, prepareWholeDiff, validateModelReview, assembleReview};
