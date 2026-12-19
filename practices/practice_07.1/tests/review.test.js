const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {normalizeEvent,parseDiff,prepareWholeDiff,validateModelReview,assembleReview} = require('../src/review');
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
 const h=parseDiff(diff);const r=assembleReview({head_sha:'abcdef123',model:'a'},h,JSON.stringify({summary:'Summary',comments:[{hunk_id:2,body:'Problem B'},{hunk_id:1,body:'Problem A'}]}));
 assert.equal(r.event,'COMMENT');assert.equal(r.commit_id,'abcdef123');assert.equal(r.comments.length,2);
 assert.deepEqual(r.comments.map(c=>[c.path,c.line,c.side]),[['main.py',2,'RIGHT'],['main.py',50,'RIGHT']]);
 assert.match(r.comments[1].body,/Problem B/);
});
test('partial or empty model responses prevent publication',()=>{
 const h=parseDiff(diff);
 assert.throws(()=>assembleReview({},h,JSON.stringify({summary:'Summary',comments:[{hunk_id:1,body:'one'}]})));
 assert.throws(()=>assembleReview({},h,JSON.stringify({summary:'Summary',comments:[{hunk_id:1,body:'one'},{hunk_id:2,body:''}]})));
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

const valid = () => ({summary:'Проверены оба блока.',comments:[{hunk_id:1,body:'First'},{hunk_id:2,body:'Second'}]});
function rejected(change) {const v=valid();change(v);assert.throws(()=>validateModelReview(JSON.stringify(v),parseDiff(diff)),/Invalid model review/);}
test('whole-diff prompt preserves every byte and includes a stable block catalogue',()=>{
 const prepared=prepareWholeDiff(diff), payload=JSON.parse(prepared.prompt);
 assert.equal(payload.diff,diff);assert.equal(prepared.hunks.length,2);
 assert.deepEqual(payload.hunks.map(h=>h.hunk_id),[1,2]);
 assert.ok(payload.hunks.every(h=>h.path==='main.py'));
});
test('size limit rejects instead of silently truncating',()=>assert.throws(()=>prepareWholeDiff(diff+'x'.repeat(60000)),/too large/));
test('empty and binary-only diff are rejected before the model',()=>{
 for(const input of ['',null,'diff --git a/a b/a\nBinary files a/a and b/a differ']) assert.throws(()=>prepareWholeDiff(input));
});
test('mixed text and binary changes are rejected rather than called a complete review',()=>assert.throws(()=>prepareWholeDiff(diff+'\ndiff --git a/a b/a\nBinary files a/a and b/a differ'),/Binary/));
test('more than 60 hunks are rejected before the model',()=>{
 const many='diff --git a/a b/a\n--- a/a\n+++ b/a\n'+Array.from({length:61},(_,i)=>`@@ -${i+1} +${i+1} @@\n-x\n+y\n`).join('');
 assert.throws(()=>prepareWholeDiff(many),/60 hunks/);
});
test('unknown ID is rejected',()=>rejected(v=>v.comments[1].hunk_id=999));
test('duplicate ID is rejected even when total count matches',()=>rejected(v=>v.comments[1].hunk_id=1));
test('string ID is rejected without coercion',()=>rejected(v=>v.comments[1].hunk_id='2'));
test('model cannot supply file paths or line numbers',()=>{
 rejected(v=>v.comments[0].path='wrong.py');rejected(v=>v.comments[0].line=999);rejected(v=>v.comments[0].side='LEFT');
});
test('whitespace and oversized comments are rejected',()=>{
 rejected(v=>v.comments[0].body='   ');rejected(v=>v.comments[0].body='x'.repeat(4001));
});
test('malformed, fenced JSON and non-object responses are rejected',()=>{
 for(const raw of ['not json','```json\n'+JSON.stringify(valid())+'\n```','null','[]',JSON.stringify({summary:'x',comments:null}),{comments:[]}]) assert.throws(()=>validateModelReview(raw,parseDiff(diff)));
});
test('summary and unexpected root keys are validated',()=>{
 rejected(v=>v.summary='');rejected(v=>v.summary='x'.repeat(2001));rejected(v=>v.unexpected=true);
});
test('empty trusted catalogue cannot publish a fabricated review',()=>assert.throws(()=>validateModelReview(JSON.stringify({summary:'x',comments:[]}),[])));
test('total output budget is enforced',()=>{
 const hunks=Array.from({length:13},(_,i)=>({hunk_id:i+1}));
 assert.throws(()=>validateModelReview(JSON.stringify({summary:'x',comments:hunks.map(h=>({...h,body:'x'.repeat(4000)}))}),hunks),/too large/);
});
test('too many or missing comments are rejected',()=>{
 rejected(v=>v.comments.pop());rejected(v=>v.comments.push({hunk_id:3,body:'extra'}));
});
test('model order never changes file and line ownership',()=>{
 const h=parseDiff(diff+'diff --git a/b.py b/b.py\n--- a/b.py\n+++ b/b.py\n@@ -3 +8 @@\n-x\n+y');
 const r=assembleReview({head_sha:'abcdef123',model:'b'},h,JSON.stringify({summary:'x',comments:[{hunk_id:3,body:'B file'},{hunk_id:2,body:'A second'},{hunk_id:1,body:'A first'}]}));
 assert.deepEqual(r.comments.map(c=>[c.path,c.line]),[['main.py',2],['main.py',50],['b.py',8]]);
 assert.match(r.comments[2].body,/B file/);assert.match(r.comments[0].body,/A first/);
});

// Execute the actual generated Code nodes. Network/model/table effects are explicit test doubles.
const workflow=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../workflows/review-assistant.json')));
function harness({response, failPublish=false}={}) {
 const rows=new Map(),calls={model:0,publish:0},trace=[];
 const run=event=>{
  const data=new Map();let input=[{json:event}],name='Select command and model';
  while(name) {
   trace.push(name);const node=workflow.nodes.find(n=>n.name===name);let branch=0,output=input;
   const $=n=>({first:()=>data.get(n)?.[0],all:()=>data.get(n)||[]});
   if(node.type==='n8n-nodes-base.code') output=new Function('$input','$',node.parameters.jsCode)({first:()=>input[0],all:()=>input},$);
   else if(name==='Primary review?') branch=input[0].json.mode==='primary'?0:1;
   else if(name==='Skip reviewed PR') output=rows.has(input[0].json.pr_key)?[]:input;
   else if(['Get PR','Check current head'].includes(name)) output=[{json:{id:123,state:'open',head:{sha:'abcdef123'}}}];
   else if(name==='Get diff') output=[{json:{data:diff}}];
   else if(name==='Review whole diff') {
    calls.model++;assert.equal(input.length,1);assert.equal(JSON.parse(input[0].json.prompt).diff,diff);
    output=[{json:{output:response??JSON.stringify(valid())}}];
   } else if(name==='Publish inline review') {
    if(failPublish) throw Error('HTTP publication failed');calls.publish++;output=[{json:{html_url:'https://example.test/review'}}];
   } else if(name==='Remember reviewed PR') rows.set($('Review context').first().json.pr_key,input[0].json.html_url);
   else throw Error('Unhandled node '+name);
   data.set(name,output);if(!output.length) break;
   input=output;name=workflow.connections[name]?.main?.[branch]?.[0]?.node;
  }
  return data;
 };
 return {run,rows,calls,trace};
}
const liveRepo={full_name:'shachenkovakate/ITMOv2'};
const liveComment=text=>({...comment(text),repository:liveRepo});
test('generated flow makes one call for all hunks and deduplicates only primary',()=>{
 const h=harness();h.run({...opened,repository:liveRepo});assert.deepEqual(h.calls,{model:1,publish:1});assert.equal(h.rows.size,1);
 h.run(liveComment('/make_ai_review'));assert.deepEqual(h.calls,{model:1,publish:1});assert.equal(h.trace.at(-1),'Skip reviewed PR');
 h.run(liveComment('/make_other_ai_review'));assert.deepEqual(h.calls,{model:2,publish:2});assert.equal(h.rows.size,1);
});
test('invalid model JSON prevents publication and table write',()=>{
 const h=harness({response:'broken'});assert.throws(()=>h.run(liveComment('/make_ai_review')),/Invalid model review/);
 assert.deepEqual(h.calls,{model:1,publish:0});assert.equal(h.rows.size,0);
});
test('failed GitHub publication never marks PR as reviewed',()=>{
 const h=harness({failPublish:true});assert.throws(()=>h.run(liveComment('/make_ai_review')),/publication failed/);assert.equal(h.rows.size,0);
});
test('closed event exits before model and GitHub requests',()=>{
 const h=harness();h.run({...opened,repository:liveRepo,action:'closed'});assert.deepEqual(h.calls,{model:0,publish:0});assert.deepEqual(h.trace,['Select command and model']);
});
test('whole-diff workflow has one item, no automatic model retries or agent loop',()=>{
 const prepare=workflow.nodes.find(n=>n.name==='Prepare whole diff');
 const result=new Function('$input','$',prepare.parameters.jsCode)({first:()=>({json:{data:diff}})},()=>({first:()=>({json:{model:'a'}})}));
 assert.equal(result.length,1);assert.equal(result[0].json.hunks.length,2);
 assert.equal(workflow.nodes.find(n=>n.name==='Selected chat model').parameters.options.maxRetries,0);
 assert.equal(workflow.nodes.find(n=>n.name==='Review whole diff').parameters.options.maxIterations,1);
 assert.equal(workflow.nodes.find(n=>n.name==='Review whole diff').retryOnFail,false);
});
