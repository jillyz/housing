const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('C:/Users/jillwang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const outputDirectory=path.resolve(__dirname,'../../規格文件/流程圖');
const basename=path.join(outputDirectory,'跨機關查調機制-完整流程');

(async()=>{
  const svg=fs.readFileSync(basename+'.svg','utf8');
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1450,height:1600},deviceScaleFactor:1});
    await page.setContent('<html><meta charset="utf-8"><body style="margin:0;background:#fff">'+svg+'</body></html>');
    await page.locator('svg').screenshot({path:basename+'.png'});
    for(const [name,top,height] of [['top',0,1760],['roster',1730,1800],['authorization',3580,1200],['result',4630,1000]]){
      await sharp(basename+'.png').extract({left:0,top,width:1350,height}).resize({width:1200}).toFile(path.join(__dirname,'fixed-'+name+'.png'));
    }
    const textClipping=await page.locator('svg').evaluate(svg=>{
      const root=svg.viewBox.baseVal;
      const results=[];
      for(const t of svg.querySelectorAll('text')){
        const r=t.getBoundingClientRect();
        if(r.left < -1 || r.right > root.width+1)results.push(t.textContent);
      }
      return results;
    });
    if(textClipping.length)throw new Error('Text exceeds canvas: '+JSON.stringify(textClipping));
  }finally{await browser.close();}

  const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>跨機關查調機制｜完整流程</title><style>
  *{box-sizing:border-box}body{display:flex;flex-direction:column;height:100vh;overflow:hidden;margin:0;font-family:Microsoft JhengHei,sans-serif;background:#eef3f7;color:#203c55}header{flex:none;position:sticky;top:0;z-index:2;background:#fff;border-bottom:1px solid #d5e0e9;padding:13px 20px;display:flex;flex-wrap:wrap;align-items:center;gap:9px}h1{font-size:18px;margin:0 18px 0 0}button,a{font:inherit;font-size:14px;border:1px solid #c9d7e3;border-radius:6px;background:white;color:#284f70;padding:7px 11px;cursor:pointer;text-decoration:none}button:hover,a:hover{background:#eef5ff}#canvas{flex:1;min-height:0;overflow:auto;padding:16px}#paper{width:1350px;margin:0 auto;box-shadow:0 1px 12px #56708722;background:white}#paper svg{display:block;width:100%;height:auto}#zoom{font-size:13px;min-width:44px;text-align:center}.hint{font-size:12px;color:#60778c;margin-left:auto}
  </style><header><h1>跨機關查調機制｜完整流程</h1><button data-phase="0">受理／婚姻</button><button data-phase="1730">戶籍／名單</button><button data-phase="3620">授權／查調</button><button data-phase="4680">初判／檢視</button><button id="minus" aria-label="縮小">－</button><span id="zoom"></span><button id="plus" aria-label="放大">＋</button><button id="fit">符合寬度</button><button id="actual">原尺寸</button><a href="跨機關查調機制-完整流程.svg">開啟 SVG</a><span class="hint">同一張圖，可捲動閱讀；Ctrl／⌘＋滾輪縮放</span></header><main id="canvas"><div id="paper">${svg}</div></main><script>
  const canvas=document.getElementById('canvas'),paper=document.getElementById('paper');let scale=1;
  function zoom(next){const center=(canvas.scrollTop+canvas.clientHeight/2)/scale;scale=Math.max(.35,Math.min(2,next));paper.style.width=(1350*scale)+'px';document.getElementById('zoom').textContent=Math.round(scale*100)+'%';canvas.scrollTop=center*scale-canvas.clientHeight/2;}
  function fit(){zoom((canvas.clientWidth-32)/1350)}
  document.getElementById('plus').onclick=()=>zoom(scale*1.2);document.getElementById('minus').onclick=()=>zoom(scale/1.2);document.getElementById('fit').onclick=fit;document.getElementById('actual').onclick=()=>zoom(1);
  document.querySelectorAll('[data-phase]').forEach(b=>b.onclick=()=>canvas.scrollTo({top:Number(b.dataset.phase)*scale,behavior:'smooth'}));
  canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoom(scale*(e.deltaY<0?1.1:1/1.1))}},{passive:false});fit();canvas.scrollTop=0;
  </script></html>`;
  fs.writeFileSync(basename+'.html',html,'utf8');

  const target=path.resolve(__dirname,'../../規格文件/跨機關查調機制.md');
  const original=fs.readFileSync(target,'utf8');
  const start=original.indexOf('### 3.2 ');
  const end=original.indexOf('### 3.3 名單範圍',start);
  const calcStart=original.indexOf('**各項初判實際計算什麼：**',start);
  const calcEndCandidates=['本節 A～F','本節完整流程圖'].map(marker=>original.indexOf(marker,calcStart)).filter(index=>index>=0);
  const calcEnd=Math.min(...calcEndCandidates);
  if(start<0||end<0||calcStart<0||calcEnd<0)throw new Error('Missing original section boundaries');
  const retainedTables=original.slice(calcStart,calcEnd).trim();
  const section=`### 3.2 完整流程圖

本圖將受理、婚姻與配偶、現戶全戶、名單核對、本人授權、來源查調、資格初判及工作臺檢視 **完整串在同一張圖**。正常處理沿中央向下，例外分支放在對應判斷的兩側，可由受理一路追蹤至結果檢視。

[放大閱讀完整流程（可縮放）](流程圖/跨機關查調機制-完整流程.html) · [SVG 向量圖](流程圖/跨機關查調機制-完整流程.svg) · [PNG 圖片](流程圖/跨機關查調機制-完整流程.png) · [Mermaid 原始碼](流程圖/跨機關查調機制-完整流程.mmd)

![跨機關查調機制完整流程](流程圖/跨機關查調機制-完整流程.png)

#### 3.2.1 圖中各階段與分流規則

| 階段 | 必須讀清楚的判斷與接續 |
|---|---|
| ① 受理、婚姻及配偶 | 驗證案件、權限與輸入後建立批次。每案都查申請人婚姻；婚姻不明就待補正。有配偶且未設定不查配偶，才比對配偶姓名、取得必要戶籍並以來源證號確認同一人；未匹配者依本案規則標記分戶。無配偶或本次不查配偶者，直接進入名單範圍處理。 |
| ② 戶籍、名單及成員核對 | 三種範圍分別為「僅案件成員／全戶含寄居／全戶但寄居互斥」。全戶模式只取「現戶全戶」，逐列檢查個人註記代碼：**0 現住人口才納入候選名單；1 死亡、2 除口排除；缺漏或未知保留待確認**。再套用含寄居或寄居互斥規則，依證號合併去重，保留原成員及各戶來源。 |
| 必要成員核對 | 不在兩戶中的原案件成員仍另列保留。必要婚姻、配偶、戶籍或成員資料未齊，或必要成員有死亡／除口等待補正差異時，**整批暫不啟動社福、所得及財產查調**；已取得資料仍供工作臺檢視。核對通過後才進入授權分流。 |
| ③ 逐人逐項授權及來源查調 | 對每一位人員、每一項社福／所得／動產／不動產需求分別走一次。未要求、未納入或不查配偶者不發查調、不列待授權；納入規則未定者待確認。原案件成員採本次授權，自動發現人員須有本人有效授權。**缺授權只阻擋該人的該項，其他已授權者可繼續。** |
| ④ 資料初判與工作臺 | 已發出查調者另判斷來源是否成功、欄位及資料期間是否可用；未發出或來源不足者仍保留各自狀態。彙整所有人與項目後，各項初判分別檢查證據是否足夠；足夠才判定，不足則保留無法判定。最後保存來源狀態、待辦、初判、歷次批次及閱覽紀錄。 |

**來源與授權補充：**

- 戶役政及申請人婚姻依核准用途取得，已取得者沿用；「僅案件成員」只是不展開全戶，仍取得基本戶役政。這部分不以社福、所得及財產的授權布林值決定是否執行。
- 本次原成員以 \`members[].isConsentGranted\` 為準：true 才查；false 不查，舊授權不得覆蓋本次 false。同一人也由戶籍找到時，仍沿用原成員身分及本次授權。
- 自動發現且未列本次成員者，須有涵蓋本次範圍及項目的本人有效授權，不繼承申請人、配偶或他人授權，也不為補授權而改列原案件成員。
- \`skipSpouseInquiry=true\` 優先排除配偶需求；即使配偶已列原成員且已授權，也不另查配偶本人或配偶全戶。申請人婚姻仍查，配偶隨申請人全戶回傳者僅保留戶籍來源紀錄。
- 「全戶但寄居互斥」依戶政來源的互斥規則處理，不能自行改成一律排除所有寄居者。來源結果不足時保留範圍缺漏。
- 相同冪等鍵且內容相同時沿用原批次，不重複發出來源查調；新批次流程與驗證錯誤依 4.1、4.2、4.5 處理。

#### 3.2.2 各項初判與停止範圍

${retainedTables}

本節完整流程圖為判斷與分流依據。文件開頭既有的「跨機關查調機制流程圖.png」為概念示意，未同步本節所有細節。

`;
  const newline=original.includes('\r\n')?'\r\n':'\n';
  const normalized=section.replace(/\r\n/g,'\n').replace(/\n/g,newline);
  fs.writeFileSync(target,original.slice(0,start)+normalized+original.slice(end),'utf8');
  console.log('Published one complete diagram, viewer and document section');
})().catch(error=>{console.error(error);process.exitCode=1;});
