'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

for (const filename of ['issues.json','issues.verified.json']) {
 test(`${filename}: reply expression produces valid GitHub JSON for each type and author`,()=>{
  const workflow=JSON.parse(fs.readFileSync(path.join(__dirname,'../workflows',filename),'utf8'));
  const node=workflow.nodes.find(n=>n.name==='Reply to issue');
  const match=node.parameters.jsonBody.match(/^=\{\{\s*([\s\S]*?)\s*\}\}$/);
  assert.ok(match,'A complete n8n expression is required');
  for (const type of ['bug','task','feature']) for (const first_time of [false,true]) {
   const data={'Execute classifier':{type},'Issue context':{repository:'shachenkovakate/ITMOv2'},'Welcome context':{first_time}};
   const raw=vm.runInNewContext(`(${match[1]})`,{$:name=>({first:()=>({json:data[name]})})},{timeout:1000});
   const body=JSON.parse(raw);
   assert.deepEqual(Object.keys(body),['body']);
   assert.equal(body.body,(first_time?"Добро пожаловать!\nПравила участия: https://github.com/shachenkovakate/ITMOv2/blob/practice_07_2/practices/practice_07.2/CONTRIBUTING.md\n\n":"")+`Спасибо за обращение! Тип — ${type}. Мы передали его на рассмотрение.`);
  }
  assert.deepEqual(workflow.connections['Label unknown'].main[0].map(n=>n.node),['Record issue']);
  for (const type of ['bug','task','feature']) assert.deepEqual(workflow.connections['Label '+type].main[0].map(n=>n.node),['Reply to issue']);
 });
}
