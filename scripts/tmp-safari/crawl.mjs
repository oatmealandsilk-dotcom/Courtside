import {boot,watch} from './lib.mjs';import {routes} from './routes.mjs';import fs from 'node:fs';const [k,K]=(process.env.SHARD??'0/1').split('/').map(Number);const L=(process.env.ONLY?process.env.ONLY.split(' '):routes).filter((_,i)=>i%K===k);
const [,,as,name,port='5001',W='390',H='844',tz,N='3']=process.argv;const O='shots-'+name;fs.mkdirSync(O,{recursive:true});
process.on('unhandledRejection',e=>console.error('UNHANDLED',e.message.slice(0,300)));const rep=[];let i=0;
await Promise.all(Array.from({length:+N},async()=>{let {b,ctx}=await boot({w:+W,h:+H,tz});while(i<L.length){const n=i++;const r=L[n];const s=[];let p;try{p=await ctx.newPage()}catch{console.log('BROWSER DIED before',r);await b.close().catch(()=>{});try{({b,ctx}=await boot({w:+W,h:+H,tz}));p=await ctx.newPage()}catch(e){console.log('REBOOT FAILED',r,e.message.slice(0,200));continue}}p.on('crash',()=>s.push('PAGE CRASHED'));watch(p,s);let info={};
 try{const u=`http://127.0.0.1:${port}${r}${as&&as!=='guest'?(r.includes('?')?'&':'?')+'as='+as.replace('new','you&new=1'):''}`;await p.goto(u);await p.waitForFunction(()=>document.body.innerText.trim().length>30,{timeout:9000}).catch(()=>{});await p.waitForTimeout(+(process.env.HOLD??1700));
 info=await p.evaluate(()=>{const vis=[...document.querySelectorAll('[role=button],[role=link],[role=tab],[role=switch],button,a,input,textarea')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0});
  const nolabel=vis.filter(e=>!(e.getAttribute('aria-label')||e.innerText?.trim()||e.placeholder)&&!e.closest('[aria-hidden=true]')).map(e=>e.outerHTML.slice(0,160)).slice(0,4);
  const nested=0;const t=document.body.innerText;const bad=(t.match(/.{0,30}(undefined|NaN|\[object|Invalid Date|\bnull\b).{0,30}/g)||[]).slice(0,4);
  const over=document.documentElement.scrollWidth>innerWidth+1;
  // cut words
  return {url:location.pathname+location.search,len:t.trim().length,text:t.trim().replace(/\s+/g,' ').slice(0,140),nolabel,bad,over}});
 await p.screenshot({path:`${O}/${String(n).padStart(3,'0')}${r.replace(/[^\w]+/g,'_').slice(0,50)}.png`})}catch(e){s.push('CRAWL '+e.message.slice(0,200))}
 await p.close().catch(()=>{});console.error(n,r);rep.push({n,r,...info,s:[...new Set(s)]})}await b.close().catch(()=>{})}));
rep.sort((a,b)=>a.n-b.n);fs.writeFileSync(`rep-${name}.json`,JSON.stringify(rep,null,1));
for(const x of rep){const f=[];if(x.len<40)f.push('SHORT:'+x.text);if(x.bad?.length)f.push('BAD '+x.bad);if(x.over)f.push('OVERFLOW');if(x.nolabel?.length)f.push('NOLABEL '+x.nolabel[0]);f.push(...x.s);if(f.length)console.log(x.n,x.r,'->',x.url,'\n   ',f.join('\n    '))}
