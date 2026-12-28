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
const arcade=document.querySelector('.arcade');
if(arcade){
 const visibility=new IntersectionObserver(([entry])=>{
   arcade.classList.toggle('offscreen',!entry.isIntersecting);
 });
 visibility.observe(arcade);
}
