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
const stage=document.querySelector('.showcase');
if(stage){
 const roster=[
  ['gecko','Gecko Hole','Spatial puzzle · 100 levels','Bend a hole around corners to catch dumplings of the same color.','Watch Level 2','games.html?project=gecko#ai-games','Dumplings jumping over two colorful bent holes'],
  ['kitty','Kitty Balance Sort','Balance puzzle · Google Play','Sort kittens into matching trays without tipping the boat.','See the game ↓','#kitty','Kittens sailing in a pink boat'],
  ['sky','Sky Jump','Wingsuit racing · 5 courses','Dive between peaks and thread the rings to beat three rivals.','See the race ↗','games.html?project=sky#ai-games','A wingsuit pilot above snowcapped peaks'],
  ['shark','Aqua Race','Arcade racing · 1–4 players','Race on a shark, dive under bridges and land stunts for a speed boost.','See the race ↗','games.html?project=aqua#ai-games','A rider racing a pink shark']
 ];
 const selectors=[...stage.querySelectorAll('.lineup button')],copy=stage.querySelector('.feature-copy');
 let serial=0;
 async function choose(i){
  const request=++serial;
  const [key,name,kind,hook,label,url,alt]=roster[i];
  const base='assets/island/'+key;
  const wide=base+(i===1?'-hero':'')+'.webp',mobile=base+(i===1?'-mobile':'-sm')+'.webp';
  const next=new Image();
  next.src=innerWidth<=650?mobile:wide;
  try{await next.decode()}catch{return}
  if(request!==serial)return;
  stage.dataset.art=key;
  stage.querySelector('source').srcset=mobile;
  const art=stage.querySelector('.feature-art');
  art.src=wide;art.alt=alt;
  copy.querySelector('h1').textContent=name;
  copy.querySelector('span').textContent=kind;
  copy.querySelector('p').textContent=hook;
  const link=copy.querySelector('a');link.textContent=label;link.href=url;
  selectors.forEach((s,j)=>s.setAttribute('aria-pressed',i===j));
  if(!document.documentElement.classList.contains('quiet')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   copy.animate([{translate:'0 14px',opacity:.35},{}],{duration:320,easing:'ease-out'});
   art.animate([{opacity:.65},{}],{duration:260});
  }
 }
 selectors.forEach((button,i)=>button.onclick=()=>choose(i));
 const visibility=new IntersectionObserver(([entry])=>stage.classList.toggle('offscreen',!entry.isIntersecting));
 visibility.observe(stage);
}
const studioMap=document.querySelector('.studio-map');
if(studioMap){
 const arrival=new IntersectionObserver(([entry])=>{
   if(entry.intersectionRatio<.35)return;
   studioMap.classList.add('travelling');
   arrival.disconnect();
 },{threshold:.35});
 arrival.observe(studioMap);
}
