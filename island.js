const games = document.querySelector('#games');
const more = document.querySelector('#more');
const filters = [...document.querySelectorAll('#filters button')];
const dialog = document.querySelector('dialog');
const detail = document.querySelector('#detail');
const title = document.querySelector('#detail-title');
const demos = [
  ['astro-sort','Astro Sort'], ['spool-sort','Spool Sort'], ['screw-collect','Sand'],
  ['cat-balance','Cat Balance'], ['ocean-sort','Ocean Sort'], ['cube-cannon','Cube Cannon'],
  ['roll-n-dye','Roll ’n’ Dye'], ['cat-sort-parade','Cat Sort Parade'], ['grill-stack-sort','Grill Stack Sort']
];
const played = new URLSearchParams(location.search).get('played');
let expanded = demos.some(([slug]) => slug === played);
for(const [slug,name] of demos){
  const link=document.createElement('a');
  link.className='card';
  link.href='ai-games/'+slug+'/index.html';
  link.dataset.category=slug==='cube-cannon'?'Action':'Puzzle';
  link.setAttribute('aria-label','Play '+name);
  link.hidden=true;
  if(slug===played)link.classList.add('just-played');
  link.innerHTML='<img loading="lazy" alt="" data-src="assets/ai-games/'+slug+'-gameplay.jpg"><span>'+name+'</span>';
  if(name.length>13)link.classList.add('long');
  games.append(link);
}
function display(category){
  filters.forEach(btn=>btn.setAttribute('aria-pressed',btn.textContent===category));
  for(const card of games.children){
    card.hidden=category==='All' ? !expanded && !card.dataset.preview : card.dataset.category!==category;
    const img=card.querySelector("img[data-src]"); if(!card.hidden && img && !img.src)img.src=img.dataset.src;
  }
  more.firstChild.nodeValue=expanded?'Show less ':'View all ';
  more.setAttribute('aria-expanded',expanded);
}
filters.forEach(btn=>btn.onclick=()=>{expanded=false;display(btn.textContent)});
more.onclick=()=>{expanded=!expanded;display('All')};
display('All');

const gamesInfo=[
 {id:'kitty',art:'boat',name:'Kitty Balance Sort',desc:'A cute puzzle game about <br>sorting and balancing kittens.',note:'4 days from idea to launch',alt:'Three kittens sailing in a pink boat'},
 {id:'sky',art:'sky',name:'Sky Jump',desc:'Fly through mountain passes <br>and beat your rivals to the finish.',note:'Wingsuit racing',alt:'A wingsuit pilot diving over snowy peaks',shots:'flight',copy:'Fly close to the slopes, line up the next ring and race three rivals. Five courses give you different routes to try.'},
 {id:'gecko',art:'gecko',name:'Gecko Hole',desc:'Slide the holes to collect <br>dumplings of the same color.',note:'100 puzzle levels',alt:'Colorful dumplings leaping into matching holes',copy:'Drag a hole across the board. Its tail follows like a gecko, so the path you take affects which dumpling you can reach next. Clear all the dumplings to finish the level.'},
 {id:'aqua',art:'shark',name:'Aqua Race',desc:'Ride a shark, dive under bridges <br>and land stunts for a speed boost.',note:'Up to 4 players',alt:'A racer riding a pink shark',shots:'race',copy:'Race through Lighthouse Run on the back of a shark. Dive under bridges, launch off ramps and time your landing to refill your boost. Up to four players can race together on a local network.'},
 {id:'panda',name:'Panda Dumpling Pop',copy:'Aim the bamboo cannon and match three or more dumplings of the same color. The panda catches every dumpling that falls. Swap the next shot to set up a bigger drop.'}
];
const hero=document.querySelector('.hero'),pitch=hero.querySelector('.pitch');
const storeLink=pitch.querySelector('.play'),note=pitch.querySelector('small');
const tabs=[...document.querySelectorAll('[data-slide]')];
const action=document.createElement('button');
action.className='gold play';
action.textContent='View project ↗';
storeLink.after(action);
action.hidden=true;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let active=0,timer,request=0;
async function slide(i){
 const info=gamesInfo[i],serial=++request;
 const src='assets/island/'+info.art;
 const img=new Image();
 img.src=src+(innerWidth<=650?'-sm':'')+'.webp';
 try{await img.decode()}catch{return}
 if(serial!==request)return;
 active=i;
 hero.querySelector('source').srcset=src+'-sm.webp';
 const art=hero.querySelector('.sea');
 art.src=src+'.webp'; art.alt=info.alt;
 pitch.querySelector('h1').textContent=info.name;
 pitch.querySelector('p').innerHTML=info.desc;
 note.lastChild.nodeValue=info.note;
 note.querySelector('svg').style.display=i?'none':'';
 storeLink.hidden=i!==0; action.hidden=!i;
 tabs.forEach((t,j)=>t.setAttribute('aria-pressed',i===j));
 if(!motion.matches)for(const el of [art,pitch])el.animate([{opacity:.4},{opacity:1}],{duration:270});
}
tabs.forEach((t,i)=>t.onclick=()=>slide(i));
let start;
hero.addEventListener('touchstart',e=>start=e.touches[0],{passive:true});
hero.addEventListener('touchend',e=>{
 if(!start)return;
 const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
 if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)slide((active+(dx>0?3:1))%4);
},{passive:true});
hero.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 const i=(active+(e.key==='ArrowLeft'?3:1))%4;
 tabs[i].focus();slide(i);
});
const base='assets/island/';
function project(info){
 title.textContent=info.name;
 dialog.className=info.shots?'wide':'compact';
 detail.innerHTML='<img class="footage" alt="'+info.name+' gameplay"><p>'+info.copy+'</p><a class="gold" href="https://www.linkedin.com/in/hemasailesh/" target="_blank" rel="noopener">Interested? DM me ↗</a>';
 const frame=detail.querySelector('img');
 if(info.shots){
   let i=0;
   const change=()=>frame.src=base+info.shots+i+'.webp';
   change();
   const next=document.createElement('button');
   next.className='next-photo';next.textContent='Next screenshot →';
   const advance=()=>{i=(i+1)%3;change()};
   next.onclick=()=>{clearInterval(timer);advance()};
   frame.after(next);
   if(!motion.matches)timer=setInterval(advance,2100);
 }else frame.src=base+info.id+(motion.matches?(info.id==='gecko'?'-sm':''):'-loop')+'.webp';
 dialog.showModal();
}
action.onclick=()=>project(gamesInfo[active]);
document.querySelectorAll('[data-preview]').forEach(btn=>btn.onclick=()=>project(gamesInfo.find(x=>x.id===btn.dataset.preview)));
const steps=[
 ['Match kittens','Start by matching the kittens to their trays. With just two colors on screen, it’s easy to see which kitten goes where.'],
 ['Balance trays','More colors mean more possible moves. Watch the weight on both sides as you fill the trays so the boat stays balanced.'],
 ['Break the ice','Ice blocks part of the board. Plan which kittens to free first while keeping both trays in balance.']
];
function showStep(i){
 dialog.className='compact';
 title.textContent='0'+(i+1)+' · '+steps[i][0];
 detail.innerHTML='<img class="footage" src="'+base+'kitty'+i+'.webp" alt="Kitty Balance Sort gameplay"><p>'+steps[i][1]+'</p><button class="gold">'+(i===2?'Finish':'Next step →')+'</button>';
 detail.querySelector('button').onclick=()=>i===2?dialog.close():showStep(i+1);
 if(!dialog.open)dialog.showModal();
 detail.querySelector('button').focus({preventScroll:true});
}
document.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>showStep(+btn.dataset.step));
dialog.onclose=()=>{clearInterval(timer);detail.replaceChildren()};
dialog.onclick=e=>{if(e.target===dialog&&!dialog.matches(':hover'))dialog.close()};
if(location.hash==='#about')location.replace('portfolio.html#about');
const observer=new IntersectionObserver(entries=>entries.forEach(e=>e.target.classList.toggle('resting',!e.isIntersecting)));
[hero,document.querySelector('.shore')].forEach(el=>observer.observe(el));
