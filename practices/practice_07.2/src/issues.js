'use strict';
function normalizeIssue(event, repository) {
  const b=event.body??event;
  if(!b.issue||b.issue.pull_request||b.repository?.full_name!==repository) return null;
  const opened=b.action==='opened'&&!b.comment;
  const retry=b.action==='created'&&b.comment?.user?.type==='User'&&
    typeof b.comment.body==='string'&&b.comment.body.trim()==='/retry_classification';
  if(!opened&&!retry) return null;
  // The command requests another attempt for the original Issue, not its commenter.

  return {repository,number:b.issue.number,issue_id:String(b.issue.id),issue_key:`${repository}#${b.issue.number}`,title:b.issue.title,body:b.issue.body??'',author:b.issue.user.login,created_at:b.issue.created_at,author_association:b.issue.author_association};
}
function welcomeContext(issue, pages) {
  // Use GitHub history, including closed Issues; a PR is not an Issue here.
  if (!pages.length || pages.some(p => p.statusCode !== 200 || !Array.isArray(p.body)))
    throw Error('Cannot verify author issue history');
  if (pages.at(-1).body.length >= 100 || pages.slice(0, -1).some(p => p.body.length !== 100))
    throw Error('Incomplete author issue history');
  const history = pages.flatMap(p => p.body).filter(i => !i.pull_request);
  if (history.some(i => !Number.isInteger(i.number) || !Number.isFinite(Date.parse(i.created_at)) ||
      i.user?.login?.toLowerCase() !== issue.author.toLowerCase()))
    throw Error('Invalid author issue history');
  // A known earlier Issue is enough to rule out a welcome even if GitHub has not listed the new Issue yet.
  if (!history.some(i => i.number <= issue.number))
    throw Error('Current Issue is missing from author history');
  history.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.number - b.number);
  return {...issue, first_time: history[0].number === issue.number, first_issue_number: history[0].number};
}
function classifyResult(result) {
  const r=result.output??result;
  if(typeof r.confidence!=='number'||!Number.isFinite(r.confidence)||r.confidence<0||r.confidence>1) throw Error('Invalid classifier confidence');
  return {type:['bug','task','feature'].includes(r.type)&&r.confidence>=0.8?r.type:'unknown',confidence:r.confidence};
}
function weekWindow(now=new Date()) {
  // Rolling seven days; scheduled runs cover Monday 09:00 to Monday 09:00 Moscow.
  const day=new Date(now.getTime()+3*3600000).toISOString().slice(0,10);
  const end=new Date(Math.floor(now.getTime()/1000)*1000);
  const start=new Date(end.getTime()-7*86400000);
  return {week_end:day,start:start.toISOString(),end:end.toISOString(),previous_end:new Date(end.getTime()-7*86400000+3*3600000).toISOString().slice(0,10)};
}
function aggregateIssues(responses, window) {
  const types={bug:0,task:0,feature:0,unknown:0}, authors={}, seen=new Set();
  for(const [type,response] of Object.entries(responses)) {
    if(response.incomplete_results||response.total_count>response.items.length) throw Error('Incomplete GitHub search results; paginate before sending report');
    for(const issue of response.items) {
      if(issue.pull_request||seen.has(issue.id)) continue;
      if(Date.parse(issue.created_at)<Date.parse(window.start)||Date.parse(issue.created_at)>=Date.parse(window.end)) continue;
      seen.add(issue.id);types[type]++;authors[issue.user.login]=(authors[issue.user.login]??0)+1;
    }
  }
  return {...window,types,authors,total:seen.size};
}
function compareWeeks(current, previous) {
  if(!previous) return {current,previous:null,delta:null};
  return {current,previous,delta:{total:current.total-previous.total,types:Object.fromEntries(Object.keys(current.types).map(t=>[t,current.types[t]-(previous.types[t]??0)])),authors:Object.fromEntries([...new Set([...Object.keys(current.authors),...Object.keys(previous.authors)])].sort().map(a=>[a,(current.authors[a]??0)-(previous.authors[a]??0)]))}};
}
function renderReport(data, annotation) {
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=s=>new Date(s).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const delta=v=>v==null?'—':v>0?'+'+v:String(v);
  const rows=entries=>entries.map(([key,count,change])=>`<tr><td style="padding:10px;border-bottom:1px solid #e2e8f0">${esc(key)}</td><td style="padding:10px">${count}</td><td style="padding:10px">${delta(change)}</td></tr>`).join('');
  const table=(title,body)=>`<h2 style="font-size:18px;margin-top:30px">${title}</h2><table style="width:100%;border-collapse:collapse;text-align:left"><tr style="background:#eef2ff"><th style="padding:10px">Группа</th><th>Issues</th><th>Δ</th></tr>${body}</table>`;
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Неделя в обращениях</title></head><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#172554"><div style="max-width:680px;margin:32px auto;background:#fff;padding:32px;border-radius:16px"><div style="font-size:12px;letter-spacing:2px;color:#6366f1">ITMO · GITHUB ISSUES</div><h1 style="font-size:30px">Неделя в обращениях</h1><p>${date(data.current.start)} — ${date(data.current.end)} МСК<br>Правая граница периода не включена.</p><div style="padding:20px;background:#172554;color:#fff;border-radius:12px"><strong style="font-size:36px">${data.current.total}</strong><br>новых классифицированных обращений · Δ ${delta(data.delta?.total)}</div>${table('По типам',rows(Object.entries(data.current.types).map(([k,v])=>[k,v,data.delta?.types[k]])))}${table('По авторам',rows([...new Set([...Object.keys(data.current.authors),...Object.keys(data.previous?.authors??{})])].sort((a,b)=>(data.current.authors[b]??0)-(data.current.authors[a]??0)).map(k=>[k,data.current.authors[k]??0,data.delta?.authors[k]])))}<h2 style="font-size:18px;margin-top:30px">AI-комментарий недели</h2><p style="line-height:1.6;white-space:pre-wrap">${esc(annotation)}</p><p style="font-size:12px;color:#64748b">${data.previous?(data.previous.source==='simulated'?'Предыдущая неделя — явно смоделированный учебный пример, не реальные данные GitHub.':'Сравнение с предыдущим семидневным периодом.'):'Предыдущего периода в Data Table пока нет, сравнение не рассчитано.'} В отчёте учитываются Issues с лейблами bug, task, feature-request и needs-triage. PR исключены.</p></div></body></html>`;
}
module.exports={normalizeIssue,welcomeContext,classifyResult,weekWindow,aggregateIssues,compareWeeks,renderReport};
