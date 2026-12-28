(() => {
 const root=document.documentElement, system=matchMedia('(prefers-reduced-motion: reduce)');
 const button=document.querySelector('.motion-switch');
 const animations=()=>!system.matches && !root.classList.contains('quiet');
 function apply(paused){
   root.classList.toggle('quiet',paused);
   button.hidden=system.matches;
   button.title=paused?'Resume animations':'Pause animations';
   button.setAttribute('aria-label',button.title);
   document.dispatchEvent(new Event('motionchange'));
 }
 let paused=false;
 try{paused=localStorage.getItem('reef-paused')==='yes'}catch{}
 apply(paused);
 button.onclick=()=>{
   paused=!paused;
   apply(paused);
   try{localStorage.setItem('reef-paused',paused?'yes':'no')}catch{}
 };
 system.onchange=()=>apply(paused);
 // Text stays readable without scripting. Only animate the first time it enters.
 const running=new Set();
 const moves=[
   ['.heading h1,.intro h1,.intro p,.bio p,.bio-actions,.spot p,.kitty-launch-story p,.mini-games p,.grad p,.contact p,.ai-intro,.studio-copy p,.journey p,.contact-copy p,.case p,.case figcaption', {translate:'0 24px'}],
   ['.bio h2,.spot h2,.kitty-launch h3,.section h2,.grad h3,.case h2,.challenge h3,.row h2,.studio-copy h2,.journey h2,.contact-copy h2,.toolkit-panel h3',{translate:'0 28px',scale:'.96'}],
   ['.portrait,.badge,.tag,.kitty-app-icon',{translate:'0 15px',scale:'.8',rotate:'-7deg'}],
   ['.stats>div,.flow li,.card,.pick,.lab-grid a,.craft a,.scene',{translate:'0 26px',scale:'.91'}],
   ['.art-stack',{translate:'0 18px',rotate:'-12deg',scale:'.85'}],
   ['.kitty-phone,.mini-games img,.grad-grid figure',{translate:'0 34px',rotate:'4deg'}],
   ['.logos img,.skills-row li,.contact-links a',{translate:'0 12px',scale:'.76'}],
   ['.toolkit-item',{translate:'0 25px'}],
   ['.skill-gem',{rotate:'-30deg',scale:'.55'}],
   ['.toolkit-tools ul',{translate:'0 12px'}],
   ['.timeline li',{translate:'12px 18px'}],
   ['.quote blockquote',{translate:'0 30px',rotate:'-1deg'}],
   ['.quote figcaption,.contact form>label,.contact form>button,.next-step,.bars',{translate:'0 18px'}]
 ];
 const frames=new WeakMap();
 const once=new IntersectionObserver(entries=>{
   let sequence=0;
   for(const {target,isIntersecting,boundingClientRect} of entries){
     if(!isIntersecting)continue;
     once.unobserve(target);
     target.classList.add('reached');
     if(!animations()||boundingClientRect.top<0||!target.animate)continue;
     const start=frames.get(target);
     const motion=target.animate([{...start,opacity:target.matches('.skill-gem,.toolkit-tools ul')?1:.32},{}],{
       duration:start.rotate?580:480,delay:Math.min(sequence++,4)*45,
       easing:'cubic-bezier(.18,.8,.24,1)',fill:'backwards'
     });
     running.add(motion);
     motion.onfinish=motion.oncancel=()=>running.delete(motion);
   }
 },{rootMargin:'0px 0px -3% 0px'});
 for(const [selector,start] of moves)document.querySelectorAll(selector).forEach(el=>{
   frames.set(el,start);
   once.observe(el);
 });
 document.addEventListener('motionchange',()=>{
   if(!animations())for(const motion of running)motion.cancel();
 });


 const menu=document.querySelector('.links,.jump');
 if(menu){
   const links=[...menu.querySelectorAll('a')], sections=links.map(a=>document.querySelector(a.hash));
   let queued=false,current=-1;
   const refresh=()=>{
     queued=false;
     const pos=sections.map(el=>el.getBoundingClientRect().top);
     const next=pos.reduce((best,y,i)=>y<=innerHeight*.33?i:best,0);
     if(current!==next){
       current=next;
       links.forEach((a,i)=>i===next?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
       const a=links[next];menu.scrollLeft=a.offsetLeft-(menu.clientWidth-a.offsetWidth)/2;
     }
   };
   const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(refresh)}};
   addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);
   refresh();
 }
})();
