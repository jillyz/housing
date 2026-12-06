const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const model=JSON.parse(fs.readFileSync(path.join(__dirname,'business-model.json'),'utf8'));
const all=Object.values(model.nodes);
for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
 const a=all[i],b=all[j];
 assert(!(Math.abs(a.x-b.x)<(a.w+b.w)/2-1&&Math.abs(a.y-b.y)<(a.h+b.h)/2-1),'Overlapping nodes '+a.id+'/'+b.id);
}
function walk(choices){
 let id='START';const visited=[];
 for(let i=0;i<100;i++){
  visited.push(id);
  const next=model.edges.filter(edge=>edge[0]===id);
  if(!next.length)return visited;
  const edge=next.length===1?next[0]:next.find(edge=>edge[2]===choices[id]);
  assert(edge,'No decision choice for '+id);
  id=edge[1];
 }
 throw new Error('Unexpected loop');
}
const indegree=new Map(all.map(n=>[n.id,0]));
for(const [,b] of model.edges)indegree.set(b,indegree.get(b)+1);
assert.deepEqual([...indegree].filter(([,degree])=>degree===0).map(([id])=>id),['START']);
assert.deepEqual(all.filter(n=>!model.edges.some(([a])=>a===n.id)).map(n=>n.id).sort(),['BATCH_PENDING','FINISH','MARRIAGE_UNKNOWN']);
assert(model.nodes.START.lines.includes('開始'));
assert(model.nodes.FINISH.lines.some(line=>line.startsWith('結束')));
assert(model.nodes.BATCH_PENDING.lines.some(line=>line.startsWith('停止')));
assert(model.nodes.MARRIAGE_UNKNOWN.lines.some(line=>line.startsWith('停止')));
const base={MARRIAGE_KNOWN:'明確',HAS_SPOUSE:'有配偶',SKIP_SPOUSE:'否，照常查',SCOPE:'全戶含寄居',MEMBERS:'齊全',ELIGIBLE:'需要',CONSENT:'有',SOURCE:'可用',JUDGE:'足夠'};
const scenarios=[
 {name:'從送出請求到結果保存結束',choices:base,includes:['START','MARRIAGE','ADD_SPOUSE','HOUSEHOLD','INQUIRE','ASSESS','WORKBENCH','FINISH']},
 {name:'婚姻不明先停止待補正',choices:{...base,MARRIAGE_KNOWN:'不明'},includes:['MARRIAGE_UNKNOWN'],excludes:['HAS_SPOUSE','SCOPE','INQUIRE','FINISH']},
 {name:'明確無配偶直接進入名單範圍',choices:{...base,HAS_SPOUSE:'無配偶'},includes:['NO_SPOUSE','SCOPE','FINISH'],excludes:['SKIP_SPOUSE','ADD_SPOUSE']},
 {name:'有配偶但註記不查配偶仍查本人婚姻',choices:{...base,SKIP_SPOUSE:'是，不查'},includes:['MARRIAGE','HAS_SPOUSE','SKIP_CONFIRMED','SCOPE'],excludes:['ADD_SPOUSE']},
 {name:'被排除的配偶不進入本人授權檢核',choices:{...base,SKIP_SPOUSE:'是，不查',ELIGIBLE:'不需要'},includes:['SKIP_CONFIRMED','NOT_REQUIRED','FINISH'],excludes:['CONSENT','CONSENT_PENDING','INQUIRE']},
 {name:'僅案件成員不展開全戶',choices:{...base,SCOPE:'僅案件成員'},includes:['CASE_ONLY','ROSTER'],excludes:['HOUSEHOLD']},
 {name:'寄居互斥仍先走現戶全戶處理',choices:{...base,SCOPE:'寄居互斥'},includes:['EXCLUSIVE','HOUSEHOLD','ROSTER']},
 {name:'必要成員未齊整批停在前置核對',choices:{...base,MEMBERS:'未齊'},includes:['BATCH_PENDING'],excludes:['ELIGIBLE','INQUIRE','ASSESS','FINISH']},
 {name:'缺授權仍記待辦並保存本批次結果',choices:{...base,CONSENT:'無',JUDGE:'不足'},includes:['CONSENT_PENDING','COLLECT','UNDETERMINED','WORKBENCH','FINISH'],excludes:['INQUIRE','SOURCE','ASSESS']},
 {name:'未要求此項不建立待授權',choices:{...base,ELIGIBLE:'不需要'},includes:['NOT_REQUIRED','COLLECT','FINISH'],excludes:['CONSENT','CONSENT_PENDING','INQUIRE']},
 {name:'納入未定者待確認',choices:{...base,ELIGIBLE:'未定',JUDGE:'不足'},includes:['INCLUSION_UNKNOWN','UNDETERMINED'],excludes:['CONSENT','INQUIRE']},
 {name:'已授權但來源失敗仍可無法判定',choices:{...base,SOURCE:'失敗／不足',JUDGE:'不足'},includes:['INQUIRE','SOURCE_FAILED','UNDETERMINED','WORKBENCH'],excludes:['ASSESS']}
];
for(const test of scenarios){const visited=walk(test.choices);for(const id of test.includes)assert(visited.includes(id),test.name+': missing '+id);for(const id of test.excludes||[])assert(!visited.includes(id),test.name+': unexpected '+id);}

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../../規格文件/流程圖/跨機關查調機制-完整流程.html')).href);
  assert.equal(await page.locator('#paper svg').count(),1);
  const clipping=await page.evaluate(()=>{
   const problems=[];
   for(const group of document.querySelectorAll('#paper svg g[id]')){
    const shape=group.querySelector('rect,path'),box=shape.getBoundingClientRect(),diamond=shape.tagName.toLowerCase()==='path';
    for(const t of group.querySelectorAll('text')){
     const r=t.getBoundingClientRect();
     if(diamond){
      if([[r.left,r.top],[r.right,r.top],[r.left,r.bottom],[r.right,r.bottom]].some(([x,y])=>Math.abs(x-(box.left+box.width/2))/(box.width/2)+Math.abs(y-(box.top+box.height/2))/(box.height/2)>1.04))problems.push({id:group.id,text:t.textContent});
     }else if(r.left<box.left+2||r.right>box.right-2||r.top<box.top+2||r.bottom>box.bottom-2)problems.push({id:group.id,text:t.textContent});
    }
   }
   return problems;
  });
  assert.equal(clipping.length,0,'Text outside nodes: '+JSON.stringify(clipping));
  const before=await page.locator('#paper').evaluate(el=>el.getBoundingClientRect().width);
  await page.locator('#plus').click();
  assert((await page.locator('#paper').evaluate(el=>el.getBoundingClientRect().width))>before);
  await page.locator('#fit').click();
  const button=page.locator('[data-phase]').nth(2),target=Number(await button.getAttribute('data-phase'));
  await button.click();
  await page.waitForFunction(target=>{const c=document.querySelector('#canvas'),scale=document.querySelector('#paper').getBoundingClientRect().width/1350;return Math.abs(c.scrollTop-target*scale)<8;},target);
  await page.screenshot({path:path.join(__dirname,'business-viewer.png')});
  await page.locator('#actual').click();
  assert(Math.abs((await page.locator('#paper').evaluate(el=>el.getBoundingClientRect().width))-1350)<1);
  for(const extension of ['svg','html','mmd'])assert(!fs.readFileSync(path.resolve(__dirname,'../../規格文件/流程圖/跨機關查調機制-完整流程.'+extension),'utf8').includes('案件可受理'));
  console.log(JSON.stringify({businessScenarios:scenarios.length,nodes:all.length,start:'START',ends:['MARRIAGE_UNKNOWN','BATCH_PENDING','FINISH'],overlaps:0,textClipping:0,viewer:'single diagram, zoom and navigation passed'}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
