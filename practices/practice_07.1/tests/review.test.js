const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {normalizeEvent,parseDiff,assembleReview} = require('../src/review');
const config={repository:'user/repo',primaryModel:'a',otherModel:'b'};
const repo={full_name:'user/repo'};
const pr={number:7,id:123};
const opened={action:'opened',repository:repo,pull_request:pr};
const comment=body=>({action:'created',repository:repo,issue:{...pr,pull_request:{}},comment:{body,user:{type:'User'}}});
const diff='diff --git a/main.py b/main.py\n--- a/main.py\n+++ b/main.py\n@@ -1,3 +1,3 @@\n before\n-old\n+new\n after\n@@ -50 +50,2 @@\n-old2\n+new2\n+extra\n';
test('PR open starts primary review with stable PR identity',()=>assert.deepEqual(normalizeEvent(opened,config),{repository:'user/repo',number:7,pr_id:'123',pr_key:'user/repo#7',mode:'primary',model:'a'}));
test('close, synchronize and reopen do not start automatic review',()=>{
 for(const action of ['closed','synchronize','reopened']) assert.equal(normalizeEvent({...opened,action},config),null);
});
test('both exact commands select different models',()=>{
 assert.equal(normalizeEvent(comment('/make_ai_review'),config).model,'a');
 assert.equal(normalizeEvent(comment('/make_other_ai_review'),config).model,'b');
});
test('ordinary issue, unrelated text, bots and another repository are ignored',()=>{
 for(const e of [comment('/make_ai_review please'),{...comment('/make_ai_review'),issue:pr},{...opened,repository:{full_name:'else/repo'}},{...comment('/make_ai_review'),comment:{body:'/make_ai_review',user:{type:'Bot'}}}]) assert.equal(normalizeEvent(e,config),null);
});
test('identical models are rejected',()=>assert.throws(()=>normalizeEvent(opened,{...config,otherModel:'a'})));
test('one anchor per hunk uses real line numbers',()=>{
 const h=parseDiff(diff);assert.equal(h.length,2);
 assert.deepEqual(h.map(x=>x.anchor),[{line:2,side:'RIGHT'},{line:50,side:'RIGHT'}]);
});
test('deletion-only hunk attaches to old side',()=>{
 const h=parseDiff('diff --git a/a b/a\n--- a/a\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-x\n-y\n');
 assert.equal(h[0].path,'a');assert.deepEqual(h[0].anchor,{line:1,side:'LEFT'});
});
test('new file and rename use new filename',()=>{
 const h=parseDiff('diff --git a/a b/new.py\n--- /dev/null\n+++ b/new.py\n@@ -0,0 +1 @@\n+x\n');
 assert.equal(h[0].path,'new.py');assert.deepEqual(h[0].anchor,{line:1,side:'RIGHT'});
});
test('quoted UTF-8 filenames are decoded',()=>{
 const h=parseDiff('diff --git a/x b/x\n--- "a/\\321\\202.py"\n+++ "b/\\321\\202.py"\n@@ -1 +1 @@\n-x\n+y');
 assert.equal(h[0].path,'т.py');
});
test('diff content resembling file headers is still changed code',()=>{
 const h=parseDiff('diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n--- old text\n+++ new text');
 assert.equal(h[0].path,'x');assert.equal(h[0].anchor.line,1);
});
test('file boundaries reset line mapping',()=>{
 const h=parseDiff(diff+'diff --git a/b b/b\n--- a/b\n+++ b/b\n@@ -3 +8 @@\n-a\n+b');
 assert.equal(h[2].path,'b');assert.equal(h[2].anchor.line,8);
});
test('binary diff has no fabricated comments',()=>assert.deepEqual(parseDiff('diff --git a/a b/a\nBinary files a/a and b/a differ'),[]));
test('review payload binds every hunk and commit',()=>{
 const h=parseDiff(diff);const r=assembleReview({head_sha:'abcdef123',model:'a'},h,['Problem A','Problem B']);
 assert.equal(r.event,'COMMENT');assert.equal(r.commit_id,'abcdef123');assert.equal(r.comments.length,2);
 assert.deepEqual(r.comments.map(c=>[c.path,c.line,c.side]),[['main.py',2,'RIGHT'],['main.py',50,'RIGHT']]);
 assert.match(r.comments[1].body,/Problem B/);
});
test('partial or empty model responses prevent publication',()=>{
 const h=parseDiff(diff);
 assert.throws(()=>assembleReview({},h,['one']));
 assert.throws(()=>assembleReview({},h,['one','']));
});
test('workflow gates primary before LLM and records only after publication',()=>{
 const w=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../workflows/review-assistant.json')));
 const next=(n,i=0)=>w.connections[n].main[i].map(x=>x.node);
 assert.deepEqual(next('Primary review?',0),['Skip reviewed PR']);
 assert.deepEqual(next('Primary review?',1),['Get PR']);
 assert.deepEqual(next('Publish inline review'),['Remember reviewed PR']);
 const gate=w.nodes.find(n=>n.name==='Skip reviewed PR');
 assert.equal(gate.parameters.operation,'rowNotExists');assert.equal(gate.alwaysOutputData,undefined);
 for(const n of w.nodes) if(n.type==='n8n-nodes-base.code') assert.doesNotThrow(()=>new Function(n.parameters.jsCode));
 for(const branches of Object.values(w.connections)) for(const outputs of Object.values(branches)) for(const edges of outputs) for(const edge of edges) assert.ok(w.nodes.some(n=>n.name===edge.node));
});
