'use strict';
(async()=>{
 const html=await(await fetch('/static/index.html')).text();
 const buttons=[...document.querySelectorAll('[data-state]')];
 function show(state){
  const doc=new DOMParser().parseFromString(html,'text/html');
  doc.querySelectorAll('script').forEach(n=>n.remove());
  doc.querySelectorAll('a').forEach(n=>n.removeAttribute('href'));
  const $=id=>doc.getElementById(id);
  doc.body.dataset.state=['initial','input'].includes(state)?'idle':state==='empty'?'success':state;
  if(state!=='initial'){$('diff').textContent=window.DIFF_EXAMPLES[state==='empty'?'clean':'risks'];$('character-count').textContent=`${Array.from($('diff').textContent).length} / 20 000`;}
  $('empty-state').hidden=!['initial','input'].includes(state);
  $('loading-state').hidden=state!=='loading';
  if(state==='loading'){$('status').textContent='Анализируем diff…';$('submit-review').querySelector('.submit-label').textContent='Проверяем…';}
  if(state==='error'){$('error').hidden=false;$('error').textContent='Не удалось связаться с сервисом. Проверьте подключение и повторите.';$('status').textContent='Анализ не завершён.';const retry=doc.createElement('button');retry.type='button';retry.className='btn btn-outline-secondary';retry.textContent='Повторить проверку';$('error').append(doc.createElement('br'),retry);}
  if(['success','empty'].includes(state)){
   $('result').hidden=false;$('status').textContent='Анализ завершён. Результат готов.';$('mode').textContent='ДЕМО — воспроизводимая подмена модели';
   $('summary').textContent='Демонстрационные правила проверили текстовые изменения в 1 файле. Это воспроизводимая подмена, не ответ внешнего AI.';
   $('risk-count').textContent=state==='empty'?'0':'1';$('no-risks').hidden=state!=='empty';
   if(state==='success'){const li=doc.createElement('li');li.className='risk-card';li.innerHTML='<p class="risk-location">review.py:2 · новая версия</p><p>Проверьте обработку отсутствующего поля diff и лимита размера.</p><p class="evidence-label">Цитата из diff</p><pre class="evidence">+    diff = payload["diff"]</pre>';$('risks').append(li);}
   const check=doc.createElement('li');check.textContent='Проверить изменённый сценарий на ожидаемом и ошибочном входе.';$('checks').append(check);$('request-id').textContent='Запрос: prototype-example';
  }
  doc.querySelectorAll('button').forEach(n=>{n.type='button';n.disabled=state==='loading';});$('diff').readOnly=true;$('diff').disabled=state==='loading';
  document.getElementById('preview').srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.state===state)));
  document.getElementById('prototype-status').textContent='Показан макет: '+buttons.find(b=>b.dataset.state===state).textContent;
 }
 buttons.forEach(b=>b.addEventListener('click',()=>show(b.dataset.state)));show('initial');
})();
