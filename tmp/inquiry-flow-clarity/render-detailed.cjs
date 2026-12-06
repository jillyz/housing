const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');

(async () => {
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    const page = await browser.newPage({viewport:{width:3600,height:2400},deviceScaleFactor:1});
    await page.setContent('<html><meta charset="utf-8"><body style="margin:0;background:#fff;font-family:Microsoft JhengHei,sans-serif"><div id="diagram"></div></body></html>');
    await page.addScriptTag({path:path.join(__dirname,'mermaid.min.js')});
    const document = fs.readFileSync(path.resolve(__dirname,'../../規格文件/跨機關查調機制.md'),'utf8');
    const section = document.slice(document.indexOf('### 3.2 流程圖'), document.indexOf('### 3.3 名單範圍'));
    const sources = [...section.matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map(match=>match[1]);
    const results = [];
    for (let index=0;index<sources.length;index++) {
      const letter=String.fromCharCode(65+index);
      if (process.argv[2] && process.argv[2] !== letter) continue;
      const code=sources[index];
      const dimensions=await page.evaluate(async ({code,index})=>{
        mermaid.initialize({startOnLoad:false,securityLevel:'loose'});
        const {svg}=await mermaid.render('detailed-flow-'+index,code);
        document.querySelector('#diagram').innerHTML=svg;
        const rendered=document.querySelector('svg');
        const box=rendered.viewBox.baseVal;
        rendered.style.maxWidth='none';
        rendered.setAttribute('width',box.width);
        rendered.setAttribute('height',box.height);
        document.querySelector('#diagram').style.width=box.width+'px';
        return {width:box.width,height:box.height,ratio:box.width/box.height};
      },{code,index});
      const basename=path.join(__dirname,'detailed-'+letter);
      fs.writeFileSync(basename+'.svg',await page.locator('svg').evaluate(el=>el.outerHTML));
      await page.locator('#diagram').screenshot({path:basename+'.png'});
      const previewWidth=Math.min(1400,Math.round(dimensions.width));
      await sharp(basename+'.png').resize({width:previewWidth}).toFile(basename+'-preview.png');
      results.push({diagram:letter,...dimensions});
    }
    fs.writeFileSync(path.join(__dirname,'render-dimensions.json'),JSON.stringify(results,null,2));
    console.log(JSON.stringify(results));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
