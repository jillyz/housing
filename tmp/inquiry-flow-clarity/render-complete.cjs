const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const outputDirectory = path.resolve(__dirname,'../../規格文件/流程圖');

(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    const page=await browser.newPage({viewport:{width:3200,height:1600},deviceScaleFactor:1});
    await page.setContent('<html><meta charset="utf-8"><body style="margin:0;background:#fff;font-family:Microsoft JhengHei,sans-serif"><div id="diagram"></div></body></html>');
    await page.addScriptTag({path:path.join(__dirname,'mermaid.min.js')});
    let code=fs.readFileSync(path.join(outputDirectory,'跨機關查調機制-完整流程.mmd'),'utf8');
    const suffix=process.argv[2]==='elk'?'-elk':'';
    if(suffix) code=code.replace('"theme":"base"','"layout":"elk","theme":"base"');
    const dimensions=await page.evaluate(async(code)=>{
      mermaid.initialize({startOnLoad:false,securityLevel:'loose'});
      const {svg}=await mermaid.render('complete-inquiry',code);
      document.querySelector('#diagram').innerHTML=svg;
      const rendered=document.querySelector('svg');
      const box=rendered.viewBox.baseVal;
      rendered.style.maxWidth='none';
      rendered.setAttribute('width',box.width);
      rendered.setAttribute('height',box.height);
      document.querySelector('#diagram').style.width=box.width+'px';
      const nodes=[...document.querySelectorAll('.node')].map(node=>{
        const rect=node.getBoundingClientRect();
        return {id:node.id,x:rect.x,y:rect.y,width:rect.width,height:rect.height};
      });
      return {width:box.width,height:box.height,nodes};
    },code);
    const basename=path.join(outputDirectory,'跨機關查調機制-完整流程'+suffix);
    fs.writeFileSync(basename+'.svg',await page.locator('svg').evaluate(el=>el.outerHTML));
    await page.locator('#diagram').screenshot({path:basename+'.png'});
    fs.writeFileSync(path.join(__dirname,'complete-layout'+suffix+'.json'),JSON.stringify(dimensions,null,2));
    const width=Math.round(dimensions.width), height=Math.round(dimensions.height);
    for(let y=0,index=1;y<height;y+=1800,index++){
      await sharp(basename+'.png').extract({left:0,top:y,width,height:Math.min(1800,height-y)}).resize({width:Math.min(1400,width)}).toFile(path.join(__dirname,'complete-part-'+index+suffix+'.png'));
    }
    console.log(JSON.stringify({width,height,nodes:dimensions.nodes.length}));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
