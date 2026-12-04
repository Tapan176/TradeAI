/* ===== AI Lab + Charts tabs (server mode only). Self-updating: render() leaves these two tabs alone. ===== */
var LAB={d:null,at:0,busy:false,mk:'IN',ch:{sym:'^NSEI',tf:'15m',ema:true,mk:true,data:null,at:0,busy:false,key:''},px:null,pxAt:0,syms:null,tgmsg:''};
var BOTCOL={A:'#0072B2',B:'#E69F00',C:'#009E73',C0:'#CC79A7',Q:'#D55E00'},MKT={IN:'India (₹)',CRYPTO:'Crypto ($)'};
/* Live redraws replace innerHTML, which recreates every sideways-scrollable table/strip at scrollLeft 0 ("jumps back left").
 * setHTML() remembers each scrolled element by its child-index path, writes the new HTML, then puts the offsets back. */
function hsSave(root){var out=[];if(!root)return out;var all=root.getElementsByTagName('*');for(var i=0;i<all.length;i++){var e=all[i];if(e.scrollLeft>0){var p=[],n=e;while(n&&n!==root){var k=0,s=n;while((s=s.previousElementSibling))k++;p.unshift(k);n=n.parentElement}if(n===root)out.push([p,e.scrollLeft])}}return out}
function hsRestore(root,saved){saved.forEach(function(x){var n=root;for(var i=0;i<x[0].length&&n;i++)n=n.children[x[0][i]];if(n)n.scrollLeft=x[1]})}
function setHTML(el,h){var x=el.scrollLeft,s=hsSave(el);el.innerHTML=h;if(s.length)hsRestore(el,s);if(x)el.scrollLeft=x}
document.addEventListener('scroll',function(){if(typeof SCROLLAT!=='undefined')SCROLLAT=Date.now()},{capture:true,passive:true});   /* element scrolls (tables, chip strips) do not bubble to window: capture them so redraws wait */
/* hash routing: #bot/C opens the AI Lab bot page of bot C; every other tab is its plain id */
function hashTab(){var p=location.hash.slice(1).split('/');if(p[0]==='bot'&&p[1]&&/^[A-Za-z0-9]{1,4}$/.test(p[1])){LAB.bot=p[1];try{localStorage.setItem('paperbot4:labbot',p[1])}catch(e){}}if(p[0]==='acct'&&p[1]&&/^[a-z0-9_]{1,20}$/.test(p[1]))LAB.acct=p[1];if(SERVER&&p[0]==='trades')return 'activity';if(SERVER&&p[0]==='overview')return 'bots';return p[0]}
function tabHash(){return ui.tab==='bot'&&LAB.bot?'bot/'+LAB.bot:ui.tab==='acct'&&LAB.acct?'acct/'+LAB.acct:ui.tab}
function lpct(x,d){return x==null?'–':(x*100).toFixed(d==null?1:d)+'%'}
function lsgn(x,d){return x==null?'–':(x>0?'+':'')+x.toFixed(d==null?2:d)}
function cls2(x){return x==null?'':x>0?'up':x<0?'dn':''}
function ago(ms){if(!ms)return 'never';var s=Math.round((Date.now()-ms)/1000);return s<90?s+'s ago':s<5400?Math.round(s/60)+'m ago':Math.round(s/3600)+'h ago'}
function istStr(t){var d=new Date((t+19800)*1000);return d.toISOString().slice(5,16).replace('T',' ')}
function labFetch(){
  if(LAB.busy)return;LAB.busy=true;
  fetch('/api/lab',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){LAB.d=j;LAB.at=Date.now();LAB.busy=false;if(ui.tab==='lab')labPaint();else if(ui.tab==='bot'&&window.botPgPaint)botPgPaint();if(typeof sbRefreshLLM==='function'&&typeof SB!=='undefined'&&SB.open)sbRefreshLLM()}).catch(function(){LAB.busy=false});
}
function labToken(){var t=null;try{t=sessionStorage.getItem('pbtoken')}catch(e){}if(!t){t=window.prompt('Admin token (ADMIN_TOKEN env var on your server):');if(t){try{sessionStorage.setItem('pbtoken',t)}catch(e){}}}return t}
function llmSet(on){
  var tk=labToken();if(!tk)return;
  fetch('/api/lab/llm',{method:'POST',headers:{'x-admin-token':tk,'Content-Type':'application/json'},body:JSON.stringify({paused:on})}).then(function(r){if(r.status===401){try{sessionStorage.removeItem('pbtoken')}catch(e){}say('Wrong or missing admin token. Alternative: set LLM_PAUSED=1 in Render → Environment.');return null}return r.json()}).then(function(j){
    if(!j)return;if(LAB.d&&LAB.d.llm){LAB.d.llm.paused=j.paused;LAB.d.llm.forced=j.forced}
    say(j.paused?(on?'LLM bots paused — no credits will be used':'Still paused: LLM_PAUSED is set on the server'):'LLM bots resumed');LAB.at=0;labFetch();if(typeof sbRefreshLLM==='function')sbRefreshLLM();if(ui.tab==='lab')labPaint()}).catch(function(){say('Could not reach the server')});
}
function chip(ok,txt){return '<span class="badge" style="margin:2px 4px 2px 0"><span class="dot '+(ok===true?'on':ok===false?'crit':'warn')+'"></span> '+txt+'</span>'}
function labStatus(d){
  var L=d.llm,V=d.vault,T=d.tg,h='';
  h+=chip(L.configured?(L.paused?null:true):false,'LLM '+(L.configured?(L.paused?'PAUSED':esc(L.tier||'on'))+' · '+L.calls+'/'+(L.cap||'?')+' calls today'+(L.backingOff?' · backing off':''):'no key'));
  h+=chip(V.configured,'Vault '+(V.configured?(V.lastCommit?'commit '+esc(V.lastCommit)+' · '+ago(V.lastAt):'waiting for first sync'):'off'));
  h+=chip(T.channel?(T.err?false:true):null,'Telegram '+(T.channel?'@'+esc(T.channel)+(T.err?' · '+esc(T.err):' · polled '+ago(T.lastPoll)):'no channel'));
  h+=chip(null,'queue '+d.queue+' · up '+d.uptimeMin+'m');
  var warn='';
  if(L.configured)warn+='<div class="'+(L.paused?'warnbox':'')+'" style="margin:6px 0;display:flex;gap:10px;align-items:center;justify-content:space-between"><span class="sub" style="flex:1">'+(L.paused?'<b>LLM bots paused.</b> B, C, C0, lesson-writing and Telegram parsing use no credits; open trades still exit on their stop or target. Bots A and Q keep trading.':'LLM bots running (B, C, C0, lessons, Telegram parser).')+(L.forced?' <b>Forced by LLM_PAUSED on the server.</b>':'')+((L.savedCalls||L.prescreened)?' '+(L.savedCalls||0)+' calls avoided'+(L.prescreened?' ('+L.prescreened+' flat charts pre-screened)':'')+'.':'')+'</span><button data-llm="'+(L.paused?'resume':'pause')+'" style="min-height:34px">'+(L.paused?'Resume LLM bots':'Pause LLM bots')+'</button></div>';
  if(!L.configured)warn+='<div class="warnbox"><b>LLM key missing.</b> Set <code>NVIDIA_API_KEY</code> (NVIDIA) or <code>LLM_API_KEY</code> (OpenRouter or another service) in Render → Environment. Until then only the rule bot (A) trades; B, C, C0 sit idle. Nothing else is needed.</div>';
  if(L.lastError&&L.configured)warn+='<div class="warnbox">Last LLM error: '+esc(L.lastError.msg)+' · '+ago(L.lastError.at)+'</div>';
  if(V.lastError)warn+='<div class="warnbox">Vault error: '+esc(V.lastError)+'</div>';
  if(!V.configured)warn+='<div class="sub" style="margin:4px 0">Vault off: set <code>VAULT_REPO</code> + <code>VAULT_TOKEN</code> to keep permanent notes and survive restarts.</div>';
  return '<div class="card"><h2>Status</h2>'+h+warn+'</div>';
}
function labCompare(d){
  var mk=LAB.mk,seg='<span class="seg">'+['IN','CRYPTO'].map(function(k){return '<button data-labmk="'+k+'" class="'+(mk===k?'on':'')+'">'+MKT[k]+'</button>'}).join('')+'</span>';
  var rows=d.bots.map(function(b){var m=b.byBook[mk],v=b.vsRule,tag=(m.trades<30?'<span class="mut"> · tiny sample</span>':'');
    var vs=b.id==='A'?'<span class="mut">benchmark</span>':(v&&v.mean!=null?'<span class="'+cls2(v.mean)+'">'+lsgn(v.mean)+'R/day</span>'+(v.ci?' <span class="mut">['+lsgn(v.ci[0])+', '+lsgn(v.ci[1])+']</span>':''):'<span class="mut">needs 5+ days</span>');
    return '<tr data-tab="bot" data-bot="'+esc(b.id)+'" data-botmk-go="'+mk+'" style="cursor:pointer"><td><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:'+BOTCOL[b.id]+';margin-right:6px;vertical-align:middle"></i><b>'+esc(b.id)+'</b><div class="sub" style="font-size:11px;line-height:1.2">'+esc(b.name)+'</div></td><td class="r num">'+m.trades+tag+'</td><td class="r num">'+(m.hit==null?'–':lpct(m.hit,0)+' <span class="mut">('+lpct(m.hitCI[0],0)+'–'+lpct(m.hitCI[1],0)+')</span>')+'</td><td class="r num '+cls2(m.expR)+'">'+(m.expR==null?'–':lsgn(m.expR))+'</td><td class="r num '+cls2(m.pnlPct)+'">'+lsgn(m.pnlPct*100)+'%</td><td class="r num">'+m.open+'</td><td class="r num">'+(b.stats.vetoed||0)+'/'+(b.stats.unreviewed||0)+'</td><td class="r">'+vs+'</td></tr>'}).join('');
  return '<div class="card"><div class="row"><h2>Bots, judged per market</h2>'+seg+'</div><div class="scroll"><table><tr><th>Bot</th><th class="r">Trades</th><th class="r">Hit rate (95% CI)</th><th class="r">Expect. R</th><th class="r">P&amp;L</th><th class="r">Open</th><th class="r" title="vetoed / could not be reviewed">Veto/skip</th><th class="r">vs rule bot</th></tr>'+rows+'</table></div>'+
    '<div class="sub" style="margin-top:6px">Same data, fees (4–5 bps) and 0.5% risk per trade for every bot. R = profit in units of the amount risked. Do not trust any ranking before ~100 trades per bot per market; an LLM bot can only be judged on forward results, never on a back-test.</div></div>';
}
function labPositions(d){
  var P=d.positions.filter(function(p){return (p.cur==='₹')===(LAB.mk==='IN')});
  var h=P.length?P.map(function(p){return '<div class="pos"><div class="row"><b><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:'+BOTCOL[p.bot]+';margin-right:5px"></i>'+esc(p.bot)+' · '+esc(p.side)+' '+esc(p.name)+'</b><span class="num '+cls2(p.r)+'">'+lsgn(p.r)+'R</span></div><div class="sub num">in '+p.cur+p.entry.toFixed(2)+' · now '+p.cur+p.last.toFixed(2)+' · stop '+p.stop.toFixed(2)+(p.target?' · target '+p.target.toFixed(2):'')+'</div><div class="sub">'+esc((p.why||'').slice(0,480))+'</div></div>'}).join(''):'<div class="sub">No open positions in this market.</div>';
  var T=d.trades.filter(function(t){return t.book===LAB.mk}).slice(0,25);
  var th=T.length?'<div class="scroll"><table><tr><th>Closed</th><th>Bot</th><th>Trade</th><th class="r">R</th><th class="r">Net</th><th>Exit</th></tr>'+T.map(function(t){return '<tr><td>'+istStr(t.closeT)+'</td><td>'+esc(t.bot)+'</td><td>'+esc(t.side)+' '+esc(t.name)+'</td><td class="r num '+cls2(t.r)+'">'+lsgn(t.r)+'</td><td class="r num '+cls2(t.pnl)+'">'+money(t.cur,t.pnl)+'</td><td>'+esc(t.reason)+'</td></tr>'}).join('')+'</table></div>':'<div class="sub">No closed trades yet in this market.</div>';
  return '<div class="card"><h2>Open positions · '+MKT[LAB.mk]+'</h2>'+h+'</div><div class="card" style="margin-top:8px"><h2>Recent closed trades · '+MKT[LAB.mk]+' (times IST)</h2>'+th+'</div>';
}
function labScan(d){
  var rows=d.scan.map(function(s){var c=s.cur==='₹'?'₹':'$';return '<tr><td>'+esc(s.name)+'</td><td class="r num">'+(s.price!=null?c+s.price.toFixed(2):'–')+'</td><td>'+(s.open?'open':'<span class="mut">closed</span>')+(s.stale?' · <span class="dn">stale</span>':'')+'</td><td>'+esc(s.regime||'–')+'</td><td class="r num">'+(s.rsi==null?'–':s.rsi)+'</td><td class="r num">'+(s.adx==null?'–':s.adx)+'</td><td>'+(s.sig>0?'<span class="up">long</span>':s.sig<0?'<span class="dn">short</span>':'<span class="mut">none</span>')+'</td></tr>'}).join('');
  return '<div class="card"><h2>Live scan (15-minute bars)</h2><div class="scroll"><table><tr><th>Instrument</th><th class="r">Price</th><th>Market</th><th>Regime</th><th class="r">RSI</th><th class="r">ADX</th><th>Rule signal</th></tr>'+rows+'</table></div></div>';
}
function labLessons(d){
  var Ls=d.lessons.filter(function(l){return l.cond.indexOf('book='+LAB.mk)>=0});
  var h=Ls.length?Ls.map(function(l){return '<div class="pos"><div class="row"><b>'+esc(l.id)+' · '+esc(l.claim)+'</b><span class="badge">'+esc(l.status)+'</span></div><div class="sub">if '+esc(l.cond)+' · evidence '+l.support+' agree / '+l.contra+' disagree'+(l.meanR!=null?' · avg '+lsgn(l.meanR)+'R':'')+(l.retiredWhy?' · retired: '+esc(l.retiredWhy):'')+'</div></div>'}).join(''):'<div class="sub">No lessons yet. The hybrid bot reviews each closed trade; a lesson is only a candidate until '+d.cfg.lessonMinN+'+ later trades confirm it, and only active lessons can shrink position size.</div>';
  return '<div class="card"><h2>Lessons learned · '+MKT[LAB.mk]+'</h2>'+h+'</div>';
}
function labDecisions(d){
  var h=d.decisions.slice(0,40).map(function(x){return '<tr><td class="num">'+new Date(x.t+19800000).toISOString().slice(11,16)+'</td><td>'+esc(x.bot)+'</td><td>'+esc(x.sym)+'</td><td><span class="badge">'+esc(x.kind)+'</span></td><td>'+esc(x.text)+'</td></tr>'}).join('');
  return '<div class="card"><h2>Decision log (IST)</h2><div class="scroll"><table><tr><th>Time</th><th>Bot</th><th>Symbol</th><th>Kind</th><th>Detail</th></tr>'+h+'</table></div></div>';
}
function labTg(d){
  var T=d.tg,S=T.score,h='<div class="card"><h2>Telegram channel follower (Bot D)</h2>';
  if(!T.channel)h+='<div class="warnbox">No channel set. Add env <code>TG_CHANNEL</code> (the public channel username, as in t.me/<b>name</b>), or paste calls below.</div>';
  h+='<div class="sumbar"><span>Calls seen <b>'+S.called+'</b></span><span>Triggered <b>'+S.triggered+'</b></span><span>Never triggered <b>'+S.notTriggered+'</b></span><span>Hit rate <b>'+(S.hit==null?'–':lpct(S.hit,0)+' ('+lpct(S.hitCI[0],0)+'–'+lpct(S.hitCI[1],0)+')')+'</b></span><span>Expectancy <b>'+(S.expR==null?'–':lsgn(S.expR)+'R')+'</b></span><span>Unscored <b>'+S.unscored+'</b></span></div>';
  h+='<div class="sub">Scored conservatively: entry only after we first saw the message, stop assumed first if one bar touches both levels, targets split equally, no history backfill. Index-option calls use modelled option prices (NSE option chain is not reachable), and are skipped when the modelled premium disagrees with the quoted one.</div>';
  h+='<div style="margin-top:8px"><textarea id="tgtxt" rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);padding:8px;font:inherit" placeholder="Paste a channel call here, e.g. BUY RELIANCE CMP 2895 SL 2870 T1 2930 T2 2960"></textarea><button id="tgsend" style="margin-top:6px">Add call</button> <span class="sub" id="tgmsg">'+esc(LAB.tgmsg)+'</span></div>';
  var rows=T.signals.slice(0,30).map(function(s){var o=s.outcome||s.state;return '<tr><td>'+new Date(s.seenAt+19800000).toISOString().slice(5,16).replace('T',' ')+'</td><td>'+esc((s.und||'')+(s.strike?' '+s.strike+(s.opt||''):'')+' '+(s.side||''))+'</td><td>'+esc(s.text.slice(0,80))+'</td><td>'+esc(o)+(s.note&&s.state!=='closed'?' <span class="mut">· '+esc(String(s.note).slice(0,40))+'</span>':'')+'</td><td class="r num '+cls2(s.r)+'">'+(s.r==null?'':lsgn(s.r)+'R')+'</td></tr>'}).join('');
  h+=rows?'<div class="scroll" style="margin-top:8px"><table><tr><th>Seen (IST)</th><th>Instrument</th><th>Message</th><th>Outcome</th><th class="r">R</th></tr>'+rows+'</table></div>':'<div class="sub" style="margin-top:8px">No calls captured yet. Calls posted after the bot starts are picked up automatically; older posts are ignored on purpose.</div>';
  return h+'</div>';
}
function labPaint(){
  var d=LAB.d,el=$('#labroot');if(!d||!el)return;
  var ae=document.activeElement;if(ae&&ae.id==='tgtxt'&&ae.value){ /* keep typing intact */ var keep=ae.value;setHTML(el,labStatus(d)+labCompare(d)+'<div id="labeq" class="card" style="margin-top:8px"><h2>Equity, % of start · '+MKT[LAB.mk]+'</h2><div class="lwc" data-h="220" id="labeqc"></div><div class="legend" id="labeqleg"></div></div><div style="margin-top:8px">'+labPositions(d)+'</div><div style="margin-top:8px">'+labScan(d)+'</div><div style="margin-top:8px">'+labLessons(d)+'</div><div style="margin-top:8px">'+labTg(d)+'</div><div style="margin-top:8px">'+labDecisions(d)+'</div>');var t=$('#tgtxt');if(t){t.value=keep;t.focus()}}
  else setHTML(el,labStatus(d)+labCompare(d)+'<div id="labeq" class="card" style="margin-top:8px"><h2>Equity, % of start · '+MKT[LAB.mk]+'</h2><div class="lwc" data-h="220" id="labeqc"></div><div class="legend" id="labeqleg"></div></div><div style="margin-top:8px">'+labPositions(d)+'</div><div style="margin-top:8px">'+labScan(d)+'</div><div style="margin-top:8px">'+labLessons(d)+'</div><div style="margin-top:8px">'+labTg(d)+'</div><div style="margin-top:8px">'+labDecisions(d)+'</div>');
  labEquity(d);
}
var labEq=null;
function labEquity(d){
  var host=$('#labeqc');if(!host||!LW)return;if(labEq){try{labEq.remove()}catch(e){}labEq=null}
  var chart=LW.createChart(host,{width:Math.max(260,host.clientWidth),height:220,layout:{background:{type:'solid',color:'transparent'},textColor:cssv('--ink2'),fontSize:11,attributionLogo:true},grid:{vertLines:{color:cssv('--grid')},horzLines:{color:cssv('--grid')}},rightPriceScale:{borderColor:cssv('--line')},timeScale:{borderColor:cssv('--line'),timeVisible:true,secondsVisible:false}});labEq=chart;
  var any=false,leg='';
  d.bots.forEach(function(b){var c=d.curves[b.id][LAB.mk]||[],st=d.cfg.books[LAB.mk];leg+='<span><i style="border-color:'+BOTCOL[b.id]+'"></i>'+esc(b.id)+' '+esc(b.name)+'</span>';
    var pts=[],last=0;c.forEach(function(p){var t=p[0]+19800;if(t>last){pts.push({time:t,value:(p[1]/st-1)*100});last=t}});
    if(pts.length>1){any=true;var s=chart.addSeries(LW.LineSeries,{color:BOTCOL[b.id],lineWidth:2,priceLineVisible:false,lastValueVisible:true,priceFormat:{type:'custom',formatter:function(v){return v.toFixed(2)+'%'}}});s.setData(pts)}});
  $('#labeqleg').innerHTML=leg+(any?'':'<span class="mut">curves appear after the first 15-minute marks</span>');
  chart.timeScale().fitContent();
}
/* ---------- Charts tab ---------- */
/* charts seen in the last few minutes are shown at once while the fresh copy loads */
var CHC={},CHCK=[];
function chKeep(k,d){if(!CHC[k])CHCK.push(k);CHC[k]={d:d,at:Date.now()};while(CHCK.length>12)delete CHC[CHCK.shift()]}
function chShowCached(){var C=LAB.ch,h=CHC[C.sym+'|'+C.tf];C.data=h&&Date.now()-h.at<300000?h.d:null;C.err=null;C.cached=!!C.data}
function chLoad(force){
  var C=LAB.ch,want=C.sym+'|'+C.tf;if(C.busy===want)return;   /* a request for another symbol is dropped, not waited for */
  if(C.abort)try{C.abort.abort()}catch(e){}
  var seq=C.seq=(C.seq||0)+1,ac=C.abort=window.AbortController?new AbortController():null;C.busy=want;
  fetch('/api/candles?sym='+encodeURIComponent(C.sym)+'&tf='+C.tf,{cache:'no-store',signal:ac?ac.signal:undefined}).then(function(r){return r.json()}).then(function(j){if(seq!==C.seq)return;C.busy=false;C.cached=false;if(want!==C.sym+'|'+C.tf){chLoad(true);return}if(j.error){C.err=j.error;C.data=null}else{if(C.older&&C.older.view===want&&C.data&&C.data.candles&&j.candles.length){var f0=j.candles[0].t;j.candles=C.data.candles.filter(function(c){return c.t<f0}).concat(j.candles)}C.err=null;C.data=j;chKeep(want,j);C.at=Date.now();C.skew=j.now?j.now-Date.now():0;if(typeof chApplyLive==='function')chApplyLive()}if(ui.tab==='charts'){chPaint(force);try{chStrip(true)}catch(e){}}}).catch(function(e){if(seq!==C.seq)return;C.busy=false;C.cached=false;C.err=String(e);if(ui.tab==='charts')chPaint(false)});
}
function chPx(){
  if(Date.now()-LAB.pxAt<15000)return;LAB.pxAt=Date.now();
  fetch('/api/lab/prices',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){if(!LAB.px&&j.some(function(q){return q.err}))LAB.pxAt=Date.now()-12000;   /* first answer may be partial: ask again soon */
    LAB.px=j;if(typeof overlayPx==='function')overlayPx();if(ui.tab==='charts')chStrip()}).catch(function(){});
}
function chStrip(){
  var el=$('#chstrip');if(!el||!LAB.px)return;
  el.innerHTML=LAB.px.map(function(q){if(q.err||q.price==null)return '<button class="chip'+(q.sym===LAB.ch.sym?' on':'')+'" data-chsym="'+esc(q.sym)+'">'+esc(q.name||q.sym)+' · n/a</button>';
    var c=q.cur==='₹'?'₹':(q.cur||''),chg=q.chg==null?null:q.chg*100;return '<button class="chip'+(q.sym===LAB.ch.sym?' on':'')+'" data-chsym="'+esc(q.sym)+'">'+esc(q.name||q.sym)+' <b class="num">'+c+(+q.price).toLocaleString('en-IN',{maximumFractionDigits:q.price<10?4:2})+'</b> <span class="'+cls2(chg)+'">'+(chg==null?'':lsgn(chg)+'%')+'</span></button>'}).join('');
}
/*IND-START  pure indicator maths (also run by test/chart_ind_test.js). Arrays in, arrays out, null while warming up. */
function indSma(a,n){var s=0,k=0;return a.map(function(v,i){if(v==null)return null;s+=v;k++;if(k>n){s-=a[i-n];k=n}return k===n?s/n:null})}
function indEma(a,n){var k=2/(n+1),e=null,s=0,c=0;return a.map(function(v){if(v==null)return null;if(e==null){s+=v;c++;if(c<n)return null;e=s/n}else e=v*k+e*(1-k);return e})}
function indBoll(a,n,m){var mid=indSma(a,n),up=[],dn=[];mid.forEach(function(x,i){if(x==null){up.push(null);dn.push(null);return}var q=0;for(var j=i-n+1;j<=i;j++)q+=(a[j]-x)*(a[j]-x);var sd=Math.sqrt(q/n);up.push(x+m*sd);dn.push(x-m*sd)});return {mid:mid,up:up,dn:dn}}
function indRsi(a,n){var g=0,l=0;return a.map(function(v,i){if(!i)return null;var d=v-a[i-1],u=d>0?d:0,w=d<0?-d:0;if(i<=n){g+=u/n;l+=w/n;if(i<n)return null}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+w)/n}return l===0?(g===0?50:100):100-100/(1+g/l)})}
function indMacd(a,f,s,g){var ef=indEma(a,f),es=indEma(a,s),line=a.map(function(v,i){return ef[i]==null||es[i]==null?null:ef[i]-es[i]}),sig=indEma(line,g);return {line:line,signal:sig,hist:line.map(function(v,i){return v==null||sig[i]==null?null:v-sig[i]})}}
/* volume weighted average price, restarting each UTC day (an NSE session sits inside one UTC day) */
function indVwap(cs){var day=null,pv=0,vv=0;return cs.map(function(c){var d=Math.floor(c.t/86400);if(d!==day){day=d;pv=0;vv=0}var v=c.v||0;pv+=(c.h+c.l+c.c)/3*v;vv+=v;return vv>0?pv/vv:null})}
function indHeikin(cs){var po=null,pc=null;return cs.map(function(c){var hc=(c.o+c.h+c.l+c.c)/4,ho=po==null?(c.o+c.c)/2:(po+pc)/2;po=ho;pc=hc;return {t:c.t,o:ho,h:Math.max(c.h,ho,hc),l:Math.min(c.l,ho,hc),c:hc,v:c.v}})}
/*IND-END*/
var chObj=null;
var CHIND=[['ema','EMA 20/50'],['sma','SMA 200'],['bb','Bollinger'],['vwap','VWAP'],['vol','Volume'],['rsi','RSI'],['macd','MACD'],['mk','Bot trades']];
var CHTYPE=[['candle','Candles'],['heikin','Heikin-Ashi'],['line','Line'],['area','Area']];
var CHCOL={e20:'#2a78d6',e50:'#eb6834',sma:'#8e5bd0',bb:'#7d8794',vwap:'#c99700',up:'#0ca30c',dn:'#d03b3b'};
(function(){   /* chart choices are a per-device convenience: remembered locally, defaults when storage is unavailable */
  var C=LAB.ch,p={};try{p=JSON.parse(localStorage.getItem('paperbot4:chart')||'{}')||{}}catch(e){}
  C.type=CHTYPE.some(function(x){return x[0]===p.type})?p.type:'candle';
  if(['1m','5m','15m','1h','1d'].indexOf(p.tf)>=0)C.tf=p.tf;
  if(typeof p.sym==='string'&&/^[A-Za-z0-9^.=&_| -]{1,60}$/.test(p.sym))C.sym=p.sym;
  C.ind={ema:true,sma:false,bb:false,vwap:false,vol:true,rsi:false,macd:false,mk:true};
  Object.keys(C.ind).forEach(function(k){if(p.ind&&typeof p.ind[k]==='boolean')C.ind[k]=p.ind[k]});
  C.panel=false;C.full=false;
})();
function chSave(){var C=LAB.ch;try{localStorage.setItem('paperbot4:chart',JSON.stringify({sym:C.sym,tf:C.tf,type:C.type,ind:C.ind}))}catch(e){}}
(function(){var st=document.createElement('style');st.textContent=[
'.chcard{padding:10px 8px}',
'#chsearch{width:100%;min-height:40px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);font:inherit;font-size:16px}',
'.chbar{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:6px 0;align-items:center}.chbar::-webkit-scrollbar{display:none}',
'.chbar>*{flex:0 0 auto}.chbar button,.chbar select{min-height:40px;white-space:nowrap}.chbar .seg button{padding-left:8px;padding-right:8px}#chtype{flex:1 1 76px;min-width:70px;width:76px}',
'#chindbtn{min-width:42px;padding:0 8px;font-style:italic}#chfull{position:sticky;right:0;margin-left:auto;min-width:44px;padding:0 8px;font-size:18px;box-shadow:-6px 0 8px var(--card);background:var(--chip)}.chcard.full #chfull{box-shadow:-6px 0 8px var(--bg)}',
'.chbar select{font:inherit;font-size:14px;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:9px;padding:0 4px;max-width:112px}',
'.chpanel{display:none;flex-wrap:wrap;gap:6px;margin:0 0 8px}.chpanel.on{display:flex}.chpanel button{min-height:38px}',
'.chleg{font-size:12px;line-height:1.55;color:var(--ink2);min-height:38px;font-variant-numeric:tabular-nums}.chleg b{color:var(--ink);font-weight:600}.chleg span{margin-right:8px;white-space:nowrap}',
'#chhost{height:max(320px,calc(100vh - 430px));height:max(320px,calc(100dvh - 430px));position:relative}',
'.chcard.full{position:fixed;inset:0;z-index:80;margin:0;border:0;border-radius:0;background:var(--bg);display:flex;flex-direction:column;overflow:hidden;padding:calc(6px + env(safe-area-inset-top)) calc(6px + env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) calc(6px + env(safe-area-inset-left))}',
'.chcard.full .chhide{display:none}.chcard.full #chhost{flex:1 1 auto;height:auto;min-height:0}',
'body.chlock{overflow:hidden}'].join('\n');document.head.appendChild(st)})();
function chScaffold(){
  var C=LAB.ch;
  chDrop();chFull(false);
  $('#view').innerHTML='<div class="card chcard" id="chcard"><div class="chhide"><div class="sub" id="chinfo" style="margin-bottom:4px"></div><div id="chstrip" style="display:flex;gap:6px;overflow-x:auto;padding-bottom:6px"></div><div style="margin:2px 0"><input id="chsearch" type="search" autocomplete="off" placeholder="Search stocks, indices, crypto…" aria-label="Search symbols"><div id="chres" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"></div></div></div>'+
   '<div class="chbar"><span class="seg">'+['1m','5m','15m','1h','1d'].map(function(t){return '<button data-chtf="'+t+'" class="'+(C.tf===t?'on':'')+'">'+t+'</button>'}).join('')+'</span><select id="chtype" aria-label="Chart type">'+CHTYPE.map(function(x){return '<option value="'+x[0]+'"'+(C.type===x[0]?' selected':'')+'>'+x[1]+'</option>'}).join('')+'</select><button id="chtrade" type="button" aria-label="Paper trade this" title="Paper trade this" style="display:none">Trade</button><button id="chindbtn" aria-expanded="'+C.panel+'" class="'+(C.panel?'on':'')+'" aria-label="Indicators" title="Indicators">ƒx</button><button id="chfull" aria-label="Full screen" title="Full screen">⛶</button></div>'+
   '<div class="chpanel'+(C.panel?' on':'')+'" id="chpanel">'+CHIND.map(function(x){return '<button data-chind="'+x[0]+'" aria-pressed="'+C.ind[x[0]]+'" class="'+(C.ind[x[0]]?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'+
   '<div class="chleg" id="chleg"></div><div class="lwc" id="chhost"></div>'+
   '<div class="sub chhide" style="margin-top:6px">Dashed lines: <b style="color:#d03b3b">stop</b> / <b style="color:#0ca30c">target</b> / entry of open bot trades. ▲▼ entries, ● exits (letter = bot). Times are IST. Scroll left for older candles. Search finds stocks, futures, options (type e.g. NIFTY 26000 CE), commodities and crypto.</div></div>';
  chStrip();
}
function chDrop(){if(chObj){try{chObj.chart.remove()}catch(e){}chObj=null}}
function chKey(){var C=LAB.ch;return [C.sym,C.tf,C.type,CHIND.map(function(x){return C.ind[x[0]]?1:0}).join(''),document.documentElement.getAttribute('data-theme')||'auto'].join('|')}
function chCreate(host){
  var C=LAB.ch,I=C.ind;
  var chart=LW.createChart(host,{autoSize:true,layout:{background:{type:'solid',color:'transparent'},textColor:cssv('--ink2'),fontSize:11,attributionLogo:true,panes:{separatorColor:cssv('--line')}},grid:{vertLines:{color:cssv('--grid')},horzLines:{color:cssv('--grid')}},rightPriceScale:{borderColor:cssv('--line')},timeScale:{borderColor:cssv('--line'),timeVisible:C.tf!=='1d',secondsVisible:false,rightOffset:5},crosshair:{mode:0},handleScroll:{vertTouchDrag:C.full}});
  var line=function(col,w,pane){return chart.addSeries(LW.LineSeries,{color:col,lineWidth:w||1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false},pane||0)};
  var o={key:chKey(),chart:chart,lines:[],mk:null,s:{},rows:[],V:{},byTime:{}};
  if(C.type==='line')o.cd=chart.addSeries(LW.LineSeries,{color:CHCOL.e20,lineWidth:2});
  else if(C.type==='area')o.cd=chart.addSeries(LW.AreaSeries,{lineColor:CHCOL.e20,topColor:'rgba(42,120,214,.28)',bottomColor:'rgba(42,120,214,.02)',lineWidth:2});
  else o.cd=chart.addSeries(LW.CandlestickSeries,{upColor:CHCOL.up,downColor:CHCOL.dn,borderVisible:false,wickUpColor:CHCOL.up,wickDownColor:CHCOL.dn});
  if(I.vol){o.s.vol=chart.addSeries(LW.HistogramSeries,{priceFormat:{type:'volume'},priceScaleId:'vol',lastValueVisible:false,priceLineVisible:false});chart.priceScale('vol').applyOptions({scaleMargins:{top:.82,bottom:0}})}
  if(I.ema){o.s.e20=line(CHCOL.e20);o.s.e50=line(CHCOL.e50)}
  if(I.sma)o.s.sma=line(CHCOL.sma,2);
  if(I.bb){o.s.bbu=line(CHCOL.bb);o.s.bbm=line(CHCOL.bb);o.s.bbl=line(CHCOL.bb)}
  if(I.vwap&&C.tf!=='1d')o.s.vwap=line(CHCOL.vwap,2);
  var pane=0;
  if(I.rsi){pane++;o.s.rsi=line(CHCOL.sma,1,pane);o.s.rsi.applyOptions({lastValueVisible:true,autoscaleInfoProvider:function(orig){var r=orig(),p=r&&r.priceRange;return {priceRange:{minValue:Math.min(25,p?p.minValue:25),maxValue:Math.max(75,p?p.maxValue:75)}}}});[30,70].forEach(function(v){o.s.rsi.createPriceLine({price:v,color:cssv('--mut'),lineWidth:1,lineStyle:2,axisLabelVisible:false,title:''})})}
  if(I.macd){pane++;o.s.mh=chart.addSeries(LW.HistogramSeries,{lastValueVisible:false,priceLineVisible:false},pane);o.s.ml=line(CHCOL.e20,1,pane);o.s.ms=line(CHCOL.e50,1,pane)}
  var panes=chart.panes();if(panes.length>1){panes[0].setStretchFactor(panes.length>2?2.6:3);for(var i=1;i<panes.length;i++)panes[i].setStretchFactor(1)}
  chart.timeScale().subscribeVisibleLogicalRangeChange(function(r){if(chObj===o&&r&&r.from<15)chOlder()});
  chart.subscribeCrosshairMove(function(p){if(chObj===o)chLegend(p&&p.time!=null?o.byTime[p.time]:null)});
  return o;
}
/* put the current candles and indicators on the existing series (used by refreshes and by live ticks: keeps zoom and scroll) */
function chDraw(){
  var C=LAB.ch,o=chObj;if(!o||!C.data)return;
  var sh=19800,raw=C.data.candles,T=raw.map(function(c){return c.t+sh}),cl=raw.map(function(c){return c.c});
  var shown=C.type==='heikin'?indHeikin(raw):raw;
  o.cd.setData(shown.map(function(c,i){return C.type==='line'||C.type==='area'?{time:T[i],value:c.c}:{time:T[i],open:c.o,high:c.h,low:c.l,close:c.c}}));
  var pts=function(a){return a.map(function(v,i){return v==null?{time:T[i]}:{time:T[i],value:v}})},V={};
  var put=function(k,a){if(o.s[k]){V[k]=a;o.s[k].setData(pts(a))}};
  if(o.s.vol)o.s.vol.setData(raw.map(function(c,i){return {time:T[i],value:c.v||0,color:c.c>=c.o?'rgba(12,163,12,.35)':'rgba(208,59,59,.35)'}}));
  put('e20',indEma(cl,20));put('e50',indEma(cl,50));put('sma',indSma(cl,200));
  if(o.s.bbm){var b=indBoll(cl,20,2);put('bbu',b.up);put('bbm',b.mid);put('bbl',b.dn)}
  if(o.s.vwap)put('vwap',indVwap(raw));
  put('rsi',indRsi(cl,14));
  if(o.s.mh){var m=indMacd(cl,12,26,9);put('ml',m.line);put('ms',m.signal);o.s.mh.setData(m.hist.map(function(v,i){return v==null?{time:T[i]}:{time:T[i],value:v,color:v>=0?'rgba(12,163,12,.55)':'rgba(208,59,59,.55)'}}))}
  o.rows=raw;o.V=V;o.byTime={};T.forEach(function(t,i){o.byTime[t]=i});
  o.lines.forEach(function(l){try{o.cd.removePriceLine(l)}catch(e){}});o.lines=[];
  if(C.ind.mk)(C.data.lines||[]).forEach(function(l){o.lines.push(o.cd.createPriceLine({price:l.px,color:l.kind==='stop'?CHCOL.dn:l.kind==='target'?CHCOL.up:'#82827c',lineWidth:1,lineStyle:2,axisLabelVisible:false,title:''}))});
  var ms=[];if(C.ind.mk){var first=T.length?T[0]:0;(C.data.markers||[]).forEach(function(m){var x=m.t+sh;if(x<first)return;var lo=0,hi=T.length-1;while(lo<hi){var mid=(lo+hi+1)>>1;if(T[mid]<=x)lo=mid;else hi=mid-1}var t=T[lo];ms.push(m.kind==='in'?{time:t,position:m.side==='LONG'?'belowBar':'aboveBar',color:BOTCOL[m.bot]||'#888',shape:m.side==='LONG'?'arrowUp':'arrowDown',text:m.bot}:{time:t,position:'inBar',color:BOTCOL[m.bot]||'#888',shape:'circle',text:m.bot+(m.r!=null?' '+(m.r>0?'+':'')+m.r.toFixed(1)+'R':'')})})}
  ms.sort(function(a,b){return a.time-b.time});
  try{if(!o.mk)o.mk=LW.createSeriesMarkers(o.cd,ms);else o.mk.setMarkers(ms)}catch(e){}
  chLegend(null);
}
function chNum(v){if(v==null||!isFinite(v))return '–';var a=Math.abs(v),d=a>=10?2:a>=1?3:5;return v.toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d})}
/* readout for the touched candle, or the latest one. Prices are always the real candle, also in Heikin-Ashi view. */
function chLegend(idx){
  var o=chObj,el=$('#chleg');if(!o||!el||!o.rows.length)return;
  var C=LAB.ch,i=idx==null?o.rows.length-1:idx,c=o.rows[i],prev=i?o.rows[i-1].c:null,chg=prev?(c.c/prev-1)*100:null,V=o.V;
  var d=new Date((c.t+19800)*1000).toISOString(),when=C.tf==='1d'?d.slice(0,10):d.slice(5,10)+' '+d.slice(11,16);
  var item=function(lbl,k,col){return o.s[k]?'<span><b style="color:'+col+'">'+lbl+'</b> '+chNum(V[k][i])+'</span> ':''};
  var h='<span><b>'+(C.full?esc(C.data.name||C.sym)+' · ':'')+when+'</b></span> <span>O <b>'+chNum(c.o)+'</b></span> <span>H <b>'+chNum(c.h)+'</b></span> <span>L <b>'+chNum(c.l)+'</b></span> <span>C <b>'+chNum(c.c)+'</b></span> '+
   (chg==null?'':'<span style="color:'+(chg>=0?CHCOL.up:CHCOL.dn)+'">'+(chg>=0?'+':'')+chg.toFixed(2)+'%</span> ')+(c.v?'<span>Vol <b>'+Intl.NumberFormat('en-IN',{notation:'compact',maximumFractionDigits:2}).format(c.v)+'</b></span>':'')+'<br>'+
   item('EMA20','e20',CHCOL.e20)+item('EMA50','e50',CHCOL.e50)+item('SMA200','sma',CHCOL.sma)+item('BB high','bbu',CHCOL.bb)+item('BB low','bbl',CHCOL.bb)+item('VWAP','vwap',CHCOL.vwap)+item('RSI14','rsi',CHCOL.sma)+item('MACD','ml',CHCOL.e20)+item('Signal','ms',CHCOL.e50)+
   (o.s.sma&&V.sma[V.sma.length-1]==null?'<span>(SMA 200 needs 200 candles)</span> ':'')+(C.ind.vwap&&C.tf==='1d'?'<span>(VWAP is intraday only)</span> ':'')+(C.type==='heikin'?'<span>Heikin-Ashi candles are averaged</span>':'');
  if(el.__h!==h){el.__h=h;el.innerHTML=h}
}
/* scrolled to the left edge: fetch the page before the first candle and keep the view where it is */
function chOlder(){
  var C=LAB.ch;if(!C.data||!C.data.candles||!C.data.candles.length||C.olderBusy||C.data.candles.length>=20000)return;var view=C.sym+'|'+C.tf;
  var o=C.older&&C.older.view===view?C.older:(C.older={view:view,done:false,wait:0});if(o.done||Date.now()<o.wait)return;
  C.olderBusy=true;o.wait=Date.now()+1500;
  fetch('/api/candles?sym='+encodeURIComponent(C.sym)+'&tf='+C.tf+'&before='+C.data.candles[0].t,{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
    C.olderBusy=false;if(C.older!==o||C.sym+'|'+C.tf!==view||!C.data)return;if(j.error){o.wait=Date.now()+20000;return}
    var first=C.data.candles[0].t,add=(j.candles||[]).filter(function(c){return c.t<first});o.done=!!j.done||!add.length;if(!add.length)return;
    C.data.candles=add.concat(C.data.candles);
    if(ui.tab==='charts'&&chObj&&chObj.view===view){var ts=chObj.chart.timeScale(),r=ts.getVisibleLogicalRange();chDraw();if(r)ts.setVisibleLogicalRange({from:r.from+add.length,to:r.to+add.length})}
  }).catch(function(){C.olderBusy=false;o.wait=Date.now()+20000});
}
function chPaint(force){
  var C=LAB.ch,host=$('#chhost');if(!host)return;
  var tb=$('#chtrade');if(tb)tb.style.display=C.sym.indexOf('|')>=0?(/_INDEX\|/.test(C.sym)?'none':''):/\.(NS|BO)$/.test(C.sym)?'':'none';   /* shown even when candles fail to load */
 if(!LW){host.innerHTML='<div class="sub">Chart library not loaded.</div>';return}
  if(!C.data||!C.data.candles||!C.data.candles.length){chDrop();host.innerHTML='<div class="sub" style="padding:20px">'+(C.err?'Could not load '+esc(C.sym)+': '+esc(C.err):C.data?'No candles for '+esc(C.sym)+' yet.':'Loading…')+'</div>';var lg=$('#chleg');if(lg){lg.innerHTML='';lg.__h=''}return}
  var view=C.sym+'|'+C.tf;if(C.saved!==view){C.saved=view;chSave()}
  var fresh=force||!chObj||chObj.key!==chKey()||!host.firstChild;
  if(fresh){
    var keep=chObj&&chObj.view===view?chObj.chart.timeScale().getVisibleLogicalRange():null;
    chDrop();host.innerHTML='';chObj=chCreate(host);chObj.view=view;
    chDraw();
    var n=C.data.candles.length,bars=Math.max(50,Math.min(160,Math.round(host.clientWidth/6)));
    chObj.chart.timeScale().setVisibleLogicalRange(keep||{from:Math.max(0,n-bars),to:n+5});
  }else chDraw();
  var inf=$('#chinfo');if(inf)inf.textContent=(C.data.name||C.sym)+' · '+(C.data.open?'market open':'market closed')+' · '+(C.data.src||'')+(C.cached?' · saved copy, updating…':' · updated '+new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}));
}
/* full screen is a fixed overlay (works in an installed web app); the phone's Back button leaves it */
function chFull(on){
  var C=LAB.ch,card=$('#chcard');on=!!on&&!!card;
  var was=C.full;C.full=on;document.body.classList.toggle('chlock',on);
  if(card){card.classList.toggle('full',on);var b=$('#chfull');if(b){b.textContent=on?'✕':'⛶';b.title=on?'Leave full screen':'Full screen';b.setAttribute('aria-label',b.title)}}
  if(on&&!was)try{history.pushState({chfull:1},'')}catch(e){}
  if(chObj){chObj.chart.applyOptions({handleScroll:{vertTouchDrag:on}});chLegend(null)}
}
function chFullExit(){if(history.state&&history.state.chfull)history.back();else chFull(false)}
window.addEventListener('popstate',function(){if(LAB.ch.full)chFull(false)});
window.addEventListener('hashchange',function(){if(LAB.ch.full)chFull(false)});
document.addEventListener('click',function(e){if(LAB.ch.full&&e.target.closest&&e.target.closest('[data-tab]'))chFull(false)},true);
/* recolour straight away when the theme changes (button or phone setting) */
function chRetheme(){if(ui.tab==='charts'&&chObj){chPaint(true)}}
try{new MutationObserver(chRetheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});matchMedia('(prefers-color-scheme: dark)').addEventListener('change',chRetheme)}catch(e){}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&LAB.ch.full)chFullExit()});
document.addEventListener('change',function(e){if(e.target&&e.target.id==='chtype'){LAB.ch.type=e.target.value;chSave();chPaint(false)}});
function labTab(){
  if(ui.tab!=='charts'&&LAB.ch.full)chFull(false);
  var cc=$('#ctrl');if(cc)cc.style.display=(ui.tab==='lab'||ui.tab==='charts'||ui.tab==='bot')?'none':'';
  if(ui.tab==='lab'){
    if(!$('#labroot')){$('#view').innerHTML='<div id="labroot"><div class="card sub">Loading AI Lab…</div></div>';labFetch()}
    else if(Date.now()-LAB.at>10000)labFetch();
  }else if(ui.tab==='bot'){
    if(!$('#botpgroot')){$('#view').innerHTML='<div id="botpgroot"><div class="card sub">Loading bot…</div></div>';labFetch();if(LAB.d)botPgPaint(true)}
    else if(Date.now()-LAB.at>10000)labFetch();
  }else if(ui.tab==='charts'){
    if(!$('#chhost')){chScaffold();chPx();chLoad(true)}
    else{chPx();if(Date.now()-LAB.ch.at>20000)chLoad(false)}
  }
}
document.addEventListener('click',function(e){
  var t=e.target,b;
  if((b=t.closest('[data-llm]'))){llmSet(b.getAttribute('data-llm')==='pause');return}
  if((b=t.closest('[data-chpick]'))){chPick(b.getAttribute('data-chpick'));return}
  if((b=t.closest('[data-labmk]'))){LAB.mk=b.getAttribute('data-labmk');labPaint();return}
  if((b=t.closest('[data-chsym]'))){LAB.ch.sym=b.getAttribute('data-chsym');chShowCached();chStrip();chPaint(true);chLoad(true);return}
  if((b=t.closest('[data-chtf]'))){LAB.ch.tf=b.getAttribute('data-chtf');chShowCached();chSave();[].forEach.call(document.querySelectorAll('[data-chtf]'),function(x){x.classList.toggle('on',x===b)});chPaint(true);chLoad(true);return}
  if((b=t.closest('[data-chind]'))){var k=b.getAttribute('data-chind'),I=LAB.ch.ind;I[k]=!I[k];b.classList.toggle('on',I[k]);b.setAttribute('aria-pressed',I[k]);chSave();chPaint(false);return}
  if(t.closest('#chindbtn')){LAB.ch.panel=!LAB.ch.panel;var ib=$('#chindbtn');ib.classList.toggle('on',LAB.ch.panel);ib.setAttribute('aria-expanded',LAB.ch.panel);$('#chpanel').classList.toggle('on',LAB.ch.panel);return}
  if(t.closest('#chfull')){if(LAB.ch.full)chFullExit();else chFull(true);return}
  if(t.closest('#tgsend')){var v=($('#tgtxt')||{}).value;if(!v)return;var tk=labToken();if(!tk)return;fetch('/api/lab/tg/ingest',{method:'POST',headers:{'x-admin-token':tk,'Content-Type':'application/json'},body:JSON.stringify({text:v})}).then(function(r){if(r.status===401){try{sessionStorage.removeItem('pbtoken')}catch(e){}LAB.tgmsg='Wrong admin token';return {}}return r.json()}).then(function(j){if(j.accepted){LAB.tgmsg='Added ('+j.state+')';var x=$('#tgtxt');if(x)x.value=''}else if(j.accepted===false)LAB.tgmsg='Ignored: not a trade call or already seen';labFetch()});return}
},true);
window.addEventListener('resize',function(){if(ui.tab==='lab')labEquity(LAB.d||{bots:[],curves:{},cfg:{books:{}}});});
setInterval(function(){if(ui.tab==='lab'||ui.tab==='charts'||ui.tab==='bot')labTab()},3000);

/* ---- chart search: any symbol Yahoo or Coinbase knows opens on demand (the bots trade a short watchlist; charts are free to open) ---- */
var CHS={t:null,q:''};
function chPick(sym){
  LAB.ch.sym=sym;chShowCached();var r=$('#chres');if(r)r.innerHTML='';var i=$('#chsearch');if(i)i.value='';chPaint(true);chLoad(true);try{chStrip(true)}catch(e){}
}
document.addEventListener('input',function(e){
  if(!e.target||e.target.id!=='chsearch')return;var q=e.target.value.trim();CHS.q=q;clearTimeout(CHS.t);var r=$('#chres');
  if(q.length<1){if(r)r.innerHTML='';return}
  CHS.t=setTimeout(function(){fetch('/api/universe/search?q='+encodeURIComponent(q),{cache:'no-store'}).then(function(x){return x.json()}).then(function(j){
    if(CHS.q!==q)return;var r=$('#chres');if(!r)return;
    r.innerHTML=(j&&j.length)?j.map(function(x){return '<button class="chip" data-chpick="'+esc(x.sym)+'" title="'+esc(x.group||'')+'">'+esc(x.name)+' <span class="mut">'+esc(x.sym.indexOf('|')<0?x.sym:String(x.group||'').split(' · ')[0])+'</span></button>'}).join(''):'<span class="sub">No match. Try the ticker (e.g. TATAMOTORS.NS, AAPL, PEPE-USD).</span>'
  }).catch(function(){})},320);
});
