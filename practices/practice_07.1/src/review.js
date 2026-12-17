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

function assembleReview(context, hunks, outputs) {
  if (hunks.length !== outputs.length || !hunks.length) throw Error('Incomplete hunk review');
  const comments = hunks.map((h,i) => {
    const text = outputs[i].trim();
    if (!text || text.length > 20000) throw Error('Empty or oversized model response');
    return {path:h.path, ...h.anchor, body:`### 🔎 Блок ${h.hunk_id}\n\n${text}\n\n---\n*AI-ревью · ${context.model}*`};
  });
  return {commit_id:context.head_sha, event:'COMMENT',
    body:`## 🔎 Ревью изменений\n\n| Параметр | Значение |\n|---|---|\n| Модель | ${context.model} |\n| Блоков проверено | ${hunks.length} |\n| Коммит | \`${context.head_sha.slice(0,7)}\` |\n\nЗамечания прикреплены к изменённым строкам. Проверьте рекомендации перед применением.`, comments};
}
module.exports = {normalizeEvent, parseDiff, assembleReview};
