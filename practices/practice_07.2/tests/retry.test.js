'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {normalizeIssue,welcomeContext}=require('../src/issues');
const repository='shachenkovakate/ITMOv2';
const issue={id:42,number:6,title:'Как запустить тесты?',body:'Нужна команда запуска.',user:{login:'kate'},created_at:'2026-12-01T10:00:00Z',author_association:'OWNER'};
const opened={action:'opened',repository:{full_name:repository},issue};
const retry={...opened,action:'created',comment:{body:'/retry_classification',user:{login:'reviewer',type:'User'},created_at:'2026-12-19T10:00:00Z'}};
test('retry retains the original Issue context even when another person comments later',()=>{
 assert.deepEqual(normalizeIssue(retry,repository),normalizeIssue(opened,repository));
 assert.deepEqual(normalizeIssue({body:retry},repository),normalizeIssue(opened,repository));
 assert.deepEqual(normalizeIssue({...retry,comment:{...retry.comment,body:' \n/retry_classification\n '}},repository),normalizeIssue(opened,repository));
});
test('only a new exact human command on an Issue in this repository is accepted',()=>{
 const rejected=[{...retry,action:'edited'},{...retry,action:'deleted'},
  {...retry,issue:{...issue,pull_request:{}}},{...retry,repository:{full_name:'other/repo'}},
  ...['/retry_classification please','Use /retry_classification','`/retry_classification`','/RETRY_CLASSIFICATION','ordinary comment',''].map(body=>({...retry,comment:{...retry.comment,body}})),
  {...retry,comment:{...retry.comment,user:{login:'bot',type:'Bot'}}},
  {...retry,comment:{...retry.comment,user:null}},{...retry,comment:null}];
 for(const event of rejected)assert.equal(normalizeIssue(event,repository),null,JSON.stringify(event));
});
test('first Issue stays first on retry even after later Issues; a later Issue stays non-first',()=>{
 const later={...issue,id:43,number:7,created_at:'2026-12-02T10:00:00Z'};
 const pages=[{statusCode:200,body:[later,{...issue,state:'closed'},{...issue,number:1,pull_request:{}}]}];
 for(const event of [opened,retry]) {
  const first=welcomeContext(normalizeIssue(event,repository),pages);
  assert.equal(first.first_time,true);assert.equal(first.first_issue_number,6);
  const next=welcomeContext(normalizeIssue({...event,issue:later},repository),pages);
  assert.equal(next.first_time,false);assert.equal(next.first_issue_number,6);
 }
});
for(const filename of ['issues.json','issues.verified.json'])test(`${filename}: both triggers share identity, dedup and first-Issue checks before the classifier`,()=>{
 const w=JSON.parse(fs.readFileSync(path.join(__dirname,'../workflows',filename)));
 const node=name=>w.nodes.find(n=>n.name===name),dest=name=>(w.connections[name]?.main[0]??[]).map(e=>e.node);
 assert.deepEqual(node('Issue command').parameters.events,['issue_comment']);
 for(const trigger of ['Issue opened','Issue command'])assert.deepEqual(dest(trigger),['Issue context']);
 assert.deepEqual(dest('Issue context'),['Skip processed issue']);
 assert.equal(node('Skip processed issue').parameters.operation,'rowNotExists');
 assert.deepEqual(dest('Skip processed issue'),['Get author issues']);
 assert.deepEqual(dest('Get author issues'),['Welcome context']);
 assert.deepEqual(dest('Welcome context'),['Classifier arguments']);
 const run=event=>JSON.parse(JSON.stringify(vm.runInNewContext('(function(){'+node('Issue context').parameters.jsCode+'})()',{$input:{first:()=>({json:event})}},{timeout:1000})));
 assert.deepEqual(run(retry),run(opened));
 const context=run(retry)[0].json;
 const filter=node('Skip processed issue').parameters.filters.conditions[0];
 assert.equal(filter.keyName,'issue_key');assert.equal(filter.condition??'eq','eq');
 const key=vm.runInNewContext(filter.keyValue.slice(3,-2).trim(),{$:()=>({first:()=>({json:context})})});
 assert.equal(key,repository+'#6');
 const failureBody=require('../src/failure').buildFailureComment({context,stage:'Execute classifier',error:'timeout',executionId:1}).body;
 assert.deepEqual(run({...retry,comment:{...retry.comment,body:failureBody}}),[],'failure notification must not trigger another attempt');
});
test('recorded GitHub history keeps actual Issue #6 first when retried by another commenter',()=>{
 const history=JSON.parse(fs.readFileSync(path.join(__dirname,'../evidence/retry-command/author-history.json')));
 const original=history.find(i=>i.number===6);
 assert.ok(original&&!original.pull_request);assert.ok(history.some(i=>i.number>6));
 const event={...retry,issue:original};
 const result=welcomeContext(normalizeIssue(event,repository),[{statusCode:200,body:history}]);
 assert.equal(result.first_time,true);assert.equal(result.first_issue_number,6);
 assert.equal(result.author,original.user.login);assert.equal(result.created_at,original.created_at);
});
