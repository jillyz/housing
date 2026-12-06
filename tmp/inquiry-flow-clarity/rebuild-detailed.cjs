const fs = require('node:fs');
const path = require('node:path');
const target = path.resolve(__dirname, '../../規格文件/跨機關查調機制.md');
const classes = {
  action: 'fill:#eaf2ff,stroke:#3b6db4,color:#143b6b,stroke-width:1.5px',
  decision: 'fill:#f1eaff,stroke:#7e57c2,color:#503080,stroke-width:1.5px',
  ready: 'fill:#e4f6ee,stroke:#2f8a63,color:#145a3d,stroke-width:1.5px',
  pending: 'fill:#fff2db,stroke:#c9851a,color:#805300,stroke-width:1.5px',
  saved: 'fill:#f1f5f9,stroke:#64748b,color:#334155,stroke-width:1.5px',
  rejected: 'fill:#fdecec,stroke:#b94c4c,color:#7f1d1d,stroke-width:1.5px'
};
const graphs = [
  {
    id: 'A', name: '案件受理、婚姻與不查配偶判斷', spacing: 440,
    source: `flowchart LR
    A_VALID{"案件、權限及<br/>輸入驗證通過？"}
    A_REJECT["拒絕本次請求<br/>不建新批次、不啟動查調"]
    A_BATCH["讀取既有案件並建批次<br/>保存成員、授權與標準"]
    A_MARRIAGE["以 members[0] 查婚姻<br/>不查配偶時也須執行"]
    A_KNOWN{"婚姻資料<br/>完整可辨識？"}
    A_HAS{"申請人<br/>有配偶？"}
    A_SKIP{"不查調配偶註記<br/>是否為 true？"}
    A_NO_SPOUSE["明確無配偶<br/>不延伸配偶查調需求"]
    A_SKIP_SPOUSE["記錄不查調配偶<br/>不對配偶本人或全戶發查調"]
    A_TO_B(["接圖 B：確認必要配偶資料"])
    A_TO_C(["接圖 C：依名單範圍取戶籍"])
    A_PENDING["待補正：婚姻不明<br/>保存來源失敗／缺漏原因<br/>暫不查社福／所得／財產"]
    A_VALID -- "未通過" --> A_REJECT
    A_VALID -- "通過" --> A_BATCH --> A_MARRIAGE --> A_KNOWN
    A_KNOWN -- "否" --> A_PENDING
    A_KNOWN -- "是" --> A_HAS
    A_HAS -- "無配偶" --> A_NO_SPOUSE --> A_TO_C
    A_HAS -- "有配偶" --> A_SKIP
    A_SKIP -- "true，不查配偶" --> A_SKIP_SPOUSE --> A_TO_C
    A_SKIP -- "false 或未傳，照常" --> A_TO_B`,
    groups: { action: 'A_BATCH,A_MARRIAGE', decision: 'A_VALID,A_KNOWN,A_HAS,A_SKIP', saved: 'A_NO_SPOUSE,A_SKIP_SPOUSE,A_TO_B,A_TO_C', pending: 'A_PENDING', rejected: 'A_REJECT' }
  },
  {
    id: 'B', name: '配偶比對、分戶資料與所得需求', spacing: 740,
    source: `flowchart LR
    B_START(["由圖 A 進入：已婚且本次須查配偶"])
    B_NAME["取得配偶姓名<br/>比對本次 members"]
    B_MATCH{"配偶姓名已匹配<br/>本次案件成員？"}
    B_EXISTING["以來源證號確認同一人<br/>沿用原成員及本次授權"]
    B_SEPARATE["依本案規則標記配偶分戶<br/>另取得必要配偶戶籍資料"]
    B_ID{"必要配偶身分資料<br/>完整且可確認同一人？"}
    B_MERGE["依證號合併去重<br/>建立配偶所得需求<br/>仍須後續檢核本人授權"]
    B_END(["接圖 C：依名單範圍取戶籍"])
    B_PENDING["待補正：配偶身分不足／來源失敗<br/>保留已取得資料與差異<br/>暫不啟動社福、所得及財產查調"]
    B_START --> B_NAME --> B_MATCH
    B_MATCH -- "已匹配" --> B_EXISTING --> B_ID
    B_MATCH -- "未匹配" --> B_SEPARATE --> B_ID
    B_ID -- "否" --> B_PENDING
    B_ID -- "是" --> B_MERGE --> B_END`,
    groups: { action: 'B_NAME,B_EXISTING,B_SEPARATE,B_MERGE', decision: 'B_MATCH,B_ID', saved: 'B_START,B_END', pending: 'B_PENDING' }
  },
  {
    id: 'C', name: '三種名單範圍與現戶全戶篩選', spacing: 216,
    source: `flowchart LR
    C_SCOPE{"本次 query.scope<br/>選擇哪一種範圍？"}
    C_CASE["僅案件成員<br/>不展開全戶<br/>保留原成員及必要配偶需求"]
    C_INCLUDE["全戶含寄居"]
    C_EXCLUSIVE["全戶但寄居互斥"]
    C_QUERY["取得兩戶的現戶全戶<br/>申請人戶＋必要配偶戶<br/>同戶共用；不查配偶則略過配偶戶"]
    C_SOURCE{"戶籍來源回傳<br/>成功且範圍完整？"}
    C_FAILED["保存逾時／失敗／範圍缺漏<br/>標記戶籍資料不完整"]
    C_CODE{"逐列檢查<br/>個人註記代碼"}
    C_CURRENT["0：現住人口<br/>納入候選現住名單"]
    C_LODGER["再依 scope 套用<br/>含寄居／寄居互斥的來源規則"]
    C_REMOVED["1：死亡；2：除口<br/>不列現住名單、不自動延伸查調<br/>保留排除原因及原成員比對差異"]
    C_UNKNOWN["缺漏／未知代碼<br/>不預設為 0，不納入現住名單<br/>標記資料不完整／待確認"]
    C_SUMMARY["逐列處理完畢<br/>彙整現住名單、排除及缺漏紀錄"]
    C_END(["接圖 D：合併名單並核對必要成員"])
    C_SCOPE -- "CASE_MEMBERS" --> C_CASE --> C_END
    C_SCOPE -- "全戶含寄居" --> C_INCLUDE --> C_QUERY
    C_SCOPE -- "全戶但寄居互斥" --> C_EXCLUSIVE --> C_QUERY
    C_QUERY --> C_SOURCE
    C_SOURCE -- "否" --> C_FAILED --> C_SUMMARY
    C_SOURCE -- "是" --> C_CODE
    C_CODE -- "0" --> C_CURRENT --> C_LODGER --> C_SUMMARY
    C_CODE -- "1 或 2" --> C_REMOVED --> C_SUMMARY
    C_CODE -- "缺漏／未知" --> C_UNKNOWN --> C_SUMMARY
    C_SUMMARY --> C_END`,
    groups: { action: 'C_QUERY,C_INCLUDE,C_EXCLUSIVE,C_CASE,C_LODGER', decision: 'C_SCOPE,C_SOURCE,C_CODE', ready: 'C_CURRENT', saved: 'C_REMOVED,C_SUMMARY,C_END', pending: 'C_FAILED,C_UNKNOWN' }
  },
  {
    id: 'D', name: '名單合併、業務納入與必要成員核對', spacing: 888,
    source: `flowchart LR
    D_START(["圖 C：原成員＋戶籍來源"])
    D_MERGE["依證號合併去重<br/>保留原成員及多重來源"]
    D_OTHER["兩戶以外的原案件成員<br/>另列保留，不刪除"]
    D_SCOPE["不查配偶優先排除<br/>套用業務納入規則<br/>規則未定者待確認"]
    D_BASIC["依核准用途取得基本戶役政<br/>已取得者沿用，僅成員也要查<br/>死亡／除口差異保留核對"]
    D_OK{"必要成員齊全？<br/>婚姻／配偶／戶籍足夠？<br/>無待補正差異？"}
    D_PENDING["整批待補正<br/>不查社福／所得／財產<br/>保存既有資料供工作臺檢視"]
    D_END(["核對通過 → 接圖 E"])
    D_START --> D_MERGE --> D_OTHER --> D_SCOPE --> D_BASIC --> D_OK
    D_OK -- "否" --> D_PENDING
    D_OK -- "是" --> D_END`,
    groups: { action: 'D_MERGE,D_OTHER,D_SCOPE,D_BASIC', decision: 'D_OK', ready: 'D_END', saved: 'D_START', pending: 'D_PENDING' }
  },
  {
    id: 'E', name: '逐人逐項決定查或不查', spacing: 125,
    source: `flowchart TB
    E_SCOPE{"這一人 × 這一項目<br/>本次有要求且已確認納入？"}
    E_EXCLUDED["未要求／未納入／不查配偶<br/>不查調，不列待授權"]
    E_UNDECIDED["業務納入規則未定<br/>不自行查調，保留待確認"]
    E_MEMBER{"此人已列於<br/>本次 members？"}
    E_INPUT{"本次 isConsentGranted<br/>是否為 true？"}
    E_RECORD{"有涵蓋本次範圍及項目的<br/>本人有效授權？"}
    E_FALSE["本次未同意：不查調<br/>保留待授權<br/>不得以舊授權覆蓋 false"]
    E_NONE["未取得本人授權：不查調<br/>保留待授權<br/>不繼承申請人或其他人授權"]
    E_MEMBER_CALL["原成員：發出該項查調<br/>保存本次授權及來源狀態"]
    E_FOUND_CALL["自動發現者：發出該項查調<br/>保存本人有效授權及來源狀態"]
    E_END(["各人各項分別留存狀態<br/>接圖 F：來源結果與資格初判"])
    E_SCOPE -- "未要求／未納入" --> E_EXCLUDED --> E_END
    E_SCOPE -- "納入規則未定" --> E_UNDECIDED --> E_END
    E_SCOPE -- "已要求且已納入" --> E_MEMBER
    E_MEMBER -- "是，原案件成員" --> E_INPUT
    E_MEMBER -- "否，自動發現人員" --> E_RECORD
    E_INPUT -- "true" --> E_MEMBER_CALL
    E_INPUT -- "false" --> E_FALSE --> E_END
    E_RECORD -- "有" --> E_FOUND_CALL
    E_RECORD -- "無" --> E_NONE --> E_END
    E_MEMBER_CALL --> E_END
    E_FOUND_CALL --> E_END`,
    groups: { action: 'E_MEMBER_CALL,E_FOUND_CALL', decision: 'E_SCOPE,E_MEMBER,E_INPUT,E_RECORD', saved: 'E_EXCLUDED,E_END', pending: 'E_UNDECIDED,E_FALSE,E_NONE' }
  },
  {
    id: 'F', name: '來源結果、各項初判與工作臺', spacing: 490,
    source: `flowchart LR
    F_CALLED{"這一人這一項<br/>有發出來源查調？"}
    F_NO_CALL["保留未納入／待確認／待授權<br/>未取得的金額不當作 0"]
    F_SOURCE{"來源成功回傳，必要欄位<br/>及資料基準日／期間可供採用？"}
    F_USABLE["保存可用來源資料與實際期間<br/>來源明確無該類所得／財產才採 0"]
    F_MISSING["保存逾時／失敗／缺漏及實際期間<br/>不將已授權或已呼叫當成來源成功"]
    F_SUMMARY["彙整所有人與項目的資料、排除及待辦<br/>分別整理每一項初判所需的受查範圍"]
    F_ENOUGH{"對這一項初判<br/>已有足夠證據可判定？"}
    F_CALCULATE["依本項標準判定<br/>所得、動產／不動產、自有住宅、級距<br/>平均所得分母固定使用傳入家庭總成員數"]
    F_UNKNOWN["本項無法判定<br/>保留缺授權／失敗／資料不足等原因<br/>不推定零金額、無住宅或資格符合"]
    F_VIEW["中央工作臺同時呈現<br/>來源執行狀態、待辦、實際值及各項初判<br/>部分項目可判定，不代表整案均完成或符合"]
    F_HISTORY["保存本批次資料及標準快照<br/>保留歷次版本與閱覽紀錄<br/>補正或補授權後以同一 API 建立新批次"]
    F_CALLED -- "否" --> F_NO_CALL --> F_SUMMARY
    F_CALLED -- "是" --> F_SOURCE
    F_SOURCE -- "可用" --> F_USABLE --> F_SUMMARY
    F_SOURCE -- "逾時／失敗／不足" --> F_MISSING --> F_SUMMARY
    F_SUMMARY --> F_ENOUGH
    F_ENOUGH -- "足夠" --> F_CALCULATE --> F_VIEW
    F_ENOUGH -- "不足" --> F_UNKNOWN --> F_VIEW
    F_VIEW --> F_HISTORY`,
    groups: { action: 'F_SUMMARY,F_CALCULATE', decision: 'F_CALLED,F_SOURCE,F_ENOUGH', ready: 'F_USABLE', saved: 'F_VIEW,F_HISTORY', pending: 'F_NO_CALL,F_MISSING,F_UNKNOWN' }
  }
];

if (require.main !== module) {
  module.exports = {graphs, classes};
  return;
}

function diagram(id) {
  const item = graphs.find(graph => graph.id === id);
  const init = {theme:'base',themeVariables:{fontFamily:'Microsoft JhengHei, sans-serif',fontSize:'18px',lineColor:'#64748b',edgeLabelBackground:'#ffffff'},flowchart:{nodeSpacing:item.spacing,rankSpacing:20,curve:'linear'}};
  const styles = Object.entries(classes).map(([name, style]) => `    classDef ${name} ${style};`).join('\n');
  const assignments = Object.entries(item.groups).map(([name, ids]) => `    class ${ids} ${name};`).join('\n');
  return `**圖 ${id}｜${item.name}**\n\n\`\`\`mermaid\n%%{init: ${JSON.stringify(init)}}%%\n${item.source}\n\n${styles}\n${assignments}\n\`\`\`\n\n[放大檢視圖 ${id}（SVG）](流程圖/跨機關查調機制-${id}.svg)\n`;
}

const sections = [
`### 3.2 流程圖

本節將判斷完整畫成 **A～F 六張相接的細圖**，分屬三個階段。每張圖的出口標示下一張圖；橘色待辦要看清楚是「整批暫停」還是「個別人員／項目暫不查調」，不能互相替代。

| 階段 | 圖與接續方式 | 是否可進入下一步 |
|---|---|---|
| 第一階段：戶役政及名單確認 | A 受理與婚姻 → 必要時 B 配偶確認 → C 名單範圍與現住人口篩選 → D 合併及必要成員核對 | 只有必要成員核對通過，才可進入 E；待補正者保存已取得資料，供工作臺檢視 |
| 第二階段：授權與實際查調 | E 針對「每一人 × 每一項社福、所得或財產」判斷是否發出來源查調 | 缺授權只阻擋該人的該項查調；其他已納入且有授權者可繼續 |
| 第三階段：來源資料及資格初判 | F 先確認來源是否可用，再按各項初判所需資料分別判定，最後供工作臺檢視 | 來源成功、資料足夠及資格符合是三個不同判斷，均分別保存 |

**分色圖例：** 藍色方框＝處理／查調；紫色菱形＝條件判斷；綠色＝資料可用或前置核對通過；橘色＝待補正、待確認、待授權或無法判定；灰色＝保存／接續；紅色＝請求被拒絕。每個節點均另附文字，綠色不代表整案資格符合。

#### 3.2.1 第一階段：戶役政、配偶與名單確認

**輸入與驗證。** 機關一次送出案件編號、查調基準日、家庭總成員數、完整成員與授權、名單範圍、查調項目及資格標準。機關憑證、案件歸屬、既有申請人一致性、欄位及冪等鍵依 4.1、4.2、4.5 驗證；相同冪等鍵且內容相同時沿用原批次，不重複查調。本圖從本次請求需建立新批次時開始。
`,
diagram('A'),
`圖 A 的「無配偶」是來源明確確認無配偶，包含非有偶的婚姻狀態；婚姻不明不走這條路。已婚且不查配偶時，即使配偶已列成員或已有授權，也不對配偶本人或配偶全戶另發查調；申請人婚姻與本人戶籍仍照常處理。
`,
diagram('B'),
`圖 B 的姓名比對是既有流程步驟，最後仍以來源身分證字號確認同一人並去重；不能只憑同名就合併。未匹配者依本案規則標記配偶分戶並取得必要戶籍；後續以來源確認戶別，不能因配偶戶未回傳就推定同戶。配偶已列原案件成員者使用同一人的本次授權；未列者保留配偶需求，另於圖 E 檢核其本人有效授權。
`,
diagram('C'),
`圖 C 只對全戶模式展開「現戶全戶」。取得的每一列都必須檢查來源「個人註記代碼」：**0＝現住人口、1＝死亡、2＝除口**；0 才能進入現住名單，接著套用含寄居或寄居互斥規則。1／2 只帶排除及比對差異紀錄進入圖 D，不能由這些排除列自動建立受查人；未知或缺漏不預設為 0。

「全戶但寄居互斥」依戶政來源的互斥規則處理，與「全戶含寄居」分開；來源未提供完整對應結果時保留範圍不足。此處不自行補造來源未定義的互斥成員規則。
`,
diagram('D'),
`圖 D 保留三種資料：原案件成員快照、篩選後現住名單、來源排除／缺漏與差異。原成員不在兩戶中仍另列保留；但必要成員若被來源明確回傳為死亡或除口，不能重新當作現住人口，須待補正。必要的婚姻、配偶、戶籍範圍或成員資料未齊時，**整批停在圖 D，不啟動社福、所得及財產查調**。

戶役政及婚姻查詢依核准用途執行；僅案件成員模式也要取得基本戶役政，同批次已取得者直接沿用。其執行不以社福、所得及財產的 \`isConsentGranted\` 作開關。戶籍人口筆數、原成員筆數及授權人數均不取代傳入的 \`familyTotalMemberCount\`。

#### 3.2.2 第二階段：逐人逐項授權與實際查調

**進入條件：圖 D 必要成員核對通過。** 下圖對每一位人員、每一項社福／所得／動產／不動產需求各執行一次判斷。先確認本次要求及業務納入，再檢核授權；「已授權」不能讓未納入或規則未定的項目自行開始查調。
`,
diagram('E'),
`圖 E 的判斷順序如下：

| 狀況 | 是否查調 | 保存內容與限制 |
|---|---|---|
| 未要求、未納入，或設定不查配偶 | 不發出查調 | 記錄未要求／未納入／不查配偶，不列待授權 |
| 業務納入規則未定 | 不發出查調 | 保留待確認；已有授權也不能自行納入，相關初判仍須檢核必要範圍是否足夠 |
| 已列本次 members，isConsentGranted=true | 發出已納入的要求項目 | 每人一個授權布林值展開到本次要求項目，仍逐人逐項保存執行結果 |
| 已列本次 members，isConsentGranted=false | 不發出查調 | 保留本次未同意及待授權原因；即使有舊授權也不得覆蓋本次 false |
| 戶籍自動發現、未列本次 members，有適用本次範圍及項目的本人有效授權 | 發出該授權涵蓋的要求項目 | 保存授權依據；不改列原案件成員，不繼承申請人或他人授權 |
| 戶籍自動發現、未列本次 members，沒有適用的本人有效授權 | 不發出查調 | 保留待授權，仍保留應查需求與後續初判缺漏檢核 |

**個別缺授權不等於整批停止。** 例如申請人同意、必要配偶未授權，必要成員核對通過後，可查申請人的已納入項目，配偶的相關項目保留待授權；不能刪除配偶需求後宣告所得完整，也不能直接將配偶所得填為 0。

#### 3.2.3 第三階段：來源結果、各項資格初判與檢視

圖 F 先逐人逐項保存來源結果，再彙整成各項初判的必要資料。待授權、來源逾時、來源失敗、必要欄位缺漏及業務範圍待確認均保留各自原因，不混成「無所得／無財產」。
`,
diagram('F'),
`**各項初判實際計算什麼：**

| 初判項目 | 資料足夠時的計算／判斷 | 資料不足時 |
|---|---|---|
| 年所得與每人每月平均所得 | 家庭年所得依本次納入規則加總；每人每月平均所得＝家庭年所得合計 ÷ 12 ÷ 傳入的 familyTotalMemberCount，再與標準比對 | 必要所得未齊時，相關初判無法判定；不刪除未授權者後重算分母，不再加一次胎兒數 |
| 動產 | 個人存款本金＝利息 ÷（利率參數 ÷ 100）；加計有價證券、中獎及其他一次性給予所得，再加總全案動產；須小於動產限額。利率未傳採 1.67（%），依 4.3.2 保存參數 | 未取得必要資料不補 0；未選動產時不執行該項查調與初判 |
| 不動產價值 | 依本次納入的受查人及不動產價值標準比對，與自有住宅判斷分開保存 | 未選不動產時不執行；已選但必要資料未齊時，保留無法判定 |
| 自有住宅 | 僅檢查公告範圍縣市內住宅。依 4.3.3 檢查完全持有、個別共有換算面積 >40㎡、戶籍設於持有住宅地址、同一住宅多人持分合計為 1 或換算面積合計 ≥40㎡；任一成立即有，全部有足夠資料且皆不成立才無 | 已判定有輸出 1、已判定無輸出 2；未查、未選、不足或無授權時保留 NULL，不以 2 代替未知 |
| 所得級距 | 依傳入順序判斷 LAW／INCOME／COMBINED；AND／OR 依成立、不成立、無法判定三值規則，不跳過前級未知直接套後級，詳 4.3.1 | 缺必要條件時保留無法判定；OR 已可由其中一項確定成立時可判該級，但不將其他未完成項目標為完成 |

**停止範圍與結果不能混用：**

| 情境 | 停止或保留的範圍 | 仍可繼續／檢視的內容 |
|---|---|---|
| 案件／輸入驗證未通過 | 本次請求拒絕，不建立新批次 | 按 4.5 回應錯誤，不啟動來源查調 |
| 必要婚姻／配偶／戶籍／成員資料不足或有待補正差異 | 整批不進入社福、所得及財產查調 | 已取得戶役政與名單差異可供工作臺核對 |
| 個別人員缺授權或明確未同意 | 該人該項不查調，保留待授權 | 其他已納入且有本人授權者可繼續 |
| 來源失敗、欄位不足或必要範圍待確認 | 受影響項目保留缺漏／待確認；不足以支持的初判無法判定 | 其他已有足夠證據的初判可依規則保存，不代表整案資格符合 |

中央工作臺同時呈現「名單核對、逐項來源狀態、待辦、實際值／標準／初判、歷次版本」，並記錄人員閱覽。補正或補授權後以相同案件、同一對外 API、全新冪等鍵建立新批次；已完成歷史快照不覆寫。

本節 A～F 為新版流程依據。文件開頭的「跨機關查調機制流程圖.png」為既有機制示意，未同步本節所有細節，不能取代上述判斷與授權分流。
`
];

const original = fs.readFileSync(target, 'utf8');
const start = original.indexOf('### 3.2 流程圖');
const end = original.indexOf('### 3.3 名單範圍', start);
if (start < 0 || end < 0) throw new Error('Missing section boundaries');
const newline = original.includes('\r\n') ? '\r\n' : '\n';
const replacement = sections.join('\n').trimEnd().replace(/\n/g, newline) + newline + newline;
fs.writeFileSync(target, original.slice(0, start) + replacement + original.slice(end), 'utf8');
fs.writeFileSync(path.join(__dirname, 'graph-metadata.json'), JSON.stringify(graphs.map(({id,name,spacing}) => ({id,name,spacing})), null, 2));
console.log(`Updated section 3.2 with ${graphs.length} connected detailed diagrams`);
