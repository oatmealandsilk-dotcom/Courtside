// The demo's own buttons pressed in turn, named in ?drive=, so a simulated iPhone needs no finger. "in" signs in to the demo.
(function(){var d=sessionStorage.getItem('drive')||new URLSearchParams(location.search).get('drive');if(!d)return;var q=d.split('|');
function find(t){var re=new RegExp('^'+t+'$','i');return [].slice.call(document.querySelectorAll('[aria-label],[role=button],button,a')).filter(function(e){return e.getClientRects().length&&re.test((e.getAttribute('aria-label')||e.textContent||'').trim())})[0]}
setInterval(function(){if(!q.length)return;if(q[0]==='in'){if(/discuss/.test(location.pathname)){q.shift();return}var b=find('Enter')||find('Log in');if(b)b.click();return}var e=find(q[0]);if(e){q.shift();e.click()}},1500)})();
