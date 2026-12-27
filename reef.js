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
 const once=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries)if(isIntersecting){
     once.unobserve(target);
     target.classList.add('reached');
     if(animations() && target.getBoundingClientRect().top>10)
       target.animate([{opacity:.65,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:380,easing:'cubic-bezier(.2,.8,.25,1)'});
   }
 },{threshold:.06});
 document.querySelectorAll('.studio-copy,.journey,.contact-copy,.stats,.bars,.workbench,.challenge,.grad,.toolkit-panel,.contact,.spot,.kitty-launch').forEach(el=>once.observe(el));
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
