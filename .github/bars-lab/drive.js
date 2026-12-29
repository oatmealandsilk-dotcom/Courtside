// The demo's own buttons pressed in turn, named in ?drive=, so a simulated iPhone needs no finger.
(function(){var d=new URLSearchParams(location.search).get('drive');if(!d)return;var q=d.split('|');
function find(t){var re=new RegExp('^'+t,'i');return [].slice.call(document.querySelectorAll('[aria-label],[role=button],button,a')).filter(function(e){return e.getClientRects().length&&re.test((e.getAttribute('aria-label')||e.textContent||'').trim())})[0]}
setInterval(function(){if(!q.length)return;var e=find(q[0]);if(e){q.shift();e.click()}},1300)})();
