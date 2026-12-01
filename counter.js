/* Anonymous visit counter. No cookies, no personal data stored by this site. */
(function(){try{
if(navigator.doNotTrack==='1'||location.hostname!=='openlearn-eg26.github.io')return;
var B='https://abacus.jasoncameron.dev/hit/oln-en-569ad41b4e4e3e1d/';
var q=Promise.resolve();function hit(k){q=q.then(function(){return fetch(B+k,{mode:'cors',keepalive:true}).catch(function(){});});}
var first=false;try{if(!sessionStorage.getItem('oln_v')){sessionStorage.setItem('oln_v','1');first=true;}}catch(e){first=true;}
if(first){var d=new Date().toISOString().slice(0,10).replace(/-/g,'');hit('visits');hit('d-'+d);}
var seen={};function page(){var m=(location.hash||'').match(/lesson-(\d+)/);var k=m?'l-'+m[1]:'home';if(seen[k])return;seen[k]=1;hit('p-'+k);}
page();window.addEventListener('hashchange',page);
}catch(e){}})();
