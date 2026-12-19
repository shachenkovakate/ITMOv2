const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {buildFailureComment}=require('../src/failure');
const w=JSON.parse(fs.readFileSync(path.join(__dirname,'../workflows/review-assistant.json')));
const context={repository:'shachenkovakate/ITMOv2',number:10,mode:'primary',model:'openai/gpt-5.2'};
const make=(stage,error,extra={})=>buildFailureComment({context,stage,error,executionId:'12345',...extra});
test('provider details and arbitrary error text never enter the public message',()=>{
 const r=make('Review diff',{message:'secret-token; private prompt; stack trace'});
 assert.match(r.body,/Сервис модели/);assert.doesNotMatch(r.body,/secret-token|private prompt|stack trace/);assert.match(r.body,/make_ai_review/);
});
test('the second model receives its own retry command',()=>assert.match(make('Review diff','',{context:{...context,mode:'other'}}).body,/make_other_ai_review/));
test('oversized and binary PRs receive actionable instructions',()=>{
 assert.match(make('Prepare diff','PR too large: maximum 60000 characters').body,/Разделите изменения/);
 assert.match(make('Prepare diff',{message:'Binary changes are unsupported'}).body,/Вынесите двоичные/);
});
test('invalid model output is explained without publishing it',()=>{
 const r=make('Validate and build review','malformed response with private code');
 assert.match(r.body,/формата или полноты/);assert.doesNotMatch(r.body,/private code/);
});
test('publication failure never falsely claims that nothing was published',()=>{
 const r=make('Publish inline review','Timeout');assert.match(r.body,/Результат публикации неизвестен/);assert.match(r.body,/Сначала проверьте/);assert.doesNotMatch(r.body,/Ревью в этом запуске не опубликовано/);
});
test('table failure links the published review and discourages duplicate runs',()=>{
 const r=make('Remember reviewed PR','table unavailable',{reviewUrl:'https://github.com/shachenkovakate/ITMOv2/pull/10#pullrequestreview-123'});
 assert.match(r.body,/Ревью уже опубликовано/);assert.match(r.body,/Не запускайте ревью повторно/);assert.match(r.body,/pullrequestreview-123/);
});
test('untrusted links and execution IDs cannot inject into public Markdown',()=>{
 const r=make('Remember reviewed PR','',{reviewUrl:'https://evil.test/token',executionId:'123) @everyone'});
 assert.doesNotMatch(r.body,/evil|@everyone/);assert.match(r.body,/не определён/);
});
test('missing or foreign PR identity fails closed',()=>{
 for(const c of [null,{...context,number:0},{...context,number:'10'},{...context,repository:'elsewhere/repo'}]) assert.throws(()=>make('Get PR','',{context:c}),/validated PR/);
});
test('closed and changed PRs receive different next steps',()=>{
 assert.match(make('Validate unchanged PR','',{currentPr:{state:'closed'}}).body,/откройте его снова/);
 assert.match(make('Validate unchanged PR','',{currentPr:{state:'open'}}).body,/актуального коммита/);
});
// Follow real generated error edges and execute the real notification Code node.
function simulateFailure(stage,{deliveryFails=false,contextAvailable=true}={}) {
 const source=w.nodes.find(n=>n.name===stage);assert.equal(source.onError,'continueErrorOutput');
 let name=w.connections[stage].main[source.type==='n8n-nodes-base.if'?2:1][0].node;
 const previous=stage,trace=[],comments=[],data=new Map();
 if(contextAvailable)data.set('Select command and model',context);
 data.set('PR opened',{action:'opened',repository:{full_name:context.repository},pull_request:{number:10,id:100}});
 if(stage==='Remember reviewed PR')data.set('Publish inline review',{html_url:'https://github.com/shachenkovakate/ITMOv2/pull/10#pullrequestreview-123'});
 let input={error:{message:'simulated provider failure'}};
 const $=n=>({first:()=>{if(!data.has(n))throw Error('not executed');return {json:data.get(n)};}});
 while(name){
  trace.push(name);const node=w.nodes.find(n=>n.name===name);let branch=0;
  if(node.type==='n8n-nodes-base.code') {
   input=new Function('$input','$','$prevNode','$execution',node.parameters.jsCode)({first:()=>({json:input})},$,{name:previous},{id:'12345'})[0].json;data.set(name,input);
  } else if(name==='Publish failure comment') {
   if(deliveryFails){branch=1;input={error:{message:'GitHub unavailable'}};}else{comments.push(input.body);input={html_url:'https://github.com/shachenkovakate/ITMOv2/pull/10#issuecomment-1'};}
  } else if(node.type==='n8n-nodes-base.stopAndError') return {status:'error',trace,comments};
  else throw Error('Unexpected branch node: '+name);
  name=w.connections[name]?.main[branch]?.[0]?.node;
 }
 throw Error('Failure was silently marked successful');
}
test('every processing error reaches the comment branch then remains Error',()=>{
 const names=w.nodes.filter(n=>n.onError==='continueErrorOutput' && n.name!=='Publish failure comment').map(n=>n.name);
 assert.equal(names.length,13);
 for(const name of names){const r=simulateFailure(name);assert.equal(r.status,'error');assert.equal(r.comments.length,1);assert.deepEqual(r.trace,['Build failure comment','Publish failure comment','Finish with error']);}
});
test('a notification delivery failure stops without a notification loop or table write',()=>{
 const r=simulateFailure('Review diff',{deliveryFails:true});assert.equal(r.status,'error');assert.equal(r.comments.length,0);assert.equal(r.trace.filter(n=>n==='Publish failure comment').length,1);assert.ok(!r.trace.includes('Remember reviewed PR'));
});
test('early failure can recover the PR identity from the accepted trigger event',()=>{
 const r=simulateFailure('Select command and model',{contextAvailable:false});assert.equal(r.comments.length,1);
});
test('failure comments cannot trigger an AI review',()=>{
 const {normalizeEvent}=require('../src/review');const body=make('Review diff','').body;
 assert.equal(normalizeEvent({action:'created',repository:{full_name:context.repository},issue:{number:10,id:100,pull_request:{}},comment:{body,user:{type:'User'}}},{repository:context.repository,primaryModel:'a',otherModel:'b'}),null);
});
