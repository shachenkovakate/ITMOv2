'use strict';
const $=id=>document.getElementById(id);
const characters={
 mira:{name:'Мира Волкова',initial:'М',description:'Вернулась в приморский город после десяти лет молчания. Ищет сестру и боится узнать, почему та исчезла.',want:'Найти Анну',color:'#9b7abb'},
 lev:{name:'Лев Северин',initial:'Л',description:'Смотритель маяка. Знает, кто приходил в ночь исчезновения, но обещал хранить чужую тайну.',want:'Сдержать обещание',color:'#659a94'},
 anna:{name:'Анна Волкова',initial:'А',description:'Исчезнувшая сестра Миры. Оставила письмо, которое должно было прийти только после её отъезда.',want:'Начать другую жизнь',color:'#c59e5c'}
};
let scenes=[
 {id:'return',title:'Возвращение',day:1,time:'09:00',location:'Порт',character:'mira',chapter:'Глава I',x:50,y:75,summary:'Город пах солью и мокрой древесиной. За десять лет здесь не изменилось ничего, кроме того, ради чего Мира вернулась.',purpose:'Мира узнаёт, что сестра исчезла.',warning:false},
 {id:'letter',title:'Письмо из тишины',day:2,time:'12:00',location:'Дом Анны',character:'anna',chapter:'Глава II',x:395,y:40,summary:'«Если ты это читаешь, не ищи меня на маяке». Ни даты, ни подписи. Только пятно чернил там, где обычно было её имя.',purpose:'Анна оставляет Мире ложный след.',warning:false},
 {id:'lighthouse',title:'Свет в окне',day:3,time:'21:00',location:'Старый маяк',character:'mira',chapter:'Глава IV',x:780,y:120,summary:'На верхнем этаже горел свет. Мира подняла голову — в окне стояла женщина. На мгновение ей показалось, что это она сама.',purpose:'Мира нарушает просьбу из письма.',warning:true},
 {id:'watchman',title:'Смотритель',day:1,time:'18:00',location:'Старый маяк',character:'lev',chapter:'Глава I',x:95,y:380,summary:'Лев дважды проверил замок. Потом вернулся и проверил ещё раз. За дверью было тихо — слишком тихо для пустой комнаты.',purpose:'Первый намёк на тайну смотрителя.',warning:false},
 {id:'read',title:'Прочитанное письмо',day:2,time:'10:00',location:'Кофейня у порта',character:'mira',chapter:'Глава III',x:455,y:385,summary:'Мира перечитала последнюю строчку и позвонила Льву. Он ответил прежде, чем закончился первый гудок.',purpose:'Письмо становится причиной встречи.',warning:true},
 {id:'station',title:'Последний поезд',day:3,time:'21:15',location:'Старый вокзал',character:'mira',chapter:'Глава V',x:815,y:440,summary:'Билет остался у неё в руке. Мира смотрела на уходящий поезд и впервые не знала, кого она провожает — сестру или прежнюю себя.',purpose:'Мира решает остаться и узнать правду.',warning:true}
];
const links=[['return','letter'],['letter','lighthouse'],['watchman','read'],['read','station'],['letter','read'],['lighthouse','station']];
let selected='station',filter='all',view='map',editing=false,busy=false;
const svgNS='http://www.w3.org/2000/svg';
function text(tag,value,className=''){const e=document.createElement(tag);e.textContent=value;e.className=className;return e;}
function renderMap(){
 $('scene-nodes').replaceChildren();
 scenes.forEach((s,index)=>{
  const b=document.createElement('button');b.type='button';b.className='scene-node'+(selected===s.id?' selected':'')+(filter!=='all'&&s.character!==filter?' dimmed':'');b.dataset.character=s.character;b.style.left=s.x+'px';b.style.top=s.y+'px';b.setAttribute('aria-label',`${s.title}, день ${s.day}, ${s.time}, ${s.location}`);b.setAttribute('aria-pressed',String(selected===s.id));
  const meta=text('div','', 'scene-meta');meta.append(text('span',s.chapter),text('span',`День ${s.day} · ${s.time}`));
  const bottom=text('div','','scene-bottom');bottom.append(text('span','',`thread-swatch ${s.character}`),text('span',characters[s.character].name.split(' ')[0]));if(s.warning)bottom.append(text('span','! противоречие','node-warning'));
  b.append(meta,text('h3',s.title),text('span',s.location,'scene-location'),bottom);b.onclick=()=>selectScene(s.id);$('scene-nodes').append(b);
 });
 $('connections').querySelectorAll('path.connection,text').forEach(e=>e.remove());
 links.forEach(([a,b],index)=>{const from=scenes.find(s=>s.id===a),to=scenes.find(s=>s.id===b);if(!from||!to)return;const path=document.createElementNS(svgNS,'path');let d;if(from.x===to.x){d=`M ${from.x+98} ${from.y+153} C ${from.x+98} ${from.y+180},${to.x+98} ${to.y-20},${to.x+98} ${to.y-5}`;}else{d=`M ${from.x+196} ${from.y+76} C ${from.x+225} ${from.y+76},${to.x-30} ${to.y+76},${to.x-5} ${to.y+76}`;}path.setAttribute('d',d);path.setAttribute('class','connection'+(index===2?' secondary-thread':'')+(index>3?' conflict-connection':''));$('connections').append(path);});
 $('scene-count').textContent=`${scenes.length} сцен · 3 линии`;renderInspector();renderList();
}
function renderInspector(){
 const s=scenes.find(s=>s.id===selected)||scenes[0];if(!s)return;selected=s.id;$('scene-index').textContent=`${String(scenes.indexOf(s)+1).padStart(2,'0')} / ${String(scenes.length).padStart(2,'0')}`;
 const chip=text('span','','character-chip');chip.append(text('span','',`thread-swatch ${s.character}`),text('span',characters[s.character].name));
 const facts=text('dl','','facts');[['Когда',`День ${s.day} · ${s.time}`],['Где',s.location],['Длительность','30 минут']].forEach(([name,val])=>{const row=text('div','','fact-row');row.append(text('dt',name),text('dd',val));facts.append(row);});
 const purpose=text('p','','scene-purpose');purpose.append(text('strong','СДВИГ В ИСТОРИИ'),document.createTextNode(s.purpose));
 $('inspector-content').replaceChildren(text('span',s.chapter,'scene-chapter'),text('h2',s.title),chip,facts,text('blockquote',s.summary,'excerpt'),purpose);
}
function selectScene(id){selected=id;renderMap();if(innerWidth<900)$('inspector').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}
function renderList(){
 $('scene-list').replaceChildren();scenes.filter(s=>filter==='all'||s.character===filter).sort((a,b)=>a.day-b.day||a.time.localeCompare(b.time)).forEach(s=>{const b=text('button','','list-row');b.append(text('strong',s.title),text('small',`День ${s.day}, ${s.time} · ${s.location}`));b.onclick=()=>selectScene(s.id);$('scene-list').append(b);});
}
function renderCharacters(){
 $('character-view').replaceChildren();Object.entries(characters).forEach(([id,c])=>{const card=text('article','','character-card'),avatar=text('span',c.initial,`portrait ${id}`),b=text('button','Показать сюжетную линию','secondary');b.onclick=()=>{setView('map');setFilter(id);};card.append(avatar,text('h2',c.name),text('p',c.description),text('p','Главное желание: '+c.want),b);$('character-view').append(card);});
}
function setView(next){view=next;document.querySelector('.zoom-toolbar').hidden=next!=='map';$('scene-count').textContent=`${scenes.length} сцен · 3 линии`;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===next));$('view-title').textContent=next==='characters'?'Персонажи':next==='conflicts'?'Противоречия':'Доска истории';$('view-subtitle').textContent=next==='characters'?'У каждого своя причина остаться.':next==='conflicts'?'Разберись, где история спорит сама с собой.':'Собирай улики. Соединяй догадки. Находи свою историю.';$('canvas-viewport').hidden=next!=='map';$('scene-list').hidden=true;$('character-view').hidden=next!=='characters';$('conflict-tray').hidden=next==='characters';$('empty-project').hidden=true;$('inspector').hidden=next==='characters';$('map-mode').setAttribute('aria-pressed','true');$('list-mode').setAttribute('aria-pressed','false');renderCharacters();}
function setFilter(id){filter=id;document.querySelectorAll('[data-character].thread-filter').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.character===id)));renderMap();}
function openForm(edit=false){editing=edit;$('scene-form').reset();$('form-error').hidden=true;$('form-status').textContent='';busy=false;$('save-scene').disabled=false;$('dialog-title').textContent=edit?'Редактировать сцену':'Новая сцена';$('save-scene').textContent=edit?'Сохранить изменения':'Добавить на карту';if(edit){const s=scenes.find(s=>s.id===selected);$('scene-title').value=s.title;$('scene-summary').value=s.summary;$('scene-day').value=s.day;$('scene-time').value=s.time;$('scene-location').value=s.location;$('scene-character').value=s.character;}if(!$('scene-dialog').open)$('scene-dialog').showModal();$('scene-title').focus();}
function closeForm(){if(!busy)$('scene-dialog').close();}
$('scene-form').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;$('form-error').hidden=true;
 if(!$('scene-title').value.trim()){$('form-error').textContent='Назови сцену, чтобы найти её на карте.';$('form-error').hidden=false;$('scene-title').focus();return;}
 if(!Number.isInteger(+$('scene-day').value)||+$('scene-day').value<1||!$('scene-time').value){$('form-error').textContent='Укажи день истории от 1 и время события.';$('form-error').hidden=false;return;}
 busy=true;$('save-scene').disabled=true;$('save-scene').textContent='Сохраняем…';$('form-status').textContent='Добавляем сцену в эту демонстрацию…';await new Promise(r=>setTimeout(r,1100));
 const data={title:$('scene-title').value,summary:$('scene-summary').value,day:+$('scene-day').value,time:$('scene-time').value,location:$('scene-location').value,character:$('scene-character').value};
 if(editing)Object.assign(scenes.find(s=>s.id===selected),data);else{selected='new-'+Date.now();scenes.push({...data,id:selected,x:760,y:82,chapter:'Новая глава',purpose:'Пока не задано.',warning:false});$('map-canvas').style.width='1000px';}
 busy=false;$('scene-dialog').close();setView('map');renderMap();fitMap();$('notice').hidden=false;$('notice').textContent='Сцена сохранена в прототипе. В готовом сервисе она будет храниться в проекте.';$('add-scene').focus();
});
$('scene-dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('close-dialog').onclick=closeForm;$('cancel-dialog').onclick=closeForm;$('add-scene').onclick=()=>openForm();$('first-scene').onclick=()=>openForm();$('edit-scene').onclick=()=>openForm(true);
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));document.querySelectorAll('.thread-filter').forEach(b=>b.onclick=()=>setFilter(b.dataset.character));document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>selectScene(b.dataset.scene));$('check-story').onclick=()=>setView('conflicts');
$('map-mode').onclick=()=>{setView('map');};$('list-mode').onclick=()=>{setView('map');$('canvas-viewport').hidden=true;document.querySelector('.zoom-toolbar').hidden=true;$('scene-list').hidden=false;$('map-mode').setAttribute('aria-pressed','false');$('list-mode').setAttribute('aria-pressed','true');};
$('state-picker').onchange=e=>{
 const state=e.target.value;busy=false;$('scene-dialog').close();$('notice').hidden=true;setView('map');
 if(state==='empty'){document.querySelector('.zoom-toolbar').hidden=true;$('canvas-viewport').hidden=true;$('empty-project').hidden=false;$('conflict-tray').hidden=true;$('inspector').hidden=true;$('scene-count').textContent='0 сцен';}
 if(['input','loading','error'].includes(state)){openForm();$('scene-title').value='Ночной разговор';$('scene-summary').value='Мира встречает Льва на вокзале. Он наконец готов рассказать, что видел.';}
 if(state==='loading'){busy=false;$('save-scene').disabled=true;$('save-scene').textContent='Сохраняем…';$('form-status').textContent='Сохраняем сцену… (статический макет состояния)';}
 if(state==='error'){$('form-error').hidden=false;$('form-error').textContent='Не удалось сохранить сцену. Твой текст остался здесь — попробуй ещё раз.';$('save-scene').textContent='Повторить сохранение';}
 if(state==='success'){$('notice').hidden=false;$('notice').textContent='Сцена добавлена. Она появилась на карте, связи сохранены. (Макет результата)';}
};
renderMap();

let zoom=1;
function applyZoom(value){zoom=Math.max(.35,Math.min(1.5,value));$('map-canvas').style.zoom=zoom;}
function fitMap(){applyZoom(Math.min(1,$('canvas-viewport').clientWidth/1060));}
$('zoom-in').onclick=()=>applyZoom(zoom+.15);$('zoom-out').onclick=()=>applyZoom(zoom-.15);$('zoom-fit').onclick=fitMap;
requestAnimationFrame(fitMap);

$('scene-title').addEventListener('input',()=>{if($('scene-title').value.trim())$('form-error').hidden=true;});

function enableDrag(el){
 let start=null,moved=false;
 el.addEventListener('pointerdown',e=>{if(e.button!==0)return;start={x:e.clientX,y:e.clientY,left:parseFloat(el.style.left||getComputedStyle(el).left),top:parseFloat(el.style.top||getComputedStyle(el).top)};moved=false;el.setPointerCapture(e.pointerId);});
 el.addEventListener('pointermove',e=>{if(!start)return;const dx=(e.clientX-start.x)/zoom,dy=(e.clientY-start.y)/zoom;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(moved){el.style.left=Math.max(0,start.left+dx)+'px';el.style.top=Math.max(0,start.top+dy)+'px';}});
 el.addEventListener('pointerup',()=>{start=null;});
 el.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopImmediatePropagation();}},true);
}
document.querySelectorAll('.loose-note').forEach(el=>{enableDrag(el);el.onclick=()=>{$('inspector-content').replaceChildren(text('span','Заметка автора','scene-chapter'),text('h2',el.querySelector('strong').textContent),text('blockquote',el.querySelector('small').textContent,'excerpt'));$('edit-scene').hidden=true;};});
