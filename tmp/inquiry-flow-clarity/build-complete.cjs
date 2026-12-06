const fs = require('node:fs');
const path = require('node:path');
const {graphs, classes} = require('./rebuild-detailed.cjs');
const outputDirectory = path.resolve(__dirname, '../../規格文件/流程圖');
fs.mkdirSync(outputDirectory, {recursive:true});
const removed = new Set(['A_TO_B','A_TO_C','B_START','B_END','C_END','D_START','D_END','E_END','F_CALLED','F_NO_CALL']);
const labels = {
  A_VALID: '{"① 案件、權限及<br/>輸入驗證通過？"}',
  A_REJECT: '(["拒絕本次請求<br/>不建新批次、不啟動查調"])',
  A_BATCH: '["讀取案件、建立批次<br/>保存成員／授權／標準"]',
  A_MARRIAGE: '["查申請人婚姻<br/>不查配偶也要執行"]',
  A_SKIP: '{"不查配偶註記<br/>為 true？"}',
  A_SKIP_SPOUSE: '["不查配偶本人／全戶<br/>記錄不查配偶"]',
  A_PENDING: '(["待補正：婚姻不明<br/>不查社福／所得／財產<br/>工作臺可檢視已取得資料"])',
  B_NAME: '["取得配偶姓名<br/>比對本次案件成員"]',
  B_EXISTING: '["來源證號確認同一人<br/>沿用原成員與本次授權"]',
  B_SEPARATE: '["未匹配：標記配偶分戶<br/>另取必要配偶戶籍"]',
  B_ID: '{"必要配偶身分<br/>完整且一致？"}',
  B_MERGE: '["合併配偶所得需求<br/>證號去重；仍須本人授權"]',
  B_PENDING: '(["待補正：配偶資料不足<br/>不查社福／所得／財產<br/>工作臺可檢視已取得資料"])',
  C_SCOPE: '{"② 本次名單範圍？"}',
  C_CASE: '["僅案件成員<br/>不展開全戶<br/>保留必要配偶需求"]',
  C_QUERY: '["取得兩戶現戶全戶<br/>申請人＋必要配偶<br/>明確同戶共用；不查配偶則略過配偶戶"]',
  C_SOURCE: '{"戶籍來源成功<br/>且範圍完整？"}',
  C_FAILED: '["保存來源失敗／範圍缺漏<br/>標記戶籍資料不完整"]',
  C_CURRENT: '["0＝現住人口<br/>納入候選現住名單"]',
  C_LODGER: '["套用含寄居／寄居互斥<br/>依本次範圍及來源規則"]',
  C_REMOVED: '["1＝死亡；2＝除口<br/>不列現住名單<br/>保留排除原因及原成員差異"]',
  C_UNKNOWN: '["缺漏／未知代碼<br/>不預設 0、不列現住名單<br/>保留資料不足／待確認"]',
  C_SUMMARY: '["逐列處理後彙整<br/>現住名單、排除與缺漏"]',
  D_SCOPE: '["不查配偶優先排除<br/>套用業務納入規則<br/>規則未定者待確認"]',
  D_BASIC: '["取得／沿用基本戶役政<br/>僅成員模式也須執行<br/>死亡／除口差異保留核對"]',
  D_OK: '{"必要成員齊全？<br/>婚姻／配偶／戶籍足夠？<br/>無待補正差異？"}',
  D_PENDING: '(["整批待補正<br/>不查社福／所得／財產<br/>工作臺可檢視已取得資料"])',
  E_SCOPE: '{"③ 每一人 × 每一項<br/>本次有要求且已納入？"}',
  E_EXCLUDED: '["未要求／未納入／不查配偶<br/>不查調、不列待授權"]',
  E_UNDECIDED: '["業務納入未定<br/>不查調，保留待確認"]',
  E_INPUT: '{"本次授權同意？<br/>isConsentGranted"}',
  E_RECORD: '{"有適用本次範圍<br/>與項目的本人有效授權？"}',
  E_FALSE: '["本次未同意：不查<br/>待授權；舊授權不得覆蓋"]',
  E_NONE: '["沒有本人有效授權：不查<br/>待授權；不繼承他人授權"]',
  E_MEMBER_CALL: '["原成員：發出該項查調<br/>保存本次授權依據"]',
  E_FOUND_CALL: '["自動發現者：發出查調<br/>保存本人有效授權依據"]',
  F_SOURCE: '{"來源成功，且必要欄位<br/>及資料期間可供採用？"}',
  F_USABLE: '["保存可用來源資料<br/>明確無所得／財產才採 0"]',
  F_MISSING: '["保存逾時／失敗／缺漏<br/>不將已授權視為查調成功"]',
  F_SUMMARY: '["④ 彙整所有人與項目<br/>整理各項初判必要資料"]',
  F_ENOUGH: '{"對這一項初判<br/>已有足夠證據？"}',
  F_CALCULATE: '["依標準作各項初判<br/>所得、財產、自有住宅、級距<br/>平均所得分母固定採傳入家庭總成員數"]',
  F_UNKNOWN: '["本項無法判定<br/>保存缺授權／失敗／缺漏原因<br/>不推定 0、無住宅或資格符合"]',
  F_VIEW: '["⑤ 中央工作臺檢視<br/>來源狀態、待辦、實際值及初判<br/>部分可判定不代表整案完成或符合"]',
  F_HISTORY: '(["保存本批次快照、歷次與閱覽紀錄<br/>補正／補授權後以同一 API 建立新批次"])'
};

const nodes = new Map();
const groups = {};
for (const graph of graphs) {
  for (const line of graph.source.split('\n')) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)([\[({].*)$/);
    if (match && !removed.has(match[1])) nodes.set(match[1], labels[match[1]] || match[2]);
  }
  for (const [kind, ids] of Object.entries(graph.groups)) {
    groups[kind] ||= new Set();
    for (const id of ids.split(',')) if (!removed.has(id)) groups[kind].add(id);
  }
}

let edges = [
 ['A_VALID','A_REJECT','未通過'], ['A_VALID','A_BATCH','通過'], ['A_BATCH','A_MARRIAGE'], ['A_MARRIAGE','A_KNOWN'],
 ['A_KNOWN','A_PENDING','否'], ['A_KNOWN','A_HAS','是'], ['A_HAS','A_NO_SPOUSE','無配偶'],
 ['A_NO_SPOUSE','C_SCOPE'], ['A_HAS','A_SKIP','有配偶'], ['A_SKIP','A_SKIP_SPOUSE','true'],
 ['A_SKIP_SPOUSE','C_SCOPE'], ['A_SKIP','B_NAME','false／未傳'],
 ['B_NAME','B_MATCH'], ['B_MATCH','B_EXISTING','已匹配'], ['B_MATCH','B_SEPARATE','未匹配'],
 ['B_EXISTING','B_ID'], ['B_SEPARATE','B_ID'], ['B_ID','B_PENDING','否'], ['B_ID','B_MERGE','是'], ['B_MERGE','C_SCOPE'],
 ['C_SCOPE','C_CASE','僅案件成員'], ['C_SCOPE','C_INCLUDE','全戶含寄居'], ['C_SCOPE','C_EXCLUSIVE','全戶但寄居互斥'],
 ['C_CASE','D_MERGE'], ['C_INCLUDE','C_QUERY'], ['C_EXCLUSIVE','C_QUERY'], ['C_QUERY','C_SOURCE'],
 ['C_SOURCE','C_FAILED','否'], ['C_SOURCE','C_CODE','是'], ['C_FAILED','C_SUMMARY'],
 ['C_CODE','C_CURRENT','0'], ['C_CURRENT','C_LODGER'], ['C_LODGER','C_SUMMARY'],
 ['C_CODE','C_REMOVED','1／2'], ['C_REMOVED','C_SUMMARY'], ['C_CODE','C_UNKNOWN','缺漏／未知'], ['C_UNKNOWN','C_SUMMARY'],
 ['C_SUMMARY','D_MERGE'], ['D_MERGE','D_OTHER'], ['D_OTHER','D_SCOPE'], ['D_SCOPE','D_BASIC'], ['D_BASIC','D_OK'],
 ['D_OK','D_PENDING','否'], ['D_OK','E_SCOPE','是'],
 ['E_SCOPE','E_EXCLUDED','不查此項'], ['E_SCOPE','E_UNDECIDED','納入未定'], ['E_SCOPE','E_MEMBER','已要求且納入'],
 ['E_MEMBER','E_INPUT','是，原成員'], ['E_MEMBER','E_RECORD','否，自動發現'],
 ['E_INPUT','E_FALSE','false'], ['E_INPUT','E_MEMBER_CALL','true'], ['E_RECORD','E_FOUND_CALL','有'], ['E_RECORD','E_NONE','無'],
 ['E_MEMBER_CALL','F_SOURCE'], ['E_FOUND_CALL','F_SOURCE'],
 ['E_EXCLUDED','F_SUMMARY'], ['E_UNDECIDED','F_SUMMARY'], ['E_FALSE','F_SUMMARY'], ['E_NONE','F_SUMMARY'],
 ['F_SOURCE','F_USABLE','可用'], ['F_SOURCE','F_MISSING','失敗／不足'], ['F_USABLE','F_SUMMARY'], ['F_MISSING','F_SUMMARY'],
 ['F_SUMMARY','F_ENOUGH'], ['F_ENOUGH','F_CALCULATE','足夠'], ['F_ENOUGH','F_UNKNOWN','不足'],
 ['F_CALCULATE','F_VIEW'], ['F_UNKNOWN','F_VIEW'], ['F_VIEW','F_HISTORY']
];
nodes.delete('E_MEMBER_CALL'); nodes.delete('E_FOUND_CALL');
nodes.set('QUERY','["發出該人該項來源查調<br/>保存本次同意／本人有效授權依據"]');
groups.action.delete('E_MEMBER_CALL'); groups.action.delete('E_FOUND_CALL'); groups.action.add('QUERY');
const uniqueEdges=new Set();
edges=edges.map(([a,b,label])=>[
  ['E_MEMBER_CALL','E_FOUND_CALL'].includes(a)?'QUERY':a,
  ['E_MEMBER_CALL','E_FOUND_CALL'].includes(b)?'QUERY':b,label
]).filter(edge=>{const key=JSON.stringify(edge);if(uniqueEdges.has(key))return false;uniqueEdges.add(key);return true;});
for (const [from,to] of edges) {
  if (!nodes.has(from) || !nodes.has(to)) throw new Error('Missing node: '+from+' -> '+to);
}

const init = {theme:'base',themeVariables:{fontFamily:'Microsoft JhengHei, sans-serif',fontSize:'18px',lineColor:'#64748b',edgeLabelBackground:'#ffffff'},flowchart:{nodeSpacing:24,rankSpacing:28,padding:12,wrappingWidth:230,curve:'linear'}};
const source = [
  '%%{init: '+JSON.stringify(init)+'}%%', 'flowchart TB',
  ...[...nodes].map(([id,label])=>'    '+id+label), '',
  ...edges.map(([from,to,label])=>'    '+from+(label?' -- "'+label+'" --> ':' --> ')+to), '',
  ...Object.entries(classes).map(([kind,style])=>'    classDef '+kind+' '+style+';'),
  ...Object.entries(groups).map(([kind,ids])=>'    class '+[...ids].filter(id=>nodes.has(id)).join(',')+' '+kind+';')
].join('\n');
fs.writeFileSync(path.join(outputDirectory,'跨機關查調機制-完整流程.mmd'),source+'\n');
fs.writeFileSync(path.join(__dirname,'complete-model.json'),JSON.stringify({nodes:[...nodes],edges},null,2));
console.log(JSON.stringify({nodes:nodes.size,edges:edges.length}));
