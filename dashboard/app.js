/* ===== APP layer (server mode): broker-style mobile shell — app bar, 5-tab bottom nav, Bots screen, Today hero + watchlist, More sheet, overflow fixes ===== */
(function(){var s=document.createElement('style');s.textContent=[
/* --- overflow root cause: grid/flex children defaulted to min-width:auto, so one long unbroken line widened the whole page and pushed the fixed nav off-screen --- */
'.wrap{overflow-x:clip}.card,.kpi,.slotc,.bcard,.g2>*,.g3>*,.row>*,.hrow .x{min-width:0}',
'.g2{grid-template-columns:minmax(0,1fr)}.g3{grid-template-columns:repeat(2,minmax(0,1fr))}@media(min-width:900px){.g2{grid-template-columns:repeat(2,minmax(0,1fr))}.g3{grid-template-columns:repeat(3,minmax(0,1fr))}}',
'#homeroot div[style*="display:grid"],#botsroot div[style*="display:grid"]{grid-template-columns:minmax(0,1fr)}',
'.card,.kpi .s,.hrow .x,.note,.sub{overflow-wrap:break-word}.chip{flex:0 0 auto;white-space:nowrap}.card table{overflow-wrap:normal}img,svg,canvas{max-width:100%}',
'.row{flex-wrap:wrap}',
/* --- app bar --- */
'#topbar{display:none;position:sticky;top:0;z-index:40;background:var(--bg);border-bottom:1px solid var(--line)}#appbar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 12px 6px}',
'#appbar .l{display:flex;align-items:center;gap:10px;min-width:0}#appbar .logo{flex:0 0 auto;width:34px;height:34px;border-radius:10px;background:var(--ink);color:var(--bg);display:grid;place-items:center;font-weight:800;font-size:16px;letter-spacing:-.5px}',
'#appbar b{font-size:16px;line-height:1.1;display:block}#appbar small{display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'#appbar .r{display:flex;align-items:center;gap:6px}#appbar .r button{min-height:36px;min-width:36px;padding:0 9px;border-radius:10px;display:grid;place-items:center;font-size:17px;line-height:1}#appbar .paper{font-size:10px;font-weight:700;letter-spacing:.5px;border:1px solid var(--line);border-radius:999px;padding:3px 8px;background:var(--chip);white-space:nowrap}',
'@media(max-width:639px){header,#banner{display:none!important}#topbar{display:block}.wrap{padding:0 12px 96px}#view{min-height:60vh}}',
/* --- bottom nav (broker style) --- */
'#bnav{padding:6px 6px calc(6px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.06)}#bnav button{gap:3px;font-size:10.5px;min-height:52px;position:relative;border-radius:12px}#bnav button svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#bnav button.on{background:transparent;color:var(--ink)}#bnav button.on::before{content:"";position:absolute;top:-7px;left:28%;right:28%;height:3px;border-radius:0 0 3px 3px;background:var(--ink)}#bnav button.on svg{stroke-width:2.3}',
/* --- hero + watchlist --- */
'.hero{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:10px}.hc{border:1px solid var(--line);border-radius:16px;padding:12px 13px;background:var(--card);text-align:left;min-height:0;display:block;width:100%}.hc .k{font-size:11px;color:var(--ink2);text-transform:uppercase;letter-spacing:.5px;display:flex;align-items:center;gap:5px}.hc .big{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.15;margin-top:4px}.hc .pl{font-size:13px;font-weight:650;margin-top:2px;font-variant-numeric:tabular-nums}.hc .s{font-size:11.5px;color:var(--ink2);margin-top:5px}',
'.chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 10px;padding-bottom:2px}.chips::-webkit-scrollbar{display:none}.chips .cp{flex:0 0 auto;font-size:12px;border:1px solid var(--line);border-radius:999px;padding:5px 10px;background:var(--card);display:inline-flex;gap:6px;align-items:center;white-space:nowrap}',
'.wl .it{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 2px;border-top:1px solid var(--line);cursor:pointer}.wl .it:first-of-type{border-top:0}.wl .nm{min-width:0}.wl .nm b{display:block;font-size:14px}.wl .nm small{font-size:11.5px;color:var(--ink2)}.wl .px{text-align:right;font-variant-numeric:tabular-nums}.wl .px b{display:block;font-size:14.5px}.wl .px span{font-size:12px;font-weight:650}',
/* --- bot cards --- */
'.bgrid{display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}@media(min-width:640px){.bgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(min-width:1000px){.bgrid{grid-template-columns:repeat(4,minmax(0,1fr))}}',
'.bcard{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:16px;background:var(--card);padding:12px 13px;min-height:0}.bcard:hover{border-color:var(--ink2)}.bcard .top{display:flex;align-items:center;gap:10px}.bcard .av{flex:0 0 auto;width:36px;height:36px;border-radius:11px;color:#fff;display:grid;place-items:center;font-weight:800;font-size:13px}.bcard .nmx{min-width:0;flex:1}.bcard .nmx b{display:block;font-size:14.5px}.bcard .nmx small{display:block;color:var(--ink2);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.bcard .mid{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-top:10px}.bcard .eq{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums}.bcard .pl{font-size:13px;font-weight:650;font-variant-numeric:tabular-nums}.bcard .bst{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.bcard .bst span{font-size:11px;color:var(--ink2);background:var(--chip);border-radius:7px;padding:2px 7px}',
'.sect{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:14px 2px 8px}.sect h3{margin:0;font-size:13px;color:var(--ink2);text-transform:uppercase;letter-spacing:.5px;font-weight:650}',
/* --- more sheet --- */
'.mlist button{display:flex;align-items:center;gap:12px;width:100%;text-align:left;margin:6px 0;padding:11px 12px;border-radius:13px;min-height:0}.mlist .ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;background:var(--chip);display:grid;place-items:center}.mlist .ic svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.mlist small{display:block;color:var(--ink2);font-size:11.5px}.mlist b{font-size:14px}',
/* --- sub navigation strip, dropdowns, position rows --- */
'#subnav{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 12px 8px}#subnav::-webkit-scrollbar{display:none}#subnav:empty{display:none}#subnav button{flex:0 0 auto;white-space:nowrap;border-radius:999px;min-height:32px;padding:4px 14px;font-size:13px}',
'.msel{display:flex;align-items:center;gap:8px;width:100%}.msel>span{font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--ink2);flex:0 0 auto}',
'.msel select,.chsel select,.sect select{appearance:none;-webkit-appearance:none;font:inherit;font-size:14px;color:var(--ink);background:var(--card) url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%277%27 viewBox=%270 0 12 7%27><path d=%27M1 1l5 5 5-5%27 fill=%27none%27 stroke=%27%23888%27 stroke-width=%271.8%27 stroke-linecap=%27round%27/></svg>") no-repeat right 12px center;border:1px solid var(--line);border-radius:12px;padding:8px 34px 8px 12px;min-height:40px;min-width:0;max-width:100%;flex:1 1 0;text-overflow:ellipsis}',
'.sect select{flex:0 1 auto;min-height:34px;padding:4px 30px 4px 12px;font-size:13px;width:auto}',
'#ctrl .r1{width:100%}#ctrl .r1 .seg{flex-wrap:wrap}',
'.chsel{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:8px;margin-bottom:8px}',
'.chq{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:2px 2px 8px}.chq b{font-size:15px}.chq .num{font-size:20px;font-weight:700}',
'.chchips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:4px}.chchips::-webkit-scrollbar{display:none}',
'.prow{display:flex;align-items:center;gap:10px;padding:10px 2px;border-top:1px solid var(--line)}.prow:first-child{border-top:0}.prow .pdot{flex:0 0 auto;width:10px;height:10px;border-radius:3px}.prow .pm{min-width:0;flex:1}.prow .pm b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.prow .pm small{display:block;font-size:11.5px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.prow .pv{flex:0 0 auto;text-align:right;font-variant-numeric:tabular-nums}.prow .pv b{display:block;font-size:14px}.prow .pv small{font-size:11.5px}',
'.slotx{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}'
].join('\n');document.head.appendChild(s);
try{history.scrollRestoration='manual'}catch(e){}
var ab=document.createElement('div');ab.id='appbar';ab.innerHTML='<button class="l" id="abmenu" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="sidebar"><span class="logo">P</span><span style="min-width:0;display:block"><b>PaperBot</b><small id="abstat">connecting…</small></span></button><div class="r"><span class="paper">PAPER</span><button id="abinst" title="Install as an app" style="display:none">⬇</button><button id="abtheme" title="Theme">◐</button><button id="absearch" title="Search">⌕</button></div>';
var tb=document.createElement('div');tb.id='topbar';tb.appendChild(ab);var sn=document.createElement('nav');sn.id='subnav';sn.setAttribute('aria-label','Section');tb.appendChild(sn);var w=document.querySelector('.wrap');w.parentNode.insertBefore(tb,w)})();

/* ---------- icons ---------- */
var IC={home:'<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
charts:'<path d="M3 17l5-6 4 3 8-9"/><path d="M15 5h5v5"/>',
bots:'<rect x="4.5" y="8" width="15" height="11" rx="3.5"/><path d="M12 8V4.5"/><circle cx="12" cy="3.6" r=".6"/><circle cx="9" cy="13" r="1"/><circle cx="15" cy="13" r="1"/><path d="M9.5 16.2h5"/>',
trades:'<path d="M8.5 6h11M8.5 12h11M8.5 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
more:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
lab:'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
bt:'<path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/>',
overview:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M10 10v10"/>',
market:'<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 3v9h9"/>',
strategies:'<path d="M8 21h8M10 21v-4M14 21v-4M9 17c-2-2-3-4-1-7 0-2 2-4 4-5 1 2 3 3 4 5 1 3 0 5-1 7"/>',
setups:'<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
system:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
theme:'<circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
install:'<path d="M12 3v12M7 11l5 5 5-5M5 21h14"/>',
refresh:'<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'};
function ico(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(IC[k]||'')+'</svg>'}

/* ---------- navigation: 5-tab broker bar; Bots groups Bots/AI Lab/Overview; everything else lives under More ---------- */
if(SERVER&&!TABS.some(function(t){return t[0]==='bots'}))TABS.splice(1,0,['bots','My bots']);
if(SERVER&&!TABS.some(function(t){return t[0]==='funds'}))TABS.splice(2,0,['funds','Funds']);
if(SERVER&&!TABS.some(function(t){return t[0]==='bot'})){var _li=TABS.map(function(t){return t[0]}).indexOf('lab');TABS.splice(_li>=0?_li+1:TABS.length,0,['bot','Bot page'])}
if(SERVER){[['acct','Account'],['activity','Activity']].forEach(function(x){if(!TABS.some(function(t){return t[0]===x[0]}))TABS.push(x)})}
TABICON.bots='✦';
var APPREADY,APP={mk:'ALL',chmk:'ALL',navStarted:false};
/* nav groups: bottom bar shows the group; the sub-strip under the app bar moves between its pages */
var GROUPS=[{id:'home',label:'Home',ic:'home',tabs:['home']},{id:'orders',label:'Trades',ic:'trades',tabs:['activity']},{id:'bots',label:'Accounts',ic:'bots',tabs:['bots','lab'],also:['bot','acct','funds']},{id:'markets',label:'Charts',ic:'charts',tabs:['charts','chain']}];
function grpOf(tab){for(var i=0;i<GROUPS.length;i++)if(GROUPS[i].tabs.indexOf(tab)>=0||(GROUPS[i].also||[]).indexOf(tab)>=0)return GROUPS[i];return null}
var TABNAME={home:'Home',charts:'Charts',chain:'Option chain',market:'Segment charts',setups:'Setups',bots:'Accounts',acct:'Account',activity:'Trades',funds:'Funds',lab:'AI Lab',bot:'Bot page',overview:'Segment detail',strategies:'Strategies',trades:'Paper-book search & CSV',bt:'Backtest',system:'System'};
if(!TABS.some(function(t){return t[0]==='chain'}))TABS.push(['chain','Option chain']);
TABS.forEach(function(t){if(TABNAME[t[0]])t[1]=TABNAME[t[0]]});
/* the old 'Segment detail' and 'Paper-book search' pages repeat the account pages and Trades, so the server app does not offer them (old links are redirected in hashTab) */
if(SERVER)TABS=TABS.filter(function(t){return t[0]!=='overview'&&t[0]!=='trades'});
function renderTabs(){
  if(!APPREADY)return;
  if(window.SB&&SB.open)sbClose();
  var TORD=['home','bots','lab','activity','trades','charts','chain','market','setups','strategies','overview','funds','bt','system'];
  $('#tabs').innerHTML=TABS.filter(function(t){return t[0]!=='bot'&&t[0]!=='acct'}).sort(function(a,b){var x=TORD.indexOf(a[0]),y=TORD.indexOf(b[0]);return (x<0?99:x)-(y<0?99:y)}).map(function(t){return '<button data-tab="'+t[0]+'" class="'+(ui.tab===t[0]?'on':'')+'">'+t[1]+'</button>'}).join('');
  var g=grpOf(ui.tab);
  var nav=GROUPS.map(function(x){return '<button data-tab="'+x.tabs[0]+'" class="'+(g===x?'on':'')+'" aria-label="'+x.label+'"'+(g===x?' aria-current="page"':'')+'>'+ico(x.ic)+x.label+'</button>'}).join('')+'<button data-more="1" class="'+(g?'':'on')+'" aria-label="More">'+ico('more')+'More</button>';
  var n=$('#bnav');if(n)n.innerHTML=nav;
  var sn=$('#subnav');if(sn){var list=g?g.tabs:(ui.tab==='bt'||ui.tab==='system'?['bt','system']:[]);sn.innerHTML=list.length>1?list.map(function(id){var t=TABS.filter(function(x){return x[0]===id})[0];return t?'<button data-tab="'+id+'" class="'+(ui.tab===id?'on':'')+'">'+t[1]+'</button>':''}).join(''):'';var on=sn.querySelector('.on');if(on&&on.scrollIntoView)try{on.scrollIntoView({inline:'center',block:'nearest'})}catch(e){}}
  try{if(location.hash.slice(1)!==tabHash()){history[APP.navStarted?'pushState':'replaceState'](null,'','#'+tabHash())}APP.navStarted=true}catch(e){}
  document.title='PaperBot · '+((TABS.filter(function(x){return x[0]===ui.tab})[0]||[0,''])[1]);
  if(window.abUpdate)abUpdate();
}
function proTab(){var cc=$('#ctrl');if(cc)cc.style.display='none';if(ui.tab==='home')homeTab();else if(ui.tab==='bt')btTab();else if(ui.tab==='bots')botsTab();else if(ui.tab==='funds')fundsTab();else if(ui.tab==='acct')acctTab();else if(ui.tab==='activity')actTab();else if(ui.tab==='chain')chainTab()}

/* ---------- app bar status: connection + market state (broker style) ---------- */
function abUpdate(){
  var el=$('#abstat');if(!el)return;var c=nseClock(),age=LAB.at?Date.now()-LAB.at:1e9,ok=navigator.onLine!==false&&(liveFresh()||age<60000||!!snap);
  var sec=LIVE.at?Math.max(0,Math.round((Date.now()-LIVE.at)/1000)):null;
  el.innerHTML='<span class="dot '+(ok?'on':'warn')+'" style="margin:0;flex:0 0 auto"></span>'+(!ok?'Reconnecting':liveFresh()?'Live '+sec+'s':'Updating')+' · India '+(c.open?'open':'closed');
}
setInterval(abUpdate,1000);
document.addEventListener('click',function(e){var t=e.target;
  if(t.closest&&t.closest('#abtheme')){var b=$('#theme');if(b)b.click();return}
  if(t.closest&&t.closest('#absearch')){palOpen();return}
  if(t.closest&&t.closest('#abinst')){var i=$('#install');if(i)i.click();return}
},true);
(function(){var obs=new MutationObserver(function(){var i=$('#install'),a=$('#abinst');if(i&&a)a.style.display=i.style.display==='none'?'none':''});var i=document.getElementById('install');if(i)obs.observe(i,{attributes:true,attributeFilter:['style']})})();

/* ---------- More sheet ---------- */
function moreItem(id,t,d,ic){return '<button data-tab="'+id+'"><span class="ic">'+ico(ic||id)+'</span><span><b>'+t+'</b><small>'+d+'</small></span></button>'}
function moreSheet(){
  var inst=$('#install'),canInst=inst&&inst.style.display!=='none';
  drawer('<div class="mlist"><h3 style="margin:10px 2px 4px">More</h3>'+
    moreItem('bt','Backtest','Which strategies survive real costs','bt')+
    moreItem('system','System','Agents, learning, feeds and activity log','system')+
    '<h3 style="margin:14px 2px 2px;color:var(--ink2);font-size:12px;text-transform:uppercase;letter-spacing:.5px">Jump to</h3>'+
    moreItem('funds','Funds breakdown','Cash, exposure, fees and risk of every account','bots')+
    moreItem('lab','AI Lab','Bots A / B / C / C0 / Q with live decisions','lab')+

    moreItem('market','Segment charts','Paper-book candles, regimes and signals','market')+
    moreItem('strategies','Strategies','Strategy registry and scores','strategies')+
    moreItem('chain','Option chain','Index and stock options: live price, open interest, IV and greeks','charts')+
    moreItem('setups','Trade ideas','What the scanner likes right now','setups')+
    '<button id="m_search"><span class="ic">'+ico('search')+'</span><span><b>Search</b><small>Jump to a tab, market or chart</small></span></button>'+
    '<button id="m_refresh"><span class="ic">'+ico('refresh')+'</span><span><b>Refresh data</b><small>Re-fetch everything now</small></span></button>'+
    '<button id="m_theme"><span class="ic">'+ico('theme')+'</span><span><b>Theme</b><small>Light / dark</small></span></button>'+
    (canInst?'<button id="m_inst"><span class="ic">'+ico('install')+'</span><span><b>Install app</b><small>Add PaperBot to your home screen</small></span></button>':'')+'</div>');
}
document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;
  if(t.closest('[data-more]')){e.stopImmediatePropagation();moreSheet();return}
  if(t.closest('#m_search')){closeDrawer();palOpen();return}
  if(t.closest('#m_refresh')){closeDrawer();PRO.feedsAt=0;PRO.btAt=0;PRO.posAt=0;LAB.at=0;LAB.pxAt=0;render();say('Refreshing…');return}
  if(t.closest('#m_theme')){var b=$('#theme');if(b)b.click();return}
  if(t.closest('#m_inst')){closeDrawer();var i=$('#install');if(i)i.click();return}
  var hg=t.closest('[data-botmk-go]');if(hg)LAB.mk=hg.getAttribute('data-botmk-go');
  var ha=t.closest('[data-acct]');if(ha){LAB.acct=ha.getAttribute('data-acct');LAB.asub=ha.getAttribute('data-asub')||'overview'}
  var hs2=t.closest('[data-bsub-go]');if(hs2)LAB.bsub=hs2.getAttribute('data-bsub-go');
  var hb=t.closest('[data-bot]');if(hb){LAB.bot=hb.getAttribute('data-bot');try{localStorage.setItem('paperbot4:labbot',LAB.bot)}catch(e){}}
  var bm=t.closest('[data-botmk]');if(bm){LAB.mk=bm.getAttribute('data-botmk');botsPaint(true);return}
},true);

/* ---------- shared helpers ---------- */
function plPct(x){return x==null?'–':(x>0?'▲ +':x<0?'▼ −':'')+Math.abs(x*100).toFixed(2)+'%'}
function plCls(x){return x>0?'pos2':x<0?'neg2':''}
function money(cur,x){return x==null?'–':cur+num(x,x<100?2:0)}
function wpct(a){var n=0,d=0;a.forEach(function(x){if(x&&x.pct!=null&&x.start){n+=x.pct*x.start;d+=x.start}});return d?n/d:0}
function wlFetch(){if(LAB.pxBusy||Date.now()-(LAB.pxAt||0)<15000)return;LAB.pxBusy=true;jf('/api/lab/prices').then(function(j){LAB.px=j;overlayPx();LAB.pxAt=Date.now();LAB.pxBusy=false;if(ui.tab==='home')homePaint()}).catch(function(){LAB.pxBusy=false})}

document.addEventListener('click',function(e){var w=e.target.closest&&e.target.closest('[data-wl]');if(w){LAB.ch.sym=w.getAttribute('data-wl');LAB.ch.data=null;goTab('charts');try{chLoad(true)}catch(x){}}},true);

/* ---------- Bots screen ---------- */
var BOTROLE={A:'Rule bot · no LLM',B:'LLM trader · decides entries & exits',C:'Rule + LLM approval · with lessons',C0:'Rule + LLM approval · no memory',Q:'Rule + written checklist · no LLM'};
function botCard(b,mk){
  var m=b.byBook[mk]||{},bk=b.books[mk],c=nseClock(),live=mk==='CRYPTO'||c.open,col=BOTCOL[b.id]||'#555',trading=b.open>0;
  var status=trading?'<span class="pill2"><span class="dot on"></span>In trade</span>':live?'<span class="pill2"><span class="dot on"></span>Watching</span>':'<span class="pill2"><span class="dot warn"></span>Market closed</span>';
  return '<button class="bcard" data-tab="bot" data-bot="'+esc(b.id)+'" data-botmk-go="'+mk+'"><div class="top"><span class="av" style="background:'+col+'">'+esc(b.id)+'</span><span class="nmx"><b>'+esc(b.name)+'</b><small>'+esc(BOTROLE[b.id]||b.desc||'')+'</small></span>'+status+'</div>'+
    '<div class="mid"><span class="eq">'+money(bk.cur,bk.equity)+'</span><span class="pl '+plCls(bk.pnlPct)+'">'+plPct(bk.pnlPct)+'</span></div>'+
    '<div class="hint" style="margin-top:2px">own '+(mk==='CRYPTO'?'crypto':'India')+' account · started with '+money(bk.cur,bk.start)+'</div>'+
    '<div class="bst"><span>'+(m.trades||0)+' trades</span><span>hit '+(m.hit==null?'–':Math.round(m.hit*100)+'%')+'</span><span>exp '+(m.expR==null?'–':rfmt(m.expR))+'</span><span>'+b.open+' open</span>'+(b.stats&&b.stats.vetoed?'<span>'+b.stats.vetoed+' vetoed</span>':'')+'</span></div></button>';
}
var MKOPT=[['ALL','All markets'],['IN','India'],['CRYPTO','Crypto'],['GLOBAL','Global & commodities']];
var SLOTMK={nse:'IN',india:'IN',fno:'IN',instocks:'IN',crypto:'CRYPTO',gstocks:'GLOBAL',macro:'GLOBAL'};
var LABSLOT={nse:'IN',crypto:'CRYPTO'};
function slotShort(l){return String(l||'').split(' · ')[0].replace(/ \(live\)$/,'')}
/* every open position: AI Lab bots + every paper-book slot, tagged by market */
function allPos(){
  var out=[],L=LAB.d;
  if(L)(L.positions||[]).forEach(function(p){out.push({src:'AI Lab · bot '+p.bot,col:BOTCOL[p.bot]||'#555',mk:p.cur==='₹'?'IN':'CRYPTO',name:p.name||p.sym,side:p.side,cur:p.cur,entry:p.entry,price:p.last,stop:p.stop,pnl:p.pnl,r:p.r,pct:null})});
  (PRO.pos||[]).forEach(function(s){(s.positions||[]).forEach(function(p){out.push({src:'Paper book · '+slotShort(s.label),col:'#8a8a84',mk:SLOTMK[s.slot]||'OTHER',slot:s.slot,name:p.name||p.symbol,side:p.side,cur:s.currency,entry:p.entry,price:p.price,stop:p.stop,pnl:p.pnl,r:null,pct:p.pnlPct})})});
  return out;
}
function posRow(p){
  var n=function(x){return x==null?'–':p.cur+num(x,Math.abs(x)<100?2:0)},c=p.pnl==null?'':p.pnl>0?'pos2':p.pnl<0?'neg2':'';
  return '<div class="prow"><span class="pdot" style="background:'+p.col+'"></span><div class="pm"><b>'+esc(p.side||'')+' '+esc(p.name)+'</b><small>'+esc(p.src)+' · in '+n(p.entry)+' · now '+n(p.price)+(p.stop!=null?' · stop '+n(p.stop):'')+'</small></div><div class="pv"><b class="'+c+'">'+(p.pnl==null?'–':(p.pnl>0?'+':p.pnl<0?'−':'')+p.cur+num(Math.abs(p.pnl),Math.abs(p.pnl)<100?2:0))+'</b><small class="'+c+'">'+(p.r!=null?rfmt(p.r):p.pct!=null?(p.pct>0?'+':p.pct<0?'−':'')+Math.abs(p.pct*100).toFixed(2)+'%':'')+'</small></div></div>';
}
function posFetch(){if(liveFresh()&&PRO.pos)return;if(PRO.posBusy||Date.now()-(PRO.posAt||0)<8000)return;PRO.posBusy=true;jf('/api/positions').then(function(j){PRO.pos=j;PRO.posAt=Date.now();PRO.posBusy=false;if(ui.tab==='bots')botsPaint()}).catch(function(){PRO.posBusy=false})}
function mkSelect(id,val,counts){return '<select id="'+id+'" aria-label="Market">'+MKOPT.map(function(o){return '<option value="'+o[0]+'"'+(val===o[0]?' selected':'')+'>'+o[1]+(counts&&counts[o[0]]!=null?' ('+counts[o[0]]+')':'')+'</option>'}).join('')+'</select>'}
function scrolling(){return Date.now()-SCROLLAT<700}
var DIRTY={};
/* ---------- Accounts: every account (AI Lab bots + paper books) in one list, grouped by market so currencies never mix ---------- */
(function(){var st=document.createElement('style');st.textContent='.acfil{display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}.acfil::-webkit-scrollbar{display:none}.acfil button{flex:0 0 auto;padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:600}.acfil button.on{background:var(--ink);color:var(--card);border-color:var(--ink)}.actot{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:4px 0 12px}.actot .x{border:1px solid var(--line);border-radius:16px;background:var(--card);padding:12px 14px}.actot .k{font-size:12px;color:var(--ink2);font-weight:600}.actot .v{font-size:22px;font-weight:750;font-variant-numeric:tabular-nums;margin-top:2px;letter-spacing:-.3px}.actot .p{font-size:12.5px;font-weight:650;margin-top:2px}.acsec{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:14px 2px 6px}.acsec h3{margin:0;font-size:13px;letter-spacing:.3px}.acsec span{font-size:12px;color:var(--ink2);font-variant-numeric:tabular-nums}.aclist{border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden}.acr{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px 14px;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:inherit}.acr:first-child{border-top:0}.acr:active{background:var(--chip)}.acr .av{flex:0 0 auto;width:36px;height:36px;border-radius:11px;display:grid;place-items:center;color:#fff;font-weight:750;font-size:13px}.acr .av.pb{background:var(--chip);color:var(--ink);border:1px solid var(--line)}.acr .m{flex:1;min-width:0}.acr .m b{display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.acr .m small{display:block;color:var(--ink2);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.acr .r{text-align:right;flex:0 0 auto}.acr .r b{display:block;font-size:15px;font-variant-numeric:tabular-nums}.acr .r small{font-size:12px;font-weight:650}.acr .chev{color:var(--ink2);font-size:18px;margin-left:-4px}';document.head.appendChild(st)})();
var ACMK=[['ALL','All'],['IN','India ₹'],['USD','All $'],['CRYPTO','Crypto $'],['GLOBAL','Global $']],ACTY=[['ALL','All types'],['LAB','AI Lab bots'],['BOOK','Paper books'],['MINE','My trades']];
try{APP.acmk=localStorage.getItem('paperbot4:acmk')||'ALL';APP.acty=localStorage.getItem('paperbot4:acty')||'ALL'}catch(e){APP.acmk='ALL';APP.acty='ALL'}
var PBABBR={manual:'ME',nse:'NI',india:'ET',fno:'FO',instocks:'IS',gstocks:'US',macro:'GL',crypto:'CR'};
function accounts(){
  var out=[],L=LAB.d,F=PRO.funds,FS={};(PRO.feeds&&PRO.feeds.slots||[]).forEach(function(s){FS[s.slot]=s});
  if(L)L.bots.forEach(function(b){['IN','CRYPTO'].forEach(function(k){var bk=b.books&&b.books[k];if(!bk)return;var m=b.byBook&&b.byBook[k]||{};
    var stx=(m.open||0)>0?'● in trade':(k==='CRYPTO'||nseClock().open)?'watching':'market closed';out.push({kind:'LAB',mk:k,id:b.id,name:b.name,sub:stx+' · '+(BOTROLE[b.id]||b.desc||''),cur:bk.cur,eq:bk.equity,start:bk.start,pct:bk.pnlPct,open:m.open||0,trades:m.trades||0,col:BOTCOL[b.id]||'#555',attr:'data-tab="bot" data-bot="'+esc(b.id)+'" data-botmk-go="'+k+'"'})})});
  if(F&&F.books)F.books.forEach(function(x){if(x.practice)return;var mk=SLOTMK[x.slot]||'IN',fs=FS[x.slot]||{},live=fs.feed==='live';
    out.push({kind:x.slot==='manual'?'MINE':'BOOK',mk:mk,id:x.slot,name:slotShort(x.label),sub:(x.slot==='manual'?'Orders you place · ':'Paper book · ')+(!x.ready?'not running yet':live?'live':(fs.feed||'idle'))+(x.strategies?' · '+x.strategies.join(', '):''),cur:x.currency||(mk==='IN'?'₹':'$'),eq:x.ready?x.equity:null,start:x.start,pct:x.ready?x.pnlPct:null,open:x.open||0,trades:x.trades||0,ready:x.ready,attr:'data-tab="acct" data-acct="'+esc(x.slot)+'"'})});
  return out;
}
function acRow(a){
  var av=a.kind==='LAB'?'<span class="av" style="background:'+a.col+'">'+esc(a.id)+'</span>':'<span class="av pb">'+esc(PBABBR[a.id]||a.id.slice(0,2).toUpperCase())+'</span>';
  return '<button class="acr" '+a.attr+'>'+av+'<span class="m"><b>'+esc(a.name)+'</b><small>'+esc(a.sub)+(a.open?' · '+a.open+' open':'')+'</small></span><span class="r"><b>'+(a.eq==null?'–':money(a.cur,a.eq))+'</b><small class="'+plCls(a.pct)+'">'+(a.pct==null?'&nbsp;':plPct(a.pct))+'</small></span><span class="chev">›</span></button>';
}
function botsPaint(force){
  var el=$('#botsroot');if(!el)return;
  if(!force){if(scrolling()){DIRTY.bots=1;return}}
  DIRTY.bots=0;
  var all=accounts(),mk=APP.acmk,ty=APP.acty,h='';
  var shown=all.filter(function(a){return (mk==='ALL'||a.mk===mk||(mk==='USD'&&a.cur==='$'))&&(ty==='ALL'||a.kind===ty)});
  /* totals per currency for what is shown (rupees and dollars are never added together). Paper books only: AI Lab bots test copies of the same signals */
  var T={};shown.forEach(function(a){if(a.eq==null||a.kind==='LAB'||(a.kind==='MINE'&&ty!=='MINE'))return;var t=T[a.cur]||(T[a.cur]={e:0,s:0,n:0,a:[]});t.e+=a.eq;t.s+=a.start;t.n++;t.a.push(a)});
  h+='<div class="actot">'+(Object.keys(T).length?Object.keys(T).map(function(c){var t=T[c],pl=t.e-t.s;return '<div class="x"><div class="k">'+(ty==='MINE'?'Your trades in ':'Paper books in ')+(c==='₹'?'rupees':'dollars')+' · '+t.n+' accounts</div><div class="v">'+money(c,t.e)+'</div><div class="p '+plCls(pl)+'">'+(pl>=0?'+':'−')+c+num(Math.abs(pl),Math.abs(pl)<100?2:0)+' · return '+plPct(wpct(t.a))+'</div></div>'}).join(''):shown.length&&shown.every(function(a){return a.kind!=='BOOK'})?'<div class="x"><div class="k">AI Lab</div><div class="p" style="color:var(--ink2);font-weight:500">Each bot is a separate test of the same signals, so they are not added up.</div></div>':'<div class="skel" style="height:84px"></div><div class="skel" style="height:84px"></div>')+'</div>';
  h+='<div class="acfil">'+ACMK.map(function(o){return '<button data-acmk="'+o[0]+'" class="'+(mk===o[0]?'on':'')+'">'+o[1]+'</button>'}).join('')+'</div>';
  h+='<div class="acfil">'+ACTY.map(function(o){return '<button data-acty="'+o[0]+'" class="'+(ty===o[0]?'on':'')+'">'+o[1]+'</button>'}).join('')+'</div>';
  [['IN','India · rupees'],['CRYPTO','Crypto · dollars'],['GLOBAL','Global stocks & commodities · dollars']].forEach(function(sec){
    var A=shown.filter(function(a){return a.mk===sec[0]});if(!A.length)return;
    var B=A.filter(function(a){return a.kind==='BOOK'}),e=0,c=A[0].cur;B.forEach(function(a){if(a.eq!=null)e+=a.eq});var w=wpct(B);
    h+='<div class="acsec"><h3>'+sec[1]+'</h3>'+(B.length?'<span>paper books '+money(c,e)+' · <b class="'+plCls(w)+'">'+plPct(w)+'</b></span>':'')+'</div><div class="aclist">'+A.map(acRow).join('')+'</div>';
  });
  if(!all.length)h+='<div class="aclist"><div class="skel" style="height:62px"></div><div class="skel" style="height:62px;margin-top:2px"></div></div>';
  else if(!shown.length)h+='<div class="card sub" style="margin-top:10px">No accounts match these filters.</div>';
  var npos=allPos().length;h+='<button class="fundlink" data-tab="activity" style="margin-top:14px">'+npos+' open position'+(npos===1?'':'s')+' and recent trades · Activity <span>→</span></button>';
  h+='<div class="hint" style="margin:12px 2px">AI Lab bots and paper books are separate pots of paper money. AI Lab bots are not in the totals: C, C0 and Q only take bot A\'s signals (after their own checks), so adding them would count the same trades more than once. Tap any account to see its page and change its amounts in Settings. <a href="#funds" data-tab="funds">Funds</a> has the full money breakdown.</div>';
  if(el.__h===h&&el.firstElementChild)return;
  el.__h=h;setHTML(el,h);
}
document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;var x;
  if((x=t.closest('[data-acmk]'))){APP.acmk=x.getAttribute('data-acmk');try{localStorage.setItem('paperbot4:acmk',APP.acmk)}catch(er){}botsPaint(true);return}
  if((x=t.closest('[data-acty]'))){APP.acty=x.getAttribute('data-acty');try{localStorage.setItem('paperbot4:acty',APP.acty)}catch(er){}botsPaint(true);return}
});
function botsTab(){
  if(!$('#botsroot')){$('#view').innerHTML='<div id="botsroot"></div>';botsPaint()}
  if(Date.now()-LAB.at>8000)labFetch();posFetch();
  if(!PRO.fundsBusy&&!(liveFresh()&&PRO.funds)&&Date.now()-(PRO.fundsAt||0)>8000){PRO.fundsBusy=true;jf('/api/funds').then(function(j){PRO.funds=j;PRO.fundsAt=Date.now();PRO.fundsBusy=false;if(ui.tab==='bots')botsPaint()}).catch(function(){PRO.fundsBusy=false})}
  if(!PRO.feedsBusy&&Date.now()-PRO.feedsAt>10000){PRO.feedsBusy=true;jf('/api/feeds').then(function(j){PRO.feeds=j;PRO.feedsAt=Date.now();PRO.feedsBusy=false;if(ui.tab==='bots')botsPaint()}).catch(function(){PRO.feedsBusy=false})}
  if(PRO.botsSeen!==LAB.at){PRO.botsSeen=LAB.at;botsPaint()}
}
/* keep Bots fresh when lab data arrives */
var _labFetch=labFetch;labFetch=function(){_labFetch.apply(this,arguments);};
setInterval(function(){if(ui.tab==='bots'||ui.tab==='home')render()},6000);
setTimeout(function(){window.scrollTo(0,0)},60);


/* ---------- slot cards: show open counts (paper book + AI Lab) ---------- */
var _slotCard=slotCard;
slotCard=function(s){
  var h=_slotCard(s),n=s.open||0;   /* this account only: AI Lab positions belong to the AI Lab bots, not to a paper book */
  var x='<div class="slotx"><span class="pill2">'+n+' open</span></div>';
  return h.replace(/<\/button>$/,x+'</button>');
};
/* ---------- market dropdown instead of a row of 8 buttons ---------- */
var SLOTNAME={manual:'Your trades',nse:'India live',fno:'F&O',instocks:'India stocks',gstocks:'Global stocks',macro:'Commodities & FX',india:'India ETFs',crypto:'Crypto',practice:'Practice'};
var _renderCtrl=renderCtrl;
renderCtrl=function(){
  _renderCtrl();
  var r1=document.querySelector('#ctrl .r1');if(!r1||!snap||!snap.server||!snap.server.slots)return;
  r1.innerHTML='<label class="msel"><span>Segment</span><select id="slotsel" aria-label="Market">'+snap.server.slots.filter(function(x){return x.slot!=='manual'}).map(function(x){return '<option value="'+x.slot+'"'+(ui.slot===x.slot?' selected':'')+'>'+(SLOTNAME[x.slot]||x.slot)+'</option>'}).join('')+'</select></label>';
};
function postView(v){
  if(ui.tab==='market')return v+fnoCard();
  if(ui.tab==='system')return v+coverageCard();
  return v;   /* a paper book's page shows only that book (AI Lab positions used to be inserted here) */
}
/* ---------- Markets / Charts: market + symbol dropdowns ---------- */
function qMk(q){return q.cur==='₹'?'IN':/-USD$/.test(q.sym)?'CRYPTO':'GLOBAL'}
function chStrip(partial){
  var el=$('#chstrip');if(!el||!LAB.px)return;
  var ae=document.activeElement;if(!partial&&ae&&ae.tagName==='SELECT'&&el.contains(ae))return;
  var px=LAB.px,cur=px.filter(function(q){return q.sym===LAB.ch.sym})[0],cd=LAB.ch.data;
  if(!cur&&cd&&cd.sym===LAB.ch.sym&&cd.candles&&cd.candles.length)cur={sym:cd.sym,name:cd.name,cur:cd.cur||'',price:cd.candles[cd.candles.length-1].c,chg:null,open:cd.open,live:false};
  if(cur&&APP.chmk!=='ALL'&&qMk(cur)!==APP.chmk)APP.chmk=qMk(cur);
  var list=px.filter(function(q){return APP.chmk==='ALL'||qMk(q)===APP.chmk}),cnt={ALL:px.length,IN:0,CRYPTO:0,GLOBAL:0};px.forEach(function(q){cnt[qMk(q)]++});
  var fmt=function(q){return q.cur+(+q.price).toLocaleString('en-IN',{maximumFractionDigits:q.price<10?4:2})};
  var chg=function(q){var c=q.chg==null?null:q.chg*100;return c==null?'':'<span class="'+cls2(c)+'">'+lsgn(c)+'%</span>'};
  var qh=cur&&cur.price!=null?'<div class="chq"><b>'+esc(cur.name||cur.sym)+'</b><span class="num">'+fmt(cur)+'</span>'+chg(cur)+'<span class="sub">'+(cur.live?'live':cur.open?'market open':'market closed')+'</span></div>':'';
  var ch='<div class="chchips">'+list.map(function(q){return '<button class="chip'+(q.sym===LAB.ch.sym?' on':'')+'" data-chsym="'+esc(q.sym)+'">'+esc(q.name||q.sym)+(q.price!=null?' '+chg(q):'')+'</button>'}).join('')+'</div>';
  if(partial&&el.querySelector('.chsel')){
    var oq=el.querySelector('.chq');if(oq&&qh){if(oq.outerHTML!==qh)oq.outerHTML=qh}else if(!oq&&qh)el.querySelector('.chsel').insertAdjacentHTML('afterend',qh);
    var oc=el.querySelector('.chchips');if(oc){var sl=oc.scrollLeft;oc.outerHTML=ch;var nc=el.querySelector('.chchips');if(nc)nc.scrollLeft=sl}
    return;
  }
  el.style.display='block';el.style.overflow='visible';
  el.innerHTML='<div class="chsel"><select id="chmkt" aria-label="Market">'+MKOPT.map(function(o){return '<option value="'+o[0]+'"'+(APP.chmk===o[0]?' selected':'')+'>'+o[1]+' ('+cnt[o[0]]+')</option>'}).join('')+'</select><select id="chsymsel" aria-label="Symbol">'+list.map(function(q){return '<option value="'+esc(q.sym)+'"'+(q.sym===LAB.ch.sym?' selected':'')+'>'+esc(q.name||q.sym)+(q.price!=null?' · '+fmt(q):' · n/a')+'</option>'}).join('')+'</select></div>'+qh+ch;
}
document.addEventListener('change',function(e){
  var id=e.target&&e.target.id,v=e.target&&e.target.value;
  if(e.target&&e.target.tagName==='SELECT'){try{e.target.blur()}catch(x){}}
  if(id==='chmkt'){APP.chmk=v;var f=(LAB.px||[]).filter(function(q){return v==='ALL'||qMk(q)===v})[0];if(f){LAB.ch.sym=f.sym;LAB.ch.data=null;chStrip();chPaint(true);chLoad(true)}else chStrip()}
  else if(id==='chsymsel'){LAB.ch.sym=v;LAB.ch.data=null;chStrip();chPaint(true);chLoad(true)}
  else if(id==='slotsel'){if(v!==ui.slot)switchSlot(v)}
  else if(id==='posmk'){APP.mk=v;botsPaint(true)}
  else if(id==='botmk'){LAB.mk=v;botsPaint(true)}
  else if(id==='fundmk'){APP.fmk=v;fundsPaint(true)}
},true);

/* ---------- Funds: every account, what it holds, who trades it ---------- */
(function(){var st=document.createElement('style');st.textContent='.fa{border:1px solid var(--line);border-radius:16px;background:var(--card);padding:12px 13px;min-width:0}.fa .h{display:flex;align-items:center;gap:10px}.fa .h .t{min-width:0;flex:1}.fa .h .t b{display:block;font-size:14px}.fa .h .t small{color:var(--ink2);font-size:12px}.fa .h .e{text-align:right}.fa .h .e b{display:block;font-size:18px;font-variant-numeric:tabular-nums}.fa .h .e small{font-size:12px;font-weight:650}.frow{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line);font-size:13px}.frow span{color:var(--ink2)}.frow b{font-weight:600;font-variant-numeric:tabular-nums;text-align:right}.fgauge{height:6px;border-radius:4px;background:var(--chip);overflow:hidden;margin:10px 0 6px}.fgauge i{display:block;height:100%;background:var(--ink2);border-radius:4px}.fgauge.over i{background:#e8590c}.ftag{display:inline-block;font-size:11px;border:1px solid var(--line);border-radius:999px;padding:1px 8px;color:var(--ink2);margin:6px 6px 0 0}.ftag.w{border-color:#e8590c;color:#e8590c}.fgrid{display:grid;gap:8px}.fundlink{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:10px 13px;margin:2px 0 10px;font-size:13px;min-height:0}.fnote{font-size:12px;color:var(--ink2);line-height:1.5;margin:4px 2px}';document.head.appendChild(st)})();
function sgn(c,x){return x==null?'–':(x>0?'+':x<0?'−':'')+c+num(Math.abs(x),Math.abs(x)<100?2:0)}
function frow(k,v,cls){return '<div class="frow"><span>'+k+'</span><b class="'+(cls||'')+'">'+v+'</b></div>'}
function fgauge(p){var w=Math.max(0,Math.min(100,p*100));return '<div class="fgauge'+(p>1?' over':'')+'"><i style="width:'+w.toFixed(1)+'%"></i></div>'}
/* ---------- editable amounts (admin token). Defaults are the original values; "Reset" restores them. ---------- */
(function(){var st=document.createElement('style');st.textContent='.fedit{border:1px dashed var(--line);border-radius:12px;padding:10px;margin-top:10px;display:grid;gap:8px}.ffld{display:grid;gap:3px;font-size:12.5px}.ffld span{color:var(--ink2);font-weight:600}.ffld input{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:15px}.ffld small{color:var(--ink2);font-size:11.5px}.fbtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:2px}.fbtns button,.fbtn{padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--chip);color:var(--ink);font:inherit;font-size:13px;font-weight:650}.fbtns button.pri{background:var(--ink);color:var(--card);border-color:var(--ink)}.fbtn{margin-top:8px}.fnote2{font-size:12px;color:var(--ink2);line-height:1.4}';document.head.appendChild(st)})();
function ffield(id,label,val,def,min,max,step,unit){return '<label class="ffld"><span>'+label+'</span><input data-ff="'+id+'" type="number" inputmode="decimal" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"><small>default '+def+(unit||'')+(String(val)!==String(def)?' · changed':'')+'</small></label>'}
function fform(key,fields,note,inline){return '<div class="fedit" data-fform="'+key+'">'+fields+'<div class="fnote2">'+note+'</div><div class="fbtns"><button class="pri" data-fsave="'+key+'">Save</button><button data-freset="'+key+'">Reset to defaults</button>'+(inline?'':'<button data-fcancel="1">Cancel</button>')+'</div></div>'}
function fLabEdit(F,inline){var e=F&&F.labCfg&&F.labCfg.edit;if(!e)return '';
  var h='<div class="sect"><h3>AI Lab amounts</h3></div><div class="fa"><div class="h"><div class="t"><b>Start amount, risk and size</b><small>shared by all lab bots · '+(e.overridden.length?e.overridden.length+' changed from default':'all at default')+'</small></div></div>';
  if(!inline&&APP.fedit!=='lab')return h+'<button class="fbtn" data-fedit="lab">Edit amounts</button></div>';
  var v=e.values,d=e.defaults,L=e.limits;
  return h+fform('lab',ffield('startIN','India start amount (₹)',v.startIN,d.startIN,L.startIN[0],L.startIN[1],'any')+ffield('startCRYPTO','Crypto start amount ($)',v.startCRYPTO,d.startCRYPTO,L.startCRYPTO[0],L.startCRYPTO[1],'any')+ffield('riskPct','Risk per trade (% of equity at the stop)',v.riskPct,d.riskPct,L.riskPct[0],L.riskPct[1],'any','%')+ffield('maxNotional','Max size of one trade (× equity)',v.maxNotional,d.maxNotional,L.maxNotional[0],L.maxNotional[1],'any','×')+ffield('maxPos','Max open trades per market',v.maxPos,d.maxPos,L.maxPos[0],L.maxPos[1],'1'),
    'Risk % and max size cap how big each new trade is, so lowering them is the safest way to cut exposure. A new start amount works like a deposit or withdrawal: profit and loss stay as they are. Open trades keep their size; changes apply to the next entry.',inline)+'</div>'}
function fBookEdit(b,inline){var e=b.edit;if(!e||!e.editable)return '';
  if(!inline&&APP.fedit!==b.slot)return '<button class="fbtn" data-fedit="'+b.slot+'">Edit amounts'+(e.edited?' · changed':'')+'</button>';
  var v=e.values,d=e.defaults,L=e.limits,f=ffield('startBalance','Start amount ('+b.currency+')',v.startBalance,d.startBalance,L.startBalance[0],L.startBalance[1],'any');
  if(v.maxPositions!=null)f+=ffield('maxPositions','Max open positions',v.maxPositions,d.maxPositions,L.maxPositions[0],L.maxPositions[1],'1');
  if(v.sizePct!=null)f+=ffield('sizePct','Size of each trade (% of equity)',v.sizePct,d.sizePct,L.sizePct[0],Math.min(L.sizePct[1],e.capPct||L.sizePct[1]),'any','%');
  if(v.maxInvestedPct!=null)f+=ffield('maxInvestedPct','Max share of equity held in open positions (100 = no cap)',v.maxInvestedPct,d.maxInvestedPct,L.maxInvestedPct[0],L.maxInvestedPct[1],'any','%');
  return fform(b.slot,f,'A new start amount works like a deposit or withdrawal: profit and loss stay as they are. You can only withdraw cash that is not in open positions. Open positions keep their size; changes apply to the next entry.',inline)}
function fSave(key,reset){
  var tk=labToken();if(!tk)return;var box=document.querySelector('.fedit[data-fform="'+key+'"]'),patch={};
  if(reset)patch.reset=true;else if(box)Array.prototype.forEach.call(box.querySelectorAll('input[data-ff]'),function(i){patch[i.getAttribute('data-ff')]=i.value});
  var url='/api/lab/cfg';if(key!=='lab'){url='/api/funds/set';patch.slot=key}
  fetch(url,{method:'POST',headers:{'x-admin-token':tk,'Content-Type':'application/json'},body:JSON.stringify(patch)}).then(function(r){if(r.status===401){try{sessionStorage.removeItem('pbtoken')}catch(e){}say('Wrong or missing admin token (ADMIN_TOKEN on Render).');return null}return r.json().then(function(j){return {ok:r.ok,j:j}})}).then(function(x){
    if(!x)return;if(!x.ok){say(x.j&&x.j.error||'Not saved');return}
    say(x.j.changed&&x.j.changed.length?'Saved · '+x.j.changed.join(' · '):'Nothing changed');APP.fedit=null;
    var rp=function(){if(ui.tab==='funds')fundsPaint(true);else if(ui.tab==='acct')acctLoad(LAB.acct,true);else if(ui.tab==='bot'){labFetch();botPgPaint(true)}};jf('/api/funds').then(function(j){PRO.funds=j;PRO.fundsAt=Date.now();rp()}).catch(rp)}).catch(function(){say('Could not reach the server')})}
document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;
  var a=t.closest('[data-fedit]');if(a){var k=a.getAttribute('data-fedit');APP.fedit=APP.fedit===k?null:k;fundsPaint(true);return}
  if(t.closest('[data-fcancel]')){APP.fedit=null;fundsPaint(true);return}
  var s=t.closest('[data-fsave]');if(s){fSave(s.getAttribute('data-fsave'),false);return}
  var r=t.closest('[data-freset]');if(r){fSave(r.getAttribute('data-freset'),true);return}});
function fundsPaint(force){
  var el=$('#fundsroot');if(!el)return;
  if(!force){if(APP.fedit){DIRTY.funds=1;return}if(scrolling()){DIRTY.funds=1;return}var ae=document.activeElement;if(ae&&ae.tagName==='SELECT'&&el.contains(ae))return}
  DIRTY.funds=0;
  var F=PRO.funds,mk=APP.fmk||'ALL',h='';
  h+='<div class="sect"><h3>Funds <span class="hint" style="text-transform:none;letter-spacing:0;font-weight:500">'+(F&&liveFresh()?'● live ':'')+(F?new Date(F.ts).toLocaleTimeString('en-IN',{hour12:false}):'')+'</span></h3>'+mkSelect('fundmk',mk,null)+'</div>';
  if(!F){el.innerHTML=h+'<div class="skel" style="height:120px"></div><div class="skel" style="height:160px;margin-top:8px"></div>';return}
  var lab=F.lab.filter(function(a){return mk==='ALL'||a.book===mk}),bk=F.books.filter(function(b){return mk==='ALL'||(SLOTMK[b.slot]||'IN')===mk});
  h+='<div class="hint" style="margin:0 2px 8px">The detailed money breakdown of every account. Totals are on <a href="#bots" data-tab="bots">Accounts</a>; start amounts and sizing are changed in each account\'s Settings.</div>';
  /* AI Lab */
  ['CRYPTO','IN'].forEach(function(k){
    var L=lab.filter(function(a){return a.book===k});if(!L.length)return;var c=L[0].currency;
    h+='<div class="sect"><h3>AI Lab · '+(k==='CRYPTO'?'Crypto':'India')+' accounts</h3><span class="hint">'+money(c,L[0].start)+' each</span></div><div class="fgrid">';
    L.forEach(function(a){var pl=a.equity-a.start,over=a.exposure>1;
      h+='<div class="fa"><div class="h"><span class="av" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#fff;font-weight:700;background:'+(BOTCOL[a.bot]||'#555')+'">'+esc(a.bot)+'</span><div class="t"><b>'+esc(a.name)+'</b><small>its own money</small></div><div class="e"><b>'+money(c,a.equity)+'</b><small class="'+plCls(a.pnlPct!=null?a.pnlPct:pl)+'">'+plPct(a.pnlPct!=null?a.pnlPct:(a.start?pl/a.start:0))+'</small></div></div>'+
        fgauge(a.exposure)+'<div class="hint" style="margin-bottom:4px">'+(a.open?money(c,a.notional)+' in '+a.open+' open trade'+(a.open>1?'s':'')+' · '+a.exposure.toFixed(2)+'× equity':'nothing in use')+'</div>'+
        frow('Start'+(((F.labCfg.edit||{}).overridden||[]).indexOf(k==='IN'?'startIN':'startCRYPTO')>=0?' (edited)':' (set by '+a.env+')'),money(c,a.start))+frow('Closed-trade P&amp;L, after fees',sgn(c,a.realized),plCls(a.realized))+frow('Open-trade P&amp;L',sgn(c,a.unrealized),plCls(a.unrealized))+frow('Fees paid',money(c,a.fees))+
        frow('Max loss if every open stop hits',money(c,a.riskAtStop)+(a.equity>0?' ('+(a.riskAtStop/a.equity*100).toFixed(1)+'%)':''))+frow('Open slots',a.open+' / '+a.maxPos)+frow('Closed trades',String(a.trades))+
        (over?'<span class="ftag w">exposure above 1× equity — the lab has no margin check</span>':'')+'<button class="fbtn" data-tab="bot" data-bot="'+esc(a.bot)+'" data-botmk-go="'+k+'">Open bot page →</button> <button class="fbtn" data-tab="bot" data-bot="'+esc(a.bot)+'" data-botmk-go="'+k+'" data-bsub-go="settings">Change amounts →</button></div>'});
    h+='</div>'});
  /* paper books */
  if(bk.length){h+='<div class="sect"><h3>Paper books · own engine, own cash</h3></div><div class="fgrid">';
    bk.forEach(function(b){
      if(!b.ready){h+='<div class="fa"><div class="h"><div class="t"><b>'+esc(slotShort(b.label))+'</b><small>not running yet · no balance to show</small></div></div></div>';return}
      var c=b.currency,use=b.equity>0?b.inPositions/b.equity:0;
      h+='<div class="fa"><div class="h"><div class="t"><b>'+esc(slotShort(b.label))+'</b><small>'+(b.practice?'practice replay · not live money':'its own cash')+(b.strategies?' · '+esc(b.strategies.join(', ')):'')+'</small></div><div class="e"><b>'+money(c,b.equity)+'</b><small class="'+plCls(b.pnl)+'">'+plPct(b.pnlPct)+'</small></div></div>'+
        fgauge(use)+'<div class="hint" style="margin-bottom:4px">'+(b.open?money(c,b.inPositions)+' in '+b.open+' position'+(b.open>1?'s':'')+' · '+(use*100).toFixed(0)+'% of equity':'nothing in use')+'</div>'+
        frow('Start'+(b.edit&&b.edit.edited?' (edited)':b.env?' (set by '+b.env+')':' (fixed in code)'),money(c,b.start))+frow('Free cash',money(c,b.cash))+frow('In open positions',money(c,b.inPositions))+frow('Closed-trade P&amp;L',sgn(c,b.realized),plCls(b.realized))+frow('Open-trade P&amp;L',sgn(c,b.unrealized),plCls(b.unrealized))+
        (b.fees!=null?frow('Fees paid',money(c,b.fees)):'')+frow('Open positions',b.open+(b.maxPositions?' / '+b.maxPositions:''))+frow('Closed trades',String(b.trades))+
        '<span class="ftag'+(b.restored?'':' w')+'">'+(b.restored?'balance restored from '+esc(b.restored)+' at boot':'started fresh at boot — no saved state was found')+'</span>'+(b.halted?'<span class="ftag w">halted by drawdown limit</span>':'')+(b.edit&&b.edit.editable?'<button class="fbtn" data-tab="acct" data-acct="'+esc(b.slot)+'" data-asub="settings">Change amounts →</button>':'')+'</div>'});
    h+='</div>'}
  h+='<div class="sect"><h3>How to read this</h3></div><div class="fnote">Every account is virtual paper money and trades only its own balance. AI Lab accounts and paper books are separate: the same BTC or Nifty move can appear in both, so do not add them as one pool. AI Lab sizes each trade by risk ('+(F.labCfg.riskPct!=null?(F.labCfg.riskPct*100).toFixed(1):'?')+'% of equity at the stop, up to '+(F.labCfg.maxNotional!=null?F.labCfg.maxNotional+'× equity':'?')+' per trade, '+(F.labCfg.maxPos||'?')+' slots) and does not deduct cash when a trade opens, so "in use" there is exposure, not spent money. Paper books do track cash. Use Change amounts to edit an account\'s start amount, trade size and slots (admin token needed). The original values are kept as defaults, so Reset puts them back. Changing a start amount acts like a deposit or withdrawal: profit and loss stay as they are.</div>';
  if(el.__h===h&&el.firstElementChild)return;el.__h=h;setHTML(el,h);
}
function fundsTab(){
  if(!$('#fundsroot')){$('#view').innerHTML='<div id="fundsroot"></div>';fundsPaint(true)}
  if(!PRO.fundsBusy&&!(liveFresh()&&PRO.funds)&&Date.now()-(PRO.fundsAt||0)>6000){PRO.fundsBusy=true;jf('/api/funds').then(function(j){PRO.funds=j;PRO.fundsAt=Date.now();PRO.fundsBusy=false;if(ui.tab==='funds')fundsPaint()}).catch(function(){PRO.fundsBusy=false})}
}

/* ---------- Live stream: money, positions and prices pushed from the server the moment they change ---------- */
var LIVE={es:null,at:0,ok:false,ver:null,homeAt:0,labAt:0,hideT:0};
function liveFresh(){return LIVE.ok&&Date.now()-LIVE.at<15000}
function overlayPx(){var lv=LAB.live;if(!lv||!LAB.px)return;LAB.px.forEach(function(q){var l=lv[q.sym];if(l&&!q.err){q.price=l.p;if(q.prev)q.chg=l.p/q.prev-1;q.live=true}})}
/* move the forming candle with the live price so the chart ticks between server refreshes.
 * Bars are counted from the last real one: NSE hours start at 09:15 and Indian days at midnight IST, not on UTC boundaries. */
/*LIVEBAR-START*/
function chApplyLive(){
  var C=LAB.ch,lv=LAB.live&&LAB.live[C.sym];if(!lv||!liveFresh()||!C.data||!C.data.candles||!C.data.candles.length||(C.data.tf&&C.data.tf!==C.tf))return;
  var step={'1m':60,'5m':300,'15m':900,'1h':3600,'1d':86400}[C.tf];if(!step)return;
  var cs=C.data.candles,last=cs[cs.length-1],p=lv.p,k=Math.floor(((Date.now()+(C.skew||0))/1000-last.t)/step);
  if(k<=0){if(p===last.c)return;   /* nothing moved: do not redraw thousands of candles every second */
    last.c=p;if(p>last.h)last.h=p;if(p<last.l)last.l=p}
  else if(k<=3)cs.push({t:last.t+k*step,o:last.c,h:Math.max(last.c,p),l:Math.min(last.c,p),c:p,v:0});
  else{if(ui.tab==='charts'&&Date.now()-(C.staleAt||0)>15000){C.staleAt=Date.now();chLoad(false)}return}   /* the history is behind: fetch it again instead of leaving the chart frozen */
  if(ui.tab==='charts'&&chObj&&chObj.view===C.sym+'|'+C.tf){try{chDraw()}catch(e){}}
}
/*LIVEBAR-END*/
function livePaint(){
  var t=ui.tab,now=Date.now();
  if(t==='funds')fundsPaint();
  else if(t==='bots')botsPaint();
  else if(t==='home'){if(now-LIVE.homeAt>3000){LIVE.homeAt=now;homePaint()}}
  else if(t==='charts'){chStrip(true)}
  else if(t==='lab'){if(now-LIVE.labAt>4000){LIVE.labAt=now;labPaint()}}
  else if(t==='bot'){if(now-LIVE.labAt>4000){LIVE.labAt=now;botPgPaint()}}
  else if(t==='activity'){actPaint()}
  else if(t==='acct'){acctLoad(LAB.acct,false)}
  else if(t==='overview'){render()}
  if(SB.open)sbLive();
  abUpdate();
}
function liveApply(j){
  LIVE.at=Date.now();LIVE.ok=true;
  if(j.hb){if(SB.open)sbLive();return}
  if(j.funds)PRO.funds=j.funds;
  ledLive(j);tradeSheetPaint();
  if(j.pos){PRO.pos=j.pos;PRO.posAt=Date.now()}
  var Lt=j.lab;
  if(Lt){
    LAB.live=Lt.live||{};
    if(LAB.d){
      LAB.d.positions=Lt.positions;
      Lt.bots.forEach(function(b){var o=LAB.d.bots.filter(function(x){return x.id===b.id})[0];if(!o)return;o.books=b.books;o.open=b.open;['IN','CRYPTO'].forEach(function(k){var bb=o.byBook&&o.byBook[k],nb=b.books[k];if(bb&&nb){bb.equity=nb.equity;bb.pnlPct=nb.pnlPct}})});
    }
    if(LIVE.ver!==Lt.ver){var first=LIVE.ver==null;LIVE.ver=Lt.ver;if(!first||!LAB.d)labFetch()}
    overlayPx();chApplyLive();
  }
  livePaint();
}
function liveOpen(){
  if(!SERVER||LIVE.es||!window.EventSource)return;
  try{
    var es=new EventSource('/api/live');LIVE.es=es;
    es.onopen=function(){LIVE.ok=true;LIVE.at=Date.now()};
    es.onmessage=function(e){try{liveApply(JSON.parse(e.data))}catch(x){}};
    es.onerror=function(){LIVE.ok=false;if(es.readyState===2){LIVE.es=null;setTimeout(liveOpen,4000)}};
  }catch(x){LIVE.es=null}
}
function liveClose(){if(LIVE.es){try{LIVE.es.close()}catch(e){}LIVE.es=null;LIVE.ok=false}}
document.addEventListener('visibilitychange',function(){
  if(document.hidden){clearTimeout(LIVE.hideT);LIVE.hideT=setTimeout(liveClose,30000)}
  else{clearTimeout(LIVE.hideT);if(!LIVE.es||!liveFresh()){liveClose();liveOpen()}}
});
setInterval(function(){if(LIVE.es&&LIVE.at&&Date.now()-LIVE.at>20000){liveClose();liveOpen()}},5000);

/* ---------- Sidebar: opens from the profile icon, collapsed by default ---------- */
(function(){var st=document.createElement('style');st.textContent=
'#appbar button.l{background:none;border:0;padding:0;min-height:36px;text-align:left;color:inherit;font:inherit;cursor:pointer}'+
'#sbback{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:69;opacity:0;pointer-events:none;transition:opacity .2s}#sbback.on{opacity:1;pointer-events:auto}'+
'#sidebar{position:fixed;top:0;bottom:0;left:0;width:min(320px,86vw);background:var(--bg);color:var(--ink);z-index:70;transform:translateX(-103%);visibility:hidden;transition:transform .22s ease,visibility 0s linear .22s;display:flex;flex-direction:column;box-shadow:6px 0 30px rgba(0,0,0,.25);padding-top:env(safe-area-inset-top)}'+
'#sidebar.on{transform:none;visibility:visible;transition:transform .22s ease,visibility 0s}'+
'html.sbopen,html.sbopen body{overflow:hidden}'+
'.sbh{display:flex;align-items:center;gap:12px;padding:16px 14px 8px}.sbh .logo{flex:0 0 auto;width:44px;height:44px;border-radius:13px;background:var(--ink);color:var(--bg);display:grid;place-items:center;font-weight:800;font-size:20px}.sbh .who{flex:1;min-width:0}.sbh .who b{display:block;font-size:16px}.sbh .who small{display:block;font-size:12px;color:var(--ink2)}.sbh button{min-height:36px;min-width:36px;border-radius:10px;font-size:16px}'+
'#sbsum{margin:4px 14px 6px;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:10px 12px}#sbsum .row2{display:flex;justify-content:space-between;gap:8px;font-size:13px;padding:2px 0}#sbsum .row2 span{color:var(--ink2)}#sbsum .row2 b{font-variant-numeric:tabular-nums}#sbsum .st{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink2);margin-bottom:4px}'+
'.sbs{overflow-y:auto;flex:1;padding:0 8px 8px;overscroll-behavior:contain}.sbs h4{margin:14px 10px 2px;font-size:11px;letter-spacing:.6px;text-transform:uppercase;color:var(--ink2);font-weight:650}'+
'.sbi{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;background:none;padding:9px 10px;border-radius:12px;min-height:44px;font-size:15px;color:var(--ink)}.sbi:hover{background:var(--chip)}#sidebar .sbi.on{background:var(--chip);color:var(--ink);font-weight:650}#sidebar .sbi{color:var(--ink)}#sidebar .sbi.on svg{stroke:var(--ink)}.sbi .ic{flex:0 0 auto;width:22px;height:22px;display:grid;place-items:center}.sbi svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.sbi .t{flex:1;min-width:0}.sbi .bd{font-size:12px;color:var(--ink2);border:1px solid var(--line);border-radius:999px;padding:1px 8px;font-variant-numeric:tabular-nums}'+
'.sbf{border-top:1px solid var(--line);padding:10px 16px calc(10px + env(safe-area-inset-bottom));font-size:11.5px;color:var(--ink2);line-height:1.45}';
document.head.appendChild(st);
var sb=document.createElement('aside');sb.id='sidebar';sb.setAttribute('role','dialog');sb.setAttribute('aria-modal','true');sb.setAttribute('aria-label','Menu');
var bk=document.createElement('div');bk.id='sbback';document.body.appendChild(bk);document.body.appendChild(sb)})();
var SB={open:false};
function sbItem(id,label,ic,badge,extra){return '<button class="sbi'+(ui.tab===id&&!extra?' on':'')+'" data-tab="'+id+'"'+(extra||'')+'><span class="ic">'+ico(ic)+'</span><span class="t">'+label+'</span>'+(badge!=null?'<span class="bd"'+(extra?' id="sbnpos"':'')+'>'+badge+'</span>':'')+'</button>'}
function sbAct(act,label,ic){return '<button class="sbi" data-sb="'+act+'"><span class="ic">'+ico(ic)+'</span><span class="t">'+label+'</span></button>'}
function sbSummary(){
  var F=PRO.funds,c=nseClock(),h='<div class="st"><span class="dot '+(liveFresh()?'on':'warn')+'" style="margin:0"></span>'+(liveFresh()?'Live · updated '+new Date(LIVE.at).toLocaleTimeString('en-IN',{hour12:false}):'Connecting…')+' · India '+(c.open?'open':'closed')+'</div>';
  if(F){var T={};F.books.forEach(function(b){if(!b.ready||b.practice||b.slot==='manual')return;var t=T[b.currency]||(T[b.currency]={s:0,e:0});t.s+=b.start;t.e+=b.equity});
    Object.keys(T).forEach(function(k){var d=T[k].e-T[k].s;h+='<div class="row2"><span>Bot P&amp;L · '+(k==='₹'?'rupee':'dollar')+' paper books</span><b class="'+plCls(d)+'">'+sgn(k,d)+'</b></div>'})}
  else h+='<div class="row2"><span>Loading funds…</span><b></b></div>';
  return h}
function sbHtml(){
  var np=0;try{np=allPos().length}catch(e){}
  var inst=$('#install'),canInst=inst&&inst.style.display!=='none';
  return '<div class="sbh"><span class="logo">P</span><div class="who"><b>PaperBot</b><small>Paper trading · virtual money</small></div><button type="button" id="sbx" aria-label="Close menu">✕</button></div>'+
   '<div id="sbsum">'+sbSummary()+'</div><div id="sbllm" style="padding:6px 8px 0">'+sbLLM()+'</div>'+
   '<nav class="sbs" aria-label="Menu">'+
   '<h4>Portfolio</h4>'+sbItem('bots','Accounts','bots')+sbItem('activity','Activity · positions','trades',np)+sbItem('funds','Funds breakdown','overview')+
   '<h4>Trade</h4>'+sbItem('home','Home','home')+sbItem('charts','Charts','charts')+sbItem('market','Segments','market')+sbItem('chain','Option chain','charts')+sbItem('setups','Setups','setups')+
   '<h4>Bots</h4>'+sbItem('lab','AI Lab','lab')+sbItem('strategies','Strategies','strategies')+sbItem('bt','Backtest','bt')+
   '<h4>Tools</h4>'+sbAct('search','Search','search')+sbAct('refresh','Refresh data','refresh')+sbAct('theme','Switch theme','theme')+(canInst?sbAct('install','Install app','install'):'')+sbItem('system','System &amp; feeds','system')+
   '</nav><div class="sbf" id="sbfoot">'+sbFoot()+'</div>'}
function sbLLM(){var L=LAB.d&&LAB.d.llm;if(!L||!L.configured)return '';return '<button class="sbi" data-sb="llm"><span class="ic">'+ico('lab')+'</span><span class="t">LLM bots: '+(L.paused?'paused':'running')+'</span><span class="bd" style="'+(L.paused?'background:#d03b3b;color:#fff':'')+'">'+(L.paused?'Resume':'Pause')+'</span></button>'}
function sbRefreshLLM(){var e=$('#sbllm');if(e)e.innerHTML=sbLLM()}
function sbFoot(){return 'Paper trading only — no real orders are placed. Prices stream live from the server; India and stock quotes refresh as fast as their data source allows.'}
function sbOpen(){
  var sb=$('#sidebar');if(!sb)return;sb.innerHTML=sbHtml();sb.classList.add('on');$('#sbback').classList.add('on');document.documentElement.classList.add('sbopen');SB.open=true;
  var m=$('#abmenu');if(m)m.setAttribute('aria-expanded','true');var x=$('#sbx');if(x)try{x.focus({preventScroll:true})}catch(e){}
  if(!PRO.funds&&!liveFresh())fundsTab();if(!LAB.d)labFetch();
}
function sbClose(){
  if(!SB.open)return;var sb=$('#sidebar');if(sb)sb.classList.remove('on');var bk=$('#sbback');if(bk)bk.classList.remove('on');document.documentElement.classList.remove('sbopen');SB.open=false;
  var m=$('#abmenu');if(m){m.setAttribute('aria-expanded','false');try{m.focus({preventScroll:true})}catch(e){}}
}
function sbLive(){var a=$('#sbsum');if(a)a.innerHTML=sbSummary();var n=$('#sbnpos');if(n)try{n.textContent=allPos().length}catch(e){}}
document.addEventListener('click',function(e){
  var t=e.target;if(!t.closest)return;
  if(t.closest('#abmenu')){e.stopImmediatePropagation();e.preventDefault();SB.open?sbClose():sbOpen();return}
  if(t.closest('#sbback')||t.closest('#sbx')){sbClose();return}
  var a=t.closest('#sidebar [data-sb]');
  if(a){e.stopImmediatePropagation();var k=a.getAttribute('data-sb');
    if(k==='theme'){var b=$('#theme');if(b)b.click();return}
    if(k==='llm'){var L0=LAB.d&&LAB.d.llm;if(L0)llmSet(!L0.paused);return}
    sbClose();
    if(k==='search')palOpen();
    else if(k==='refresh'){PRO.feedsAt=0;PRO.btAt=0;PRO.posAt=0;LAB.at=0;LAB.pxAt=0;PRO.fundsAt=0;render();say('Refreshing…')}
    else if(k==='install'){var i=$('#install');if(i)i.click()}
    return}
  var nv=t.closest('#sidebar [data-tab]');if(nv){sbClose()}
  var j=t.closest('#sidebar [data-sbjump]');
  if(j){var id=j.getAttribute('data-sbjump');setTimeout(function(){var el=document.getElementById(id);if(el)el.scrollIntoView({block:'start'})},160)}
},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&SB.open)sbClose()});
(function(){var x0=null;var sb=$('#sidebar');if(!sb)return;
  sb.addEventListener('touchstart',function(e){x0=e.touches[0].clientX},{passive:true});
  sb.addEventListener('touchend',function(e){if(x0!=null&&e.changedTouches[0].clientX-x0<-60)sbClose();x0=null},{passive:true})})();
/* a repaint while the page is being scrolled snaps the scroll offset back: hold it until the scroll stops */
var _labPaint=labPaint;labPaint=function(){if(scrolling()){DIRTY.lab=1;return}DIRTY.lab=0;_labPaint.apply(this,arguments)};
window.addEventListener('click',function(){SCROLLAT=0},true);
window.addEventListener('change',function(){SCROLLAT=0},true);
setInterval(function(){if(scrolling())return;if(DIRTY.lab&&ui.tab==='lab')labPaint();if(DIRTY.acct&&ui.tab==='acct')acctPaint();if(DIRTY.act&&ui.tab==='activity')actPaint();if(DIRTY.botpg&&ui.tab==='bot')botPgPaint();if(DIRTY.home&&ui.tab==='home')homePaint();if(DIRTY.bots&&ui.tab==='bots')botsPaint();if(DIRTY.funds&&ui.tab==='funds')fundsPaint()},400);
try{if(!nseClock().open)LAB.mk='CRYPTO'}catch(e){}
/* ---------- F&O end of day (NSE archive) and market coverage ---------- */
var FNO={d:null,at:0,busy:false},UNI={d:null,at:0,busy:false};
function fnoFetch(force){if(FNO.busy||(!force&&Date.now()-FNO.at<120000))return;FNO.busy=true;jf('/api/fno/eod'+(force?'?refresh=1':'')).then(function(j){FNO.d=j;FNO.at=Date.now();FNO.busy=false;if(ui.tab==='market')render()}).catch(function(){FNO.busy=false;FNO.at=Date.now()})}
function uniFetch(){if(UNI.busy||(UNI.d&&Date.now()-UNI.at<300000))return;UNI.busy=true;jf('/api/universe').then(function(j){UNI.d=j;UNI.at=Date.now();UNI.busy=false;if(ui.tab==='system')render()}).catch(function(){UNI.busy=false;UNI.at=Date.now()})}
function fk(n){if(n==null)return '–';var a=Math.abs(n),s=n<0?'−':'+';return s+(a>=1e5?(a/1e5).toFixed(2)+'L':a>=1e3?(a/1e3).toFixed(1)+'k':Math.round(a))}
function fnoCard(){
  fnoFetch();var j=FNO.d,h='<div class="card full" style="margin-top:8px"><div class="row"><h2>F&amp;O positioning · NSE end of day</h2><span class="sub">'+(j&&j.data?esc(j.data.asOf):'')+'</span></div>';
  if(!j)return h+'<div class="sub">Loading…</div></div>';
  if(!j.data)return h+'<div class="warnbox">'+(j.status&&j.status.busy?'Fetching the NSE files…':'The NSE file archive could not be read from the server: '+esc((j.status&&j.status.err)||'no data yet')+'.')+'</div><div class="sub">Source: nsearchives.nseindia.com F&amp;O bhavcopy (free, published after the close). Live F&amp;O needs a broker feed: set <code>UPSTOX_TOKEN</code> (free).</div></div>';
  var d=j.data,P=d.participants||{};
  h+='<div class="scroll"><table><tr><th>Index</th><th class="r" title="put open interest / call open interest, nearest expiry">PCR</th><th class="r" title="strike where option writers pay out least">Max pain</th><th class="r" title="strike with the most call open interest: a ceiling traders defend">Call wall</th><th class="r" title="strike with the most put open interest: a floor traders defend">Put wall</th><th>Futures</th></tr>'+d.indices.map(function(x){var o=x.opt||{},f=x.fut||{};return '<tr><td><b>'+esc(x.sym)+'</b><div class="sub num" style="font-size:11px">'+(x.spot?x.spot.toLocaleString('en-IN'):'')+'</div></td><td class="r num">'+(o.pcr!=null?o.pcr.toFixed(2):'–')+'</td><td class="r num">'+(o.maxPain||'–')+'</td><td class="r num">'+(o.resist&&o.resist[0]?o.resist[0].k:'–')+'</td><td class="r num">'+(o.support&&o.support[0]?o.support[0].k:'–')+'</td><td>'+esc(f.class||'–')+'</td></tr>'}).join('')+'</table></div>';
  if(d.expiryDay){var xe=d.indices.filter(function(x){return x.optExpiring});h+='<div class="sub" style="margin-top:6px"><b>Expiry day.</b> The contracts that expired today are settled, not unwound, so futures build-up uses the next series (open interest summed over all series) and the table above uses the next option expiry.'+(xe.length?' Expiring series today: '+xe.map(function(x){return esc(x.sym)+' PCR '+(x.optExpiring.pcr!=null?x.optExpiring.pcr.toFixed(2):'–')+', max pain '+(x.optExpiring.maxPain||'–')}).join(' · ')+'.':'')+'</div>'}
  if(P.FII){h+='<h3 style="margin:12px 0 4px;font-size:14px">Who holds what · index futures (contracts)</h3><div class="scroll"><table><tr><th>Group</th><th class="r">Net</th><th class="r">Change today</th><th class="r">Long share</th></tr>'+['FII','DII','CLIENT','PRO'].filter(function(k){return P[k]}).map(function(k){var x=P[k];return '<tr><td>'+k+'</td><td class="r num '+cls2(x.futIdxNet)+'">'+fk(x.futIdxNet)+'</td><td class="r num '+cls2(x.dFutIdxNet)+'">'+fk(x.dFutIdxNet)+'</td><td class="r num">'+(x.longPct==null?'–':x.longPct.toFixed(0)+'%')+'</td></tr>'}).join('')+'</table></div>'}
  var B=d.breadth||{},L=d.leaders||{};h+='<h3 style="margin:12px 0 4px;font-size:14px">Stock futures: what the '+(d.breadthOf||120)+' biggest are doing</h3><div class="sub">'+['long buildup','short buildup','short covering','long unwinding'].map(function(k){return k+' <b>'+(B[k]||0)+'</b>'}).join(' · ')+'</div>';
  ['long buildup','short buildup','short covering','long unwinding'].forEach(function(k){var a=L[k]||[];if(a.length)h+='<div class="sub" style="margin-top:6px"><b>'+k+'</b>: '+a.slice(0,6).map(function(x){return esc(x.sym)+' <span class="mut">'+lsgn(x.pricePct)+'% / OI '+lsgn(x.oiPct)+'%</span>'}).join(' · ')+'</div>'});
  h+='<div class="sub" style="margin-top:10px">How to read it: <b>PCR</b> above ~1.2 means more puts than calls were written (supportive), below ~0.7 the reverse; at the extremes it flips to a contrarian signal, so it is context, not a trade. <b>Walls</b> are where most option writers are positioned. <b>Build-up</b> compares price and open-interest change (price up + OI up = new longs). Numbers are the exchange\'s, end of day; nothing here is a forecast, and no bot uses it as a trigger (bot Q prints it next to NIFTY / BANKNIFTY entries for context).</div></div>';
  return h}
function coverageCard(){
  uniFetch();var u=UNI.d,h='<div class="card full" style="margin-top:8px"><h2>Market coverage</h2>';
  if(!u)return h+'<div class="sub">Loading…</div></div>';
  h+='<div class="scroll"><table><tr><th>Market</th><th class="r">Exists</th><th class="r" title="symbols the bots scan and trade">Traded</th><th class="r" title="symbols quoted in the Charts strip">In Charts</th></tr>'+u.rows.map(function(r){return '<tr><td>'+esc(r.label)+'<div class="sub" style="font-size:11px;line-height:1.25">'+esc(r.note||'')+'</div></td><td class="r num">'+esc(String(r.exists))+'<div class="sub" style="font-size:10px">'+esc(r.how||'')+'</div></td><td class="r num">'+r.lab+'</td><td class="r num">'+r.charts+'</td></tr>'}).join('')+'</table></div><div class="sub" style="margin-top:8px">Why not trade everything: a free server gets rate-limited by Yahoo within minutes if it polls thousands of symbols, and most extra symbols would only add correlated bets. Instead the bots trade a liquid watchlist and <b>Charts → search</b> opens any listed symbol on demand.</div></div>';
  return h}
liveOpen();
/* bring the selected account chip into view once per switch (later redraws keep the user's own scroll) */
function chipIntoView(el,key){if(el.__chip===key)return;var st=el.querySelector('.bpstrip'),on=st&&st.querySelector('.on');if(!on)return;el.__chip=key;var l=on.offsetLeft-st.offsetLeft,r=l+on.offsetWidth;if(l<st.scrollLeft||r>st.scrollLeft+st.clientWidth)st.scrollLeft=Math.max(0,l-(st.clientWidth-on.offsetWidth)/2)}
/* ---------- AI Lab bot pages: one page per bot, with its own data options (like the paper-book segment pages) ---------- */
(function(){var st=document.createElement('style');st.textContent='.bpstrip{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}.bpstrip::-webkit-scrollbar{display:none}.bpb{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit}.bpb.on{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.bpb .av{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;color:#fff;font-weight:700;font-size:12px}.bpb b{display:block;font-size:12.5px;line-height:1.1}.bpb small{font-size:11.5px;font-weight:650}.bpsub{display:flex;gap:6px;overflow-x:auto;padding:0 0 8px;scrollbar-width:none}.bpsub::-webkit-scrollbar{display:none}.bpsub button{flex:0 0 auto;padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:var(--chip);color:var(--ink);font:inherit;font-size:13px;font-weight:600}.bpsub button.on{background:var(--ink);color:var(--card);border-color:var(--ink)}.bptop{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 0 8px}.bpback{border:0;background:none;color:var(--ink2);font:inherit;font-size:14px;font-weight:600;padding:6px 2px}.bptiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}.bpt{border:1px solid var(--line);border-radius:14px;background:var(--card);padding:10px 12px}.bpt .k{font-size:11.5px;color:var(--ink2);font-weight:600}.bpt .v{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:2px}.bpt .s{font-size:11.5px;color:var(--ink2);margin-top:2px}.bpn{display:flex;justify-content:space-between;gap:10px;margin-top:10px}.bpn button{flex:1;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--chip);color:var(--ink);font:inherit;font-weight:600}';document.head.appendChild(st)})();
var BSUBS=[['overview','Overview'],['positions','Positions'],['trades','Trades'],['decisions','Decisions'],['lessons','Lessons'],['rules','Rules']];
var BOTHOW={A:'EMA20/50 trend with ADX and RSI filters. Enters when the rule fires, sets an ATR stop and target, and holds at most 48 bars. This is the benchmark every other bot is compared against.',B:'An LLM reads an anonymised indicator snapshot and decides whether to enter, and can exit early. Code sets the size and enforces the stop and target, so the LLM cannot override risk. Judged on forward results only.',C:'Takes the rule bot\'s signals only. An LLM can approve, shrink or veto each one, and learns lessons from its closed trades. A lesson only changes size after later trades confirm it.',C0:'Same as the hybrid bot but with memory off. The gap between C and C0 shows whether the lessons help at all.',Q:'Takes the rule bot\'s signals only if a written checklist passes: not chasing a move, room to move, trend strength, and a cap on same-direction trades. No LLM, no credits.'};
try{LAB.bsub=localStorage.getItem('paperbot4:labbsub')||'overview'}catch(e){LAB.bsub='overview'}
if(!BSUBS.some(function(x){return x[0]===LAB.bsub}))LAB.bsub='overview';
if(!LAB.bot){try{LAB.bot=localStorage.getItem('paperbot4:labbot')||null}catch(e){}}
var bpEq=null;
function bpTrades(L,id,mk){return (L.trades||[]).filter(function(t){return t.bot===id&&t.book===mk})}
function bpHead(L,b,mk,sub){
  var h='<div class="bptop"><button class="bpback" data-tab="lab">‹ AI Lab</button><span class="seg">'+['IN','CRYPTO'].map(function(k){return '<button data-bpmk="'+k+'" class="'+(mk===k?'on':'')+'">'+MKT[k]+'</button>'}).join('')+'</span></div>';
  h+='<div class="bpstrip">'+L.bots.map(function(x){var bk=x.books[mk]||{};return '<button class="bpb'+(x.id===b.id?' on':'')+'" data-bpbot="'+esc(x.id)+'"><span class="av" style="background:'+(BOTCOL[x.id]||'#555')+'">'+esc(x.id)+'</span><span><b>'+esc(x.name)+'</b><small class="'+plCls(bk.pnlPct)+'">'+plPct(bk.pnlPct)+'</small></span></button>'}).join('')+'</div>';
  h+='<div class="bpsub">'+BSUBS.filter(function(s){return s[0]!=='lessons'||b.id==='C'}).map(function(s){return '<button data-bpsub="'+s[0]+'" class="'+(sub===s[0]?'on':'')+'">'+s[1]+'</button>'}).join('')+'</div>';
  return h;
}
function bpTile(k,v,s,cls){return '<div class="bpt"><div class="k">'+k+'</div><div class="v '+(cls||'')+'">'+v+'</div>'+(s?'<div class="s">'+s+'</div>':'')+'</div>'}
function bpOverview(L,b,mk){
  var m=b.byBook[mk]||{},bk=b.books[mk]||{},cur=bk.cur||'$',T=bpTrades(L,b.id,mk),vs=b.vsRule,h='';
  var ci=m.hitCI?lpct(m.hitCI[0],0)+'–'+lpct(m.hitCI[1],0)+' (95%)':'';
  h+='<div class="bptiles">'+bpTile('Account value',money(cur,bk.equity),'started with '+money(cur,bk.start))+bpTile('Profit / loss',plPct(bk.pnlPct),(bk.equity-bk.start>=0?'+':'−')+cur+num(Math.abs(bk.equity-bk.start),Math.abs(bk.equity-bk.start)<100?2:0)+' after fees',plCls(bk.pnlPct))+
    bpTile('Closed trades',String(m.trades||0),m.trades<30?'tiny sample — do not rank yet':m.trades<100?'weak sample':'')+bpTile('Hit rate',m.hit==null?'–':Math.round(m.hit*100)+'%',ci)+
    bpTile('Expectancy',m.expR==null?'–':rfmt(m.expR),'average result per trade, in R',m.expR>0?'pos2':m.expR<0?'neg2':'')+bpTile('Worst drawdown',bk.maxDD==null?'–':(bk.maxDD*100).toFixed(1)+'%','from the equity peak')+
    bpTile('Open now',String(m.open||0),'of '+((L.cfg&&L.cfg.maxPos)||3)+' slots')+bpTile(b.id==='A'?'Role':'vs rule bot',b.id==='A'?'Benchmark':(vs&&vs.mean!=null?lsgn(vs.mean)+'R/day':'–'),b.id==='A'?'others are compared to it':(vs&&vs.ci?'['+lsgn(vs.ci[0])+', '+lsgn(vs.ci[1])+']':'needs 5+ days'),vs&&vs.mean>0?'pos2':vs&&vs.mean<0?'neg2':'')+'</div>';
  if(b.stats&&(b.stats.vetoed||b.stats.unreviewed||b.stats.skipped))h+='<div class="hint" style="margin:-2px 0 8px">Vetoed '+(b.stats.vetoed||0)+' · could not be reviewed '+(b.stats.unreviewed||0)+' · skipped '+(b.stats.skipped||0)+' (all markets)</div>';
  if(bk.simplePct!=null&&Math.abs(bk.simplePct-bk.pnlPct)>0.01)h+='<div class="card sub" style="margin-bottom:8px">The start amount of this account was changed after some trades. <b>Profit / loss %</b> measures each trade against the account it was actually traded on. The money value still carries what was won or lost at the old size.</div>';
  h+='<div class="card"><h2>Equity, % of start · '+MKT[mk]+'</h2><div class="lwc" data-h="200" id="bpeqc"></div></div>';
  if(T.length){
    var grp=function(keyf){var o={};T.forEach(function(t){var k=keyf(t);(o[k]=o[k]||{n:0,w:0,r:0,pnl:0});o[k].n++;if(t.r>0)o[k].w++;o[k].r+=t.r;o[k].pnl+=t.pnl});return o};
    var row=function(k,g){return '<tr><td>'+esc(k)+'</td><td class="r num">'+g.n+'</td><td class="r num">'+Math.round(g.w/g.n*100)+'%</td><td class="r num '+cls2(g.r)+'">'+lsgn(g.r/g.n)+'</td><td class="r num '+cls2(g.pnl)+'">'+money(cur,g.pnl)+'</td></tr>'};
    var tbl=function(title,o,lim){var ks=Object.keys(o).sort(function(a,c){return o[c].n-o[a].n}).slice(0,lim||12);return '<div class="card" style="margin-top:8px"><h2>'+title+'</h2><div class="scroll"><table><tr><th></th><th class="r">Trades</th><th class="r">Hit</th><th class="r">Avg R</th><th class="r">Net</th></tr>'+ks.map(function(k){return row(k,o[k])}).join('')+'</table></div></div>'};
    h+='<div class="hint" style="margin:10px 2px 0">Splits below use this bot\'s latest '+T.length+' closed trades in this market.</div>';
    h+=tbl('Long vs short',grp(function(t){return t.side}))+tbl('How trades ended',grp(function(t){return t.reason||'–'}))+tbl('By instrument',grp(function(t){return t.name||t.sym}),8);
  }else h+='<div class="card" style="margin-top:8px"><div class="sub">No closed trades in this market yet, so there is nothing to split.</div></div>';
  return h;
}
function bpPositions(L,b,mk){
  var P=(L.positions||[]).filter(function(p){return p.bot===b.id&&(p.cur==='₹')===(mk==='IN')}),oth=(L.positions||[]).filter(function(p){return p.bot===b.id&&(p.cur==='₹')!==(mk==='IN')}).length;
  var h='<div class="card"><h2>Open positions · '+MKT[mk]+'</h2>'+(P.length?P.map(function(p){return '<button class="pos" data-tk="lab:'+esc(p.id)+'"><div class="row"><b>'+esc(p.side)+' '+esc(p.name)+'</b><span class="num '+cls2(p.r)+'">'+lsgn(p.r)+'R</span></div><div class="sub num">in '+p.cur+p.entry.toFixed(2)+' · now '+p.cur+p.last.toFixed(2)+' · stop '+p.stop.toFixed(2)+(p.target?' · target '+p.target.toFixed(2):'')+' · P&amp;L '+money(p.cur,p.pnl)+'</div><div class="sub">opened '+istStr(p.openT)+' IST · '+esc((p.why||'').slice(0,480))+'</div></button>'}).join(''):'<div class="sub">No open positions in this market.</div>')+'</div>';
  if(oth)h+='<div class="hint" style="margin:8px 2px">'+oth+' more open in the other market — switch the market above.</div>';
  return h;
}
function bpTradesTab(L,b,mk){
  var T=bpTrades(L,b.id,mk),h='<div class="card"><h2>Closed trades · '+MKT[mk]+' (IST)</h2>';
  if(!T.length)return h+'<div class="sub">No closed trades yet in this market.</div></div>';
  return h+'<div class="hint" style="margin-bottom:6px">Latest '+T.length+' trades, newest first.</div>'+T.map(function(t){return '<button class="pos" data-tk="lab:'+esc(t.id)+'"><div class="row"><b>'+esc(t.side)+' '+esc(t.name)+'</b><span class="num '+cls2(t.r)+'">'+lsgn(t.r)+'R · '+money(t.cur,t.pnl)+'</span></div><div class="sub num">'+istStr(t.openT)+' → '+istStr(t.closeT)+' · in '+t.cur+t.entry.toFixed(2)+' · out '+t.cur+t.exit.toFixed(2)+' · '+esc(t.reason)+'</div>'+(t.why?'<div class="sub">'+esc(String(t.why).slice(0,300))+'</div>':'')+'</button>'}).join('')+'</div>';
}
function bpDecisions(L,b){
  var D=(L.decisions||[]).filter(function(x){return x.bot===b.id}).slice(0,60);
  return '<div class="card"><h2>Decision log · bot '+esc(b.id)+' (IST)</h2>'+(D.length?'<div class="scroll"><table><tr><th>Time</th><th>Symbol</th><th>Kind</th><th>Detail</th></tr>'+D.map(function(x){return '<tr><td class="num">'+new Date(x.t+19800000).toISOString().slice(5,16).replace('T',' ')+'</td><td>'+esc(x.sym)+'</td><td><span class="badge">'+esc(x.kind)+'</span></td><td>'+esc(x.text)+'</td></tr>'}).join('')+'</table></div><div class="hint" style="margin-top:6px">Shows this bot\'s entries in the lab\'s latest 80 decisions.</div>':'<div class="sub">Nothing recent from this bot in the lab\'s latest decisions.</div>')+'</div>';
}
function bpRules(L,b,mk){
  var c=L.cfg||{},q=L.qcfg||{},fee=(c.feeBps||{})[mk],slip=(c.slipBps||{})[mk],h='<div class="card"><h2>How bot '+esc(b.id)+' decides</h2><div class="sub" style="font-size:13.5px;line-height:1.45">'+esc(BOTHOW[b.id]||b.desc||'')+'</div></div>';
  var rows=[['Risk per trade',(c.riskPct!=null?(+c.riskPct).toFixed(2):'–')+'% of equity at the stop'],c.targetAtr?['Stop / target',(c.stopAtr||'–')+' / '+c.targetAtr+' × ATR']:['Exit',(c.stopAtr||'–')+' × ATR trailing stop, no price target'],['Max hold','48 bars of 15 minutes'],['Cost gate','skips a trade if fees + slippage exceed '+(c.maxCostR||'–')+'R'],['Fees + slippage ('+MKT[mk]+')',(fee!=null?fee:'–')+' + '+(slip!=null?slip:'–')+' bps per side'],['Start amount',money(((b.books[mk]||{}).cur)||'$',(b.books[mk]||{}).start)+' (shared by all bots in this market)']];
  if(b.id==='Q')rows.push(['Checklist','trend strength (ADX) ≥ '+q.adx+' · ≤ '+q.ext+' ATR from the average · ≥ '+q.room+' ATR of room · ≤ '+q.cap+' trades in the same direction']);
  if(b.id==='B'||b.id==='C'||b.id==='C0'){var l=L.llm||{};rows.push(['LLM',l.paused?'paused — no new entries or reviews':(l.configured?'on · '+(l.model||'model set')+' · '+(l.calls||0)+' calls today':'no API key set')])}
  return h+'<div class="card" style="margin-top:8px"><h2>Live settings</h2>'+rows.map(function(r){return frow(r[0],r[1])}).join('')+'</div><div class="hint" style="margin:8px 2px">Same data, fees and sizing for every bot, so differences come from the decision logic only. Amounts can be changed on the Funds tab.</div>';
}
function bpEquity(L,b,mk){
  var host=$('#bpeqc');if(!host||!LW)return;if(bpEq){try{bpEq.remove()}catch(e){}bpEq=null}
  var st=(L.cfg.books||{})[mk],c=((L.curves||{})[b.id]||{})[mk]||[],pts=[],last=0;
  c.forEach(function(p){var t=p[0]+19800;if(t>last&&st){pts.push({time:t,value:(p[1]/st-1)*100});last=t}});
  if(pts.length<2){host.outerHTML='<div class="sub">The curve appears after this bot\'s first closed trades.</div>';return}
  var chart=LW.createChart(host,{width:Math.max(260,host.clientWidth),height:200,layout:{background:{type:'solid',color:'transparent'},textColor:cssv('--ink2'),fontSize:11,attributionLogo:true},grid:{vertLines:{color:cssv('--grid')},horzLines:{color:cssv('--grid')}},rightPriceScale:{borderColor:cssv('--line')},timeScale:{borderColor:cssv('--line'),timeVisible:true,secondsVisible:false}});bpEq=chart;
  var s=chart.addSeries(LW.LineSeries,{color:BOTCOL[b.id]||'#555',lineWidth:2,priceLineVisible:false,lastValueVisible:true,priceFormat:{type:'custom',formatter:function(v){return v.toFixed(2)+'%'}}});s.setData(pts);chart.timeScale().fitContent();
}
function botPgPaint(force){
  var el=$('#botpgroot');if(!el)return;
  if(!force){if(scrolling()){DIRTY.botpg=1;return}}
  DIRTY.botpg=0;var L=LAB.d;
  if(!L||!L.bots||!L.bots.length){el.innerHTML='<div class="card sub">Loading bot…</div>';return}
  var ids=L.bots.map(function(x){return x.id});if(!LAB.bot||ids.indexOf(LAB.bot)<0)LAB.bot=ids[0];
  var b=L.bots.filter(function(x){return x.id===LAB.bot})[0],mk=LAB.mk,sub=LAB.bsub;
  if(sub==='lessons'&&b.id!=='C'){sub=LAB.bsub='overview'}
  var body={overview:bpOverview,positions:bpPositions,trades:bpTradesTab,decisions:bpDecisions,lessons:function(L2){return (LAB.rawLessons||labLessons)(L2)},rules:bpRules}[sub]||bpOverview;
  var h=bpHead(L,b,mk,sub)+body(L,b,mk);
  var i=ids.indexOf(b.id),pv=L.bots[(i+ids.length-1)%ids.length],nx=L.bots[(i+1)%ids.length];
  h+='<div class="bpn"><button data-bpbot="'+esc(pv.id)+'">‹ '+esc(pv.id)+' · '+esc(pv.name)+'</button><button data-bpbot="'+esc(nx.id)+'">'+esc(nx.id)+' · '+esc(nx.name)+' ›</button></div>';
  if(el.__h===h&&el.firstElementChild)return;
  el.__h=h;setHTML(el,h);chipIntoView(el,'bot:'+b.id);if(sub==='overview')bpEquity(L,b,mk);
  document.title='PaperBot · Bot '+b.id+' · '+b.name;
}
document.addEventListener('click',function(e){var t=e.target;if(!t.closest||ui.tab!=='bot')return;var x;
  if((x=t.closest('[data-bpbot]'))){LAB.bot=x.getAttribute('data-bpbot');try{localStorage.setItem('paperbot4:labbot',LAB.bot)}catch(er){}try{history.replaceState(null,'','#'+tabHash())}catch(er){}botPgPaint(true);window.scrollTo(0,0);return}
  if((x=t.closest('[data-bpsub]'))){LAB.bsub=x.getAttribute('data-bpsub');try{localStorage.setItem('paperbot4:labbsub',LAB.bsub)}catch(er){}botPgPaint(true);return}
  if((x=t.closest('[data-bpmk]'))){LAB.mk=x.getAttribute('data-bpmk');botPgPaint(true);return}
});
window.addEventListener('resize',function(){if(ui.tab==='bot')botPgPaint(true)});
/* ================= Account page: every paper book gets the same page template as an AI Lab bot ================= */
var ASUBS=[['overview','Overview'],['positions','Positions'],['trades','Trades'],['log','Log'],['settings','Settings']];
try{LAB.asub=LAB.asub||localStorage.getItem('paperbot4:asub')||'overview'}catch(e){LAB.asub=LAB.asub||'overview'}
PRO.acct=PRO.acct||{};
function istMs(ms){return ms?new Date(ms+19800000).toISOString().slice(5,16).replace('T',' '):'–'}
function acctLoad(slot,force){if(!slot)return;var c=PRO.acct[slot]||(PRO.acct[slot]={});if(c.busy||(!force&&c.at&&Date.now()-c.at<7000))return;c.busy=true;
  jf('/api/acct?slot='+encodeURIComponent(slot)).then(function(j){c.d=j;c.at=Date.now();c.busy=false;if(ui.tab==='acct'&&LAB.acct===slot)acctPaint();if(ui.tab==='activity')actPaint()}).catch(function(){c.busy=false})}
function bookSlots(){var F=PRO.funds;return F&&F.books?F.books.filter(function(b){return !b.practice}):[]}
function spark(vals,start){
  if(!vals||vals.length<2)return '<div class="sub" style="padding:18px 2px">The curve appears after a few updates.</div>';
  var W=340,H=110,mn=Math.min.apply(null,vals.concat([start])),mx=Math.max.apply(null,vals.concat([start])),rg=mx-mn||1,x=function(i){return (i/(vals.length-1)*W).toFixed(1)},y=function(v){return (H-6-(v-mn)/rg*(H-12)).toFixed(1)};
  var up=vals[vals.length-1]>=start,col=up?'var(--pos,#2a6fdb)':'var(--neg,#d55e00)';
  return '<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" style="width:100%;height:120px;display:block" role="img" aria-label="Equity path"><line x1="0" x2="'+W+'" y1="'+y(start)+'" y2="'+y(start)+'" stroke="var(--line)" stroke-dasharray="4 4"/><polyline fill="none" stroke="'+col+'" stroke-width="2" vector-effect="non-scaling-stroke" points="'+vals.map(function(v,i){return x(i)+','+y(v)}).join(' ')+'"/></svg>';
}
function acctHead(slot,sub){
  var bs=bookSlots(),h='<div class="bptop"><button class="bpback" data-tab="bots">‹ Accounts</button></div>';
  if(bs.length)h+='<div class="bpstrip">'+bs.map(function(b){return '<button class="bpb'+(b.slot===slot?' on':'')+'" data-acsw="'+esc(b.slot)+'"><span class="av" style="background:var(--chip);color:var(--ink);border:1px solid var(--line)">'+esc(PBABBR[b.slot]||b.slot.slice(0,2).toUpperCase())+'</span><span><b>'+esc(slotShort(b.label))+'</b><small class="'+plCls(b.pnlPct)+'">'+(b.ready?plPct(b.pnlPct):'not running')+'</small></span></button>'}).join('')+'</div>';
  return h+'<div class="bpsub">'+ASUBS.map(function(s){return '<button data-asub2="'+s[0]+'" class="'+(sub===s[0]?'on':'')+'">'+s[1]+'</button>'}).join('')+'</div>';
}
function acctOverview(d){
  var m=d.metrics||{},c=d.currency||'$',r=d.risk||{},h='';
  if(d.slot==='manual')h+='<div class="card"><h2>Place a paper trade</h2><div class="sub" style="margin-bottom:8px">Find a stock, future or option in Charts and tap Trade, or tap a price in the Option chain.</div><div class="fbtns"><button data-tab="charts">Charts</button><button data-tab="chain">Option chain</button></div></div>'+ordersCard(d.orders);
  h+='<div class="bptiles">'+bpTile('Account value',money(c,m.equity),'started with '+money(c,d.start))+bpTile('Profit / loss',plPct(m.pnlPct),(m.pnl>=0?'+':'−')+c+num(Math.abs(m.pnl||0),Math.abs(m.pnl||0)<100?2:0)+' after fees',plCls(m.pnl))+
    bpTile('Free cash',money(c,m.cash),'not in positions')+bpTile('In positions',money(c,m.inPositions),(d.positions||[]).length+' open'+(r.maxPositions?' of '+r.maxPositions:''))+
    bpTile('Closed trades',String(m.trades||0),m.trades<30?'tiny sample — do not rank yet':'')+bpTile('Win rate',m.trades?Math.round(m.winRate*100)+'%':'–',m.trades?'profit factor '+(m.pf>=99?'∞':(m.pf||0).toFixed(2)):'')+
    bpTile('Worst drawdown',m.maxDD==null?'–':(m.maxDD*100).toFixed(1)+'%','from the equity peak')+bpTile('Fees paid',money(c,m.fees),m.interest?'cash yield earned '+money(c,m.interest):'')+'</div>';
  h+='<div class="card"><h2>Equity path</h2>'+spark(d.equity,d.start)+'<div class="hint">Dashed line = start amount.</div></div>';
  var notes=[];if(d.halted)notes.push('<span class="ftag w">halted by the drawdown limit</span>');if(d.paused)notes.push('<span class="ftag w">paused by admin</span>');
  if(d.feed&&d.feed.note)notes.push('<span class="ftag">'+esc(d.feed.note)+'</span>');notes.push('<span class="ftag'+(d.restored?'':' w')+'">'+(d.restored?'balance restored from '+esc(d.restored):'started fresh at the last restart')+'</span>');
  if(d.strategies)notes.push('<span class="ftag">strategies: '+esc(d.strategies.join(', '))+'</span>');
  if(d.byTag&&d.byTag.length)h+='<div class="card"><h2>Results by idea tag</h2><div class="scroll"><table><tr><th>Tag</th><th class="r">Trades</th><th class="r">Won</th><th class="r">P&amp;L</th><th class="r">Average R</th></tr>'+d.byTag.map(function(g){return '<tr><td>'+esc(g.tag)+'</td><td class="r">'+g.trades+'</td><td class="r">'+Math.round(g.wins/g.trades*100)+'%</td><td class="r '+plCls(g.pnl)+'">'+tMoney(c,g.pnl)+'</td><td class="r">'+(g.avgR==null?'–':g.avgR.toFixed(2))+'</td></tr>'}).join('')+'</table></div><div class="hint">R = result divided by the risk to your first stop. Trades without a stop have no R.</div></div>';
  return h+'<div style="margin-top:8px">'+notes.join(' ')+'</div>';
}
function acctPositions(d){var c=d.currency||'$',P=d.positions||[];
  return ordersCard(d.orders)+'<div class="card"><h2>Open positions · '+P.length+'</h2>'+(P.length?P.map(function(p){var pc=p.pnl==null?'':p.pnl>0?'pos2':p.pnl<0?'neg2':'';return '<button class="pos" data-tk="book:'+esc(d.slot)+':'+esc(p.id)+'"><div class="row"><b>'+esc(p.side||'LONG')+' '+esc(p.name||p.symbol)+'</b><span class="num '+pc+'">'+(p.pnl==null?'–':(p.pnl>0?'+':p.pnl<0?'−':'')+c+num(Math.abs(p.pnl),Math.abs(p.pnl)<100?2:0))+(p.pnlPct!=null?' · '+(p.pnlPct*100).toFixed(2)+'%':'')+'</span></div><div class="sub num">in '+c+num(p.entry,2)+' · now '+(p.price==null?'–':c+num(p.price,2))+(p.stop!=null?' · stop '+num(p.stop,2):'')+(p.noTarget?' · no price target (exits on stop or signal)':p.tp!=null?' · target '+num(p.tp,2):'')+(p.strategy?' · '+esc(tStrat(p.strategy)):'')+(p.openTs?' · opened '+istMs(p.openTs):'')+(p.legsText?' · '+esc(p.legsText):'')+'</div></button>'}).join(''):'<div class="sub">No open positions.</div>')+'</div>'}
function acctTrades(d){var c=d.currency||'$',T=d.trades||[];
  return '<div class="card"><h2>Closed trades (IST)</h2>'+(T.length?'<div class="hint" style="margin-bottom:6px">Latest '+T.length+', newest first. <a href="#activity" data-tab="activity" data-tpickgo="'+esc(d.slot)+'">Search and download them in Trades</a>.</div>'+T.map(function(t){var pc=t.pnl>0?'pos2':t.pnl<0?'neg2':'';return '<button class="pos" data-tk="book:'+esc(d.slot)+':'+esc(t.id)+'"><div class="row"><b>'+esc(t.dir)+' '+esc(t.symbol)+(t.legs?' <span class="mut">· '+t.legs+' legs</span>':'')+'</b><span class="num '+pc+'">'+(t.pnl>0?'+':t.pnl<0?'−':'')+c+num(Math.abs(t.pnl),Math.abs(t.pnl)<100?2:0)+(t.pnlPct!=null?' · '+(t.pnlPct*100).toFixed(2)+'%':'')+'</span></div><div class="sub num">'+istMs(t.openTs)+' → '+istMs(t.closeTs)+' · '+esc(tStrat(t.strategy))+' · '+esc(t.reason||'')+(t.fees?' · fees '+c+num(t.fees,2):'')+'</div></button>'}).join(''):'<div class="sub">No closed trades yet.</div>')+'</div>'}
function acctLog(d){var G=d.log||[];
  return '<div class="card"><h2>Activity log (IST)</h2>'+(G.length?'<div class="scroll"><table><tr><th>Time</th><th>Agent</th><th>Detail</th></tr>'+G.map(function(l){return '<tr><td class="num">'+istMs(l.ts)+'</td><td>'+esc(l.agent||'')+'</td><td class="'+(l.level==='error'||l.level==='crit'?'neg2':'')+'">'+esc(l.msg)+'</td></tr>'}).join('')+'</table></div>':'<div class="sub">Nothing logged yet.</div>')+'</div>'}
function acctSettings(d){
  var h=fBookEdit({slot:d.slot,currency:d.currency,edit:d.edit},true)||'<div class="sub">This account has no editable amounts.</div>';
  h='<div class="card"><h2>Amounts</h2>'+h+'</div>';
  h+='<div class="card" style="margin-top:8px"><h2>Admin actions</h2><div class="sub" style="margin-bottom:8px">Each action asks for your admin token and a confirmation.</div><div class="fbtns">'+
    (d.slot==='manual'?'':d.paused?'<button data-adm="resume" data-slot="'+esc(d.slot)+'">Resume trading</button>':'<button data-adm="pause" data-slot="'+esc(d.slot)+'">Pause trading</button>')+
    '<button data-adm="closeall" data-slot="'+esc(d.slot)+'">Close all positions</button><button data-adm="reset" data-slot="'+esc(d.slot)+'" style="color:var(--neg,#d55e00)">Reset account</button></div>'+
    '<div class="hint" style="margin-top:8px">'+(d.slot==='manual'?'':'Pause stops new trades; open positions still follow their stops. ')+'Reset starts this account over from its start amount and wipes its trade history.</div></div>';
  return h;
}
function acctPaint(force){
  var el=$('#acctroot');if(!el)return;
  if(!force&&scrolling()){DIRTY.acct=1;return}DIRTY.acct=0;
  if(!force&&LAB.asub==='settings'&&el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;   /* never wipe a field being typed in */
  var slot=LAB.acct,c=PRO.acct[slot],d=c&&c.d,sub=LAB.asub||'overview',h=acctHead(slot,sub);
  if(!d)h+='<div class="skel" style="height:220px"></div>';
  else if(d.error)h+='<div class="card sub">'+esc(d.error)+'</div>';
  else if(!d.ready)h+='<div class="card"><h2>'+esc(d.label)+'</h2><div class="sub">Not running yet'+(d.note?': '+esc(d.note):'')+'.</div></div>';
  else{h+='<div class="hint" style="margin:-2px 2px 8px"><b style="color:var(--ink)">'+esc(d.label)+'</b></div>'+({overview:acctOverview,positions:acctPositions,trades:acctTrades,log:acctLog,settings:acctSettings}[sub]||acctOverview)(d);document.title='PaperBot · '+slotShort(d.label)}
  if(el.__h===h&&el.firstElementChild)return;el.__h=h;setHTML(el,h);chipIntoView(el,'acct:'+slot);
}
function acctTab(){
  if(!LAB.acct){var bs=bookSlots();LAB.acct=bs.length?bs[0].slot:'nse'}
  if(!$('#acctroot')){$('#view').innerHTML='<div id="acctroot"></div>';acctPaint(true)}
  acctLoad(LAB.acct,false);
  if(!PRO.funds&&!PRO.fundsBusy){PRO.fundsBusy=true;jf('/api/funds').then(function(j){PRO.funds=j;PRO.fundsAt=Date.now();PRO.fundsBusy=false;if(ui.tab==='acct')acctPaint(true)}).catch(function(){PRO.fundsBusy=false})}
}
setInterval(function(){if(ui.tab==='acct')acctTab()},8000);
function adminPost(path,okMsg){var tk=labToken();if(!tk)return Promise.resolve(null);return fetch(path,{method:'POST',headers:{'x-admin-token':tk}}).then(function(r){if(r.status===401){try{sessionStorage.removeItem('pbtoken')}catch(e){}say('Wrong or missing admin token (ADMIN_TOKEN on Render).');return null}return r.json()}).then(function(j){if(j)say(okMsg);return j}).catch(function(){say('Could not reach the server');return null})}
document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;var x;
  if(ui.tab==='acct'){
    if((x=t.closest('[data-acsw]'))){LAB.acct=x.getAttribute('data-acsw');try{history.replaceState(null,'','#'+tabHash())}catch(er){}acctPaint(true);acctLoad(LAB.acct,true);window.scrollTo(0,0);return}
    if((x=t.closest('[data-asub2]'))){LAB.asub=x.getAttribute('data-asub2');try{localStorage.setItem('paperbot4:asub',LAB.asub)}catch(er){}acctPaint(true);return}
  }
  if((x=t.closest('[data-adm]'))){var act=x.getAttribute('data-adm'),sl=x.getAttribute('data-slot'),nm=slotShort(((PRO.acct[sl]||{}).d||{}).label||sl);
    var q={pause:'Pause new trades in '+nm+'?',resume:'Resume trading in '+nm+'?',closeall:'Close every open position in '+nm+' at the current price?',reset:'Reset '+nm+'? Its trade history and P&L are wiped and it starts again from its start amount. This cannot be undone.'}[act];
    if(!q||!window.confirm(q))return;
    adminPost('/api/'+act+'?bot='+encodeURIComponent(sl),{pause:'Paused',resume:'Resumed',closeall:'Positions closed',reset:'Account reset'}[act]).then(function(){acctLoad(sl,true);PRO.fundsAt=0});return}
});

/* ---------- bot pages get a Settings tab too (shared AI Lab amounts + LLM switch) ---------- */
if(!BSUBS.some(function(x){return x[0]==='settings'}))BSUBS.push(['settings','Settings']);
function bpSettings(L,b){
  if(!PRO.funds&&!PRO.fundsBusy){PRO.fundsBusy=true;jf('/api/funds').then(function(j){PRO.funds=j;PRO.fundsAt=Date.now();PRO.fundsBusy=false;if(ui.tab==='bot')botPgPaint(true)}).catch(function(){PRO.fundsBusy=false})}
  var h=PRO.funds?fLabEdit(PRO.funds,true):'<div class="skel" style="height:200px"></div>';
  h+='<div class="hint" style="margin:6px 2px">These amounts are shared by all five AI Lab bots so they stay comparable.</div>';
  if(b.id==='B'||b.id==='C'||b.id==='C0'){var l=L.llm||{};h+='<div class="card" style="margin-top:8px"><h2>LLM</h2><div class="sub" style="margin-bottom:8px">'+(l.paused?'Paused: no new LLM entries, reviews or lessons. Open trades still exit on their stop or target.':l.configured?'Running · '+(l.calls||0)+' calls today.':'No API key set on the server.')+'</div><button data-llm="'+(l.paused?'resume':'pause')+'">'+(l.paused?'Resume LLM bots':'Pause LLM bots')+'</button></div>'}
  return h;
}
(function(){var _bp=botPgPaint;botPgPaint=function(force){
  if(LAB.bsub==='settings'){var el=$('#botpgroot'),L=LAB.d;if(!el||!L||!L.bots)return _bp(force);
    if(!force&&el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
    var ids=L.bots.map(function(x){return x.id});if(!LAB.bot||ids.indexOf(LAB.bot)<0)LAB.bot=ids[0];var b=L.bots.filter(function(x){return x.id===LAB.bot})[0];
    var h=bpHead(L,b,LAB.mk,'settings')+bpSettings(L,b);if(el.__h===h&&el.firstElementChild)return;el.__h=h;setHTML(el,h);chipIntoView(el,'bot:'+b.id);return}
  return _bp(force)};window.botPgPaint=botPgPaint})();

/* ================= Trades: every open position and closed trade of every account, with a full detail sheet ================= */
var LED={d:null,at:0,busy:false,err:null,open:null,limit:60};
try{APP.actk=localStorage.getItem('paperbot4:actk')||'open'}catch(e){APP.actk='open'}
/* ---------- Option chain (Upstox): live prices, open interest, IV and greeks ---------- */
var CHN={u:'NIFTY',e:'',view:'oi',all:false,d:null,err:null,at:0,busy:false,want:'',scrolled:''};
try{var cp=JSON.parse(localStorage.getItem('paperbot4:chain')||'{}');if(typeof cp.u==='string'&&/^[A-Z0-9&-]{1,20}$/.test(cp.u))CHN.u=cp.u;if(cp.view==='greeks')CHN.view='greeks'}catch(e){}
(function(){var s=document.createElement('style');s.textContent=['.ocbar{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.ocbar select,.ocbar input,.ocbar button{min-height:40px;font:inherit;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);padding:6px 10px}.ocbar input{width:110px;text-transform:uppercase;font-size:16px}.ocbar input::placeholder{text-transform:none}.ocbar button.on{background:var(--chip);border-color:var(--ink2)}',
'.octw{overflow:auto;max-height:70vh;border:1px solid var(--line);border-radius:12px}.oct{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:12.5px}.oct th{position:sticky;top:0;background:var(--surface,var(--bg));color:var(--ink2);font-weight:600;font-size:11px;padding:7px 4px;text-align:right;z-index:1}.oct td{padding:7px 4px;text-align:right;border-top:1px solid var(--line);white-space:nowrap}.oct .k{text-align:center;font-weight:700;background:var(--chip)}.oct td small{display:block;font-size:10.5px;color:var(--ink2)}.oct td.itm{background:color-mix(in srgb,var(--ink2) 10%,transparent)}.oct tr.atm td{border-top:2px solid #22d3ee}.oct td[data-ock]{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}'].join('');document.head.appendChild(s)})();
function ocSave(){try{localStorage.setItem('paperbot4:chain',JSON.stringify({u:CHN.u,view:CHN.view}))}catch(e){}}
var OCC={};   /* chains seen in the last half minute are shown at once, with their time, while the fresh one loads */
function ocLoad(force){
  var want=CHN.u+'|'+CHN.e+'|'+CHN.all;if(CHN.busy===want||(!force&&CHN.want===want&&Date.now()-CHN.at<3000))return;var seq=CHN.seq=(CHN.seq||0)+1;CHN.busy=want;CHN.want=want;
  fetch('/api/optionchain?u='+encodeURIComponent(CHN.u)+'&e='+CHN.e+(CHN.all?'&all=1':''),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
    if(seq!==CHN.seq)return;CHN.busy=false;CHN.cached=false;CHN.at=Date.now();if(want!==CHN.u+'|'+CHN.e+'|'+CHN.all)return ocLoad(true);
    if(j.error){CHN.err=j.error;if(CHN.d&&CHN.d.underlying!==CHN.u)CHN.d=null}else{CHN.err=null;CHN.d=j;OCC[want]={d:j,at:Date.now()}}if(ui.tab==='chain')ocPaint()
  }).catch(function(){if(seq!==CHN.seq)return;CHN.busy=false;CHN.at=Date.now();CHN.err='No reply from the server.';if(ui.tab==='chain')ocPaint()});
}
function ocQty(v){return !v?'–':v>=1e7?(v/1e7).toFixed(2)+'Cr':v>=1e5?(v/1e5).toFixed(1)+'L':v>=1e3?(v/1e3).toFixed(1)+'k':String(Math.round(v))}
function ocCell(side,kind,itm){
  var c=itm?' class="itm"':'';if(!side)return '<td'+c+'>–</td>';
  if(kind==='ltp'){var chg=side.prevClose?side.ltp/side.prevClose-1:null;return '<td'+c+(side.key?' data-ock="'+esc(side.key)+'" title="Paper trade or open chart"':'')+'><b>'+num(side.ltp,2)+'</b>'+(chg==null?'':'<small class="'+(chg>0?'pos2':chg<0?'neg2':'')+'">'+(chg>0?'+':'')+(chg*100).toFixed(1)+'%</small>')+'</td>'}
  if(kind==='oi'){var d=side.oi-side.prevOi;return '<td'+c+'>'+ocQty(side.oi)+(side.prevOi?'<small class="'+(d>0?'pos2':d<0?'neg2':'')+'">'+(d>0?'+':d<0?'−':'')+ocQty(Math.abs(d))+'</small>':'')+'</td>'}
  if(kind==='iv')return '<td'+c+'>'+(side.iv?side.iv.toFixed(1):'–')+'</td>';
  var v=side[kind];return '<td'+c+'>'+(v?v.toFixed(kind==='gamma'?4:2):'–')+'</td>';
}
function ocPaint(){
  var el=$('#ocroot');if(!el)return;var d=CHN.d&&CHN.d.underlying===CHN.u?CHN.d:null,ae=document.activeElement;
  if(ae&&el.contains(ae)&&/INPUT|SELECT/.test(ae.tagName)&&el.firstElementChild)return;
  if(CHN.d&&CHN.d.commodities){CHN.cmd=CHN.d.commodities;CHN.stk=CHN.d.stocks||[]}
  var unds=(d&&d.underlyings)||(CHN.d&&CHN.d.underlyings)||['NIFTY','BANKNIFTY','FINNIFTY','MIDCPNIFTY','SENSEX'],cmd=CHN.cmd||[],stk=CHN.stk||[],custom=unds.indexOf(CHN.u)<0&&stk.indexOf(CHN.u)<0&&!cmd.some(function(c){return c.id===CHN.u});
  var opt=function(v,l,sel){return '<option value="'+esc(v)+'"'+(sel?' selected':'')+'>'+esc(l)+'</option>'};
  var h='<div class="card"><h2>Option chain</h2><div class="ocbar"><select id="ocu" aria-label="Underlying"><optgroup label="Indices">'+unds.map(function(u){return opt(u,u,u===CHN.u)}).join('')+'</optgroup>'+(cmd.length?'<optgroup label="MCX commodities">'+cmd.map(function(c){return opt(c.id,c.label,c.id===CHN.u)}).join('')+'</optgroup>':'')+(stk.length?'<optgroup label="Stocks ('+stk.length+')">'+stk.map(function(u){return opt(u,u,u===CHN.u)}).join('')+'</optgroup>':'')+(custom?opt(CHN.u,CHN.u,true):'')+'</select>'+
    '<select id="oce" aria-label="Expiry">'+(d?d.expiries.map(function(e){return opt(e,e,e===d.expiry)}).join(''):opt('','expiry',true))+'</select>'+
    '<input id="ocs" placeholder="Symbol" maxlength="20" list="oclist" aria-label="Type a symbol"><datalist id="oclist">'+unds.concat(stk,cmd.map(function(c){return c.id})).map(function(u){return '<option value="'+esc(u)+'">'}).join('')+'</datalist><button data-ocgo="1">Show</button>'+
    '<button data-ocv="oi" class="'+(CHN.view==='oi'?'on':'')+'">Price & OI</button><button data-ocv="greeks" class="'+(CHN.view==='greeks'?'on':'')+'">Greeks</button><button data-ocall="1" class="'+(CHN.all?'on':'')+'">All strikes</button></div>';
  if(CHN.err)h+='<div class="warnbox">'+esc(CHN.err)+'</div>';
  if(!d)h+=CHN.err?'':'<div class="skel" style="height:260px"></div>';
  else{
    var g=CHN.view==='greeks',cols=g?['vega','theta','delta','ltp']:['oi','iv','ltp'],pcols=cols.slice().reverse(),name={oi:'OI',iv:'IV',ltp:'LTP',delta:'Delta',theta:'Theta',vega:'Vega'};
    var atm=null;d.rows.forEach(function(r){if(atm==null||Math.abs(r.k-d.spot)<Math.abs(atm-d.spot))atm=r.k});
    h+='<div class="sub" style="margin-bottom:6px">'+(d.commodity?esc(d.spotName)+' ':'Spot ')+'<b>'+num(d.spot,2)+'</b>'+(d.commodity&&d.lot?' · lot '+d.lot:'')+' · expiry '+esc(d.expiry)+(d.pcr!=null?' · put/call OI '+d.pcr.toFixed(2):'')+' · '+(CHN.cached?'saved copy, updating… from ':d.marketOpen?'live, updated ':'market closed, last prices as of ')+new Date(d.at).toLocaleTimeString('en-IN',{hour12:false})+'</div>';
    h+='<div class="octw" id="octw"><table class="oct"><thead><tr>'+cols.map(function(c){return '<th>CE '+name[c]+'</th>'}).join('')+'<th style="text-align:center">Strike</th>'+pcols.map(function(c){return '<th>PE '+name[c]+'</th>'}).join('')+'</tr></thead><tbody>'+
      d.rows.map(function(r){return '<tr'+(r.k===atm?' class="atm" id="ocatm"':'')+'>'+cols.map(function(c){return ocCell(r.ce,c,r.k<d.spot)}).join('')+'<td class="k">'+num(r.k,0)+'</td>'+pcols.map(function(c){return ocCell(r.pe,c,r.k>d.spot)}).join('')+'</tr>'}).join('')+'</tbody></table></div>'+
      '<div class="hint" style="margin-top:6px">Showing '+d.rows.length+' of '+d.totalStrikes+' strikes. CE = call, PE = put; shaded cells are in the money. Tap a price to paper trade it or open its chart. '+(d.note?esc(d.note)+' ':'')+'Source: Upstox.</div>';
  }
  h+='</div>';
  var w=$('#octw'),keep=w?[w.scrollTop,w.scrollLeft]:null;
  if(el.__h===h&&el.firstElementChild)return;el.__h=h;el.innerHTML=h;
  var w2=$('#octw');if(!w2)return;var view=CHN.u+'|'+(d&&d.expiry)+'|'+CHN.view+'|'+CHN.all;
  if(CHN.scrolled!==view){CHN.scrolled=view;var a=$('#ocatm');if(a)w2.scrollTop=Math.max(0,a.offsetTop-w2.clientHeight/2)}else if(keep){w2.scrollTop=keep[0];w2.scrollLeft=keep[1]}
}
function chainTab(){if(!$('#ocroot')){$('#view').innerHTML='<div id="ocroot"></div>';CHN.scrolled='';ocPaint()}ocLoad(false)}
setInterval(function(){if(ui.tab==='chain'&&!document.hidden)ocLoad(false)},1500);
function ocPick(u){u=String(u||'').trim().toUpperCase();if(!u)return;CHN.u=u;CHN.e='';var h=OCC[u+'||'+CHN.all];CHN.d=h&&Date.now()-h.at<30000?h.d:null;CHN.cached=!!CHN.d;CHN.err=null;ocSave();ocPaint();ocLoad(true)}
document.addEventListener('change',function(e){var t=e.target;if(!t)return;if(t.id==='ocu'){t.blur();ocPick(t.value)}else if(t.id==='oce'){CHN.e=t.value;t.blur();ocLoad(true)}});
document.addEventListener('keydown',function(e){if(e.target&&e.target.id==='ocs'&&e.key==='Enter'){var v=e.target.value;e.target.blur();ocPick(v)}});
document.addEventListener('click',function(e){var t=e.target,x;if(!t.closest||ui.tab!=='chain')return;
  if(t.closest('[data-ocgo]')){var i=$('#ocs');if(i&&i.value){var v=i.value;i.blur();ocPick(v)}return}
  if((x=t.closest('[data-ocv]'))){CHN.view=x.getAttribute('data-ocv');ocSave();ocPaint();return}
  if(t.closest('[data-ocall]')){CHN.all=!CHN.all;ocLoad(true);return}
  if((x=t.closest('[data-ock]'))){ordOpen(x.getAttribute('data-ock'))}
});
APP.tacct='ALL';APP.tq='';
function ledLoad(force){
  /* the whole list is large: while the live stream carries prices, reload it only now and then (or when a position opens or closes) */
  if(LED.busy||(!force&&Date.now()-LED.at<(liveFresh()&&!LED.err?45000:8000)))return;LED.busy=true;
  jf('/api/ledger').then(function(j){LED.busy=false;LED.at=Date.now();if(!j||!j.open){LED.err=(j&&j.error)||'The server did not return the trade list';}else{LED.d=j;LED.err=null}ledRefresh()})
    .catch(function(){LED.busy=false;LED.at=Date.now();LED.err='Could not load trades. If the server was just updated, redeploy it so it matches this page.';ledRefresh()});
}
function ledRefresh(){if(ui.tab==='activity')actPaint();else if(ui.tab==='home')homePaint();tradeSheetPaint()}
function ledFind(k){var d=LED.d;if(!d)return null;for(var i=0;i<d.open.length;i++)if(d.open[i].key===k)return d.open[i];for(i=0;i<d.closed.length;i++)if(d.closed[i].key===k)return d.closed[i];return null}
function ledMk(t){return t.mk||(t.kind==='book'?SLOTMK[t.acct]||'IN':'IN')}
function ledIsOpen(t){return t.closeTs==null&&t.exit==null}
/* the live stream carries fresh prices of open positions: fold them in without waiting for the next full load */
function ledLive(j){
  /* reload only when the set of open positions changes (that is when a trade opens or closes) */
  if(j.pos&&j.lab){var sig=j.pos.filter(function(s){return s.slot!=='practice'}).map(function(s){return s.slot+':'+(s.positions||[]).map(function(p){return p.id}).join(',')+':'+(s.orders||[]).map(function(o){return o.id}).join(',')}).join('|')+'#'+(j.lab.positions||[]).map(function(p){return p.id}).sort().join(',');if(LED.sig&&LED.sig!==sig)LED.at=0;LED.sig=sig}
  if(!LED.d)return;var by={};LED.d.open.forEach(function(t){by[t.key]=t});
  var up=function(t,price,pnl,r,pct){if(!t)return;if(price!=null)t.price=price;if(pnl!=null)t.pnl=pnl;if(r!=null)t.r=r;if(pct!=null)t.pnlPct=pct};
  if(j.pos)j.pos.forEach(function(s){(s.positions||[]).forEach(function(p){var t=by['book:'+s.slot+':'+p.id];up(t,p.price,p.pnl,t&&t.risk&&p.pnl!=null?p.pnl/t.risk:null,p.pnlPct)})});
  if(j.lab&&j.lab.positions)j.lab.positions.forEach(function(p){var t=by['lab:'+p.id];up(t,p.last,p.pnl,p.r,t&&t.notional&&p.pnl!=null?p.pnl/t.notional:null)});
}
function tPx(cur,x){if(x==null||!isFinite(x))return '–';var a=Math.abs(x),d=a>=10?2:a>=1?3:5;return (cur||'')+x.toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d})}
function tMoney(cur,x){if(x==null||!isFinite(x))return '–';var a=Math.abs(x),d=a<100?2:0;return (x>0?'+':x<0?'−':'')+(cur||'')+a.toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d})}
function tPct(x){return x==null||!isFinite(x)?'':(x>0?'+':x<0?'−':'')+Math.abs(x*100).toFixed(2)+'%'}
function tQty(t){if(t.qty==null)return '–';var q=+t.qty,s=q>=100?q.toFixed(0):q>=1?(+q.toFixed(3)).toString():(+q.toPrecision(4)).toString();return s+(t.lotSize?' lot'+(q===1?'':'s')+' × '+t.lotSize:'')}
function tDur(ms){if(ms==null||!(ms>=0))return '–';var m=Math.round(ms/60000),d=Math.floor(m/1440),h=Math.floor(m%1440/60);return d?d+'d '+h+'h':h?h+'h '+(m%60)+'m':m+'m'}
function tWhen(ms){if(!ms)return '–';var x=new Date(ms+19800000);return x.getUTCDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][x.getUTCMonth()]+', '+x.toISOString().slice(11,16)}
function tDay(ms){if(!ms)return 'Date not recorded';var k=function(t){return new Date(t+19800000).toISOString().slice(0,10)},d=k(ms);if(d===k(Date.now()))return 'Today';if(d===k(Date.now()-86400000))return 'Yesterday';return tWhen(ms).split(',')[0]}
function tName(s){return SYMNAME[s]||String(s||'').replace(/_/g,' ')}
var STRATLBL={trendvote:'Trend vote',trend:'Trend (EMA cross)',breakout:'Breakout',donchian55:'55-bar breakout',libvote:'Library vote',core:'Core trend',meanrev:'Mean reversion',trendhold:'Trend hold',iron_condor:'Iron condor',fut_trend:'Futures trend',bull_call_spread:'Bull call spread',bear_put_spread:'Bear put spread',long_call:'Long call',long_put:'Long put'};
function tStrat(s){return s?(STRATLBL[s]||tName(s)):''}
function tradeRow(t){
  var tw=t.kind==='lab'?labTwins()[t.key]:null;
  var open=ledIsOpen(t),c=t.pnl==null?'':t.pnl>0?'pos2':t.pnl<0?'neg2':'',sub=t.kind==='lab'?t.acctName+(tw?' · same trade also in bot '+tw.join(', '):''):t.acctName+(t.strategy?' · '+tStrat(t.strategy):'');
  var line=tQty(t)+' @ '+tPx(t.cur,t.entry)+' → '+(open?tPx(t.cur,t.price):tPx(t.cur,t.exit))+(open?'':' · '+(t.closeTs?tWhen(t.closeTs).split(', ')[1]:''));
  return '<button class="trow" data-tk="'+esc(t.key)+'"><span class="tl"><span class="tn"><i class="tside '+(t.side==='SHORT'?'s':t.side==='LONG'?'l':'')+'">'+esc(t.side==='LONG'?'BUY':t.side==='SHORT'?'SELL':'SPREAD')+'</i><b>'+esc(tName(t.name))+'</b></span><small>'+esc(sub)+'</small><small class="num">'+esc(line)+'</small>'+(!open&&t.exitReason?'<small>Exit: '+esc(t.exitReason)+'</small>':'')+'</span>'+
    '<span class="tr"><b class="'+c+'">'+tMoney(t.cur,t.pnl)+'</b><small class="'+c+'">'+tPct(t.pnlPct)+'</small><small>'+(t.r!=null&&isFinite(t.r)?(t.r>0?'+':'')+t.r.toFixed(2)+'R':'')+'</small></span></button>';
}
function tMatch(list){
  var a=APP.tacct,q=APP.tq.trim().toLowerCase();
  return list.filter(function(t){return (a==='ALL'||t.acct===a)&&(!q||(tName(t.name)+' '+t.symbol+' '+t.acctName+' '+(t.strategy||'')+' '+(t.exitReason||'')).toLowerCase().indexOf(q)>=0)});
}
function ledFiltered(open){var d=LED.d;return d?tMatch(open?d.open:d.closed):[]}
/* the same AI Lab trade taken by several bots (C, C0 and Q copy bot A's signals): key -> list of bots */
function labTwins(){var d=LED.d;if(!d)return {};if(LED.twinsFor===d)return LED.twins;var g={},out={};
  d.open.concat(d.closed).forEach(function(t){if(t.kind!=='lab')return;var k=[t.symbol,t.side,Number(t.entry).toPrecision(7),t.openTs].join('|');(g[k]=g[k]||[]).push(t)});
  Object.keys(g).forEach(function(k){var a=g[k];if(a.length>1)a.forEach(function(t){out[t.key]=a.filter(function(x){return x!==t}).map(function(x){return x.acct})})});
  LED.twinsFor=d;LED.twins=out;return out}
/* ---------- Trades screen: one account filter + search; every total states which accounts it covers ---------- */
function tAccounts(){return LED.d&&LED.d.accounts||[]}
function tSum(list){var o={};list.forEach(function(t){var k=t.acct+'|'+t.cur,s=o[k]||(o[k]={n:0,wins:0,pnl:0,today:0});if(t.pnl==null)return;s.n++;s.pnl+=t.pnl;if(t.pnl>0)s.wins++;if(t.closeTs&&tDay(t.closeTs)==='Today')s.today+=t.pnl});return o}
/* one row per account and currency. Closed totals come from the server (whole history); open and searched totals from the rows on screen */
function tItems(open){
  var G=(open||APP.tq.trim())?tSum(ledFiltered(open)):null,out=[];
  tAccounts().forEach(function(x){if(APP.tacct!=='ALL'&&x.id!==APP.tacct)return;x.by.forEach(function(b){var s=G?G[x.id+'|'+b.cur]||{n:0,wins:0,pnl:0,today:0}:b;out.push({id:x.id,name:x.name,kind:x.kind,cur:b.cur,n:s.n,wins:s.wins,pnl:s.pnl,today:s.today||0})})});
  return out;
}
function tCurName(c){return c==='₹'?'rupees':'dollars'}
function tSumLine(s,open){return !s.n?(open?'nothing open':'no closed trades'+(APP.tq.trim()?' match':' yet')):open?s.n+' open · '+s.wins+' in profit':s.n+' trade'+(s.n===1?'':'s')+' · '+Math.round(s.wins/s.n*100)+'% won · today '+tMoney(s.cur,s.today)}
function tCard(label,s,open){return '<div class="x"><div class="k">'+label+'</div><div class="v '+(s.n?plCls(s.pnl):'')+'">'+(s.n?tMoney(s.cur,s.pnl):'–')+'</div><div class="p" style="color:var(--ink2);font-weight:500">'+tSumLine(s,open)+'</div></div>'}
function tradeStats(open){
  if(!LED.d)return '';var it=tItems(open),word=(open?'Open':APP.tq.trim()?'Matching closed':'Closed')+' P&amp;L';
  if(APP.tacct!=='ALL'){var some=it.filter(function(s){return s.n});return (some.length?some:it).map(function(s){return tCard(word+' · '+tCurName(s.cur),s,open)}).join('')}
  var T={};it.forEach(function(s){if(s.kind!=='book')return;var t=T[s.cur]||(T[s.cur]={cur:s.cur,n:0,wins:0,pnl:0,today:0,k:0});t.n+=s.n;t.wins+=s.wins;t.pnl+=s.pnl;t.today+=s.today;t.k++});
  return it.filter(function(s){return s.kind==='mine'}).map(function(s){return tCard(word+' · your trades',s,open)}).join('')+Object.keys(T).sort().reverse().map(function(c){var t=T[c];return tCard(word+' · bots: '+t.k+' paper account'+(t.k===1?'':'s')+' in '+tCurName(c),t,open)}).join('');
}
function tByAccount(open){
  if(!LED.d||APP.tacct!=='ALL')return '';var it=tItems(open),books=it.filter(function(s){return s.kind==='book'}),h='',idle=[];
  function row(id,name,sub,val){return '<button class="tbr" data-tpick="'+esc(id)+'"><span class="m"><b>'+esc(name)+'</b><small>'+sub+'</small></span><span class="r">'+val+'</span><span class="chev">›</span></button>'}
  function amt(s){return '<b class="'+plCls(s.pnl)+'">'+tMoney(s.cur,s.pnl)+'</b>'}
  books.forEach(function(s){if(!s.n){idle.push(s.name);return}h+=row(s.id,s.name,tSumLine(s,open),amt(s))});
  if(idle.length)h+='<div class="hint tbidle">'+(open?'Nothing open: ':APP.tq.trim()?'No match: ':'No closed trades yet: ')+esc(idle.join(', '))+'</div>';
  var bots=[],seen={};it.forEach(function(s){if(s.kind!=='lab')return;if(!seen[s.id]){seen[s.id]={id:s.id,name:s.name,v:[]};bots.push(seen[s.id])}if(s.n)seen[s.id].v.push(s)});
  var lab=bots.map(function(b){return row(b.id,b.name,b.v.length?b.v.map(function(s){return (s.cur==='₹'?'India ':'Crypto ')+s.n+(open?' open':s.n===1?' trade':' trades')}).join(' · '):(open?'nothing open':'no closed trades'),b.v.length?b.v.map(amt).join(''):'<b>–</b>')}).join('');
  var mine=it.filter(function(s){return s.kind==='mine'}).map(function(s){return row(s.id,s.name,tSumLine(s,open),s.n?amt(s):'<b>–</b>')}).join('');
  return '<div class="card tby">'+(mine?'<h3>Your own trades</h3>'+mine:'')+'<h3>Bot paper accounts</h3>'+(h||'<div class="hint tbidle">No paper accounts are running.</div>')+(lab?'<h3>AI Lab bots</h3><div class="hint tbidle">Each bot tests copies of the same signals, so they are shown one by one and never added to the totals.</div>'+lab:'')+'</div>';
}
/* CSV of the filtered trades, from the server's full history */
function tCsvCell(v){if(v==null)return '';if(typeof v==='number')return String(v);v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}
function tCsvText(list){
  var ist=function(ms){return ms?new Date(ms+19800000).toISOString().slice(0,19).replace('T',' '):''};
  var cols=[['account',function(t){return t.acctName}],['symbol',function(t){return t.symbol}],['name',function(t){return t.name}],['side',function(t){return t.side}],['strategy',function(t){return t.strategy}],['qty',function(t){return t.qty}],['lot_size',function(t){return t.lotSize}],['currency',function(t){return t.cur}],['entry',function(t){return t.entry}],['exit',function(t){return t.exit}],['last_price',function(t){return t.exit==null?t.price:null}],['stop',function(t){return t.stop}],['target',function(t){return t.noTarget?null:t.target}],['pnl',function(t){return t.pnl}],['pnl_fraction',function(t){return t.pnlPct}],['r',function(t){return t.r}],['fees',function(t){return t.fees}],['opened_ist',function(t){return ist(t.openTs)}],['closed_ist',function(t){return ist(t.closeTs)}],['entry_reason',function(t){return t.why}],['exit_reason',function(t){return t.exitReason}],['legs',function(t){return (t.legs||[]).map(function(l){return [l.act,l.what||[l.kind,l.K,l.exp].filter(Boolean).join(' '),'@',l.inPx,'->',l.exitAct,'@',l.outPx].join(' ')}).join(' | ')||t.legsText}]];
  return [cols.map(function(c){return c[0]}).join(',')].concat(list.map(function(t){return cols.map(function(c){return tCsvCell(c[1](t))}).join(',')})).join('\r\n');
}
function tCsv(){
  var open=APP.actk==='open';say('Preparing the file…');
  jf('/api/ledger?full=1').then(function(j){
    if(!j||!j.closed){say('The server did not return the trades','bad');return}
    var list=tMatch(open?j.open:j.closed);if(!list.length){say('No trades match, nothing to download');return}
    var url=URL.createObjectURL(new Blob(['\ufeff'+tCsvText(list)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
    a.href=url;a.download='paperbot-'+(open?'open':'closed')+'-'+(APP.tacct==='ALL'?'all':APP.tacct)+'-'+new Date(Date.now()+19800000).toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},30000);say(list.length+' trade'+(list.length===1?'':'s')+' downloaded');
  }).catch(function(){say('Could not reach the server','bad')});
}
function freshLine(){
  var age=LED.d?Math.max(0,Math.round((Date.now()-LED.at)/1000)):null,c=nseClock();
  return (LED.err?'<span class="neg2">'+esc(LED.err)+'</span>':age==null?'Loading…':'<span class="dot '+(liveFresh()?'on':'warn')+'" style="margin:0 5px 0 0"></span>'+(liveFresh()?'Prices live · list reloads when a trade opens or closes':'Reconnecting · list updated '+age+'s ago'))+(c.open?'':'<br>Indian market is closed: Indian prices stay still until it reopens. Crypto keeps moving.');
}
function actScaffold(){
  var el=$('#actroot'),k=APP.actk;if(!el)return;
  var A=tAccounts();if(APP.tacct!=='ALL'&&A.length&&!A.some(function(x){return x.id===APP.tacct}))APP.tacct='ALL';
  function group(kind,label){var o=A.filter(function(x){return x.kind===kind}).map(function(x){return '<option value="'+esc(x.id)+'"'+(APP.tacct===x.id?' selected':'')+'>'+esc(x.name)+'</option>'}).join('');return o?'<optgroup label="'+label+'">'+o+'</optgroup>':''}
  el.innerHTML='<div class="tseg" role="tablist">'+[['open','Open'],['closed','Closed']].map(function(o){return '<button role="tab" aria-selected="'+(k===o[0])+'" data-actk="'+o[0]+'" class="'+(k===o[0]?'on':'')+'">'+o[1]+' <span id="tn_'+o[0]+'"></span></button>'}).join('')+'</div>'+
    '<div class="tfil"><select id="tacct" aria-label="Account"><option value="ALL">All accounts</option>'+group('mine','Your own')+group('book','Bot paper accounts')+group('lab','AI Lab bots')+'</select><input id="tsearch" type="search" placeholder="Search symbol or reason" aria-label="Search trades" value="'+esc(APP.tq)+'"></div>'+
    '<div class="actot" id="tstats"></div><div id="tbyacc"></div>'+
    '<div class="tfoot"><div class="hint" id="tfresh"></div><button type="button" class="bpback" id="tcsv">Download CSV</button></div><div id="tlist"></div>';
  el.__n=A.length;el.__lh=null;el.__sh=null;el.__bh=null;
}
function actPaint(force){
  var el=$('#actroot');if(!el)return;if(!force&&scrolling()){DIRTY.act=1;return}DIRTY.act=0;
  var ae=document.activeElement;if(!el.firstElementChild||(el.__n!==tAccounts().length&&!(ae&&el.contains(ae)&&/INPUT|SELECT/.test(ae.tagName))))actScaffold();
  var open=APP.actk==='open',list=ledFiltered(open),h='',total=APP.tq.trim()?ledFiltered(false).length:tItems(false).reduce(function(a,s){return a+s.n},0);
  var o=$('#tn_open'),c=$('#tn_closed');if(o)o.textContent=LED.d?ledFiltered(true).length:'';if(c)c.textContent=LED.d?total:'';
  var sh=tradeStats(open);if(el.__sh!==sh){el.__sh=sh;$('#tstats').innerHTML=sh}
  var bh=(open&&LED.d&&(APP.tacct==='ALL'||APP.tacct==='manual')?ordersCard(LED.d.orders):'')+tByAccount(open);if(el.__bh!==bh){el.__bh=bh;setHTML($('#tbyacc'),bh)}
  $('#tfresh').innerHTML=freshLine();
  if(!LED.d)h=LED.err?'':'<div class="skel" style="height:220px"></div>';
  else if(!list.length)h='<div class="card sub">'+(open?'No open positions match.':total?'These trades are older than the list on this page. Download CSV to see them.':'No closed trades match. Accounts that follow trends can hold positions for weeks before the first one closes.')+'</div>';
  else{var shown=open?list.slice().sort(function(a,b){return (b.openTs||0)-(a.openTs||0)}):list,lim=shown.slice(0,LED.limit),day=null;
    lim.forEach(function(t){if(!open){var d=tDay(t.closeTs);if(d!==day){if(day!==null)h+='</div>';day=d;h+='<div class="tday">'+esc(d)+'</div><div class="aclist">'}}h+=tradeRow(t)});
    if(open)h='<div class="aclist">'+h+'</div>';else h+='</div>';
    if(shown.length>lim.length)h+='<button class="fundlink" id="tmore" style="margin-top:10px">Show more ('+(shown.length-lim.length)+' left) <span>↓</span></button>'}
  if(!open&&LED.d&&LED.d.closed.length<LED.d.totalClosed)h+='<div class="hint" style="margin:10px 2px">'+(APP.tq.trim()?'Search and its totals cover the recent trades on this page. ':'The list holds recent trades ('+list.length+' of '+total+'); the totals cover all of them. ')+'Download CSV has the full history.</div>';
  if(el.__lh!==h){el.__lh=h;setHTML($('#tlist'),h)}
}
function actTab(){if(!$('#actroot')){$('#view').innerHTML='<div id="actroot"></div>';actPaint(true)}ledLoad(false);actPaint()}
setInterval(function(){if(ui.tab==='activity'||(LED.open&&sheetOpen()))ledLoad(false);if(ui.tab==='activity'){var f=$('#tfresh');if(f)f.innerHTML=freshLine()}},2000);
document.addEventListener('click',function(e){var t=e.target;if(!t.closest)return;var x;
  if((x=t.closest('[data-tk]'))){e.preventDefault();e.stopPropagation();openTrade(x.getAttribute('data-tk'));return}
  if((x=t.closest('[data-texit]'))){e.preventDefault();e.stopPropagation();exitTrade(x.getAttribute('data-texit'));return}
  if((x=t.closest('[data-tchart]'))){closeTrade();LAB.ch.sym=x.getAttribute('data-tchart');LAB.ch.data=null;goTab('charts');try{chLoad(true)}catch(er){}return}
  if(ui.tab!=='activity')return;
  if((x=t.closest('[data-actk]'))){APP.actk=x.getAttribute('data-actk');LED.limit=60;try{localStorage.setItem('paperbot4:actk',APP.actk)}catch(er){}actScaffold();actPaint(true);return}
  if((x=t.closest('[data-tpick]'))){APP.tacct=x.getAttribute('data-tpick');LED.limit=60;actScaffold();actPaint(true);window.scrollTo(0,0);return}
  if(t.closest('#tcsv')){tCsv();return}
  if(t.closest('#tmore')){LED.limit+=100;actPaint(true)}
},true);
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-tpickgo]');if(x){APP.tacct=x.getAttribute('data-tpickgo');APP.tq='';APP.actk='closed';LED.limit=60}},true);
document.addEventListener('change',function(e){if(e.target&&e.target.id==='tacct'){APP.tacct=e.target.value;LED.limit=60;e.target.blur();actPaint(true)}});
document.addEventListener('input',function(e){if(e.target&&e.target.id==='tsearch'){APP.tq=e.target.value;LED.limit=60;actPaint(true)}});

/* ---------- your own paper orders: one sheet to place a trade, one to move its stop or target ---------- */
var ORD={key:null,d:null,busy:false,err:'',sending:false,at:0};
(function(){var s=document.createElement('style');s.textContent='.ordf{display:grid;gap:10px;margin-top:10px}.ordf label{display:grid;gap:4px;font-size:12px;color:var(--ink2)}.ordf input,.ordf textarea{min-height:42px;font:inherit;font-size:16px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);padding:8px 10px;width:100%;box-sizing:border-box}.ordf textarea{min-height:62px}.ordrow{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ordside{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ordside button,.ordgo{min-height:46px;border-radius:12px;border:1px solid var(--line);background:var(--chip);color:var(--ink);font:inherit;font-weight:800}.ordside button.on.b{background:rgba(42,120,214,.22);border-color:#2a78d6}.ordside button.on.s{background:rgba(224,114,15,.2);border-color:#e0720f}.ordside button[data-ordtype].on{background:rgba(42,120,214,.22);border-color:#2a78d6}.ordgo:disabled{opacity:.5}.ordq{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}.ordq div{border:1px solid var(--line);border-radius:10px;padding:6px}.ordq small{display:block;color:var(--ink2);font-size:11px}';document.head.appendChild(s)})();
function ordOpen(key){
  LED.open=null;ORD={key:key,d:null,busy:false,err:'',sending:false,at:0,side:'BUY',type:'MARKET'};
  drawer('<div id="ordroot"><div id="ordhead" class="sub" style="margin-top:8px">Loading prices…</div><div class="ordf"><div class="ordside"><button type="button" class="b on" data-ordside="BUY">BUY</button><button type="button" class="s" data-ordside="SELL">SELL</button></div><div class="ordside"><button type="button" class="on" data-ordtype="MARKET">Market</button><button type="button" data-ordtype="LIMIT">Limit</button></div>'+
    '<div id="ordquote"></div><label><span id="ordqtylbl">Quantity</span><input id="ordlots" type="number" inputmode="numeric" min="1" step="1" value="1"></label><label id="ordlimitbox" style="display:none">Limit price (good for today)<input id="ordlimit" type="number" inputmode="decimal" step="any" min="0"></label>'+
    '<div class="ordrow"><label>Stop-loss price (optional)<input id="ordstop" type="number" inputmode="decimal" step="any"></label><label>Target price (optional)<input id="ordtgt" type="number" inputmode="decimal" step="any"></label></div>'+
    '<label>Idea tag (optional, to compare results)<input id="ordtag" maxlength="40" placeholder="e.g. breakout"></label><label>Your reason (optional)<textarea id="ordwhy" maxlength="400"></textarea></label>'+
    '<div id="ordest" class="sub"></div><div id="ordmsg" class="neg2" role="alert"></div><button type="button" class="ordgo" id="ordgo" disabled>Place paper order</button>'+
    '<button type="button" class="bpback" id="ordchart">Open its chart ›</button><div class="hint">Paper money only. A market order fills at the live ask (buy) or bid (sell). A limit order that cannot fill at once waits until the day\'s close. Charges and margin are estimates.</div></div></div>');
  ordLoad(true);
}
function ordLots(){var e=$('#ordlots');return Math.max(1,Math.floor(+(e&&e.value)||1))}
function ordLimit(){var e=$('#ordlimit'),v=ORD.type==='LIMIT'&&e?+e.value:0;return v>0?v:null}
function ordLoad(force){
  if(!ORD.key||!$('#ordroot')||!sheetOpen()||ORD.busy||(!force&&Date.now()-ORD.at<2000))return;ORD.busy=true;var key=ORD.key;
  fetch('/api/manual/quote?key='+encodeURIComponent(key)+'&lots='+ordLots()+(ordLimit()?'&limit='+ordLimit():''),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){ORD.busy=false;ORD.at=Date.now();if(ORD.key!==key)return;ORD.d=j.error?null:j;ORD.err=j.error||'';ordPaint()})
    .catch(function(){ORD.busy=false;ORD.at=Date.now();ORD.err='No reply from the server.';ORD.d=null;ordPaint()});
}
function ordRs(x){return x==null||!isFinite(x)?'–':'₹'+x.toLocaleString('en-IN',{maximumFractionDigits:x<100?2:0})}
function ordPx(x){return x==null||!(x>0)?'–':x.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:4})}
function ordPaint(){
  if(!$('#ordroot'))return;var d=ORD.d,go=$('#ordgo');
  [].forEach.call(document.querySelectorAll('[data-ordside]'),function(b){b.classList.toggle('on',b.getAttribute('data-ordside')===ORD.side)});
  [].forEach.call(document.querySelectorAll('[data-ordtype]'),function(b){b.classList.toggle('on',b.getAttribute('data-ordtype')===ORD.type)});
  var lim=ORD.type==='LIMIT';$('#ordlimitbox').style.display=lim?'':'none';
  if(!d){$('#ordhead').textContent=ORD.err||'Loading prices…';$('#ordquote').innerHTML='';$('#ordest').textContent='';go.disabled=true;go.textContent='Place paper order';return}
  var c=d.contract,q=d.quote||{},cash=c.kind==='EQ',est=ORD.side==='BUY'?d.buy:d.sell,lots=d.lots;
  var sellBtn=document.querySelector('[data-ordside="SELL"]');sellBtn.disabled=cash;sellBtn.title=cash?'Cash shares can only be bought':'';if(cash&&ORD.side==='SELL'){ORD.side='BUY';return ordPaint()}
  $('#ordhead').innerHTML='<b style="color:var(--ink);font-size:17px">'+esc(c.sym)+'</b><br>'+(d.marketOpen?'Market open':'Market closed: orders fill only while it is open')+(c.expiry?' · expires '+esc(c.expiry):'')+(c.units>1?' · 1 lot = '+num(c.units,0)+(c.seg==='MCX_FO'||c.seg==='NCD_FO'?' price units':' shares'):'')+(d.underPrice?' · underlying '+ordPx(d.underPrice):'');
  $('#ordqtylbl').textContent=cash&&c.units===1?'Quantity (shares)':'Quantity (lots)';
  $('#ordquote').innerHTML='<div class="ordq"><div><small>Bid (you sell at)</small><b>'+ordPx(q.bid)+'</b></div><div><small>Last</small><b>'+ordPx(q.ltp)+'</b></div><div><small>Ask (you buy at)</small><b>'+ordPx(q.ask)+'</b></div></div>';
  /* an estimate made for another limit price must not be sent: wait for the matching one */
  var lp=ordLimit(),stale=lim&&(!lp||d.limit!==lp),ok=d.marketOpen&&!stale&&est&&est.price!=null,short=ok&&est.margin+est.fee>est.free;
  $('#ordest').innerHTML=est&&est.price!=null?'Estimated: trade value '+ordRs(est.value)+' · set aside '+ordRs(est.margin)+' · charges '+ordRs(est.fee)+'<br>Free in your account '+ordRs(est.free)+(short?' <b class="neg2">· not enough for this order</b>':'')+(lim&&!stale?'<br>'+(est.resting?'Will wait until the price reaches '+ordPx(lp)+', or expire at the close.':'Your limit is already reachable: it fills at once at about '+ordPx(est.price)+'.'):''):d.marketOpen&&!lim?'No live price on this side right now.':'';
  go.disabled=!ok||short||ORD.sending;var what=ORD.side+' '+lots+(cash&&c.units===1?' share':' lot')+(lots===1?'':'s');
  go.textContent=ORD.sending?'Sending…':ok?(lim&&est.resting?'Place limit: '+what+' at '+ordPx(lp):what+' at about '+ordPx(est.price)):lim&&!lp?'Enter a limit price':'Place paper order';
}
function ordPost(path,body,done,fail){
  var tk=labToken();if(!tk){fail('');return}
  fetch(path,{method:'POST',headers:{'x-admin-token':tk,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){if(r.status===401){try{sessionStorage.removeItem('pbtoken')}catch(e){}}
    return r.json().then(function(j){if(!r.ok||!j.ok)fail(r.status===401?'Wrong or missing admin token (ADMIN_TOKEN on Render).':(j.error||'The server refused ('+r.status+').'));else done(j)})}).catch(function(){fail('No reply from the server. Check Trades before trying again.')});
}
function ordRefreshAll(){LED.busy=false;ledLoad(true);PRO.fundsAt=0;if(ui.tab==='acct'&&LAB.acct)acctLoad(LAB.acct,true)}
function ordSend(){
  if(ORD.sending||!ORD.d)return;ORD.sending=true;$('#ordmsg').textContent='';ordPaint();
  var body={key:ORD.d.contract.key,side:ORD.side,lots:ordLots(),type:ORD.type,limit:ORD.type==='LIMIT'?$('#ordlimit').value:null,stop:$('#ordstop').value,target:$('#ordtgt').value,tag:$('#ordtag').value,why:$('#ordwhy').value};
  ordPost('/api/manual/order',body,function(j){ORD.sending=false;ORD.key=null;closeDrawer();say(j.order?'Limit order waiting: '+j.order.side+' '+j.order.symbol+' at '+ordPx(j.order.limit):(j.trade.side==='BUY'?'Bought ':'Sold ')+j.trade.symbol+' at '+ordPx(j.trade.entry));ordRefreshAll()},
    function(m){ORD.sending=false;if($('#ordmsg'))$('#ordmsg').textContent=m;ordPaint()});
}
/* limit orders that have not filled yet */
function ordersCard(list){
  if(!list||!list.length)return '';
  return '<div class="card"><h2>Waiting limit orders · '+list.length+'</h2>'+list.map(function(o){return '<div class="pos"><div class="row"><b>'+esc(o.side)+' '+esc(o.symbol)+'</b><span class="num">limit '+ordPx(o.limit)+'</span></div><div class="sub num">'+o.qty+(o.lotSize?' lot'+(o.qty===1?'':'s')+' × '+o.lotSize:'')+(o.stop!=null?' · stop '+ordPx(o.stop):'')+(o.target!=null?' · target '+ordPx(o.target):'')+' · held '+ordRs(o.held)+' · placed '+istMs(o.ts)+'</div><div class="fbtns"><button type="button" data-ocancel="'+o.id+'">Cancel order</button></div></div>'}).join('')+'<div class="hint">Day orders: unfilled ones are removed at the close.</div></div>';
}
function ordCancel(id){
  if(!window.confirm('Cancel this waiting order?'))return;
  ordPost('/api/manual/cancel',{id:id},function(){say('Order cancelled');ordRefreshAll()},function(m){if(m)say(m,'bad');ordRefreshAll()});
}
function ordEdit(key){
  var t=ledFind(key);if(!t)return;LED.open=null;ORD={key:null};var id=+String(key).split(':')[2];
  drawer('<div id="ordedit" data-id="'+id+'"><div class="sub" style="margin-top:8px"><b style="color:var(--ink);font-size:17px">'+esc(t.name)+'</b><br>'+(t.side==='SHORT'?'Sold':'Bought')+' at '+ordPx(t.entry)+' · now '+ordPx(t.price)+'</div><div class="ordf"><div class="ordrow"><label>Stop-loss price (empty = none)<input id="edstop" type="number" inputmode="decimal" step="any" value="'+(t.stop!=null?t.stop:'')+'"></label><label>Target price (empty = none)<input id="edtgt" type="number" inputmode="decimal" step="any" value="'+(t.target!=null?t.target:'')+'"></label></div><label>Your reason<textarea id="edwhy" maxlength="400">'+esc(t.why||'')+'</textarea></label><div id="edmsg" class="neg2" role="alert"></div><button type="button" class="ordgo" id="edsave">Save</button></div></div>');
}
setInterval(function(){ordLoad(false)},700);
document.addEventListener('input',function(e){if(e.target&&(e.target.id==='ordlots'||e.target.id==='ordlimit')){ORD.at=0;ordPaint();ordLoad(true)}});
document.addEventListener('click',function(e){var t=e.target,x;if(!t.closest)return;
  if((x=t.closest('[data-order]'))){e.preventDefault();e.stopPropagation();ordOpen(x.getAttribute('data-order'));return}
  if((x=t.closest('[data-tedit]'))){e.preventDefault();e.stopPropagation();ordEdit(x.getAttribute('data-tedit'));return}
  if((x=t.closest('[data-ordside]'))){ORD.side=x.getAttribute('data-ordside');ordPaint();return}
  if((x=t.closest('[data-ordtype]'))){ORD.type=x.getAttribute('data-ordtype');var li=$('#ordlimit');if(ORD.type==='LIMIT'&&li&&!li.value&&ORD.d&&ORD.d.quote&&ORD.d.quote.ltp>0)li.value=ORD.d.quote.ltp;ordPaint();ordLoad(true);return}
  if((x=t.closest('[data-ocancel]'))){e.preventDefault();e.stopPropagation();ordCancel(+x.getAttribute('data-ocancel'));return}
  if(t.closest('#ordgo')){ordSend();return}
  if(t.closest('#ordchart')){var k=ORD.key;ORD.key=null;closeDrawer();LAB.ch.sym=k;LAB.ch.data=null;goTab('charts');try{chLoad(true)}catch(er){}return}
  if(t.closest('#chtrade')){ordOpen(LAB.ch.sym);return}
  if(t.closest('#edsave')){var r=$('#ordedit');if(!r)return;ordPost('/api/manual/update',{id:+r.getAttribute('data-id'),stop:$('#edstop').value,target:$('#edtgt').value,why:$('#edwhy').value},function(){closeDrawer();say('Saved');ordRefreshAll()},function(m){if($('#edmsg'))$('#edmsg').textContent=m})}
},true);

/* ---------- one trade, everything known about it ---------- */
var EXITRULE={trendvote:'The trend vote falls to 4 of 14 or lower (checked at the daily close)',libvote:'The library vote falls to 30% or lower (daily close)',breakout:'Price closes below the 10-candle low',trend:'The fast average crosses below the slow one',donchian55:'Price closes below the 20-candle low',core:'Price closes more than 1.5% below its 200-candle average',trendhold:'Price closes below its 200-candle average',meanrev:'Price returns to its middle band, or RSI recovers above 55'};
/* manual exit of one trade: confirm, ask for the admin token, let the server decide whether a real price is available */
function exitBlock(t){
  var x=LED.exit&&LED.exit.key===t.key?LED.exit:{},why=t.cantExit;
  return (t.manual?'<div class="texit"><button type="button" class="ordgo" data-tedit="'+esc(t.key)+'">Change stop / target</button></div>':'')+'<div class="texit"><button class="danger" data-texit="'+esc(t.key)+'"'+(x.busy||why?' disabled':'')+'>'+(x.busy?'Closing…':'Exit this trade now')+'</button>'+
    (x.msg?'<div class="neg2" role="alert">'+esc(x.msg)+'</div>':'')+
    '<div class="hint">'+(why?'Not possible right now: '+esc(why):'Fills at the latest price the bot has'+(t.priceAge!=null?' ('+t.priceAge+'s old)':'')+', with slippage and fees. The bot may buy this symbol again after its cool-down.')+'</div></div>';
}
function exitTrade(key){
  var t=ledFind(key);if(!t||!ledIsOpen(t)||(LED.exit&&LED.exit.busy))return;
  if(!window.confirm('Exit '+(t.side==='SHORT'?'SELL':'BUY')+' '+tName(t.name)+' now?\n\nLatest price '+tPx(t.cur,t.price)+'\nProfit / loss about '+tMoney(t.cur,t.pnl)+' before the exit costs.\n\nThis cannot be undone.'))return;
  var tk=labToken();if(!tk)return;
  LED.exit={key:key,busy:true};tradeSheetPaint();
  var fail=function(m){LED.exit={key:key,msg:m};ledLoad(true);tradeSheetPaint()};
  fetch('/api/trade/close',{method:'POST',headers:{'x-admin-token':tk,'Content-Type':'application/json'},body:JSON.stringify({key:key})}).then(function(r){
    if(r.status===401){try{sessionStorage.removeItem('pbtoken')}catch(e){}}
    return r.json().then(function(j){if(!r.ok||!j.ok){fail(r.status===401?'Wrong or missing admin token (ADMIN_TOKEN on Render).':(j.error||'The server refused ('+r.status+').'));return}
      LED.exit=null;say('Closed '+tName(j.trade.name)+' · '+tMoney(j.trade.cur,j.trade.pnl));LED.busy=false;ledLoad(true);PRO.fundsAt=0;if(LAB.acct)acctLoad(LAB.acct,true);if(t.kind==='lab')labFetch()});
  }).catch(function(){fail('No reply from the server. Check the trade list before trying again.')});
}
function sheetOpen(){var d=$('#drw');return !!(d&&d.classList.contains('on'))}
function openTrade(k){LED.open=k;LED.sheetH=null;try{if(!(history.state&&history.state.tsheet))history.pushState({tsheet:1},'')}catch(e){}drawer('<div class="skel" style="height:220px;margin-top:12px"></div>');tradeSheetPaint();ledLoad(!ledFind(k))}
function closeTrade(){LED.open=null;closeDrawer()}
window.addEventListener('popstate',function(){if(LED.open){LED.open=null;closeDrawer()}});
function chartSym(t){
  if(t.chart)return t.chart;if(t.kind==='lab')return t.symbol;if(t.acct==='instocks'||t.acct==='india')return t.symbol+'.NS';if(t.acct==='gstocks'||t.acct==='macro'||t.acct==='crypto')return t.symbol;
  return {NIFTY_50:'^NSEI',NIFTY_BANK:'^NSEBANK',NIFTY:'^NSEI',BANKNIFTY:'^NSEBANK'}[t.symbol]||null;
}
function tradeSheetPaint(){
  if(!LED.open)return;if(LED.sheetH!==null&&!sheetOpen()){LED.open=null;return}
  var t=ledFind(LED.open),body=$('#drwb');if(!body)return;
  if(!t){if(LED.d||LED.err){var m='<div class="row"><b>Trade</b><button id="drwx" style="min-height:36px">Close ✕</button></div><div class="sub" style="margin-top:12px">'+esc(LED.err||'This trade is no longer in the recent list.')+'</div>';if(LED.sheetH!==m){LED.sheetH=m;body.innerHTML=m}}return}
  var open=ledIsOpen(t),c=t.pnl>0?'pos2':t.pnl<0?'neg2':'',f=t.features||{},rows=[],none='<span class="mut">not recorded</span>';
  var row=function(k,v){rows.push('<div class="tkv"><span>'+k+'</span><b>'+(v==null||v===''||v==='–'?none:v)+'</b></div>')},head=function(x){rows.push('<h4 class="tsec">'+x+'</h4>')};
  head('Position');row('Account',esc(t.acctName));row('Status',open?'Open':'Closed');if(t.strategy)row(t.manual?'Idea tag':'Strategy',esc(tStrat(t.strategy)));row('Quantity',esc(tQty(t)));
  row(t.margin!=null?'Margin blocked':'Amount invested',t.notional!=null?(t.cur+num(t.notional,2)):null);
  head('Prices');row('Entry',tPx(t.cur,t.entry));row(open?'Current':'Exit',tPx(t.cur,open?t.price:t.exit));row('Stop',t.stop!=null?tPx(t.cur,t.stop):null);
  row('Price target',t.manual&&t.target==null?'none set':t.noTarget?'none: this trade exits on its stop or signal':t.target==null?(t.kind==='lab'?'none: this trade exits on its stop':null):tPx(t.cur,t.target));
  if(!open&&t.stop!=null&&t.entry)row('Move captured',tPct((t.side==='SHORT'?-1:1)*(t.exit/t.entry-1)));
  head('Result');row(open?'Profit / loss now':'Net profit / loss','<span class="'+c+'">'+tMoney(t.cur,t.pnl)+(t.pnlPct!=null?' ('+tPct(t.pnlPct)+')':'')+'</span>');
  if(t.gross!=null)row('Before fees',tMoney(t.cur,t.gross));row(open?'Fees paid so far':'Fees and charges',t.fees!=null?t.cur+num(t.fees,2):null);
  row('Planned risk (1R)',t.risk!=null?t.cur+num(t.risk,2):null);row('Result in R',t.r!=null&&isFinite(t.r)?(t.r>0?'+':'')+t.r.toFixed(2)+'R':null);
  if(t.mfeR!=null){row('Best point reached','+'+t.mfeR.toFixed(2)+'R');row('Worst point reached','−'+Math.abs(t.maeR).toFixed(2)+'R')}
  if(open){head('How this trade will close');
    if(t.stop!=null&&t.price)row(t.stop0!=null&&t.stop>t.stop0*1.0001?'Trailing stop now':'Stop now',tPx(t.cur,t.stop)+' ('+Math.abs((t.price-t.stop)/t.price*100).toFixed(1)+'% away)');
    if(t.stop0!=null&&Math.abs(t.stop-t.stop0)>Math.abs(t.stop0)*0.0001)row('Stop at entry',tPx(t.cur,t.stop0)+' (has moved '+(t.stop>t.stop0?'up':'down')+')');
    var rule=t.kind==='lab'?(t.target==null?'The stop, which follows the price and only moves in your favour':'Stop or target')+(t.book==='IN'?', or the 15:15 close':', or after 48 candles (12 hours)')+(t.acct==='B'?', or an early exit by the LLM':''):t.acct==='fno'?(t.noTarget?'The stop, a trend change, or contract expiry':'Stop or target value, a trend change, or expiry'):EXITRULE[t.strategy];
    if(rule)row('Or when',esc(rule));if(t.vote!=null)row(t.strategy==='libvote'?'Library vote now':'Trend vote now',t.strategy==='libvote'?Math.round(t.vote*100)+'%':Math.round(t.vote*14)+' of 14');}
  head('Time (IST)');row('Opened',tWhen(t.openTs));if(!open)row('Closed',tWhen(t.closeTs));row(open?'Held so far':'Held for',t.openTs?tDur((open?Date.now():t.closeTs)-t.openTs):null);
  head('Why');row('Why it was opened',t.why?esc(t.why):null);if(!open)row('Why it was closed',t.exitReason?esc(t.exitReason):null);
  if(t.conf!=null)row('Signal confidence',Math.round(t.conf*100)+'%');if(t.regime)row('Trend at entry',esc(t.regime));
  if(t.features){head('Market at entry');if(f.regime)row('Regime',esc(tName(f.regime)));if(f.rsi!=null)row('RSI (14)',(+f.rsi).toFixed(1));if(f.adx!=null)row('Trend strength (ADX)',(+f.adx).toFixed(1));if(f.atrPct!=null)row('Typical candle range (ATR)',(+f.atrPct).toFixed(2)+'%');if(f.vsEma20!=null)row('Distance from 20-candle average',(+f.vsEma20).toFixed(2)+' ATR');if(t.costR!=null)row('Expected costs',t.costR+'R')}
  if(t.model)row('Model',esc(t.model));if(t.lessons&&t.lessons.length)row('Lessons used',esc(t.lessons.join(', ')));
  var legs='';if(t.legs)legs='<h4 class="tsec">Legs</h4>'+t.legs.map(function(l){return '<div class="tkv"><span>'+esc(l.act+' '+(l.what||(l.kind==='FUT'?'FUT':l.K+' '+l.kind))+(l.exp?' · '+l.exp:''))+'</span><b class="num">'+num(l.inPx,2)+' → '+(l.outPx==null?'–':num(l.outPx,2))+'</b></div>'}).join('');
  else if(t.legsText)legs='<h4 class="tsec">Legs</h4><div class="sub">'+esc(t.legsText)+'</div>';
  var cs=chartSym(t),old=!t.why&&t.kind==='book';
  var h='<div class="row"><span class="tn"><i class="tside '+(t.side==='SHORT'?'s':t.side==='LONG'?'l':'')+'">'+esc(t.side==='LONG'?'BUY':t.side==='SHORT'?'SELL':'SPREAD')+'</i><b style="font-size:17px">'+esc(tName(t.name))+'</b></span><button id="drwx" style="min-height:36px">Close ✕</button></div>'+
    '<div class="tbig '+c+'">'+tMoney(t.cur,t.pnl)+'<small> '+tPct(t.pnlPct)+'</small></div>'+rows.join('')+legs+
    (old?'<div class="hint" style="margin-top:10px">Trades opened before this update did not save their entry reason, so it cannot be shown for them.</div>':'')+
    (open?exitBlock(t):'')+
    '<div class="fbtns" style="margin-top:14px">'+(cs?'<button data-tchart="'+esc(cs)+'">Open chart</button>':'')+'<button '+(t.kind==='lab'?'data-tab="bot" data-bot="'+esc(t.acct)+'" data-botmk-go="'+t.book+'"':'data-tab="acct" data-acct="'+esc(t.acct)+'"')+'>Open account</button></div>';
  if(LED.sheetH!==h){LED.sheetH=h;var sc=body.parentNode?body.parentNode.scrollTop:0;body.innerHTML=h;if(body.parentNode)body.parentNode.scrollTop=sc}
}
(function(){var st=document.createElement('style');st.textContent=
'.tseg{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:var(--chip);border:1px solid var(--line);border-radius:12px;padding:4px;margin:4px 0 10px}.tseg button{border:0;background:none;color:var(--ink2);font:inherit;font-weight:700;min-height:40px;border-radius:9px}.tseg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.25)}.tseg span{font-weight:500;opacity:.75}'+
'.tby{padding:6px 12px 10px;margin:0 0 10px}.tby h3{margin:8px 0 2px;font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:var(--ink2)}.tbr{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:6px 0;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:inherit;text-align:left}.tbr .m{flex:1;min-width:0}.tbr .m b,.tbr .m small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tbr .m small{color:var(--ink2);font-size:12px}.tbr .r{text-align:right;font-variant-numeric:tabular-nums}.tbr .r b{display:block}.tbidle{padding:6px 0}.tfoot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 2px 6px}.tfoot .bpback{flex:0 0 auto}'+
'.tfil{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:8px;margin:4px 0 6px}.tfil select,.tfil input{min-width:0;min-height:40px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;font-size:16px;padding:6px 10px}'+
'.tday{font-size:12px;font-weight:700;color:var(--ink2);margin:12px 2px 6px}'+
'.trow{display:flex;gap:10px;justify-content:space-between;width:100%;text-align:left;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);font:inherit;padding:11px 12px}.trow:first-child{border-top:0}.trow:active{background:var(--chip)}.trow .tl{min-width:0;flex:1}.trow small{display:block;font-size:12px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.trow .tr{flex:0 0 auto;text-align:right}.trow .tr b{display:block;font-size:15px;font-variant-numeric:tabular-nums}.trow .tr small.pos2{color:'+POS+'}.trow .tr small.neg2{color:'+NEG+'}'+
'.tn{display:flex;align-items:center;gap:7px;min-width:0}.tn b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tside{flex:0 0 auto;font-style:normal;font-size:10px;font-weight:800;border-radius:5px;padding:2px 5px;background:var(--chip);color:var(--ink2)}.tside.l{background:rgba(42,120,214,.18);color:#3b8ae6}.tside.s{background:rgba(213,94,0,.18);color:#e0720f}'+
'.tbig{font-size:28px;font-weight:800;font-variant-numeric:tabular-nums;margin:10px 0 2px}.tbig small{font-size:14px;font-weight:650}.tsec{margin:16px 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--ink2)}.tkv{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-top:1px solid var(--line);font-size:13.5px}.tkv span{color:var(--ink2);flex:0 0 auto;max-width:55%}.tkv b{font-weight:600;text-align:right;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}'+
'.texit{margin-top:18px;display:grid;gap:8px}.texit .danger{min-height:46px;font-weight:800;border-radius:12px;border:1px solid #e0720f;background:rgba(224,114,15,.14);color:#ffa04d;font-size:15px}.texit .danger:disabled{opacity:.45}'+
'button.pos{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:none;border-left:0;border-right:0;border-bottom:0}';
document.head.appendChild(st)})();

/* ================= Home: what you own, what needs attention, what is happening ================= */
function capitalHtml(){
  var F=PRO.funds,B=F&&F.books?F.books.filter(function(b){return b.slot!=='manual'&&!b.practice&&b.ready&&b.equity>0}):[];if(!B.length)return '';
  return '<div class="acsec"><h3>Capital in use</h3><span>paper books</span></div><div class="card hud">'+B.map(function(b){var use=Math.max(0,Math.min(1,1-b.cash/b.equity)),full=use>=0.92;
    return '<button class="hudr'+(full?' full':'')+'" data-tab="acct" data-acct="'+esc(b.slot)+'" style="width:100%;text-align:left;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;font:inherit;min-height:0"><b>'+esc(slotShort(b.label))+'</b><span>'+Math.round(use*100)+'% · '+(b.open||0)+' open · '+money(b.currency,Math.max(0,b.cash))+' free</span><i class="hudm"><i style="width:'+(use*100).toFixed(1)+'%"></i></i></button>'}).join('')+
    '<div class="hint" style="margin-top:6px">An account near 100% cannot buy a new signal until a position closes. Open a position to exit it yourself, or set an invested limit in the account\'s Settings.</div></div>';
}
function attention(){
  var a=[],L=LAB.d,F=PRO.funds;
  if(F&&F.books)F.books.forEach(function(b){if(b.practice)return;if(!b.ready)a.push(['warn',slotShort(b.label)+' is not running','acct',b.slot]);else if(b.halted)a.push(['crit',slotShort(b.label)+' halted by its drawdown limit','acct',b.slot])});
  if(L&&L.llm){if(!L.llm.configured)a.push(['warn','LLM bots have no API key — only rule bots trade','lab']);else if(L.llm.paused)a.push(['warn','LLM bots are paused','lab'])}
  var U=PRO.feeds&&PRO.feeds.upstox;if(U&&U.configured&&U.tokenRejected)a.push(['crit','India broker feed token was rejected','system']);
  var Y=PRO.feeds&&PRO.feeds.yahoo;if(Y&&Y.cooling>0)a.push(['warn','Yahoo data is rate-limited for '+Y.cooling+'s','system']);
  return a;
}
homePaint=function(){
  var el=$('#homeroot');if(!el)return;if(scrolling()){DIRTY.home=1;return}
  if(!PRO.fundsBusy&&(!PRO.funds||Date.now()-(PRO.fundsAt||0)>10000)&&!liveFresh()){PRO.fundsBusy=true;jf('/api/funds').then(function(j){PRO.funds=j;PRO.fundsAt=Date.now();PRO.fundsBusy=false;if(ui.tab==='home')homePaint()}).catch(function(){PRO.fundsBusy=false})}
  posFetch();wlFetch();
  var all=accounts(),T={},h='',c0=nseClock();all.forEach(function(a){if(a.eq==null||a.kind!=='BOOK')return;   /* paper books only: AI Lab bots test copies of the same signals */var t=T[a.cur]||(T[a.cur]={e:0,s:0,n:0,a:[]});t.e+=a.eq;t.s+=a.start;t.n++;t.a.push(a)});
  h+='<div class="actot">'+(Object.keys(T).length?Object.keys(T).map(function(c){var t=T[c],pl=t.e-t.s;return '<button class="x" data-tab="bots" data-acmk-go="'+(c==='₹'?'IN':'USD')+'" style="text-align:left;font:inherit;color:inherit"><div class="k">Paper books in '+(c==='₹'?'rupees':'dollars')+' · '+t.n+'</div><div class="v">'+money(c,t.e)+'</div><div class="p '+plCls(pl)+'">'+(pl>=0?'+':'−')+c+num(Math.abs(pl),Math.abs(pl)<100?2:0)+' · return '+plPct(wpct(t.a))+'</div></button>'}).join(''):'<div class="skel" style="height:90px"></div><div class="skel" style="height:90px"></div>')+'</div>';
  h+='<div class="chips" style="margin:0 0 12px"><span class="cp"><span class="dot '+(c0.open?'on':'warn')+'" style="margin:0"></span>India '+(c0.open?'open':'closed')+'</span><span class="cp"><span class="dot on" style="margin:0"></span>Crypto 24×7</span><span class="cp"><span class="dot '+(liveFresh()?'on':'warn')+'" style="margin:0"></span>'+(liveFresh()?'Live updates':'Updating every few seconds')+'</span></div>';
  h+=capitalHtml();
  var at=attention();
  if(at.length)h+='<div class="acsec"><h3>Needs attention</h3><span>'+at.length+'</span></div><div class="aclist">'+at.map(function(x){return '<button class="acr" data-tab="'+x[2]+'"'+(x[3]?' data-acct="'+esc(x[3])+'"':'')+'><span class="dot '+x[0]+'" style="margin:0 4px"></span><span class="m"><b style="white-space:normal">'+esc(x[1])+'</b></span><span class="chev">›</span></button>'}).join('')+'</div>';
  ledLoad(false);var ps=LED.d?LED.d.open.slice().sort(function(a,b){return Math.abs(b.pnlPct||0)-Math.abs(a.pnlPct||0)}).slice(0,5):[];
  h+='<div class="acsec"><h3>Biggest movers you hold</h3><button class="bpback" data-tab="activity" style="padding:0">All '+(LED.d?LED.d.open.length:'')+' ›</button></div><div class="aclist">'+(ps.length?ps.map(tradeRow).join(''):'<div class="sub" style="padding:14px">'+(LED.d?'No open positions right now.':LED.err?esc(LED.err):'Loading…')+'</div>')+'</div>';
  var L=LAB.d,best=null,worst=null;all.forEach(function(a){if(a.pct==null)return;if(!best||a.pct>best.pct)best=a;if(!worst||a.pct<worst.pct)worst=a});
  if(best&&worst&&best!==worst)h+='<div class="acsec"><h3>Leaders</h3><button class="bpback" data-tab="bots" style="padding:0">All accounts ›</button></div><div class="aclist">'+acRow(best)+acRow(worst)+'</div>';
  var px=LAB.px;
  h+='<div class="acsec"><h3>Watchlist</h3><button class="bpback" data-tab="charts" style="padding:0">Charts ›</button></div><div class="card wl" style="padding:4px 12px">'+(px&&px.length?px.slice(0,10).map(function(p){var up=p.chg>0,dn=p.chg<0;return '<div class="it" data-wl="'+esc(p.sym)+'"><div class="nm"><b>'+esc(p.name)+'</b><small>'+esc(p.sym)+' · '+(p.open?'open':'closed')+'</small></div><div class="px"><b>'+esc(p.cur)+num(p.price,p.price<100?2:0)+'</b><span class="'+(up?'pos2':dn?'neg2':'')+'">'+(p.chg==null?'–':(up?'▲ +':dn?'▼ −':'')+Math.abs(p.chg*100).toFixed(2)+'%')+'</span></div></div>'}).join(''):'<div class="skel" style="height:90px"></div>')+'</div>';
  h+=foldWrap('health','System health · data feeds, LLM, vault, Telegram','<div class="card">'+(PRO.feeds?healthRows():'<div class="skel" style="height:120px"></div>')+'</div>');
  var V=PRO.bt&&PRO.bt.result&&PRO.bt.result.verdict;
  h+='<button class="fundlink" data-tab="bt" style="margin-top:12px">Backtest: '+(V?'no strategy has a proven edge yet — see why':'see which strategies survive real costs')+' <span>→</span></button>';
  if(el.__h===h&&el.firstElementChild)return;el.__h=h;setHTML(el,h);
};
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-acmk-go]');if(x){APP.acmk=x.getAttribute('data-acmk-go');APP.acty='ALL'}},true);

/* ================= AI Lab: secondary sections fold away (state kept across live redraws) ================= */
LAB.fold=LAB.fold||{};
function foldWrap(id,title,html){return '<details class="fold" data-fold="'+id+'"'+(LAB.fold[id]?' open':'')+'><summary>'+title+'</summary>'+html+'</details>'}
document.addEventListener('toggle',function(e){var d=e.target;if(d&&d.getAttribute&&d.getAttribute('data-fold'))LAB.fold[d.getAttribute('data-fold')]=d.open},true);
(function(){var a=labScan,b=labTg,c=labDecisions,d=labLessons;LAB.rawLessons=d;
  labScan=function(D){return foldWrap('scan','Live market scan',a(D))};labTg=function(D){return foldWrap('tg','Telegram channel follower (bot D)',b(D))};labDecisions=function(D){return foldWrap('dec','Decision log, all bots',c(D))};labLessons=function(D){return foldWrap('les','Lessons learned (bot C)',d(D))};
  var _lp=labPositions;labPositions=function(D){return foldWrap('lpos','Open positions and recent trades, all bots',_lp(D))};
})();

/* ================= Visual polish: one calm broker-style look across pages ================= */
(function(){var st=document.createElement('style');st.textContent=
'#view .card{border-radius:16px}#view .card h2{font-size:12.5px;letter-spacing:.4px;color:var(--ink2);font-weight:700}'+
'.acsec h3{text-transform:none;font-size:15px;letter-spacing:0;font-weight:750;color:var(--ink)}'+
'.actot .x{display:block;width:100%;cursor:pointer}'+
'details.fold{border:1px solid var(--line);border-radius:16px;background:var(--card);margin-top:8px;overflow:hidden}details.fold>summary{list-style:none;cursor:pointer;padding:14px;font-weight:700;font-size:14px;display:flex;justify-content:space-between;align-items:center}details.fold>summary::-webkit-details-marker{display:none}details.fold>summary:after{content:"＋";color:var(--ink2);font-weight:500}details.fold[open]>summary:after{content:"－"}details.fold>.card,details.fold>div>.card{border:0;border-top:1px solid var(--line);border-radius:0;margin:0!important}'+
'.fundlink{width:100%}.bpback{cursor:pointer}'+
(SERVER?'#ctrl #pp,#ctrl #ca,#ctrl #rs{display:none!important}#ctrl .msel select{font-weight:650}':'');document.head.appendChild(st)})();
/* ================= Look: a dark "trading terminal" theme (and a crisp light one). Loaded last so it restyles every screen. ================= */
(function(){
var dark='--bg:#050a13;--card:#0a1322;--ink:#e9f4ff;--ink2:#9fb6d0;--mut:#728aa8;--line:#1a2c47;--grid:#12213a;--chip:#0f1e35;--acc:#27d3f5;--acc2:#7c6cff;--glow:rgba(39,211,245,.20);--wash:rgba(39,211,245,.055);--glass:rgba(7,14,26,.82)';
var light='--bg:#eef3f9;--card:#ffffff;--ink:#0b1626;--ink2:#47607d;--mut:#6f86a1;--line:#d5e0ec;--grid:#e6edf5;--chip:#e8eff7;--acc:#0786b0;--acc2:#5546d6;--glow:rgba(7,134,176,.16);--wash:rgba(7,134,176,.05);--glass:rgba(255,255,255,.86)';
var st=document.createElement('style');st.id='fxtheme';st.textContent=[
':root{'+light+'}',':root[data-theme=dark]{'+dark+'}','@media(prefers-color-scheme:dark){:root:not([data-theme=light]){'+dark+'}}',
'body{background-color:var(--bg);background-image:radial-gradient(900px 420px at 85% -10%,var(--glow),transparent 70%),radial-gradient(700px 380px at -10% 12%,rgba(124,108,255,.12),transparent 70%),linear-gradient(var(--wash) 1px,transparent 1px),linear-gradient(90deg,var(--wash) 1px,transparent 1px);background-size:auto,auto,32px 32px,32px 32px;background-attachment:fixed}',
/* panels */
'#view .card,.card,.kpi,.bpt,.actot .x,.hc,.aclist,.bcard,.slotc,.fa,details.fold,#sbsum,.texit+*{background:linear-gradient(155deg,var(--wash),transparent 46%),var(--card);border-color:var(--line);box-shadow:0 1px 0 rgba(255,255,255,.03) inset,0 10px 28px -18px rgba(0,0,0,.65)}',
'.card,.actot .x,.hc{position:relative}',
'.card:before,.actot .x:before,.hc:before{content:"";position:absolute;left:16px;right:55%;top:-1px;height:1px;background:linear-gradient(90deg,var(--acc),transparent);opacity:.75;pointer-events:none}',
'#view .card h2,.sect h3{display:flex;align-items:center;gap:8px;text-transform:uppercase;letter-spacing:1.1px;font-size:11.5px}',
'#view .card h2:before{content:"";width:3px;height:12px;border-radius:2px;background:linear-gradient(var(--acc),var(--acc2));box-shadow:0 0 8px var(--acc)}',
'.acsec h3{letter-spacing:.2px}.acsec h3:after{content:"";display:inline-block;width:26px;height:2px;margin-left:8px;vertical-align:middle;background:linear-gradient(90deg,var(--acc),transparent)}',
/* numbers read like instruments */
'.actot .v,.tbig,.bpt .v,.hc .big,.kpi .v,.mid.num,.chq .num{letter-spacing:-.4px;font-variant-numeric:tabular-nums;text-shadow:0 0 18px var(--glow)}',
'.actot .k,.bpt .k,.kpi .l,.lbl{text-transform:uppercase;letter-spacing:.9px;font-size:10.5px}',
/* header and navigation as glass */
'#topbar,#bnav{background:var(--glass);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3)}',
'#topbar{border-bottom:1px solid var(--line);box-shadow:0 1px 0 var(--glow)}#bnav{border-top:1px solid var(--line);box-shadow:0 -8px 24px -16px var(--glow)}',
'#appbar .logo,.sbh .logo{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#03111c;box-shadow:0 0 16px var(--glow),0 0 0 1px rgba(255,255,255,.12) inset}',
'#appbar b{letter-spacing:.6px}#appbar small .dot.on{box-shadow:0 0 0 0 var(--acc);animation:fxping 2s infinite}@keyframes fxping{0%{box-shadow:0 0 0 0 rgba(12,200,110,.55)}70%{box-shadow:0 0 0 7px rgba(12,200,110,0)}100%{box-shadow:0 0 0 0 rgba(12,200,110,0)}}',
'#bnav button.on,#bnav button[aria-current=page]{color:var(--acc)}#bnav button.on svg{filter:drop-shadow(0 0 6px var(--acc));stroke:var(--acc)}#bnav button.on:before,#bnav button[aria-current=page]:before{background:linear-gradient(90deg,var(--acc),var(--acc2))}',
/* selected controls */
'#subnav button.on,.acfil button.on,.bpsub button.on,.seg button.on,.chbar button.on,.chpanel button.on,.tabs button.on,button.chip.on,.chbar .seg button.on{background:linear-gradient(135deg,var(--acc),var(--acc2));color:#03111c;border-color:transparent;box-shadow:0 0 14px var(--glow);font-weight:750}',
'.tseg{background:var(--chip)}.tseg button.on{background:linear-gradient(135deg,var(--wash),transparent),var(--card);box-shadow:0 0 0 1px var(--acc),0 0 16px var(--glow);color:var(--acc)}',
'button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--acc);outline-offset:1px}input:focus,select:focus{border-color:var(--acc)}',
/* lists and sheets */
'.trow,.acr{transition:background .15s}.trow:active,.acr:active{background:var(--wash)}',
'.tside.l{background:rgba(39,160,245,.16);color:#47b4ff;box-shadow:0 0 0 1px rgba(71,180,255,.35) inset}.tside.s{box-shadow:0 0 0 1px rgba(224,114,15,.4) inset}',
'#drw .sheet{background:linear-gradient(180deg,var(--wash),transparent 180px),var(--card);border-color:var(--line);box-shadow:0 -18px 50px -20px var(--glow)}',
/* capital meter */
'.hud{padding:12px 14px}.hudr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:8px 0;border-top:1px solid var(--line)}.hudr:first-of-type{border-top:0}.hudr b{font-size:13.5px}.hudr span{font-size:12px;color:var(--ink2);font-variant-numeric:tabular-nums;text-align:right}.hudm{grid-column:1/-1;height:6px;border-radius:4px;background:var(--chip);overflow:hidden}.hudm i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,var(--acc),var(--acc2));box-shadow:0 0 10px var(--acc)}.hudr.full .hudm i{background:linear-gradient(90deg,#f0a020,#eb6834);box-shadow:0 0 10px #eb6834}',
/* no accidental selection on touch screens: Android Chrome opens its search panel for selected or tapped page text */
'@media(pointer:coarse){html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}input,textarea,[contenteditable="true"]{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}}',
'@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}'
].join('\n');document.head.appendChild(st);
var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content','#050a13');
})();
APPREADY=true;(function(){var h=hashTab();if(h&&TABS.some(function(t){return t[0]===h}))ui.tab=h})();renderTabs();try{render()}catch(e){}
