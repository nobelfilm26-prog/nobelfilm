// Nobel Films shared JS: language, countdown, search, share, nav/top
let en=(typeof localStorage!=='undefined'&&localStorage.getItem('nf-lang')==='en');
function applyLang(){document.querySelectorAll('.bn:not(.noresult)').forEach(e=>e.hidden=en);document.querySelectorAll('.en:not(.noresult)').forEach(e=>e.hidden=!en);var q=document.getElementById('docsearch');if(q&&typeof filterDocs==='function')filterDocs(q.value);var b=document.getElementById('lang');if(b)b.textContent=en?'বাংলা':'English';document.documentElement.lang=en?'en':'bn';if(typeof localStorage!=='undefined')localStorage.setItem('nf-lang',en?'en':'bn');}
function toggleLang(){en=!en;applyLang();}
function copyLink(btn){var u=btn.getAttribute('data-url');function done(){var o=btn.innerHTML;btn.innerHTML='✓ Copied / কপি হয়েছে';setTimeout(function(){btn.innerHTML=o;},2000);}if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(done).catch(done);}else{var t=document.createElement('textarea');t.value=u;document.body.appendChild(t);t.select();try{document.execCommand('copy');}catch(e){}t.remove();done();}}
function nextPremiere(nowMs){var DHAKA=6*60*60*1000;var d=new Date(nowMs+DHAKA);var target=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),19,0,0)-DHAKA;if(target<=nowMs)target+=24*60*60*1000;return target;}
function pad(n){return String(n).padStart(2,'0');}
function tick(){var el=document.getElementById('timer');if(!el)return;var now=Date.now(),t=nextPremiere(now),diff=t-now;el.textContent=pad(Math.floor(diff/3600000))+':'+pad(Math.floor(diff%3600000/60000))+':'+pad(Math.floor(diff%60000/1000));var opts={timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'};var a=document.getElementById('timerdate'),b=document.getElementById('timerdate-en');if(a)a.textContent=new Date(t).toLocaleDateString('bn-BD',opts)+' · সন্ধ্যা ৭টা (ঢাকা)';if(b)b.textContent=new Date(t).toLocaleDateString('en-GB',opts)+' · 7:00 PM (Dhaka)';}
function filterDocs(q){q=(q||'').trim().toLowerCase();var shown=0;document.querySelectorAll('.doccard').forEach(function(c){var ok=!q||(c.dataset.search||'').indexOf(q)>-1;c.style.display=ok?'':'none';if(ok)shown++;});var a=document.getElementById('noresult'),b=document.getElementById('noresult-en');if(a)a.hidden=!(shown===0&&!en);if(b)b.hidden=!(shown===0&&en);}
function sendTip(){var g=function(id){var e=document.getElementById(id);return e?e.value.trim():'';};var body=(g('tipname')?'নাম / Name: '+g('tipname')+'\n':'')+(g('tipcontact')?'যোগাযোগ / Contact: '+g('tipcontact')+'\n':'')+'\n'+g('tipmsg');location.href='mailto:info.nobelahsanmiraz@gmail.com?subject='+encodeURIComponent('Nobel Films — তথ্য / Information')+'&body='+encodeURIComponent(body);}
if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',function(){applyLang();tick();if(document.getElementById('timer'))setInterval(tick,1000);var b=document.getElementById('topBtn');if(b){window.addEventListener('scroll',function(){b.style.display=window.scrollY>600?'block':'none';},{passive:true});b.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});}});
if(typeof module!=='undefined')module.exports={nextPremiere:nextPremiere};
/* Nav text buttons -> icons (Nobel, 19 Dec 2026) */
(function(){if(typeof document==='undefined')return;var I={
home:'<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9h13v-9"/><path d="M10 19v-5h4v5"/>',
premiere:'<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5v7l6-3.5z" fill="currentColor" stroke="none"/>',
docs:'<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M3.5 15h17M8 5v14M16 5v14"/>',
portfolio:'<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a3 3 0 0 1 6 0v1.5M3.5 12.5h17"/>',
about:'<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.4-3.4 4-5 7-5s5.6 1.6 7 5"/>',
contact:'<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="m4 7 8 6 8-6"/>',
youtube:'<rect x="3" y="6" width="18" height="12.5" rx="3.5"/><path d="M10.2 9.6v5.3l4.8-2.65z" fill="currentColor" stroke="none"/>'};
function key(h){if(h.indexOf('youtube.com')>-1)return'youtube';if(h.indexOf('#premiere')>-1)return'premiere';if(h.indexOf('#documentaries')>-1)return'docs';if(h.indexOf('portfolio')>-1)return'portfolio';if(h.indexOf('about')>-1)return'about';if(h.indexOf('contact')>-1)return'contact';return'home';}
function run(){document.querySelectorAll('.site-nav a').forEach(function(a){var bn=a.querySelector('.bn'),label=bn?bn.textContent.trim():a.textContent.trim();a.setAttribute('aria-label',label);a.title=label;a.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[key(a.getAttribute('href')||'')]+'</svg>';a.classList.add('nav-icon');});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();})();
// Apple-style motion: scroll reveal + theme toggle (2 Jan 2027)
(function(){try{
var els=document.querySelectorAll('.card,.panel,.links a,h2');els.forEach(function(e){e.classList.add('reveal')});
var io=new IntersectionObserver(function(es){es.forEach(function(en){if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target)}})},{threshold:.08});
els.forEach(function(e){io.observe(e)});
var h=document.querySelector('header');
if(h&&!document.getElementById('themeBtn')){var b=document.createElement('button');b.id='themeBtn';b.textContent='☀';b.setAttribute('aria-label','Light / dark mode');
if(localStorage.getItem('nf-theme')==='light')document.body.classList.add('light');
b.onclick=function(){document.body.classList.toggle('light');localStorage.setItem('nf-theme',document.body.classList.contains('light')?'light':'dark')};
h.appendChild(b)}
}catch(e){}})();
