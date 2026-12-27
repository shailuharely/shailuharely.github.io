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
const blurbs=["Mine matching blocks with flying saucers.","Wind matching yarn onto moving spools.","Find the screws hiding a sand picture.","Rescue the cats without tipping the boat.","Hatch fish to clear a colorful reef.","Knock down towers before time runs out.","Paint a cube to reveal the treasure.","Sort cats before the waiting slots fill up.","Build skewers to fill food orders."];
const played = new URLSearchParams(location.search).get('played');
let expanded = demos.some(([slug]) => slug === played);
for(const [i,[slug,name]] of demos.entries()){
  const link=document.createElement('a');
  link.className='card';
  link.href='ai-games/'+slug+'/index.html';
  link.dataset.category=slug==='cube-cannon'?'Action':'Puzzle';
  link.setAttribute('aria-label','Play '+name+'. '+blurbs[i]);
  link.hidden=true;
  if(slug===played)link.classList.add('just-played');
  link.innerHTML='<b class="kind">'+(slug===played?'Played':'Play')+'</b><img loading="lazy" alt="" data-src="assets/island/'+slug+'-gameplay.webp"><span>'+name+'</span><small>'+blurbs[i]+'</small>';
  if(name.length>13)link.classList.add('long');
  games.append(link);
}
const result=document.querySelector('#result');
function display(category){
 expanded=category==='All';
 filters.forEach(btn=>btn.setAttribute('aria-pressed',btn.textContent===category));
 let count=0;
 for(const card of games.children){
   const preview=!!card.dataset.preview;
   card.hidden=category==='All'?false:category==='Latest'?!preview:category==='Playable'?preview:card.dataset.category!==category;
   if(card.hidden)continue;
   const img=card.querySelector('[data-src]');
   if(img&&!img.src)img.src=img.dataset.src;
   count++;
 }
 result.textContent=count+(count===1?' game':' games');
 more.firstChild.nodeValue=expanded?'Show less ':'View all ';
 more.setAttribute('aria-expanded',expanded);
}
filters.forEach(btn=>btn.onclick=()=>display(btn.textContent));
more.onclick=()=>display(expanded?'Latest':'All');
display(expanded?'All':'Latest');
if(expanded&&location.hash==='#ai-games')addEventListener('load',()=>document.querySelector('.just-played')?.scrollIntoView({block:'center',behavior:'instant'}));
const gamesInfo=[
 {id:'kitty',art:'boat',name:'Kitty Balance Sort',desc:'Sort kittens into matching trays<br>without tipping the boat.',note:'4 days from idea to launch',alt:'Three kittens sailing in a pink boat'},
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
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('quiet');
let active=0,request=0;
async function slide(i){
 const info=gamesInfo[i],serial=++request;
 const src='assets/island/'+(i?info.art:'kitty-hero');
 const small=i?src+'-sm.webp':'assets/island/kitty-mobile.webp';
 const img=new Image();
 img.src=innerWidth<=650?small:src+'.webp';
 try{await img.decode()}catch{return}
 if(serial!==request)return;
 active=i;
 hero.dataset.art=info.art;
 hero.querySelector('source').srcset=small;
 const art=hero.querySelector('.sea');
 art.src=src+'.webp'; art.alt=info.alt;
 pitch.querySelector('h1').textContent=info.name;
 pitch.querySelector('p').innerHTML=info.desc;
 note.lastChild.nodeValue=info.note;
 note.querySelector('svg').style.display=i?'none':'';
 pitch.querySelector('.launch-link').hidden=i!==0;storeLink.hidden=i!==0; action.hidden=!i;
 tabs.forEach((t,j)=>t.setAttribute('aria-pressed',i===j));
 if(!calm()){
   art.animate([{opacity:.65,transform:'scale(1.025)'},{opacity:1,transform:'none'}],{duration:360,easing:'ease-out'});
   pitch.animate([{opacity:.1,transform:'translateX(-12px)'},{opacity:1,transform:'none'}],{duration:250,easing:'ease-out'});
 }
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
 if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!e.target.matches('[data-slide]'))return;
 e.preventDefault();
 const i=e.key==='Home'?0:e.key==='End'?3:(tabs.indexOf(e.target)+(e.key==='ArrowLeft'?3:1))%4;
 tabs[i].focus();slide(i);
});
const base='assets/island/';
const previews=[...document.querySelectorAll('[data-preview]')];
const summaries={aqua:'Race sharks and land stunts for boost.',sky:'Fly through rings in a wingsuit.',gecko:'Guide each dumpling to its color.',panda:'Match dumplings to feed the panda.'};
for(const btn of previews){
 const note=document.createElement('small');
 note.textContent=summaries[btn.dataset.preview];btn.append(note);btn.setAttribute('aria-haspopup','dialog');
}
let openId;
const find=id=>gamesInfo.find(g=>g.id===id&&summaries[id]);
const linkFor=id=>new URL('index.html?project='+id+'#ai-games',location.href);

function project(info){
 openId=info.id;title.textContent=info.name;
 const current=new URL(location.href);
 current.searchParams.set('project',info.id);
 history.replaceState(null,'',current);

 dialog.className=info.shots?'wide':'compact';
 detail.innerHTML='<img class="footage" alt="'+info.name+' gameplay"><p>'+info.copy+'</p><a class="gold" href="https://www.linkedin.com/in/hemasailesh/" target="_blank" rel="noopener">Interested? DM me ↗</a>';
 const frame=detail.querySelector('img');
 if(info.shots){
   const shots=info.id==='aqua'
     ? ['Racing through Lighthouse Run','A double barrel roll above the water','Two riders approaching a whirlpool']
     : ['Flying between cliffs','Racing through a forested valley','Gliding into the sunset'];
   frame.replaceWith(...shots.map((description,i)=>{
     const shot=new Image();
     shot.className='footage';
     shot.alt=info.name+' · '+description;
     shot.decoding='async';
     shot.width=1120;
     shot.height=630;
     shot.src=base+info.shots+i+'.webp';
     const figure=document.createElement('figure'),label=document.createElement('figcaption');
     label.textContent='0'+(i+1)+'   '+description;
     figure.append(shot,label);
     return figure;
   }));
 }else frame.src=base+info.id+(calm()?(info.id==='gecko'?'-cover':''):'-loop')+'.webp';
 const summary=detail.querySelector('p');
 detail.prepend(summary);
 if(info.shots){
   const hint=document.createElement('div');
   hint.className='hint';hint.textContent='3 screenshots  ↓';
   summary.after(hint);
 }
 const tools=document.createElement('div');
 tools.className='project-tools';
 const nextId=previews[(previews.findIndex(b=>b.dataset.preview===info.id)+1)%previews.length].dataset.preview;
 tools.innerHTML='<button class="share" aria-live="polite">Copy project link</button><button class="next-project">Next · '+find(nextId).name+' →</button>';
 tools.firstChild.onclick=async()=>{
   const href=linkFor(info.id).href;
   try{await navigator.clipboard.writeText(href);tools.firstChild.textContent='Link copied!'}catch{prompt('Copy this project link',href)}
 };
 tools.lastChild.onclick=()=>project(find(nextId));
 detail.append(tools);
 if(!dialog.open)dialog.showModal();
 else dialog.querySelector('[aria-label="Close"]').focus({preventScroll:true});
 detail.scrollTop=0;
}
action.onclick=()=>project(gamesInfo[active]);
document.querySelectorAll('[data-preview]').forEach(btn=>btn.onclick=()=>project(gamesInfo.find(x=>x.id===btn.dataset.preview)));
dialog.onclose=()=>{
 detail.replaceChildren();openId=null;
 const current=new URL(location.href);current.searchParams.delete('project');history.replaceState(null,'',current);
};
const deepLink=find(new URL(location.href).searchParams.get('project'));
if(deepLink)project(deepLink);
document.addEventListener('motionchange',()=>{
 if(openId&&!find(openId).shots){
 const img=detail.querySelector('img');
 img.src=base+openId+(calm()?(openId==='gecko'?'-cover':''):'-loop')+'.webp';
 }
});
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
if(location.hash==='#about')location.replace('portfolio.html#about');
const observer=new IntersectionObserver(entries=>entries.forEach(e=>e.target.classList.toggle('resting',!e.isIntersecting)));
[hero,document.querySelector('#spotlight'),document.querySelector('.shore')].forEach(el=>observer.observe(el));
