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
  link.dataset.demo=slug;link.setAttribute('aria-haspopup','dialog');
  link.dataset.category=slug==='cube-cannon'?'Action':'Puzzle';
  link.setAttribute('aria-label','View game details for '+name+'. '+blurbs[i]);
  link.hidden=true;
  if(slug===played)link.classList.add('just-played');
  link.innerHTML='<b class="kind">'+(slug===played?'Played':'Demo')+'</b><img loading="lazy" alt="" data-src="assets/island/'+slug+'-gameplay.webp"><span>'+name+'</span><small>'+blurbs[i]+'</small>';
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
 {id:'gecko',art:'gecko',name:'Gecko Hole',desc:'Bend each hole around corners<br>to catch matching dumplings.',note:'100 puzzle levels',alt:'Colorful dumplings leaping into matching holes',copy:'In this 100-level puzzle, either end of a hole can lead. Bend it around the board to collect matching dumplings without blocking the next move.'},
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
const profiles={
 gecko:['Spatial puzzle','Drag either end of a hole to bend it around corners.','Colorful dumplings on a sliding puzzle board','Puzzle fans who enjoy planning routes and untangling tight spaces.'],
 panda:['Bubble shooter · Match 3','Drag to aim, release to shoot and tap the bowl to swap.','A panda’s lantern-lit bamboo garden','Casual players who enjoy trick shots and chain reactions.'],
 aqua:['Arcade racing','Drag to steer and hold Boost to accelerate. On desktop, use A and D or the arrow keys and Space.','Shark racing around tropical islands','Racing fans who like shortcuts, stunts and local multiplayer.'],
 sky:['Wingsuit racing','Steer with the on-screen stick or tilt your phone.','Mountain passes and high-speed aerial races','Players who enjoy precision flying and finding faster routes.'],
 'astro-sort':['Color sorting','Tap a saucer to send its astronauts mining.','Space mining with tiny UFO crews','Players who like planning color matches in short sessions.'],
 'spool-sort':['Sorting puzzle','Tap a spool to send it onto the track.','A colorful yarn workshop','Players who enjoy timing a move and managing a queue.'],
 'screw-collect':['3D sorting puzzle','Drag to rotate the cube and tap a box to collect screws.','A hidden sand picture inside a block sculpture','Players who enjoy taking objects apart and discovering hidden art.'],
 'cat-balance':['Balance puzzle','Tap an exposed cat to move it to its tray.','Cats balancing on a boat','Puzzle fans who like weighing the risk of each move.'],
 'ocean-sort':['3D color sorting','Drag to rotate the reef and tap a front egg to hatch a fish.','A reef full of colorful fish','Players who like exploring 3D objects and matching colors.'],
 'cube-cannon':['Arcade action','Drag or use WASD or arrow keys to fly. The cannon fires automatically.','Flying artillery and destructible towers','Action fans who like racing the clock and knocking things down.'],
 'roll-n-dye':['Spatial puzzle','Swipe to roll the ball. Drag outside the cube to rotate the view.','Painting a cube to uncover treasure','Players who like mapping a route across a 3D surface.'],
 'cat-sort-parade':['Queue puzzle','Tap a front cat to send it onto the belt.','A parade of cats and a moving conveyor','Players who like planning ahead with limited space.'],
 'grill-stack-sort':['Stacking puzzle','Drag food from one skewer to another.','A busy grill serving skewer orders','Players who like organizing stacks and filling orders.']
};
function facts(id){
 return '<dl class="game-facts">'+profiles[id].map((value,i)=>'<div><dt>'+['Genre','Controls','Theme','Target audience'][i]+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
}
const walkthroughs={
 gecko:[
 ['Bend around a corner','Start Level 2 by dragging the lower end of the purple hole down, then left. The tail follows the turn and two dumplings drop in. Pull the other end back to open the center.'],
 ['Make room for the next turn','Pull the yellow hole down and right. Now grab its other end and pull back one square. That frees the tip to turn left.'],
 ['Cross the center','Guide yellow through the gap, then bend down and left. The same four squares form a different shape at each corner.'],
 ['Switch ends to finish yellow','The last two yellow dumplings are behind the turn. Drag the opposite end down and left. Filling the hole removes it from the board.'],
 ['Clear the board in eight moves','With yellow gone, take purple through the center and around the bottom edge. One last bend from the other end completes Level 2.']
 ],
 panda:[
 ['Line up a shot','Follow the dotted line from the bamboo cannon. Aim the pink dumpling at the group near the bottom of the cluster.'],
 ['Drop half the board','Release to fire. Matching three or more breaks the group and anything left hanging falls to the panda. This shot takes the board from 40 dumplings to 20.'],
 ['Swap the next color','Tap the bowl on the right to trade the loaded yellow dumpling for green. The bowl now holds yellow for the next shot.'],
 ['Bank off the wall','Aim at the left wall. The guide bends across the garden, letting the green dumpling reach the group on the right.'],
 ['Try a different setup','On a fresh board, watch Undo take back the blue shot. Shuffle redistributes the remaining colors. Both have limited uses, so save them for a tough angle.']
 ]
};
let stopped=false;
function updateClip(img){
 const play=!document.hidden && img.dataset.visible==='yes' && !stopped;
 const src=base+img.dataset.clip+(play?'':'-still')+'.webp';
 if(img.getAttribute('src')!==src)img.src=src;
}
const inView=new IntersectionObserver(entries=>{
 for(const {target,intersectionRatio} of entries){
  if(!target.isConnected)continue;
  target.dataset.visible=intersectionRatio>=.25?'yes':'no';
  updateClip(target);
 }
},{root:detail,threshold:[0,.25]});
function refreshClips(){detail.querySelectorAll('[data-clip]').forEach(updateClip)}
document.addEventListener('visibilitychange',refreshClips);
function showSteps(id){
 stopped=calm();
 const prefix=id==='gecko'?'bend':'pop';
 const bar=document.createElement('div');
 bar.className='clip-bar';
 bar.innerHTML='<strong>5 gameplay clips ↓</strong><button type="button"></button>';
 const btn=bar.lastChild;
 function label(){btn.textContent=stopped?'Play clips':'Pause clips'}
 label();btn.onclick=()=>{stopped=!stopped;label();refreshClips()};
 const steps=walkthroughs[id].map(([heading,copy],i)=>{
   const step=document.createElement('figure');
   step.className='play-step';
   step.innerHTML='<img width="270" height="480" loading="lazy" decoding="async" data-clip="'+prefix+(i+1)+'" src="'+base+prefix+(i+1)+'-still.webp" alt="'+heading+'"><figcaption><b>0'+(i+1)+'</b><h3>'+heading+'</h3><p>'+copy+'</p></figcaption>';
   inView.observe(step.firstChild);
   return step;
 });
 detail.querySelector('img').replaceWith(bar,...steps);
}

let openId;
const demoInfo=demos.map(([id,name],i)=>({id,name,copy:blurbs[i],demo:true}));
const find=id=>demoInfo.find(g=>g.id===id)||gamesInfo.find(g=>g.id===id&&summaries[id]);
const linkFor=id=>new URL('games.html?project='+id+'#ai-games',location.href);

function project(info){
 openId=info.id;title.textContent=info.name;
 const current=new URL(location.href);
 current.searchParams.set('project',info.id);
 history.replaceState(null,'',current);

 inView.disconnect();
 dialog.className=info.shots?'wide':info.demo?'compact':'guide';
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
 }else if(info.demo){
   frame.className='demo-shot';frame.src=base+info.id+'-gameplay.webp';
   const play=detail.querySelector('a');play.href='ai-games/'+info.id+'/index.html';play.removeAttribute('target');play.textContent='Play demo →';
 }else showSteps(info.id);
 const summary=detail.querySelector(':scope > p');
 detail.prepend(summary);
 summary.insertAdjacentHTML('afterend',facts(info.id));
 if(info.shots){
   const hint=document.createElement('div');
   hint.className='hint';hint.textContent='3 screenshots  ↓';
   detail.querySelector('dl').after(hint);
 }
 const tools=document.createElement('div');
 tools.className='project-tools';
 const nextId=info.demo?demoInfo[(demoInfo.indexOf(info)+1)%demoInfo.length].id:previews[(previews.findIndex(b=>b.dataset.preview===info.id)+1)%previews.length].dataset.preview;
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
games.querySelectorAll('[data-demo]').forEach(a=>a.onclick=e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();project(find(a.dataset.demo));
});
dialog.onclose=()=>{
 inView.disconnect();
 detail.replaceChildren();openId=null;
 const current=new URL(location.href);current.searchParams.delete('project');history.replaceState(null,'',current);
};
const deepLink=find(new URL(location.href).searchParams.get('project'));
if(deepLink)project(deepLink);
document.addEventListener('motionchange',()=>{
 if(openId&&walkthroughs[openId]&&calm()){stopped=true;detail.querySelector('.clip-bar button').textContent='Play clips';refreshClips()}
});
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
if(location.hash==='#about')location.replace('index.html#about');
const observer=new IntersectionObserver(entries=>entries.forEach(e=>e.target.classList.toggle('resting',!e.isIntersecting)));
[hero,document.querySelector('#spotlight'),document.querySelector('.shore')].forEach(el=>observer.observe(el));
