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
const video=document.querySelector('.kitty-phone video');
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
const bench=document.querySelector('.workbench');
if(bench){
 const tabs=[...bench.querySelectorAll('.phase-tabs button')],status=bench.querySelector('.board-status'),orb=bench.querySelector('.orb');
 const pause=bench.querySelector('#pause-plan'),advance=bench.querySelector('#advance'),moves=bench.querySelector('.moves');
 const copy=[
 ['Give the player one goal','The pearl moves one tile at a time. I sketch the shortest route to the shell, then add coral to block other paths.','Watch prototype →'],
 ['Show the rule in motion','A short demonstration makes the move limit clear. Watch the pearl travel up one tile and right twice.','Try it yourself →'],
 ['Test the first move','Use the arrows to reach the shell. If players keep turning into coral, I’d check whether the blocked tiles are clear.','Reset puzzle']
 ];
 let x=0,y=2,steps=0,phase=0,paused=false,visible=false;
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('quiet');
 const sync=()=>{
  pause.hidden=phase!==1||calm();
  bench.classList.toggle('paused',paused||!visible||document.hidden);
  pause.textContent=paused?'Resume':'Pause';
  if(phase===1)status.textContent=calm()?'↑  →  →   ·   3 moves':paused?'Prototype paused':'Up, right, right';
 };
 const place=()=>{orb.style.transform='translate('+x*75+'px,'+(y-2)*75+'px)'};
 function select(i){
  phase=i;x=0;y=2;steps=0;paused=false;
  tabs.forEach((button,j)=>button.setAttribute('aria-pressed',i===j));
  bench.dataset.phase=i;place();
  bench.querySelector('.phase h3').textContent=copy[i][0];bench.querySelector('.phase p').textContent=copy[i][1];
  advance.textContent=copy[i][2];moves.hidden=i!==2;
  status.textContent=['Sketch the winning path','','3 moves left'][i];
  sync();
 }
 function move(d){
  if(phase!==2||steps>=3)return;
  let a=x+[-1,0,0,1][d],b=y+[0,-1,1,0][d];
  if(a<0||a>3||b<0||b>2||a===1&&b===0||a===2&&b===2){status.textContent='Blocked! Try another direction.';return}
  x=a;y=b;steps++;place();
  const won=x===2&&y===1;
  status.textContent=won?'You found the shell!':steps===3?'Out of moves. Try again.':(3-steps)+(steps===2?' move left':' moves left');
  if(steps<3)status.textContent+=' · Row '+(y+1)+', column '+(x+1);
  if(steps===3)advance.textContent=won?'Play again':'Try again';
 }
 tabs.forEach((button,i)=>button.onclick=()=>select(i));
 advance.onclick=()=>select(Math.min(2,phase+1));
 pause.onclick=()=>{paused=!paused;sync()};
 [...moves.children].forEach((b,i)=>b.onclick=()=>move(i));
 bench.onkeydown=e=>{const i=['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].indexOf(e.key);if(phase===2&&i>=0){e.preventDefault();move(i)}};
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(bench);
 document.addEventListener('visibilitychange',sync);document.addEventListener('motionchange',sync);
 select(0);
}
