const fs = require('node:fs');
const path = require('node:path');
const outputDirectory = path.resolve(__dirname,'../../規格文件/流程圖');
const model=JSON.parse(fs.readFileSync(path.join(__dirname,'complete-model.json'),'utf8'));
const labels=new Map(model.nodes);
labels.delete('E_MEMBER_CALL'); labels.delete('E_FOUND_CALL');
labels.set('QUERY','["發出該人該項來源查調<br/>保存本次同意／本人有效授權依據"]');
const edgeKeys=new Set();
const edges=model.edges.map(([a,b,c])=>[
  ['E_MEMBER_CALL','E_FOUND_CALL'].includes(a)?'QUERY':a,
  ['E_MEMBER_CALL','E_FOUND_CALL'].includes(b)?'QUERY':b,c
]).filter(edge=>{const key=JSON.stringify(edge);if(edgeKeys.has(key))return false;edgeKeys.add(key);return true;});

const positions={};
function node(id,x,y,w=490,h=92,kind='action'){positions[id]={id,x,y,w,h,kind};}
function decision(id,y,w=420,h=126){node(id,675,y,w,h,'decision');}
function side(id,side,y,h=110,kind='pending'){node(id,side==='left'?195:1155,y,330,h,kind);}
decision('A_VALID',160);
side('A_REJECT','left',160,100,'rejected');
node('A_BATCH',675,300); node('A_MARRIAGE',675,420);
decision('A_KNOWN',560); side('A_PENDING','left',560,120);
decision('A_HAS',700); side('A_NO_SPOUSE','left',700,92,'saved');
decision('A_SKIP',840); side('A_SKIP_SPOUSE','right',840,100,'saved');
node('B_NAME',675,980); decision('B_MATCH',1120);
side('B_EXISTING','left',1260,98,'action'); side('B_SEPARATE','right',1260,98,'action');
decision('B_ID',1400); side('B_PENDING','right',1400,120);
node('B_MERGE',675,1540,490,108);

decision('C_SCOPE',1740);
side('C_CASE','left',1890,110,'action'); node('C_INCLUDE',675,1890,300,76); side('C_EXCLUSIVE','right',1890,76,'action');
node('C_QUERY',675,2030,490,116);
decision('C_SOURCE',2170); side('C_FAILED','left',2170,104);
decision('C_CODE',2310);
node('C_CURRENT',675,2450,350,88,'ready'); side('C_UNKNOWN','left',2450,124); side('C_REMOVED','right',2450,124,'saved');
node('C_LODGER',675,2590,490,92);
node('C_SUMMARY',675,2730,490,92,'saved');
node('D_MERGE',675,2870); node('D_OTHER',675,3000);
node('D_SCOPE',675,3130,490,110); node('D_BASIC',675,3260,490,116);
decision('D_OK',3410,450,150); side('D_PENDING','left',3410,124);

decision('E_SCOPE',3620,450,138);
side('E_EXCLUDED','left',3620,110,'saved'); side('E_UNDECIDED','right',3620,104);
decision('E_MEMBER',3790);
node('E_INPUT',195,3960,360,126,'decision'); node('E_RECORD',1155,3960,360,126,'decision');
labels.set('E_RECORD','{"有適用本次範圍<br/>與項目的<br/>本人有效授權？"}');
positions.E_RECORD.h=166;
side('E_FALSE','left',4130,116); side('E_NONE','right',4130,116);
node('QUERY',675,4130,490,108);
decision('F_SOURCE',4300,450,138); side('F_MISSING','right',4300,116);
node('F_USABLE',675,4470,490,104,'ready');
node('F_SUMMARY',675,4650,490,100);
decision('F_ENOUGH',4820); side('F_UNKNOWN','right',4820,130);
node('F_CALCULATE',675,4990,490,130);
node('F_VIEW',675,5160,490,130,'saved');
node('F_HISTORY',675,5340,490,122,'saved');

for(const id of labels.keys())if(!positions[id])throw new Error('No position: '+id);
for(const id of Object.keys(positions))if(!labels.has(id))throw new Error('No label: '+id);

const colors={
  action:{fill:'#eff6ff',stroke:'#4775a9',text:'#1e416b'},
  decision:{fill:'#f4efff',stroke:'#8b6eb4',text:'#574279'},
  ready:{fill:'#eaf7f0',stroke:'#5a9877',text:'#245c40'},
  pending:{fill:'#fff5e3',stroke:'#c08b32',text:'#825914'},
  saved:{fill:'#f2f5f8',stroke:'#7890a5',text:'#40596e'},
  rejected:{fill:'#fff0f0',stroke:'#bd6565',text:'#893a3a'}
};
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function splitLabel(raw,w,font){
  const text=raw.match(/"([\s\S]*)"/)[1];
  const result=[];
  for(const line of text.split(/<br\s*\/?>/)){
    let current='',units=0;
    for(const char of line){
      const weight=/[\x00-\x7f]/.test(char)?0.56:1;
      if(units+weight>(w-32)/font&&current){result.push(current);current='';units=0;}
      current+=char;units+=weight;
    }
    result.push(current);
  }
  return result;
}
for(const n of Object.values(positions)){
  n.font=n.kind==='decision'?20:21;
  n.lines=n.kind==='decision'?labels.get(n.id).match(/"([\s\S]*)"/)[1].split(/<br\s*\/?>/):splitLabel(labels.get(n.id),n.w,n.font);
  n.h=Math.max(n.h,n.lines.length*26+24);
}
const port=(id,name)=>{const n=positions[id];return name==='top'?[n.x,n.y-n.h/2]:name==='bottom'?[n.x,n.y+n.h/2]:name==='left'?[n.x-n.w/2,n.y]:[n.x+n.w/2,n.y];};
const via={};
function route(a,b,points,labelPosition){via[a+'>'+b]={points,labelPosition};}
function outer(a,b,side,x,y){
  const p=port(a,side), q=port(b,'top');
  route(a,b,[p,[x,p[1]],[x,y],[q[0],y],q]);
}
outer('A_NO_SPOUSE','C_SCOPE','left',10,1648);
outer('A_SKIP_SPOUSE','C_SCOPE','right',1340,1648);
outer('C_CASE','D_MERGE','left',10,2795);
outer('C_FAILED','C_SUMMARY','left',22,2660);
outer('C_UNKNOWN','C_SUMMARY','left',26,2660);
outer('C_REMOVED','C_SUMMARY','right',1340,2660);
outer('E_EXCLUDED','F_SUMMARY','left',10,4560);
outer('E_UNDECIDED','F_SUMMARY','right',1340,4560);
outer('E_FALSE','F_SUMMARY','left',26,4560);
outer('E_NONE','F_SUMMARY','right',1332,4560);
outer('F_MISSING','F_SUMMARY','right',1326,4560);
route('E_INPUT','QUERY',[port('E_INPUT','right'),[405,3960],[405,4130],port('QUERY','left')],[405,4055]);
route('E_RECORD','QUERY',[port('E_RECORD','left'),[945,3960],[945,4130],port('QUERY','right')],[945,4055]);
route('F_UNKNOWN','F_VIEW',[port('F_UNKNOWN','right'),[1340,4820],[1340,5160],port('F_VIEW','right')]);

function defaultRoute(a,b){
  const source=positions[a], target=positions[b];
  if(source.y===target.y){
    const points=[port(a,target.x<source.x?'left':'right'),port(b,target.x<source.x?'right':'left')];
    return {points,labelPosition:[(points[0][0]+points[1][0])/2,source.y-12]};
  }
  const from=port(a,'bottom'), to=port(b,'top');
  if(source.x===target.x)return{points:[from,to],labelPosition:[source.x+30,(from[1]+to[1])/2]};
  const middle=(from[1]+to[1])/2;
  return {points:[from,[from[0],middle],[to[0],middle],to],labelPosition:[(from[0]+to[0])/2,middle-9]};
}

const graphParts=[];
graphParts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="1350" height="5630" viewBox="0 0 1350 5630" role="img" aria-labelledby="chartTitle chartDescription">`);
graphParts.push('<title id="chartTitle">跨機關查調機制完整流程</title><desc id="chartDescription">完整串接案件驗證、婚姻配偶、現戶全戶與個人註記、必要成員核對、逐人逐項授權、來源結果與資格初判。正常流程沿中央直線往下，例外分支位於兩側。</desc>');
graphParts.push('<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#71869a"/></marker></defs>');
graphParts.push('<style>text{font-family:"Microsoft JhengHei","Noto Sans CJK TC",sans-serif}.edge{fill:none;stroke:#71869a;stroke-width:2;stroke-linejoin:round;stroke-linecap:round;marker-end:url(#arrow)}.edgeLabel{font-size:16px;fill:#435b72}.phaseLabel{font-size:22px;font-weight:700;fill:#304f6b}</style>');
graphParts.push('<rect width="1350" height="5630" fill="#ffffff"/><text x="675" y="44" text-anchor="middle" font-size="29" font-weight="700" fill="#193b5a">跨機關查調機制｜完整流程</text><text x="675" y="77" text-anchor="middle" font-size="18" fill="#526b80">正常路徑沿中央向下閱讀；側邊保留分流、待辦與停止位置</text>');
const legend=[['action','處理／查調'],['decision','條件判斷'],['pending','待辦／無法判定'],['ready','資料可用'],['saved','保存／檢視'],['rejected','請求拒絕']];
legend.forEach(([kind,label],index)=>{const x=62+index*209;graphParts.push(`<rect x="${x}" y="98" width="16" height="16" rx="3" fill="${colors[kind].fill}" stroke="${colors[kind].stroke}"/><text x="${x+24}" y="111" font-size="16" fill="#526b80">${label}</text>`);});
graphParts.push('<g transform="translate(0,120)">');
for(const [y,h,label] of [[62,1544,'① 受理、婚姻及配偶'],[1610,1880,'② 戶籍、名單及成員核對'],[3500,1050,'③ 逐人逐項授權與來源查調'],[4560,890,'④ 資料初判與工作臺']]){
  graphParts.push(`<rect x="3" y="${y}" width="1344" height="${h}" rx="14" fill="#fcfdff" stroke="#e3ebf2"/><text x="30" y="${y+30}" class="phaseLabel">${label}</text>`);
}
graphParts.push('<text x="30" y="3553" font-size="15" fill="#647b90">每人／每項各走一次；其他已授權者可繼續</text>');
for(const [a,b,label] of edges){
  const r=via[a+'>'+b]||defaultRoute(a,b);
  const isLong=via[a+'>'+b]&&['A_NO_SPOUSE','A_SKIP_SPOUSE','C_CASE','C_FAILED','C_UNKNOWN','C_REMOVED','E_EXCLUDED','E_UNDECIDED','E_FALSE','E_NONE','F_MISSING'].includes(a);
  graphParts.push(`<path class="edge" ${isLong?'stroke-dasharray="6 4" ':''}d="${r.points.map((p,index)=>(index?'L':'M')+' '+p[0]+' '+p[1]).join(' ')}"/>`);
  if(label){
    const p=r.labelPosition||defaultRoute(a,b).labelPosition;
    const units=[...label].reduce((sum,char)=>sum+(/[\x00-\x7f]/.test(char)?0.56:1),0);
    const width=units*16+14;
    graphParts.push(`<rect x="${p[0]-width/2}" y="${p[1]-15}" width="${width}" height="22" rx="4" fill="#ffffff"/><text x="${p[0]}" y="${p[1]+2}" text-anchor="middle" class="edgeLabel">${escape(label)}</text>`);
  }
}
for(const n of Object.values(positions)){
  const c=colors[n.kind],x=n.x-n.w/2,y=n.y-n.h/2;
  graphParts.push(`<g id="${n.id}"><title>${escape(n.lines.join('；'))}</title>`);
  if(n.kind==='decision')graphParts.push(`<path d="M ${n.x} ${y} L ${x+n.w} ${n.y} L ${n.x} ${y+n.h} L ${x} ${n.y} Z" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.7"/>`);
  else graphParts.push(`<rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="${['A_REJECT','A_PENDING','B_PENDING','D_PENDING','F_HISTORY'].includes(n.id)?24:9}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.7"/>`);
  const baseline=n.y-(n.lines.length-1)*26/2+7;
  n.lines.forEach((line,index)=>graphParts.push(`<text x="${n.x}" y="${baseline+index*26}" text-anchor="middle" font-size="${n.font}" fill="${c.text}">${escape(line)}</text>`));
  graphParts.push('</g>');
}
graphParts.push('<text x="675" y="5500" text-anchor="middle" font-size="17" fill="#526b80">虛線表示略過查調或帶入排除／待辦紀錄；缺授權不阻擋其他已授權者繼續。</text>');
graphParts.push('</g></svg>');
fs.writeFileSync(path.join(outputDirectory,'跨機關查調機制-完整流程.svg'),graphParts.join('\n'));
fs.writeFileSync(path.join(__dirname,'fixed-layout.json'),JSON.stringify({width:1350,height:5630,nodes:positions,edges},null,2));
console.log(JSON.stringify({width:1350,height:5630,nodes:Object.keys(positions).length,edges:edges.length}));
