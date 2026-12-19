// Run after collecting GitHub evidence; checks actual published comments against actual diff.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {parseDiff}=require('../src/review');
const root=path.join(__dirname,'../evidence/v2');
const read=name=>JSON.parse(fs.readFileSync(path.join(root,name+'.json'),'utf8'));
const hunks=parseDiff(fs.readFileSync(path.join(root,'pr.diff'),'utf8'));
const reviews=read('github-reviews'),comments=read('github-comments'),pr=read('pr');
assert.equal(hunks.length,3);assert.equal(reviews.length,2);assert.equal(comments.length,6);
for(const model of ['openai/gpt-5.2','openai/gpt-4.1']) {
 const review=reviews.find(r=>r.body.includes(model));assert.ok(review);assert.equal(review.commit_id,pr.head_sha);
 const notes=comments.filter(c=>c.pull_request_review_id===review.id);assert.equal(notes.length,3);
 for(const h of hunks) {
  const note=notes.find(c=>c.body.startsWith(`### 🔎 Блок ${h.hunk_id}\n`));assert.ok(note);
  assert.deepEqual([note.path,note.line,note.side],[h.path,h.anchor.line,h.anchor.side]);
  assert.equal(note.commit_id,pr.head_sha);assert.ok(note.body.includes(model));
 }
 const crossFile=notes.find(c=>c.path.endsWith('/report.py'));
 assert.match(crossFile.body,/values/);assert.match(crossFile.body,/scores/);
 console.log(`${model}: 3 comments, correct files/lines/commit; cross-file argument mismatch found`);
}
console.log('PASS: two real reviews, six code-bound comments, both models recognized the cross-file mismatch.');
