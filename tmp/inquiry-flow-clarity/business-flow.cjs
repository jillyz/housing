const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const root=path.resolve(__dirname,'../../規格文件');
const directory=path.join(root,'流程圖');
const basename=path.join(directory,'跨機關查調機制-完整流程');
const nodes={};
function add(id,x,y,w,h,kind,lines){nodes[id]={id,x,y,w,h,kind,lines};}
function main(id,y,kind,lines,h=104){add(id,675,y,kind==='decision'?440:490,h,kind,lines);}
function side(id,direction,y,kind,lines,h=110){add(id,direction==='left'?195:1155,y,330,h,kind,lines);}
main('START',160,'terminal',['開始','機關送出案件查調請求'],88);
main('MARRIAGE',300,'action',['平台建立本次查調批次','查詢申請人婚姻'],96);
main('MARRIAGE_KNOWN',420,'decision',['婚姻資料是否明確？'],116);
side('MARRIAGE_UNKNOWN','left',420,'pending',['停止｜本批次待補正','申請人婚姻無法確認','暫不查社福／所得／財產'],132);
main('HAS_SPOUSE',560,'decision',['申請人有配偶？'],116);
side('NO_SPOUSE','left',560,'saved',['明確無配偶','不延伸配偶查調需求'],96);
main('SKIP_SPOUSE',700,'decision',['是否註記','「不查調配偶」？'],116);
side('SKIP_CONFIRMED','right',700,'saved',['記錄本次不查配偶','略過配偶本人及配偶全戶查調']);
main('ADD_SPOUSE',850,'action',['取得必要配偶資料','保留配偶所得查調需求'],98);
main('SCOPE',1040,'decision',['本次採哪種名單範圍？'],116);
side('CASE_ONLY','left',1180,'saved',['僅案件成員','不展開全戶','仍查基本戶役政']);
side('EXCLUSIVE','right',1180,'action',['全戶但寄居互斥'],82);
main('HOUSEHOLD',1240,'action',['取得申請人及必要配偶的現戶全戶','個人註記代碼只取 0＝現住人口','排除 1＝死亡、2＝除口','套用含寄居／寄居互斥規則'],136);
main('ROSTER',1405,'action',['彙整案件成員、配偶與戶籍現住人口','保留原成員，建立本案核對名單'],100);
main('ROSTER_READY',1550,'decision',['必要戶役政資料','已足以核對成員？'],140);
side('BATCH_PENDING','left',1550,'pending',['停止｜核對資料不足、待補正','保留已取得戶役政資料','不建立成員未完備通知'],132);
main('MEMBERS',1740,'decision',['成員核對是否通過？'],140);
side('MEMBER_NOTICE','right',1740,'pending',['成員未完備｜停止後續查調','保存差異、待辦及待寄通知','同一交易；每批次僅一次'],132);
main('ELIGIBLE',1950,'decision',['本案需要查這個人的','這項資料？'],140);
side('NOT_REQUIRED','left',1950,'saved',['未要求／未納入／不查配偶','不查調、不列待授權']);
side('INCLUSION_UNKNOWN','right',1950,'pending',['納入規則未定：待確認','該人／項目暫不查調']);
main('CONSENT',2130,'decision',['這項查調已取得','本人有效授權？'],140);
side('CONSENT_PENDING','left',2130,'pending',['待授權：該人該項不查','其他已授權者可繼續']);
main('INQUIRE',2300,'action',['執行這一人、這一項的查調','社福／所得／動產／不動產'],100);
main('SOURCE',2470,'decision',['來源查調成功','且必要資料可用？'],140);
side('SOURCE_FAILED','right',2470,'pending',['來源失敗／資料缺漏','保留原因及已取得資料','未取得的金額不當作 0'],126);
main('COLLECT',2660,'saved',['彙整所有人、所有項目的結果','已取得資料及未查／待辦狀態均留存'],100);
main('JUDGE',2830,'decision',['這項資格初判的資料','已足以判定？'],140);
side('UNDETERMINED','right',2830,'pending',['此項無法判定','保留缺授權／來源不足等原因','其他資料足夠的項目仍可判定'],126);
main('ASSESS',3000,'ready',['依資格標準作各項初判','所得、財產、自有住宅及所得級距'],100);
main('WORKBENCH',3160,'saved',['工作臺顯示各項結果與待辦','保存批次快照、歷次及閱覽紀錄'],100);
main('COMPLETE_GATE',3350,'decision',['全部應查結果皆可用，','且初判／級距皆完成？'],160);
side('NOT_COMPLETE','left',3350,'saved',['未達完整完成通知條件','不建立完成通知','保存結果、待辦及缺漏'],126);
main('COMPLETE_NOTICE',3520,'ready',['查調及初判完成','保存 COMPLETED 與待寄通知','同一交易；每批次僅一次'],126);
main('FINISH',3690,'terminal',['結束｜本批次處理完成','結果已保存，不等待寄信'],100);
main('NOTICE_QUEUE',3950,'notification',['待寄通知佇列','成員未完備／查調及初判完成','每批次一筆；不重複建立'],126);
main('SCHEDULE',4140,'notification',['每 10 分鐘彙整待寄事件','依機關＋完整有序收件清單分組','TO、CC 地址與順序皆相同才合併','每封最多 100 筆案件批次'],144);
main('SEND_EMAIL',4340,'notification',['寄送案件查調結果彙整 Email','TO：第一筆主承辦','CC：其餘主管／窗口','內含案件摘要及工作臺連結'],144);
main('EMAIL_RESULT',4540,'decision',['所有收件人','是否均已接受郵件？'],140);
side('RETRY_GATE','right',4540,'decision',['是否全部未接受，','屬暫時失敗且','尚未達 3 次嘗試？'],174);
main('SENT',4720,'ready',['SENT｜寄送成功','保存寄送時間及收件結果'],100);
side('RETRY_EMAIL','right',4760,'notification',['失敗後 30、60 分鐘重試','沿用原信件、TO／CC 及內容','不重新查調'],126);
side('MANUAL_REVIEW','right',4960,'pending',['失敗／部分成功／結果不明','停止整封自動重寄','保存原因，交人工核對'],126);
main('DELIVERY_SAVED',4960,'saved',['保存整封及逐收件人寄送結果','不重跑查調、不變更資格初判'],126);
main('NOTICE_END',5150,'terminal',['通知處理結束','寄送狀態與查調結果分開保存'],100);

const edges=[
 ['START','MARRIAGE'],['MARRIAGE','MARRIAGE_KNOWN'],
 ['MARRIAGE_KNOWN','MARRIAGE_UNKNOWN','不明'],['MARRIAGE_KNOWN','HAS_SPOUSE','明確'],
 ['HAS_SPOUSE','NO_SPOUSE','無配偶'],['HAS_SPOUSE','SKIP_SPOUSE','有配偶'],
 ['SKIP_SPOUSE','SKIP_CONFIRMED','是，不查'],['SKIP_SPOUSE','ADD_SPOUSE','否，照常查'],
 ['ADD_SPOUSE','SCOPE'],['NO_SPOUSE','SCOPE'],['SKIP_CONFIRMED','SCOPE'],
 ['SCOPE','CASE_ONLY','僅案件成員'],['SCOPE','HOUSEHOLD','全戶含寄居'],['SCOPE','EXCLUSIVE','寄居互斥'],
 ['EXCLUSIVE','HOUSEHOLD'],['CASE_ONLY','ROSTER'],['HOUSEHOLD','ROSTER'],['ROSTER','ROSTER_READY'],
 ['ROSTER_READY','BATCH_PENDING','不足'],['ROSTER_READY','MEMBERS','足夠'],
 ['MEMBERS','MEMBER_NOTICE','未通過'],['MEMBERS','ELIGIBLE','通過'],
 ['ELIGIBLE','NOT_REQUIRED','不需要'],['ELIGIBLE','INCLUSION_UNKNOWN','未定'],['ELIGIBLE','CONSENT','需要'],
 ['CONSENT','CONSENT_PENDING','無'],['CONSENT','INQUIRE','有'],['INQUIRE','SOURCE'],
 ['SOURCE','SOURCE_FAILED','失敗／不足'],['SOURCE','COLLECT','可用'],
 ['NOT_REQUIRED','COLLECT'],['INCLUSION_UNKNOWN','COLLECT'],['CONSENT_PENDING','COLLECT'],['SOURCE_FAILED','COLLECT'],
 ['COLLECT','JUDGE'],['JUDGE','UNDETERMINED','不足'],['JUDGE','ASSESS','足夠'],['UNDETERMINED','WORKBENCH'],['ASSESS','WORKBENCH'],['WORKBENCH','COMPLETE_GATE'],
 ['COMPLETE_GATE','NOT_COMPLETE','否'],['COMPLETE_GATE','COMPLETE_NOTICE','是'],['NOT_COMPLETE','FINISH'],['COMPLETE_NOTICE','FINISH'],
 ['MEMBER_NOTICE','NOTICE_QUEUE','交排程','async'],['COMPLETE_NOTICE','NOTICE_QUEUE','交排程','async'],
 ['NOTICE_QUEUE','SCHEDULE'],['SCHEDULE','SEND_EMAIL'],['SEND_EMAIL','EMAIL_RESULT'],
 ['EMAIL_RESULT','SENT','是'],['EMAIL_RESULT','RETRY_GATE','否'],['RETRY_GATE','RETRY_EMAIL','是'],['RETRY_GATE','MANUAL_REVIEW','否'],
 ['RETRY_EMAIL','SEND_EMAIL','重試'],['SENT','DELIVERY_SAVED'],['MANUAL_REVIEW','DELIVERY_SAVED'],['DELIVERY_SAVED','NOTICE_END']
];
const palette={
 action:{fill:'#eff6ff',stroke:'#4775a9',text:'#1e416b'},decision:{fill:'#f4efff',stroke:'#8b6eb4',text:'#574279'},
 ready:{fill:'#eaf7f0',stroke:'#5a9877',text:'#245c40'},pending:{fill:'#fff5e3',stroke:'#c08b32',text:'#825914'},
 saved:{fill:'#f2f5f8',stroke:'#7890a5',text:'#40596e'},terminal:{fill:'#244b68',stroke:'#244b68',text:'#ffffff'},notification:{fill:'#e8f8f7',stroke:'#178b88',text:'#17605e'}
};
const width=1420,height=5400,offset=100;
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const port=(id,side)=>{const n=nodes[id];return side==='top'?[n.x,n.y-n.h/2]:side==='bottom'?[n.x,n.y+n.h/2]:side==='left'?[n.x-n.w/2,n.y]:[n.x+n.w/2,n.y];};
const routes={};
function setRoute(a,b,points,labelPosition){routes[a+'>'+b]={points,labelPosition};}
function outside(a,b,side,x,y){const p=port(a,side),q=port(b,'top');setRoute(a,b,[p,[x,p[1]],[x,y],[q[0],y],q]);}
outside('NO_SPOUSE','SCOPE','left',10,942);
outside('SKIP_CONFIRMED','SCOPE','right',1340,942);
outside('CASE_ONLY','ROSTER','left',10,1320);
outside('NOT_REQUIRED','COLLECT','left',10,2570);
outside('INCLUSION_UNKNOWN','COLLECT','right',1340,2570);
outside('CONSENT_PENDING','COLLECT','left',26,2570);
outside('SOURCE_FAILED','COLLECT','right',1326,2570);
setRoute('EXCLUSIVE','HOUSEHOLD',[port('EXCLUSIVE','left'),[945,1180],[945,1240],port('HOUSEHOLD','right')]);
setRoute('UNDETERMINED','WORKBENCH',[port('UNDETERMINED','right'),[1340,2830],[1340,3160],port('WORKBENCH','right')]);
outside('NOT_COMPLETE','FINISH','left',10,3600);
setRoute('MEMBER_NOTICE','NOTICE_QUEUE',[port('MEMBER_NOTICE','right'),[1374,1740],[1374,3825],[675,3825],port('NOTICE_QUEUE','top')],[1366,1840]);
setRoute('COMPLETE_NOTICE','NOTICE_QUEUE',[port('COMPLETE_NOTICE','right'),[1374,3520],[1374,3825],[675,3825],port('NOTICE_QUEUE','top')],[1140,3503]);
setRoute('RETRY_GATE','MANUAL_REVIEW',[port('RETRY_GATE','right'),[1340,4540],[1340,4865],[1155,4865],port('MANUAL_REVIEW','top')],[1339,4660]);
setRoute('RETRY_EMAIL','SEND_EMAIL',[port('RETRY_EMAIL','right'),[1398,4760],[1398,4340],port('SEND_EMAIL','right')],[1385,4450]);
function defaultRoute(a,b){
 const s=nodes[a],t=nodes[b];
 if(s.y===t.y){const from=port(a,t.x<s.x?'left':'right'),to=port(b,t.x<s.x?'right':'left');return {points:[from,to],labelPosition:[(from[0]+to[0])/2,s.y-12]};}
 const from=port(a,'bottom'),to=port(b,'top');
 if(s.x===t.x)return {points:[from,to],labelPosition:[s.x+48,(from[1]+to[1])/2]};
 const y=(from[1]+to[1])/2;return {points:[from,[from[0],y],[to[0],y],to],labelPosition:[(from[0]+to[0])/2,y-10]};
}
for(const [a,b] of edges)if(!nodes[a]||!nodes[b])throw new Error('Unknown node: '+a+' -> '+b);
const diagram=[];
diagram.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc"><title id="title">跨機關查調機制｜完整業務流程</title><desc id="desc">經婚姻配偶、名單核對、逐人逐項查調及初判後保存結果。確認成員未完備，或全部應查結果及初判完成時，建立一次待寄通知；排程彙整寄送主承辦與主管窗口，保存寄送結果。資料不足或待授權不誤建完成通知，寄信不阻擋查調結果保存。</desc>`);
diagram.push('<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#71869a"/></marker><marker id="notice-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="#178b88"/></marker></defs><style>text{font-family:"Microsoft JhengHei","Noto Sans CJK TC",sans-serif}.edge{fill:none;stroke:#71869a;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;marker-end:url(#arrow)}.async{stroke:#178b88;stroke-width:2.8;stroke-dasharray:8 5;marker-end:url(#notice-arrow)}.phase{font-size:22px;font-weight:700;fill:#304f6b}.label{font-size:16px;fill:#435b72}</style>');
diagram.push(`<rect width="${width}" height="${height}" fill="#fff"/><text x="710" y="40" text-anchor="middle" font-size="29" font-weight="700" fill="#193b5a">跨機關查調機制｜完整業務流程</text><text x="710" y="71" text-anchor="middle" font-size="18" fill="#526b80">機關提出查調 → 確認名單 → 查調及初判 → 保存結果 → 彙整 Email 通知</text>`);
[['terminal','開始／結束'],['action','處理／查調'],['decision','條件判斷'],['pending','待辦／停止'],['ready','可執行初判'],['saved','保存／檢視']].forEach(([kind,label],i)=>{const x=62+i*209,c=palette[kind];diagram.push(`<rect x="${x}" y="88" width="16" height="16" rx="3" fill="${c.fill}" stroke="${c.stroke}"/><text x="${x+24}" y="101" font-size="16" fill="#526b80">${label}</text>`);});
diagram.push(`<g transform="translate(0,${offset})">`);
const phases=[[62,876,'第一階段｜確認婚姻及配偶'],[943,897,'第二階段｜建立與核對本案名單'],[1845,740,'第三階段｜每一人、每一項分別查調'],[2590,1180,'第四階段｜逐項初判及保存結果'],[3835,1400,'第五階段｜彙整通知承辦人及主管／窗口（獨立排程）']];
for(const [y,h,label]of phases)diagram.push(`<rect x="3" y="${y}" width="1414" height="${h}" rx="14" fill="#fcfdff" stroke="#e3ebf2"/><text x="30" y="${y+30}" class="phase">${label}</text>`);
for(const [a,b,label,type]of edges){
 const route=routes[a+'>'+b]||defaultRoute(a,b);
 diagram.push(`<path class="edge${type==='async'?' async':''}" d="${route.points.map((p,i)=>(i?'L':'M')+' '+p[0]+' '+p[1]).join(' ')}"/>`);
 if(label){const p=route.labelPosition||defaultRoute(a,b).labelPosition,u=[...label].reduce((a,c)=>a+(/[\x00-\x7f]/.test(c)?.56:1),0),w=u*16+14;diagram.push(`<rect x="${p[0]-w/2}" y="${p[1]-15}" width="${w}" height="22" rx="4" fill="#fff"/><text x="${p[0]}" y="${p[1]+2}" text-anchor="middle" class="label">${escape(label)}</text>`);}
}
for(const n of Object.values(nodes)){
 const c=palette[n.kind],x=n.x-n.w/2,y=n.y-n.h/2,font=n.kind==='decision'?20:21;
 diagram.push(`<g id="${n.id}"><title>${escape(n.lines.join('；'))}</title>`);
 if(n.kind==='decision')diagram.push(`<path d="M${n.x} ${y} L${x+n.w} ${n.y} L${n.x} ${y+n.h} L${x} ${n.y} Z" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.7"/>`);
 else diagram.push(`<rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="${n.kind==='terminal'||['MARRIAGE_UNKNOWN','BATCH_PENDING'].includes(n.id)?38:9}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.7"/>`);
 const first=n.y-(n.lines.length-1)*26/2+7;
 n.lines.forEach((line,i)=>diagram.push(`<text x="${n.x}" y="${first+i*26}" text-anchor="middle" font-size="${font}" fill="${c.text}">${escape(line)}</text>`));
 diagram.push('</g>');
}
diagram.push('<text x="675" y="3800" text-anchor="middle" font-size="17" fill="#17605e">綠色虛線：通知交排程處理；查調批次不等待 Email 寄送結果。</text><text x="710" y="5270" text-anchor="middle" font-size="17" fill="#526b80">未完成成員核對、待授權、來源失敗或初判無法判定，不觸發完整完成通知；重送不重複建通知。</text></g></svg>');
const svg=diagram.join('\n');
fs.mkdirSync(directory,{recursive:true});
fs.writeFileSync(basename+'.svg',svg);
fs.writeFileSync(path.join(__dirname,'business-model.json'),JSON.stringify({width,height,offset,nodes,edges,phases},null,2));
const init={theme:'base',themeVariables:{fontFamily:'Microsoft JhengHei, sans-serif',fontSize:'18px'},flowchart:{nodeSpacing:24,rankSpacing:28,curve:'linear'}};
const mmd=['%%{init: '+JSON.stringify(init)+'}%%','flowchart TB',...Object.values(nodes).map(n=>{const terminal=n.kind==='terminal'||['MARRIAGE_UNKNOWN','BATCH_PENDING'].includes(n.id);return '    '+n.id+(n.kind==='decision'?'{':terminal?'([':'[')+'"'+n.lines.join('<br/>')+'"'+(n.kind==='decision'?'}':terminal?'])':']');}),...edges.map(([a,b,l,type])=>'    '+a+(type==='async'?' -. "'+l+'" .-> ':l?' -- "'+l+'" --> ':' --> ')+b),...Object.entries(palette).map(([k,c])=>'    classDef '+k+' fill:'+c.fill+',stroke:'+c.stroke+',color:'+c.text+';'),...Object.keys(palette).filter(k=>Object.values(nodes).some(n=>n.kind===k)).map(k=>'    class '+Object.values(nodes).filter(n=>n.kind===k).map(n=>n.id).join(',')+' '+k+';')].join('\n');
fs.writeFileSync(basename+'.mmd',mmd+'\n');

const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>跨機關查調｜完整業務流程</title><style>*{box-sizing:border-box}body{display:flex;flex-direction:column;height:100vh;overflow:hidden;margin:0;font-family:Microsoft JhengHei,sans-serif;background:#eef3f7;color:#203c55}header{flex:none;z-index:2;background:#fff;border-bottom:1px solid #d5e0e9;padding:13px 20px;display:flex;flex-wrap:wrap;align-items:center;gap:8px}h1{font-size:18px;margin:0 16px 0 0}button,a{font:inherit;font-size:16px;border:1px solid #c9d7e3;border-radius:6px;background:white;color:#284f70;padding:7px 10px;cursor:pointer;text-decoration:none}button:hover,a:hover{background:#eef5ff}#canvas{flex:1;min-height:0;overflow:auto;padding:16px}#paper{width:1420px;margin:0 auto;box-shadow:0 1px 12px #56708722;background:white}#paper svg{display:block;width:100%;height:auto}#zoom{font-size:16px;min-width:44px;text-align:center}.hint{font-size:16px;color:#60778c;margin-left:auto}</style><header><h1>跨機關查調｜完整業務流程</h1><button data-phase="0">①婚姻／配偶</button><button data-phase="1043">②名單／成員</button><button data-phase="1945">③授權／查調</button><button data-phase="2690">④初判／結果</button><button data-phase="3935">⑤Email 通知</button><button id="minus">－</button><span id="zoom"></span><button id="plus">＋</button><button id="fit">符合寬度</button><button id="actual">原尺寸</button><a href="跨機關查調機制-完整流程.svg">SVG</a><span class="hint">主圖呈現業務流程，欄位與公式另見文件；Ctrl／⌘＋滾輪縮放</span></header><main id="canvas"><div id="paper">${svg}</div></main><script>const canvas=document.getElementById('canvas'),paper=document.getElementById('paper');let scale=1;function zoom(next){const center=(canvas.scrollTop+canvas.clientHeight/2)/scale;scale=Math.max(.35,Math.min(2,next));paper.style.width=1420*scale+'px';document.getElementById('zoom').textContent=Math.round(scale*100)+'%';canvas.scrollTop=center*scale-canvas.clientHeight/2}function fit(){zoom((canvas.clientWidth-32)/1420)}document.getElementById('plus').onclick=()=>zoom(scale*1.2);document.getElementById('minus').onclick=()=>zoom(scale/1.2);document.getElementById('fit').onclick=fit;document.getElementById('actual').onclick=()=>zoom(1);document.querySelectorAll('[data-phase]').forEach(b=>b.onclick=()=>canvas.scrollTo({top:Number(b.dataset.phase)*scale,behavior:'smooth'}));canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoom(scale*(e.deltaY<0?1.1:1/1.1))}},{passive:false});fit();canvas.scrollTop=0;</script></html>`;
fs.writeFileSync(basename+'.html',html);

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1450,height:1500},deviceScaleFactor:1});
  await page.setContent('<html><meta charset="utf-8"><body style="margin:0;background:white">'+svg+'</body></html>');
  await page.locator('svg').screenshot({path:basename+'.png'});
  for(const [name,top,h]of [['preparation',0,1960],['inquiry',1940,1950],['notification',3880,1520]])await sharp(basename+'.png').extract({left:0,top,width,height:h}).resize({width:1200}).toFile(path.join(__dirname,'business-'+name+'.png'));
 }finally{await browser.close();}
 console.log(JSON.stringify({nodes:Object.keys(nodes).length,edges:edges.length,width,height,updatedDiagram:'3.2 including email notifications'}));
})().catch(error=>{console.error(error);process.exitCode=1;});
