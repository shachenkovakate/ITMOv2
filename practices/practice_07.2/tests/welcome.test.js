'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {welcomeContext}=require('../src/issues');
const context={repository:'owner/repo',author:'kate',number:6,author_association:'NONE'};
const issue=(number,extra={})=>({number,created_at:`2026-12-${String(number).padStart(2,'0')}T12:00:00Z`,user:{login:'Kate'},...extra});
const page=body=>({statusCode:200,body});
test('first actual Issue gets welcome for any repository association',()=>{
 for(const association of ['OWNER','MEMBER','CONTRIBUTOR','NONE']) {
  const result=welcomeContext({...context,author_association:association},[page([issue(6),issue(7)])]);
  assert.equal(result.first_time,true);assert.equal(result.first_issue_number,6);
 }
});
test('closed earlier Issue prevents another welcome even for NONE',()=>{
 const result=welcomeContext(context,[page([issue(5,{state:'closed'}),issue(6)])]);
 assert.equal(result.first_time,false);assert.equal(result.first_issue_number,5);
});
test('earlier PR does not count; equal timestamps use issue number',()=>{
 assert.equal(welcomeContext(context,[page([issue(2,{pull_request:{}}),issue(6)])]).first_time,true);
 assert.equal(welcomeContext(context,[page([issue(6),issue(5,{created_at:issue(6).created_at})])]).first_time,false);
});
test('all pages are inspected, including after a page full of PRs',()=>{
 const prs=Array.from({length:100},(_,i)=>issue(i+100,{pull_request:{}}));
 assert.equal(welcomeContext(context,[page(prs),page([issue(5),issue(6)])]).first_time,false);
 assert.equal(welcomeContext(context,[page(prs),page([issue(6)])]).first_time,true);
});
test('missing, failed, malformed or incomplete history cannot grant welcome',()=>{
 const bad=[[],[page([])],[{statusCode:403,body:[]}],[page({})],[page([issue(7)])],
  [page([issue(6,{user:{login:'someone-else'}})])],[page([issue(6,{created_at:'bad'})])],
  [page(Array.from({length:100},()=>issue(6)))],[page([issue(6)]),page([])]];
 for(const pages of bad) assert.throws(()=>welcomeContext(context,pages));
});

test('known older Issue prevents welcome while current Issue is not listed yet',()=>{
 assert.equal(welcomeContext(context,[page([issue(5)])]).first_time,false);
});
