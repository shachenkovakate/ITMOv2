'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {normalizeIssue,classifyResult,weekWindow,aggregateIssues,compareWeeks,renderReport}=require('../src/issues');
const event={action:'opened',repository:{full_name:'owner/repo'},issue:{id:42,number:6,title:'Title',body:null,user:{login:'kate'},author_association:'NONE'}};
test('only opened Issues in the configured repo are processed',()=>{
 assert.equal(normalizeIssue({...event,action:'labeled'},'owner/repo'),null);
 assert.equal(normalizeIssue(event,'other/repo'),null);
 assert.equal(normalizeIssue({...event,issue:{...event.issue,pull_request:{}}},'owner/repo'),null);
 assert.deepEqual(normalizeIssue(event,'owner/repo'),{repository:'owner/repo',number:6,issue_id:'42',issue_key:'owner/repo#6',title:'Title',body:'',author:'kate',created_at:undefined,author_association:'NONE'});
});
test('confidence threshold including exact boundary and structured output',()=>{
 assert.equal(classifyResult({type:'bug',confidence:.7999}).type,'unknown');
 assert.equal(classifyResult({output:{type:'bug',confidence:.8}}).type,'bug');
 assert.equal(classifyResult({type:'invented',confidence:1}).type,'unknown');
 for(const c of [-1,1.1,'0.9',NaN])assert.throws(()=>classifyResult({type:'bug',confidence:c}));
});
test('Monday schedule covers exactly seven days and uses Moscow date',()=>{
 const w=weekWindow(new Date('2026-12-21T06:00:00Z'));assert.equal(w.start,'2026-12-14T06:00:00.000Z');assert.equal(w.week_end,'2026-12-21');assert.equal(w.previous_end,'2026-12-14');
 assert.equal(weekWindow(new Date('2026-12-20T22:00:00Z')).week_end,'2026-12-21');
});
const window={start:'2026-12-10T12:00:00.000Z',end:'2026-12-17T12:00:00.000Z'};
const issue=(id,date,extra={})=>({id,created_at:date,user:{login:'kate'},...extra});
test('aggregation deduplicates labels, excludes PRs and exact end boundary',()=>{
 const bug={total_count:4,items:[issue(1,'2026-12-10T12:00:00Z'),issue(2,'2026-12-17T12:00:00Z'),issue(3,'2026-12-11T12:00:00Z',{pull_request:{}}),issue(4,'2026-12-10T11:59:59Z')]};
 const task={total_count:1,items:[bug.items[0]]};assert.deepEqual(aggregateIssues({bug,task},window),{...window,types:{bug:1,task:0,feature:0,unknown:0},authors:{kate:1},total:1});
});
test('incomplete search is an error, never a partial report',()=>{
 for(const r of [{total_count:101,items:[]},{total_count:0,items:[],incomplete_results:true}])assert.throws(()=>aggregateIssues({bug:r},window));
});
test('deltas retain authors who disappeared',()=>{
 const current={types:{bug:1,task:1,feature:1,unknown:1},authors:{kate:4},total:4};const previous={types:{bug:2,task:1},authors:{demo:3},total:3};
 assert.deepEqual(compareWeeks(current,previous).delta,{total:1,types:{bug:-1,task:0,feature:1,unknown:1},authors:{demo:-3,kate:4}});assert.equal(compareWeeks(current,null).delta,null);
});
test('email escapes model text and labels simulated baseline clearly',()=>{
 const current={...window,types:{bug:1},authors:{'<user>':1},total:1};const html=renderReport(compareWeeks(current,{...current,source:'simulated'}),'<script>alert(1)</script>');
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('&lt;user&gt;'));assert.ok(html.includes('смоделированный учебный пример'));
});
