const lightbox=document.querySelector('#lightbox');
document.querySelectorAll('.zoom').forEach(el=>{
 const img=el.matches('img')?el:el.querySelector('img');
 if(el===img){
  el.tabIndex=0;el.setAttribute('role','button');
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}};
 }
 el.onclick=()=>{
  const big=lightbox.querySelector('img');
  big.src=img.src;big.alt=img.alt;lightbox.showModal();
 };
});
lightbox.onclick=e=>{if(e.target===lightbox)lightbox.close()};
document.querySelectorAll('.copy-email').forEach(btn=>btn.onclick=async()=>{
 try{await navigator.clipboard.writeText(btn.dataset.email);btn.textContent='Copied!'}
 catch{btn.textContent=btn.dataset.email}
});
const form=document.querySelector('#contact-form');
if(form)form.onsubmit=e=>{
 e.preventDefault();
 const {name,email,service,message}=Object.fromEntries(new FormData(form));
 location.href='mailto:shailuharely@gmail.com?subject='+encodeURIComponent(service+' enquiry from '+name)+'&body='+encodeURIComponent(name+' <'+email+'>\n\n'+message);
};
