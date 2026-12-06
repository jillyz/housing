const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../../規格文件/流程圖');

(async()=>{
  const model=JSON.parse(fs.readFileSync(path.join(__dirname,'fixed-layout.json'),'utf8'));
  const nodes=Object.values(model.nodes);
  const overlapping=[];
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
    const a=nodes[i],b=nodes[j];
    if(Math.abs(a.x-b.x)<(a.w+b.w)/2-1&&Math.abs(a.y-b.y)<(a.h+b.h)/2-1)overlapping.push([a.id,b.id]);
  }
  if(overlapping.length)throw new Error('Overlapping nodes: '+JSON.stringify(overlapping));
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    await page.goto(pathToFileURL(path.join(root,'跨機關查調機制-完整流程.html')).href);
    const issues=await page.evaluate(()=>{
      const errors=[];
      for(const group of document.querySelectorAll('#paper svg g[id]')){
        const shape=group.querySelector('rect,path');
        const rect=shape.getBoundingClientRect();
        const diamond=shape.tagName.toLowerCase()==='path';
        for(const text of group.querySelectorAll('text')){
          const r=text.getBoundingClientRect();
          if(diamond){
            const points=[[r.left,r.top],[r.right,r.top],[r.left,r.bottom],[r.right,r.bottom]];
            if(points.some(([x,y])=>Math.abs(x-(rect.left+rect.width/2))/(rect.width/2)+Math.abs(y-(rect.top+rect.height/2))/(rect.height/2)>1.04))errors.push({id:group.id,text:text.textContent});
          }else if(r.left<rect.left+2||r.right>rect.right-2||r.top<rect.top+2||r.bottom>rect.bottom-2)errors.push({id:group.id,text:text.textContent});
        }
      }
      return errors;
    });
    if(issues.length)throw new Error('Text exceeds node shape: '+JSON.stringify(issues));
    if(await page.locator('#paper svg').count()!==1)throw new Error('Viewer must contain exactly one complete diagram');
    const initialWidth=await page.locator('#paper').evaluate(el=>el.getBoundingClientRect().width);
    await page.locator('#plus').click();
    const zoomedWidth=await page.locator('#paper').evaluate(el=>el.getBoundingClientRect().width);
    if(zoomedWidth<=initialWidth)throw new Error('Zoom did not increase readable diagram width');
    await page.locator('#fit').click();
    await page.locator('[data-phase="3620"]').click();
    await page.waitForFunction(()=>document.querySelector('#canvas').scrollTop>3000);
    await page.screenshot({path:path.join(__dirname,'complete-viewer-authorization.png')});
    await page.locator('#actual').click();
    if(Math.abs((await page.locator('#paper').evaluate(el=>el.getBoundingClientRect().width))-1350)>1)throw new Error('Actual size is incorrect');
    console.log(JSON.stringify({nodes:nodes.length,overlaps:0,textClipping:0,viewer:{singleDiagram:true,zoom:true,stageNavigation:true,actualSize:true}}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
