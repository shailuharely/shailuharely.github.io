const box=document.querySelector('#lightbox'),viewer=box.querySelector('img');
const sources=[...document.querySelectorAll('.zoom')];
let gallery=[],position=0;
function renderPhoto(){
 const el=gallery[position],img=el.matches('img')?el:el.querySelector('img');
 viewer.src=img.src;viewer.alt=img.alt;
 box.querySelector('.caption').textContent=img.alt;
 box.querySelector('output').textContent=(position+1)+' / '+gallery.length;
}
sources.forEach(el=>{
 if(el.matches('img')){
   el.tabIndex=0;el.setAttribute('role','button');
   el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}};
 }
 el.setAttribute('aria-haspopup','dialog');
 el.onclick=()=>{
   gallery=sources.filter(s=>s.closest('.grad,.kitty-launch')===el.closest('.grad,.kitty-launch'));
   position=gallery.indexOf(el);renderPhoto();box.showModal();
 };
});
function cycle(delta){position=(position+delta+gallery.length)%gallery.length;renderPhoto()}
box.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>cycle(+b.dataset.dir));
box.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();cycle(e.key==='ArrowRight'?1:-1)}};
box.onclick=e=>{if(e.target===box)box.close()};
const video=document.querySelector('video');
if(video){
 new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)video.pause()}).observe(video);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()});
}
async function copy(text,button){
 const initial=button.textContent;
 try{await navigator.clipboard.writeText(text);button.textContent='Copied!';button.disabled=true;setTimeout(()=>{button.textContent=initial;button.disabled=false},1800)}
 catch{prompt('Copy this text',text)}
}
document.querySelectorAll('.copy-email').forEach(button=>{button.setAttribute('aria-live','polite');button.onclick=()=>copy(button.dataset.email,button)});
const form=document.querySelector('#contact-form');
if(form){
 const draft=()=>{
   const {name,email,service,message}=Object.fromEntries(new FormData(form));
   return {subject:service+' enquiry from '+name.trim(),body:'Hi Hemasailesh,\n\n'+(message.trim()||'I’d like to discuss '+service.toLowerCase()+'.')+'\n\n'+name.trim()+'\n'+email.trim()};
 };
 form.onsubmit=e=>{
   e.preventDefault();
   const {subject,body}=draft();
   location.href='mailto:shailuharely@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 };
 const button=form.querySelector('.copy-draft');
 button.setAttribute('aria-live','polite');
 button.onclick=()=>{if(form.reportValidity()){const {subject,body}=draft();copy(subject+'\n\n'+body,button)}};
}
document.querySelectorAll('a[href="#message"],a[href="#cohort"]').forEach(link=>link.addEventListener('click',()=>{document.querySelector(link.hash).open=true}));
const stage=document.querySelector('.showcase');
if(stage){
 const visibility=new IntersectionObserver(([entry])=>stage.classList.toggle('offscreen',!entry.isIntersecting));
 visibility.observe(stage);
}
const studioMap=document.querySelector('.studio-map');
if(studioMap){
 const boat=studioMap.querySelector('.voyager'),path=studioMap.querySelector('#sailing-line');
 const signs=studioMap.querySelectorAll('a'),dots=studioMap.querySelectorAll('.trip g');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const length=path.getTotalLength();
 let facing=1,visible=false,frame=0,last=0,current=0,target=0,dirty=true,port=-1,passed=0;
 function stop(){
   cancelAnimationFrame(frame);frame=last=0;
 }
 function schedule(){
   dirty=true;
   if(!frame&&visible&&!document.hidden&&!reduced.matches&&!document.documentElement.classList.contains('quiet')){
     frame=requestAnimationFrame(move);
   }
 }
 function move(now){
   frame=0;
   if(dirty){
     const rect=studioMap.getBoundingClientRect();
     const water=rect.top+rect.width*.21;
     const progress=Math.min(1,Math.max(0,(.83-water/innerHeight)/.56));
     // Hold the midpoint for the central ten percent of the scroll range.
     target=progress<.45?progress/.9:progress>.55?(progress-.1)/.9:.5;
     dirty=false;
   }
   const dt=last?Math.min(50,now-last):16;
   current+=(target-current)*(1-Math.exp(-dt/88));
   if(Math.abs(target-current)<.0004)current=target;
   if(Math.abs(target-current)>.006)facing=Math.sign(target-current);
   const d=current*length;
   const point=path.getPointAtLength(d),ahead=path.getPointAtLength(d+3);
   const tilt=(ahead.y-point.y)*3.6;
   boat.setAttribute('transform','translate('+point.x+' '+point.y+') rotate('+tilt+') scale('+facing+' 1)');
   while(passed<14&&point.x>=273+344*Math.floor(passed/7)+17*(passed%7))dots[passed++].classList.add('sailed');
   while(passed>0&&point.x<273+344*Math.floor((passed-1)/7)+17*((passed-1)%7))dots[--passed].classList.remove('sailed');
   const next=current<.08?0:current>.92?2:Math.abs(current-.5)<.065?1:-1;
   if(port!==next){
     if(port>=0)signs[port].classList.remove('docked');
     if(next>=0)signs[next].classList.add('docked');
     port=next;
   }
   if(current!==target){last=now;frame=requestAnimationFrame(move)}else last=0;
 }
 new IntersectionObserver(([entry])=>{
   visible=entry.isIntersecting;
   if(visible){window.addEventListener('scroll',schedule,{passive:true});schedule()}
   else{window.removeEventListener('scroll',schedule);stop()}
 }).observe(studioMap);
 new ResizeObserver(schedule).observe(studioMap);
 window.addEventListener('resize',schedule);
 for(const event of ['motionchange','visibilitychange'])document.addEventListener(event,()=>{stop();schedule()});
}

// Decorative motion stays idle until the visitor interacts.
const heart=document.querySelector('.heart-pop');
if(heart)heart.onclick=()=>{
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('quiet');
 heart.setAttribute('aria-pressed',heart.classList.toggle('liked'));
 if(still||heart.childElementCount>1)return;
 for(let i=-2;i<3;i++){
   const bubble=document.createElement('i');bubble.textContent='♥';bubble.style.setProperty('--x',i*1.7+'em');bubble.style.setProperty('--y',(-4+Math.abs(i))+'em');
   heart.append(bubble);setTimeout(()=>bubble.remove(),1100);
 }
};
function openSection(){
 const el=document.getElementById(location.hash.slice(1));
 if(el?.tagName==='DETAILS')el.open=true;
}
openSection();addEventListener('hashchange',openSection);
const clips=document.querySelectorAll('[data-movie]');
if(clips.length){
 const control=document.querySelector('.clips');
 const modalPlay=document.createElement('button');
 modalPlay.className='paper';modalPlay.type='button';modalPlay.onclick=()=>control.click();
 box.querySelector('form').prepend(modalPlay);
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('quiet');
 let paused=calm();
 const paint=el=>{
   const play=el.dataset.seen==='1'&&!paused&&!document.hidden&&!box.open;
   const src='assets/island/'+el.dataset.movie+(play?'':'-still')+'.webp';
   if(el.getAttribute('src')!==src)el.src=src;
 };
 const refresh=()=>{
   modalPlay.textContent=control.textContent=paused?'Play clips':'Pause clips';
   clips.forEach(paint);
   const current=gallery[position]?.querySelector('[data-movie]');
   if(current&&box.open)viewer.src='assets/island/'+current.dataset.movie+(paused?'-still':'')+'.webp';
 };
 const onscreen=new IntersectionObserver(entries=>entries.forEach(({target,intersectionRatio})=>{
   target.dataset.seen=intersectionRatio>=.2?'1':'0';paint(target)
 }),{threshold:[0,.2]});
 clips.forEach(el=>onscreen.observe(el));
 control.onclick=()=>{paused=!paused;refresh()};
 document.addEventListener('motionchange',()=>{paused=calm();refresh()});
 document.addEventListener('visibilitychange',refresh);
 box.addEventListener('close',()=>{viewer.removeAttribute('src');refresh()});
 new MutationObserver(refresh).observe(box,{attributeFilter:['open']});
 new MutationObserver(refresh).observe(box.querySelector('output'),{childList:true});
 refresh();
}
const opening=document.querySelector('.example-row');
if(opening){
 const panel=opening.closest('.bench'),choices=panel.querySelectorAll('.choices button'),status=panel.querySelector('.feedback'),tray=panel.querySelector('.fruit-bin');
 const deck=[['🍎','apple'],['🍓','strawberry'],['🍐','pear'],['🚗','car'],['⛵','boat'],['🚲','bike']];
 const render=i=>{
   choices.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   tray.textContent='Fruit tray';opening.replaceChildren();
   status.textContent=i?'One fruit is visible. Which card fits?':'Three fruits are visible. Any of them fits.';
   (i?[3,1,5]:[0,1,2]).forEach(n=>{
    const b=document.createElement('button');b.textContent=deck[n][0];b.setAttribute('aria-label',deck[n][1]);
    b.onclick=()=>{
     if(n>2){status.textContent='That is a vehicle. Look for a fruit.';return}
     tray.textContent='Fruit tray  '+deck[n][0];status.textContent=i?'One legal opening move. The next step is clear.':'Three legal opening moves. The player must choose between them.';
     opening.querySelectorAll('button').forEach(v=>v.disabled=true);b.classList.add('sorted');
    };opening.append(b);
   });
 };
 choices.forEach((b,i)=>b.onclick=()=>render(i));render(0);
}
const rules=document.querySelector('.rules');
if(rules){
 const card=rules.querySelector('.sample'),action=rules.querySelector('.test-rule'),message=rules.querySelector('.rule-status'),buttons=rules.querySelectorAll('.choices button');
 const variants=[
  ['Can a player see why this card is blocked? Try removing the rope before sorting.','Cut rope','The path is clear. Now the fruit can move.'],
  ['What happens if a player waits? Try spending one turn elsewhere.','Skip a turn','The infection spreads. A visible warning makes that cost easier to anticipate.'],
  ['How many actions does a fastener cost? Remove the two screws one at a time.','Remove screw','Both screws are gone. The card is free.']
 ];
 let type=0,moves=0;
 const select=i=>{
   type=i;moves=0;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   rules.querySelector('.explain').textContent=variants[i][0];action.textContent=variants[i][1];message.textContent='';
   card.dataset.state=['rope','infection','screws'][i];
 };
 card.onclick=action.onclick=()=>{
  if(moves===(type===2?2:1)){select(type);return}
  moves++;
  if(type===2&&moves===1){card.dataset.state='single';message.textContent='One screw remains.';return}
  card.dataset.state=type===1?'spread':'clear';message.textContent=variants[type][2];action.textContent='Reset example';
 };
 buttons.forEach((b,i)=>b.onclick=()=>select(i));select(0)
}

const lesson=document.querySelector('.lesson');
if(lesson)lesson.querySelectorAll('button').forEach((btn,i)=>btn.onclick=()=>{
 lesson.classList.toggle('bending',i===1);
 lesson.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 lesson.querySelector('.move-result').textContent=i?'The front turns down and the tail follows around the corner.':'All four squares follow a straight path.';
});
const footer=document.querySelector('.ocean-end');
if(footer)new IntersectionObserver(([e],watch)=>{
 if(e.isIntersecting){footer.classList.add('surfacing');watch.disconnect()}
}).observe(footer);

const comparison=document.querySelector('.real-lesson');
if(comparison){
 const caption=comparison.querySelector('p'),startText=caption.textContent;
 const buttons=comparison.querySelectorAll('button');
 buttons.forEach((b,i)=>b.onclick=()=>{
   comparison.querySelectorAll('svg').forEach((svg,j)=>svg.style.display=i===j?'block':'none');
   buttons.forEach((el,j)=>el.setAttribute('aria-pressed',i===j));
   caption.textContent=i?'The colors swap sides below the gap. Both holes have to turn and cross the center to finish.':startText;
 });
}

const plot=document.querySelector('.plot');
if(plot){
 const results=[[4,6,2,14],[6,5,2,22],[6,7,4,48],[7,8,5,96],[7,10,6,136],[8,8,5,93],[9,8,6,108],[7,9,4,85],[8,9,6,76],[8,11,6,167],[8,13,8,155],[9,13,8,206],[8,10,6,102],[7,10,6,121],[8,13,6,255],[8,9,6,72],[9,13,5,211],[8,9,5,99],[8,12,7,245],[9,13,8,354],[8,9,6,80],[8,11,6,140],[8,12,6,179],[9,13,5,243],[9,11,6,288],[7,10,6,95],[8,12,7,169],[8,12,7,150],[8,13,7,136],[9,12,6,223],[9,13,8,141],[9,12,7,141],[8,9,6,86],[9,13,6,217],[9,12,7,295],[8,13,8,171],[9,13,8,160],[8,12,5,105],[8,10,6,134],[9,11,7,137],[9,13,8,207],[9,13,7,191],[8,13,8,175],[9,13,5,268],[9,13,8,307],[8,9,6,74],[9,12,7,126],[9,13,6,163],[8,12,7,111],[9,13,7,143],[9,11,5,187],[8,10,4,145],[8,10,4,120],[8,10,4,209],[9,11,7,147],[9,12,6,148],[9,13,8,139],[9,13,7,136],[8,13,8,134],[9,13,7,320],[8,9,6,63],[8,13,7,141],[9,13,8,119],[9,13,8,132],[9,13,8,317],[9,13,7,123],[8,13,8,178],[9,9,5,144],[9,13,7,109],[9,13,7,221],[9,10,5,158],[9,13,8,191],[9,13,8,204],[9,13,8,140],[9,13,7,298],[8,10,6,62],[9,13,8,156],[9,13,5,248],[9,13,5,132],[9,12,7,259],[9,13,8,183],[9,11,5,213],[9,13,8,163],[9,13,8,188],[9,13,8,308],[8,13,7,154],[9,11,5,191],[9,13,8,152],[9,13,8,183],[9,13,7,288],[8,9,6,70],[9,13,6,154],[9,13,7,150],[9,13,8,161],[9,13,7,158],[9,11,5,172],[9,13,7,182],[8,13,6,185],[9,12,6,91],[9,13,7,251]],buttons=[...plot.querySelectorAll('button')];
 const choose=i=>{
   const rows=results.slice(i*10,i*10+10),counts=rows.map(r=>r[3]);
   const average=counts.reduce((n,v)=>n+v,0)/10;
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   plot.querySelector('.plot-note').innerHTML='<strong>Levels '+(i*10+1)+'–'+(i*10+10)+'</strong><span>'+average+' steps on average</span><span>Range '+Math.min(...counts)+'–'+Math.max(...counts)+' steps</span>';
 };
 buttons.forEach((b,i)=>{
  b.onclick=()=>choose(i);
  b.onkeydown=e=>{
   const direction={ArrowRight:1,ArrowLeft:-1}[e.key];
   if(!direction)return;
   e.preventDefault();const n=(i+direction+10)%10;buttons[n].focus();choose(n)
  }
 });
 choose(1);
}
const aim=document.getElementById('aim');
if(aim){
 const bank=aim.closest('.bank'),line=bank.querySelector('.guide'),marker=bank.querySelector('.endpoint');
 const pink=[...bank.querySelectorAll('.blocker')].map(g=>{const m=g.transform.baseVal[0].matrix;return [m.e,m.f]});
 const surface=bank.querySelector('svg');
 function moveAim(e){
   const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(surface.getScreenCTM().inverse());
   aim.value=Math.round(point.y);draw();
 }
 surface.onpointerdown=e=>{if(e.isPrimary){surface.setPointerCapture(e.pointerId);moveAim(e)}};
 surface.onpointermove=e=>{if(surface.hasPointerCapture(e.pointerId))moveAim(e)};
 function draw(){
   const y=Number(aim.value),slope=(215-y)/156;
   let end=Math.min(296,24+(y-44)/slope),height=y-(end-24)*slope,blocked=false;
   for(const [x0,y0] of pink){
     const px=24+(x0-24+(y-y0)*slope)/(1+slope*slope);
     const distance=Math.hypot(px-x0,y-(px-24)*slope-y0);
     if(distance>=23)continue;
     const contact=px-Math.sqrt((529-distance*distance)/(1+slope*slope));
     if(contact<end){end=contact;height=y-(end-24)*slope;blocked=true}
   }
   const match=!blocked&&Math.abs(end-217)<11;
   line.setAttribute('d','M180 215L24 '+y+'L'+end+' '+height);
   bank.dataset.hit=match?'yes':'no';bank.querySelector('.target-line').setAttribute('cy',y);marker.setAttribute('cx',end);marker.setAttribute('cy',height);
   marker.setAttribute('fill',match?'#beff3d':'none');
   const text=match?'Match! The shot reaches the green pair.':blocked?'Blocked by pink. Aim higher on the wall.':end<206?'Too far left. Aim lower on the wall.':'Too far right. Aim higher on the wall.';
   bank.querySelector('output').textContent=text;
   aim.setAttribute('aria-valuetext',text);
 }
 aim.oninput=draw;
 document.getElementById('reset-aim').onclick=()=>{aim.value=116;draw();aim.focus()};
 draw();
}
