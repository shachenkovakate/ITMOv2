'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {buildFailureComment}=require('../src/failure');
const context={repository:'shachenkovakate/ITMOv2',number:17};
const run=error=>buildFailureComment({context,stage:'Execute classifier',error,executionId:12345});
test('safe comment identifies Issue, explains retry, and keeps raw errors private',()=>{
 const raw='private token=fixture-secret internal host example.invalid';const r=run(raw);
 assert.equal(r.repository,context.repository);assert.equal(r.number,17);
 assert.ok(r.body.includes('Не удалось выполнить автоматическую классификацию'));
 assert.ok(r.body.includes('отдельный комментарий с командой `/retry_classification`'));
 assert.ok(r.body.includes('Закрывать и заново открывать Issue не нужно'));
 assert.ok(r.body.includes('<!-- itmo-issue-failure:12345 -->'));
 assert.ok(!JSON.stringify(r).includes('fixture-secret'));assert.ok(!r.body.includes('\\n'));
});
test('known errors select fixed descriptions, never quote arbitrary model output',()=>{
 for(const [error,expected] of [[{message:'request timed out'},'отведённое время'],[{statusCode:429},'ограничил число запросов'],['401 Unauthorized','получить доступ'],['Model output parser failed: fixture-secret','проверку формата'],['Invalid classifier confidence','проверку формата']]){
  const r=run(error);assert.ok(r.body.includes(expected),r.body);assert.ok(!r.body.includes('fixture-secret'));
 }
});
test('invalid repository, Issue identity or failure stage cannot send a comment',()=>{
 for(const c of [null,{...context,repository:'other/repo'},{...context,number:0},{...context,number:'17'},{...context,number:1.5}])
  assert.throws(()=>buildFailureComment({context:c,stage:'Execute classifier'}));
 assert.throws(()=>buildFailureComment({context,stage:'Record issue'}));
 const r=buildFailureComment({context,stage:'Execute classifier',executionId:'<injected>'});assert.ok(!r.body.includes('<injected>'));
});
for(const filename of ['issues.json','issues.verified.json']) {
 test(`${filename}: classifier failure notifies then stops, with no route to Record issue`,()=>{
  const w=JSON.parse(fs.readFileSync(path.join(__dirname,'../workflows',filename)));
  const n=name=>w.nodes.find(n=>n.name===name),dest=(name,index=0)=>w.connections[name]?.main[index]?.map(e=>e.node)??[];
  assert.equal(n('Execute classifier').onError,'continueErrorOutput');
  assert.deepEqual(dest('Execute classifier'),['Route type']);assert.deepEqual(dest('Execute classifier',1),['Build failure comment']);
  assert.deepEqual(dest('Build failure comment'),['Publish failure comment']);
  assert.equal(n('Publish failure comment').onError,'continueErrorOutput');
  for(const index of [0,1]) assert.deepEqual(dest('Publish failure comment',index),['Finish with error']);
  assert.equal(n('Finish with error').type,'n8n-nodes-base.stopAndError');assert.deepEqual(dest('Finish with error'),[]);
  const visited=new Set(),pending=['Build failure comment'];while(pending.length){const name=pending.pop();if(visited.has(name))continue;visited.add(name);for(const output of w.connections[name]?.main??[])for(const e of output)pending.push(e.node);}
  assert.ok(!visited.has('Record issue'));assert.ok(!visited.has('Reply to issue'));assert.deepEqual(dest('Label unknown'),['Record issue']);
  const result=vm.runInNewContext('(function(){'+n('Build failure comment').parameters.jsCode+'})()',{$:()=>({first:()=>({json:context})}),$prevNode:{name:'Execute classifier'},$input:{first:()=>({json:{error:{message:'request timed out'}}})},$execution:{id:12345}},{timeout:1000});
  assert.equal(result[0].json.body,run('request timed out').body);
  const expression=n('Publish failure comment').parameters.jsonBody.slice(3,-2).trim();
  assert.equal(JSON.parse(vm.runInNewContext(expression,{$json:result[0].json})).body,result[0].json.body);
  const end=n('Finish with error').parameters.errorMessage.slice(3,-2).trim();
  for(const output of [{html_url:'https://github.com/shachenkovakate/ITMOv2/issues/17#issuecomment-1'},{error:'connection failed'}]){
   const msg=vm.runInNewContext(end,{$:()=>({first:()=>({json:result[0].json})}),$json:output});
   assert.ok(msg.includes(output.html_url?'Failure comment published.':'Failure comment could not be published;'));assert.ok(msg.includes('12345'));
  }
 });
}
