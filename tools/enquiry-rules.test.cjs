const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const data = fs.readFileSync(path.join(root, 'backend/assets/js/enquiry-rules-data.js'), 'utf8');
const script = fs.readFileSync(path.join(root, 'backend/assets/js/enquiry-rules.js'), 'utf8');
const historyScript = fs.readFileSync(path.join(root, 'backend/assets/js/enquiry-rules-history.js'), 'utf8');
const caseIds = ["LA115A00000001","LF115F00000002","CH115F00000003","LH115H00000004","LB115B00000005","LA115A00000006","CH115D00000007","LE115E00000008","LF115F00000009","LH115H00000010","CH115F00000011"];
caseIds.push(...Array.from({ length: 11 }, (_, index) => `CH115F${String(index + 12).padStart(8, '0')}`));
const representativeOrder = [5, 7, 12, 2, 1, 11, 10].map(number => caseIds[number - 1]);
const listOrder = [5, 7, 12, 2, 1, 11, 10, 22, 4, 3, 15, 16, 17, 13, 14, 19, 20, 21, 18, 6, 8, 9].map(number => caseIds[number - 1]);
// 既有列表回歸檢查使用全部案例；代表案例的預設行為另行驗證。
function setup(id = 'LA115A00000001', supplemented = false, list = false, batch = '', examples = 'all') {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', innerHTML: '', handlers: {}, addEventListener(name, callback) { this.handlers[name] = callback; }, focus() {}, scrollIntoView() {} });
    return nodes.get(id);
  };
  const context = {
    URL, URLSearchParams, Intl,
    location: { search: `?case=${id}${supplemented ? '&members=complete' : ''}${batch ? '&batch=' + batch : ''}${list && examples === 'all' ? '&examples=all' : ''}`, pathname: `/backend/enquiry-${list ? 'hub' : 'detail'}.html`, href: `http://localhost/backend/enquiry-detail.html?case=${id}`, assign(url) { this.assigned = url; } },
    history: { replaceState() {} },
    document: { querySelectorAll() { return []; }, getElementById(id) { if (id === (list ? 'detailBody' : 'enquiryCaseList')) return null; return node(id); } }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(data, context);
  vm.runInContext(historyScript, context);
  vm.runInContext(script, context);
  return { model: context.EnquiryRuleDemo, node, context, html: node(list ? 'enquiryCaseList' : 'detailBody').innerHTML };
}

function withLodgers(model, record) {
  const lodgers = model.people(model.cases[0]).filter(person => person.caseRequired === false);
  const firstKey = Math.max(...model.people(record).map(person => person.key)) + 1;
  record.households[0].members.push(...JSON.parse(JSON.stringify(lodgers)).map((person, index) => ({ ...person, key: firstKey + index })));
  return record;
}

test('統一案件編號符合機關、年度、縣市及八碼流水號，列表明細歷史連結一致', () => {
  const { model, node } = setup('', false, true);
  node('enquiryPageSize').value = '50';
  node('enquiryPageSize').handlers.change();
  const list = node('enquiryCaseList').innerHTML;
  const agencies = { '國家住都中心': 'CH', '新北市政府': 'LF', '臺北市政府': 'LA', '桃園市政府': 'LH', '臺中市政府': 'LB', '高雄市政府': 'LE' };
  const cities = ['A', 'F', 'F', 'H', 'B', 'A', 'D', 'E', 'F', 'H', 'F', ...Array(11).fill('F')];
  assert.equal(new Set(model.cases.map(record => record.id)).size, 22);
  model.cases.forEach((record, index) => {
    assert.match(record.id, /^[A-Z]{2}\d{3}[A-Z]\d{8}$/);
    assert.equal(record.id.length, 14);
    assert.equal(record.id, caseIds[index]);
    assert.equal(record.id.slice(0, 2), agencies[record.agency]);
    assert.equal(record.id.slice(2, 5), '115');
    assert.equal(record.id[5], cities[index]);
    assert.equal(record.id.slice(6), String(index + 1).padStart(8, '0'));
    assert.equal(record.id, record.agencyCode + record.caseYear + record.cityCode + record.sequence);
    if (record.querying) return;
    assert.ok(list.includes(`href="enquiry-detail.html?case=${record.id}"`));
    const detail = setup(record.id);
    assert.ok(detail.html.includes(`<dd>${record.id}</dd>`));
    assert.equal(detail.node('viewHistoryCase').textContent, record.id);
    assert.ok(detail.node('enquiryHistoryBody').innerHTML.includes(`enquiry-detail.html?case=${record.id}&batch=`));
  });
  assert.doesNotMatch(list, /DEMO115/);
});

test('二十二件涵蓋完成、成員未完備及查調中，三代家庭僅無偶案少一位配偶', () => {
  const { model } = setup();
  assert.equal(model.cases.length, 22);
  assert.equal(model.cases.filter(c => model.status(c) === '成員未完備').length, 15);
  assert.equal(model.cases.filter(c => model.status(c) === '查調完成').length, 6);
  assert.equal(model.cases.filter(c => model.status(c) === '查調中').length, 1);
  for (const record of model.cases) {
    assert.ok(model.people(record).some(p => p.key === record.applicant));
    assert.equal(model.canCorrect(record), !model.ready(record) && record.id !== caseIds[10]);
    assert.deepEqual([...new Set(model.people(record).filter(p => p.caseRequired !== false).map(p => p.generation))].sort(), [1, 2, 3]);
    assert.equal(model.requiredKeys(record).length, record.marriage === '無偶' ? 4 : 5);
  }
});

test('各案共用三代家庭基底，無偶案四人，寄居者不納入家庭財務', () => {
  const { model } = setup();
  const expectedNames = ['張大富', '張忠政', '張曉雯', '劉欣慧', '張曉晨'].sort();
  for (const record of model.cases) {
    const family = model.people(record).filter(p => model.requiredKeys(record).includes(p.key));
    assert.deepEqual(Array.from(family, p => p.name).sort(), record.marriage === '無偶' ? expectedNames.filter(name => name !== '劉欣慧') : expectedNames);
    assert.equal(family.find(p => p.name === '張曉雯').title, record.id === 'CH115F00000011' ? '外孫女' : '長孫女');
    assert.equal(family.find(p => p.name === '張曉晨').title, record.separate ? '長子' : '長孫');
    const lodgers = model.householdView(record).flatMap(h => h.members).filter(p => ['陳OO', '廖OO'].includes(p.name));
    assert.equal(lodgers.length, record.includeLodgers === false ? 0 : 2);
    lodgers.forEach(p => { assert.equal(p.title, '寄居'); assert.equal(p.relation, p.excluded ? '其他' : '未填列'); assert.equal(model.requiredKeys(record).includes(p.key), false); });
  }
  const record = withLodgers(model, JSON.parse(JSON.stringify(model.cases[5])));
  const baseline = model.totals(record);
  model.people(record).filter(p => p.caseRequired === false).forEach(p => { p.income = 99999999; p.interest = 99999999; p.fetus = 2; p.properties.push({ value: 99999999 }); });
  assert.deepEqual(model.totals(record), baseline);
  assert.equal(model.population(record).memberCount, 5);
  assert.equal(model.population(record).fetusCount, 1);
});

test('養父註記在張忠政，輔助宣告在張大富；空白註記與來源說明不呈現', () => {
  const { html } = setup('LE115E00000008');
  const family = html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  const rows = [...family.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => m[1]).filter(row => row.includes('<td '));
  const elder = rows.find(row => row.includes('<td data-th="姓名">張大富</td>'));
  const applicant = rows.find(row => row.includes('<td data-th="姓名">張忠政</td>'));
  assert.match(elder, /與申請人關係">父親/);
  assert.match(elder, /rules-note-tag">輔助宣告/);
  assert.match(elder, /張忠政為張大富之輔助人/);
  assert.match(applicant, /養父：張大富/);
  assert.match(applicant, /有養父母：是/);
  assert.doesNotMatch(applicant, /<span>父：/);
  assert.doesNotMatch(elder, /有養父母：是/);
  for (let n = 1; n <= 9; n++) {
    const detail = setup(`${caseIds[n - 1]}`, n <= 4).html;
    assert.doesNotMatch(detail, /有養父母：否|無個人記事|記事類型、代碼與格式參考|docs.google.com\/spreadsheets/);
    assert.match(detail, /data-th="註記"><\/td>/);
    for (const id of ['welfareInfo', 'incomeInfo', 'propertyInfo', 'movableInfo']) {
      const section = detail.match(new RegExp(`<section class="item" id="${id}"[\\s\\S]*?<\\/section>`))[0];
      assert.doesNotMatch(section, /陳OO|廖OO/);
    }
  }
});

test('同一成員跨情境字號固定，十碼格式、性別碼與檢查碼均正確', () => {
  const { model } = setup();
  const regions = [10, 11, 12, 13, 14, 15, 16, 17, 34, 18, 19, 20, 21, 22, 35, 23, 24, 25, 26, 27, 28, 29, 32, 30, 31, 33];
  const genders = { '張大富': '1', '張忠政': '1', '張曉晨': '1', '張曉雯': '2', '劉欣慧': '2', '陳OO': '1', '廖OO': '2' };
  const identities = new Map();
  for (const record of model.cases) for (const person of model.people(record)) {
    const id = person.idNumber;
    assert.match(id, /^[A-Z][12]\d{8}$/);
    assert.equal(id[1], genders[person.name]);
    const region = regions[id.charCodeAt(0) - 65];
    const sum = Math.floor(region / 10) + region % 10 * 9
      + [...id.slice(1)].reduce((total, digit, i) => total + Number(digit) * [8, 7, 6, 5, 4, 3, 2, 1, 1][i], 0);
    assert.equal(sum % 10, 0, `${person.name} 檢查碼`);
    const identityKey = person.key === 208 ? '劉欣慧（同名寄居者）' : person.name;
    if (identities.has(identityKey)) assert.equal(id, identities.get(identityKey));
    identities.set(identityKey, id);
  }
  assert.equal(new Set(identities.values()).size, 8);
});

test('養父及社福資格沿用同一家庭基底，未成年子女逐一列名', () => {
  const { model } = setup();
  for (let n = 1; n <= 9; n++) {
    const record = model.cases[n - 1];
    const applicant = model.people(record).find(p => p.key === record.applicant);
    assert.equal(applicant.adoptiveFather, '張大富');
    assert.equal(applicant.father, '未登載');
    const { html } = setup(record.id, n <= 4);
    const welfare = html.match(/<section class="item" id="welfareInfo"[\s\S]*?<\/section>/)[0];
    const rows = [...welfare.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m => m[1]);
    const elder = rows.find(row => row.includes('data-th="姓名">張大富'));
    const applicantRow = rows.find(row => row.includes('data-th="姓名">張忠政'));
    assert.match(elder, /65歲以上老人/);
    assert.match(elder, /身心障礙（輕度）/);
    assert.match(applicantRow, /中低收入戶/);
    assert.match(applicantRow, /平地原住民/);
    assert.deepEqual([...welfare.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(m => m[1]), ['姓名', '社福資格']);
    assert.doesNotMatch(welfare, /已回傳|data-th="查調結果"|rules-minor-children/);
    assert.match(applicantRow, /育有未成年子女 2 名：張曉雯、張曉晨/);
    assert.doesNotMatch(applicantRow, /身心障礙/);
  }
});

test('配偶分戶由完整申請人戶籍姓名比對確認，缺統號只阻擋配偶戶查詢', () => {
  const { model } = setup();
  for (const record of model.cases.slice(0, 11)) {
    const result = model.spouseCheck(record);
    assert.equal(result.name, '劉欣慧');
    assert.equal(Boolean(result.member), record.declared.includes(record.spouse));
    if (!result.member) {
      assert.equal(result.separate, true);
      assert.equal(result.idNumber, '');
      assert.equal(result.person, undefined);
      assert.equal(result.householdKnown, false);
      assert.equal(record.households[0].members.some(p => p.name === result.name), false);
      assert.equal(model.householdView(record).length, 2);
      assert.equal(model.householdView(record)[1].summaryOnly, true);
      const detail = setup(record.id).html;
      assert.match(detail, /劉欣慧<\/strong>（分戶）/);
      assert.match(detail, /缺少配偶統號（身分證字號）/);
      assert.doesNotMatch(detail, /是否分戶無法判定|或判定是否分戶/);
      assert.match(detail, /id="undeterminedCaseMembers"/);
      assert.match(detail, /<h3>配偶戶籍（分戶）<\/h3>/);
      assert.doesNotMatch(detail, /id="otherCaseMembers"|案件多列成員，須排除/);
      assert.deepEqual(Array.from(model.undeterminedCaseMembers(record), p => p.name), ['張曉晨']);
      assert.equal(model.otherCaseMembers(record).length, 0);
      assert.equal(model.ready(record), false);
      assert.equal(model.status(record), '成員未完備');
      for (const batch of model.batches(record)) assert.match(setup(record.id, false, false, batch.id).html, /data-household-summary="spouse"/);
    }
    const supplemented = model.spouseCheck(record, model.requiredKeys(record));
    assert.equal(supplemented.member.name, '劉欣慧');
    assert.ok(supplemented.idNumber);
    assert.equal(supplemented.householdKnown, true);
    assert.equal(model.undeterminedCaseMembers(record, model.requiredKeys(record)).length, 0);
  }
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  const sameHome = model.spouseCheck(record, record.declared.filter(key => key !== record.spouse));
  assert.equal(sameHome.member, undefined);
  assert.equal(sameHome.separate, false, '配偶雖未填列，若申請人全戶已回傳其統號，仍可確定同戶');
  assert.equal(sameHome.householdKnown, true);
  record.spouse = 999;
  assert.equal(model.spouseCheck(record).member.name, '劉欣慧', '配偶姓名比對不依賴預設配偶鍵值');
  model.people(record).find(p => p.key === record.applicant).spouseName = '未比對到的配偶';
  assert.equal(model.spouseCheck(record).member, undefined);
  assert.equal(model.spouseCheck(record).separate, true);
  assert.equal(model.ready(record), false);
  model.people(record).find(p => p.key === record.applicant).spouseName = '';
  assert.equal(model.spouseCheck(record).separate, null, '沒有明確配偶姓名時不推定分戶');
  record.marriage = '無偶';
  assert.equal(model.spouseCheck(record), null);
});

test('配偶同戶少列不需另一戶，申請人戶或配偶戶未完整時只保留未知歸屬', () => {
  const { model } = setup();
  const same = JSON.parse(JSON.stringify(model.cases[4]));
  same.declared = same.declared.filter(key => key !== same.spouse);
  const wife = model.people(same).find(person => person.key === same.spouse);
  wife.idNumber = '';
  assert.equal(model.spouseCheck(same).separate, false, '姓名已在申請人戶，不以統號有無決定同戶');
  assert.equal(model.spouseCheck(same).householdKnown, true);
  same.households[0].members = same.households[0].members.filter(person => person.name !== '張曉晨');
  assert.deepEqual(Array.from(model.otherCaseMembers(same), person => person.name), ['張曉晨']);
  assert.equal(model.undeterminedCaseMembers(same).length, 0, '同戶名單完整，少列配偶不等於所有歸屬未知');
  const partial = JSON.parse(JSON.stringify(model.cases[2]));
  partial.households[0].complete = false;
  assert.equal(model.spouseCheck(partial).separate, null, '不完整名單沒找到配偶不能推定分戶');
  assert.equal(model.otherCaseMembers(partial).length, 0);
  assert.deepEqual(Array.from(model.undeterminedCaseMembers(partial), person => person.name), ['張曉晨']);
  const failed = JSON.parse(JSON.stringify(model.cases[6]));
  failed.households.splice(1, 1);
  assert.equal(model.spouseCheck(failed).separate, true, '配偶已列但戶籍查詢未完成，仍保留已知分戶');
  assert.equal(model.spouseCheck(failed).householdKnown, false);
  assert.equal(model.otherCaseMembers(failed).length, 0);
  assert.deepEqual(Array.from(model.undeterminedCaseMembers(failed), person => person.name), ['張曉晨']);
  assert.equal(model.householdView(failed)[1].members[0].relation, '配偶');
  const ambiguous = JSON.parse(JSON.stringify(model.cases[4]));
  ambiguous.declared = ambiguous.declared.filter(key => key !== ambiguous.spouse);
  ambiguous.households[0].members.push({ ...ambiguous.households[0].members.find(person => person.name === '劉欣慧'), key: 9000, idNumber: 'OTHER' });
  assert.equal(model.spouseCheck(ambiguous).separate, null, '同名未釐清時不任選同戶身分');
  assert.equal(model.spouseCheck(ambiguous, [...ambiguous.declared, ambiguous.spouse]).separate, false, '補列配偶統號後可排除同名歧義');
});

test('兩戶以外的多列案件成員判為未完備，保留原名單並提醒排除，阻擋完整查調', () => {
  const { model, html } = setup('CH115F00000011');
  const record = model.cases[10];
  const others = model.otherCaseMembers(record);
  assert.deepEqual(Array.from(others, p => p.name), ['張曉雯']);
  assert.equal(others[0].relation, '女兒');
  assert.deepEqual(Object.keys(others[0]).sort(), ['key', 'name', 'relation']);
  assert.equal(record.households.flatMap(h => h.members).some(p => p.key === 114), false);
  assert.equal(model.ready(record), false);
  assert.equal(model.status(record), '成員未完備');
  assert.equal(model.missing(record).length, 0, '只有多列時不誤報少列');
  assert.equal(model.assessment(record), null);
  assert.equal(model.selfOwnedHousing(record), null);
  assert.equal(model.population(record).memberCount, 5);
  assert.equal(model.population(record).total, 6);
  assert.equal(model.totals(record).movable, 197604);
  const family = html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  assert.match(family, /id="otherCaseMembers"><h3>非申請人戶籍、非配偶戶籍<\/h3>/);
  assert.match(family, /<h3>配偶戶籍（分戶）<\/h3>/);
  assert.equal((family.match(/案件多列成員，須排除/g) || []).length, 1);
  const extraBlock = family.match(/<div class="rules-household" id="otherCaseMembers">[\s\S]*?<\/table><\/div>/)[0];
  assert.deepEqual([...extraBlock.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]), ['姓名', '與申請人關係', '提醒']);
  assert.match(extraBlock, /<tr class="rules-member-row--declared">/);
  assert.doesNotMatch(extraBlock, /身分證字號|生日|與戶長關係|data-th="父母"|個人記事|data-th="註記"/);
  for (const cell of family.matchAll(/<td data-th="註記">([\s\S]*?)<\/td>/g)) assert.doesNotMatch(cell[1], /案件多列成員，須排除/);
  assert.match(extraBlock, /data-th="與申請人關係">女兒<\/td><td data-th="提醒"><span class="rules-unfilled">案件多列成員，須排除<\/span><\/td>/);
  assert.doesNotMatch(family, /申請人配偶戶籍（分戶）|其他案件成員（不在申請人戶及配偶戶）|多列成員，審查時需剔除/);
  assert.equal((family.match(/data-th="姓名">張曉雯<\/td>/g) || []).length, 1);
  const info = html.match(/<section class="item" id="caseInfo"[\s\S]*?<\/section>/)[0];
  assert.match(info, /data-th="姓名">張曉雯<\/td>/);
  assert.match(html, /有 1 位多列成員待排除/);
  assert.match(html, /張曉雯（多列案件成員）：待排除/);
  assert.doesNotMatch(html, /尚有 0 位成員待補齊|id="(?:incomeInfo|welfareInfo|propertyInfo|movableInfo|simulateComplete)"/);
  const forced = setup(record.id, true);
  assert.doesNotMatch(forced.html, /id="(?:incomeInfo|welfareInfo|propertyInfo|movableInfo)"/);
  assert.doesNotMatch(forced.node('enquiryVersionInfo').innerHTML, /INQ-004/);
  assert.match(forced.node('enquiryHistoryBody').innerHTML, /成員未完備/);
  const declared = record.declared.filter(key => key !== 114);
  assert.equal(model.otherCaseMembers(record, declared).length, 0);
  assert.equal(model.ready(record, declared), false);
  assert.ok(model.missing(record, declared).some(p => p.key === 114));
  const moved = JSON.parse(JSON.stringify(record));
  moved.households[0].members.push(moved.caseMembers.find(p => p.key === 114));
  assert.equal(model.otherCaseMembers(moved).length, 0);
  assert.equal(model.ready(moved), true, '已確認在任一戶內的成員不誤判為多列');
  assert.equal(model.people(moved).filter(p => p.key === 114).length, 1);
  assert.equal(model.totals(moved).movable, 197604);
  const reviewed = JSON.parse(JSON.stringify(record));
  reviewed.declared = reviewed.declared.filter(key => key !== 114);
  reviewed.familyMemberKeys = reviewed.familyMemberKeys.filter(key => key !== 114);
  assert.equal(model.ready(reviewed), true, '審查確認並更正必要名單後才可完整查調');
  assert.equal(model.population(reviewed).total, 5);
  assert.equal(model.assessment(reviewed).find(c => c.key === 'monthlyIncome').value, 16000);
});

test('配偶戶未知時不先認定多列，補齊後才確認待排除者；只有第十一案確認多列', () => {
  const { model } = setup();
  assert.deepEqual(Array.from(model.cases.filter(r => model.otherCaseMembers(r).length), r => r.id), ['CH115F00000011']);
  const record = JSON.parse(JSON.stringify(model.cases[10]));
  record.declared = record.declared.filter(key => key !== record.spouse);
  assert.equal(model.missing(record).length, 1);
  assert.equal(model.otherCaseMembers(record).length, 0);
  assert.deepEqual(Array.from(model.undeterminedCaseMembers(record), p => p.name).sort(), ['張曉晨', '張曉雯'].sort());
  assert.equal(model.ready(record), false);
  assert.equal(model.otherCaseMembers(record, [...record.declared, record.spouse]).length, 1);
  assert.equal(model.ready(record, [...record.declared, record.spouse]), false);
});

test('同戶與分戶的申請人配偶皆必須列入案件', () => {
  const { model } = setup();
  for (const record of model.cases.filter(c => c.marriage === '有偶')) {
    assert.equal(model.ready(record, record.declared.filter(key => key !== record.spouse)), false);
    assert.ok(model.missing(record, [record.applicant]).some(p => p.key === record.spouse));
  }
  const both = model.cases.find(c => c.id === 'LH115H00000004');
  assert.equal(model.ready(both, [41, 44, 45, 42]), false, '只補配偶但未補長輩仍不可完整查調');
  assert.equal(model.ready(both, [41, 44, 45, 43]), false, '只補長輩但未補配偶仍不可完整查調');
});

test('成員未齊的已取得戶政保留八欄，配偶摘要僅姓名關係，其餘未填列者僅姓名稱謂', () => {
  for (let n = 1; n <= 4; n++) {
    const { html, model } = setup(`${caseIds[n - 1]}`);
    assert.doesNotMatch(html, /id="(?:welfareInfo|incomeInfo|propertyInfo|movableInfo)"/);
    assert.match(html, /身分證字號/);
    assert.match(html, /是否同意授權查調/);
    const record = model.cases[n - 1];
    for (const household of model.householdView(record)) for (const person of household.members) {
      if (record.declared.includes(person.key)) assert.ok(person.idNumber && person.birth && person.father && person.mother && Array.isArray(person.notes));
      else if (person.unlistedSpouse) {
        assert.equal(person.relation, '配偶');
        for (const key of ['idNumber', 'birth', 'title', 'father', 'mother', 'notes', 'fetus']) assert.equal(person[key], undefined);
      } else assert.deepEqual(Object.keys(person).sort(), ['key', 'name', 'relation', 'title']);
    }
    const family = html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
    assert.match(family, /身分證字號/);
    assert.match(family, /生日/);
    assert.match(family, /個人記事/);
    assert.match(family, /有養父母：是/);
    assert.equal(model.assessment(record), null);
    const personalTables = [...family.matchAll(/<table[^>]*rules-personal-table[^>]*>[\s\S]*?<\/table>/g)].map(match => match[0]).join('');
    const rows = [...personalTables.matchAll(/<tr class="rules-member-row--(unlisted|declared)">([\s\S]*?)<\/tr>/g)];
    assert.equal(rows.length, n === 1 ? 7 : 5);
    for (const row of rows) {
      assert.equal(row[1] === 'unlisted', row[2].includes('rules-unfilled'));
      const cells = [...row[2].matchAll(/<td data-th="([^"]+)">([\s\S]*?)<\/td>/g)];
      if (row[1] === 'unlisted') {
        for (const cell of cells) if (!['姓名', '與申請人關係', '與戶長關係'].includes(cell[1])) assert.equal(cell[2], '');
      } else {
        assert.ok(cells.find(cell => cell[1] === '身分證字號')[2]);
        assert.ok(cells.find(cell => cell[1] === '生日')[2]);
      }
    }
    assert.equal(rows.filter(row => row[1] === 'unlisted').length, model.missing(record).length + (n === 1 ? 2 : 1));
    const headerGroups = [...personalTables.matchAll(/<thead>(.*?)<\/thead>/g)].map(match => match[1]);
    assert.ok(headerGroups.length);
    assert.ok(headerGroups.every(headers => (headers.match(/<th /g) || []).length === 8));
    if (record.marriage === '有偶') assert.match(html, /申請人配偶姓名/);
  }
});

test('全部九案的完整狀態都有五類查調資料，還原入口只出現在補齊模擬', () => {
  for (let n = 1; n <= 9; n++) {
    const { html } = setup(`${caseIds[n - 1]}`, n <= 4);
    for (const id of ['familyInfo', 'welfareInfo', 'incomeInfo', 'propertyInfo', 'movableInfo']) assert.ok(html.includes(`id="${id}"`));
    for (const label of ['身分證字號', '生日', '父母', '註記']) assert.ok(html.includes(label));
    assert.equal(html.includes('還原原始情境'), n <= 4);
  }
});

test('父母合併為一欄，六種來源身分逐行顯示；空值略過且姓名安全轉義', () => {
  const { model, context, node } = setup('LB115B00000005');
  const daughter = model.people(model.cases[4]).find(p => p.name === '張曉雯');
  Object.assign(daughter, { father: ' 張忠政 ', mother: '劉欣慧', adoptiveFather: '養父甲', adoptiveMother: '養母乙', dualParent1: '雙親甲', dualParent2: '雙親乙' });
  const cell = () => {
    const family = node('detailBody').innerHTML.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
    assert.doesNotMatch(family, /<th[^>]*>父／養父<|<th[^>]*>母／養母</);
    assert.deepEqual([...family.matchAll(/<th scope="col">([\s\S]*?)<\/th>/g)].map(match => match[1].replaceAll('<br>', '')), ['姓名', '與申請人關係', '身分證字號', '生日', '與戶長關係', '父母', '直系親屬初判', '註記']);
    const row = [...family.matchAll(/<tr class="rules-member-row--declared">([\s\S]*?)<\/tr>/g)].find(match => match[1].includes('data-th="姓名">張曉雯</td>'))[1];
    return row.match(/<td data-th="父母">([\s\S]*?)<\/td>/)[1];
  };
  vm.runInContext(script, context);
  assert.deepEqual([...cell().matchAll(/<span>(.*?)<\/span>/g)].map(match => match[1]), ['父：張忠政', '母：劉欣慧', '養父：養父甲', '養母：養母乙', '雙親一：雙親甲', '雙親二：雙親乙']);
  Object.assign(daughter, { father: '', mother: '未登載', adoptiveFather: '無', adoptiveMother: undefined, dualParent1: '未提供', dualParent2: '無資料' });
  vm.runInContext(script, context);
  assert.equal(cell(), '<span class="rules-empty">未登載</span>');
  const unknownRow = [...node('detailBody').innerHTML.matchAll(/<tr class="rules-member-row--declared">([\s\S]*?)<\/tr>/g)].find(match => match[1].includes('data-th="姓名">張曉雯</td>'))[1];
  assert.doesNotMatch(unknownRow, /有養父母：是/);
  daughter.dualParent1 = '<林&陳>';
  vm.runInContext(script, context);
  assert.equal(cell(), '<div class="rules-parent"><span>雙親一：&lt;林&amp;陳&gt;</span></div>');
});

test('其他成員的分戶配偶不會被延伸為必要成員', () => {
  const { model, html } = setup('LF115F00000009');
  const record = model.cases[8];
  assert.equal(model.requiredKeys(record).length, 5);
  assert.equal(model.ready(record), true);
  assert.match(html, /申請人配偶姓名：<strong>劉欣慧/);
  assert.equal(model.people(record).find(p => p.key === 93).spouseName, '張陳梅');
  assert.equal(model.people(record).some(p => p.name === '張陳梅'), false);
  assert.doesNotMatch(html, /data-th="姓名">張陳梅/);
});

test('多筆記事及養父母都能獨立呈現，不以歷史記事判斷現有婚姻', () => {
  const marriage = setup('LA115A00000006');
  assert.match(marriage.html, /查看 16 筆個人記事/);
  const notes = marriage.model.people(marriage.model.cases[5]).find(person => person.key === 61).notes;
  assert.equal(new Set(notes.map(note => note.type)).size, 16);
  for (const note of notes) {
    assert.ok(marriage.html.includes(`<strong>${note.type}</strong><p>${note.text}</p>`));
    assert.doesNotMatch(note.text, /×|○|Ｏ/);
  }
  assert.match(marriage.html, /申請人配偶姓名：<strong>劉欣慧/);
  const adoption = setup('LE115E00000008');
  assert.match(adoption.html, /有養父母：是/);
  assert.match(adoption.html, /養父：張大富/);
  assert.match(adoption.html, /輔助宣告/);
  assert.match(adoption.html, /張忠政為張大富之輔助人/);
});

test('所得與財產加總一致，零筆財產明確呈現為查無紀錄', () => {
  const { model, html } = setup('CH115D00000007');
  const totals = model.totals(model.cases[6]);
  assert.equal(totals.income, 216000);
  assert.equal(totals.property, 800000);
  assert.equal(totals.movable, 118802);
  assert.match(html, /3,000 元/);
  const single = setup('LB115B00000005');
  assert.match(single.html, /均無不動產紀錄（合計 0 元）/);
  assert.equal(single.model.totals(single.model.cases[4]).movable, 0);
});

test('案件與戶政分開呈現與申請人關係及與戶長關係', () => {
  const before = setup('CH115F00000003');
  const record = before.model.cases[2];
  const members = before.html.match(/<section class="item" id="caseInfo"[\s\S]*?<\/section>/)[0];
  assert.deepEqual([...members.matchAll(/<th scope="col">(.*?)<\/th>/g)].map(m => m[1]), ['姓名', '與申請人關係', '身分證字號', '是否同意授權查調']);
  const family = before.model.householdView(record).flatMap(h => h.members);
  assert.equal(family.find(p => p.key === 31).relation, '本人');
  assert.equal(family.find(p => p.key === 31).title, '長子');
  assert.equal(family.find(p => p.key === 33).relation, '父親');
  assert.equal(family.find(p => p.key === 33).title, '戶長');
  assert.equal(family.find(p => p.key === 34).relation, '女兒');
  assert.equal(family.find(p => p.key === 34).title, '長孫女');
  const knownSpouse = family.find(p => p.key === 32);
  assert.equal(knownSpouse.name, '劉欣慧');
  assert.equal(knownSpouse.relation, '配偶');
  assert.equal(knownSpouse.summaryOnly, true);
  assert.equal(knownSpouse.idNumber, undefined, '只有配偶姓名時不補出統號');
  assert.equal(knownSpouse.title, undefined, '尚未取得戶籍資料時不補出戶籍稱謂');
  assert.equal(family.some(p => p.key === 35), false, '不顯示尚未查得的配偶戶成員');
  const after = before.model.householdView(record, before.model.requiredKeys(record)).flatMap(h => h.members);
  assert.equal(after.find(p => p.key === 32).relation, '配偶');
  assert.equal(after.find(p => p.key === 32).title, '戶長');
  const adopted = before.model.cases[7];
  assert.equal(before.model.relationship(adopted, 83), '父親');
  assert.equal(before.model.relationship(adopted, 82), '配偶');
  assert.equal(before.model.relationship(before.model.cases[8], 95), '兒子');
  const rendered = setup('CH115F00000003', true).html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  assert.match(rendered, /<th scope="col">與申請人<br>關係<\/th>/);
  assert.match(rendered, /<th scope="col">與戶長<br>關係<\/th>/);
  assert.doesNotMatch(rendered, /（稱謂）/);
  assert.match(rendered, /<td data-th="與申請人關係">配偶<\/td>/);
});

test('案件成員與各戶籍表以本人配偶優先，保留其他成員原序、分戶及歷史名單', () => {
  const section = (html, id) => html.match(new RegExp(`<section class="item" id="${id}"[\\s\\S]*?<\\/section>`))[0];
  const names = html => [...html.matchAll(/<td data-th="姓名">([^<]+)/g)].map(match => match[1]);
  const householdTables = html => [...section(html, 'familyInfo').matchAll(/<table[^>]*rules-personal-table[^>]*>[\s\S]*?<\/table>/g)].map(match => match[0]);
  const completeNames = ['張忠政', '劉欣慧', '張大富', '張曉雯', '張曉晨'];
  const same = setup('LB115B00000005');
  assert.deepEqual(names(section(same.html, 'caseInfo')), completeNames);
  assert.deepEqual(names(householdTables(same.html)[0]), completeNames);
  assert.deepEqual(Array.from(same.model.cases[4].households[0].members, p => p.name), ['張大富', '張忠政', '張曉雯', '劉欣慧', '張曉晨'], '不改寫原始戶籍順序');
  for (const supplemented of [false, true]) {
    const separate = setup('CH115F00000003', supplemented);
    assert.deepEqual(names(section(separate.html, 'caseInfo')), supplemented ? completeNames : ['張忠政', '張大富', '張曉雯', '張曉晨']);
    const tables = householdTables(separate.html);
    assert.equal(tables.length, supplemented ? 2 : 1);
    assert.deepEqual(names(tables[0]), ['張忠政', '張大富', '張曉雯', '陳OO', '廖OO']);
    if (supplemented) {
      assert.deepEqual(names(tables[1]), ['劉欣慧', '張曉晨']);
      assert.doesNotMatch(separate.html, /id="undeterminedCaseMembers"/);
    } else {
      assert.match(separate.html, /id="undeterminedCaseMembers"/);
      assert.doesNotMatch(separate.html, /id="otherCaseMembers"/);
    }
  }
  const historical = setup('CH115F00000003', true, false, 'INQ-003');
  assert.deepEqual(names(section(historical.html, 'caseInfo')), ['張忠政', '張大富', '張曉雯', '張曉晨']);
});

test('明細各區塊名單依案件成員共同順序排列，財產多筆依持有者連續呈現', () => {
  const { model } = setup();
  const section = (html, id) => html.match(new RegExp(`<section class="item" id="${id}"[\\s\\S]*?<\\/section>`))?.[0];
  const names = (html, field = '姓名') => [...html.matchAll(new RegExp(`<td data-th="${field}">([^<]+)`, 'g'))].map(match => match[1]);
  for (const record of model.cases.filter(r => model.canView(r))) {
    const supplemented = model.canCorrect(record);
    const { html } = setup(record.id, supplemented);
    const expected = names(section(html, 'caseInfo'));
    for (const id of ['welfareInfo', 'incomeInfo', 'movableInfo', 'propertyInfo']) {
      const block = section(html, id);
      if (!block) continue;
      const actual = names(block, id === 'propertyInfo' ? '持有者' : '姓名');
      const grouped = expected.flatMap(name => actual.filter(value => value === name));
      assert.deepEqual(actual, grouped, `${record.id} ${id} 須與案件成員同序`);
    }
    const householdTables = [...section(html, 'familyInfo').matchAll(/<table[^>]*rules-personal-table[^>]*>[\s\S]*?<\/table>/g)];
    for (const table of householdTables) {
      const actual = names(table[0].replace(/<tr class="rules-member-row--unlisted">[\s\S]*?<\/tr>/g, '')).filter(name => expected.includes(name));
      assert.deepEqual(actual, expected.filter(name => actual.includes(name)), `${record.id} 各戶內的案件成員亦同序`);
    }
  }
});

test('直系初判僅顯示於戶政表，兩個基準與無法判定者留白', () => {
  const { model, context, node } = setup('LA115A00000006');
  const record = withLodgers(model, model.cases[5]);
  vm.runInContext(script, context);
  const html = node('detailBody').innerHTML;
  const result = model.linealKinship(record);
  assert.equal(result.get(record.applicant).status, 'not-applicable');
  assert.equal(result.get(record.spouse).status, 'not-applicable');
  assert.deepEqual(Array.from(result.get(63).via), ['申請人']);
  assert.deepEqual(Array.from(result.get(64).via), ['申請人', '申請人配偶']);
  assert.equal(result.get(65).status, 'related');
  assert.equal(result.has(66), false, '未填列的寄居者不建立案件初判欄位');
  const info = html.match(/<section class="item" id="caseInfo"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(info, /直系親屬初判/);
  const family = html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  const cells = [...family.matchAll(/<td data-th="直系親屬初判">([\s\S]*?)<\/td>/g)].map(m => m[1]);
  assert.equal(cells.length, 7);
  assert.deepEqual(cells.slice(0, 2), ['', '']);
  assert.ok(cells.slice(2, 5).every(cell => cell.includes('>是</span>')));
  assert.deepEqual(cells.slice(5), ['', '']);
  assert.ok(cells.every(cell => !/<button|<i|不適用|待確認/.test(cell)));
  assert.ok((family.match(/直系親屬初判：依已回傳父母姓名比對/g) || []).length <= 1);
  assert.equal(model.status(record), '查調完成');
});

test('直系親屬可沿父母連結追溯祖孫，但不讀取未填列中間世代的隱藏資料', () => {
  const { model } = setup('LB115B00000005');
  const record = model.cases[4];
  const elder = model.people(record).find(p => p.key === 53);
  const grandparent = { key: 9001, name: '祖父甲', father: '', mother: '', adoptiveFather: '', adoptiveMother: '' };
  const grandchild = { key: 9002, name: '孫子甲', father: '張曉晨', mother: '', adoptiveFather: '', adoptiveMother: '' };
  record.households[0].members.push(grandparent, grandchild);
  record.declared.push(grandparent.key, grandchild.key);
  elder.father = grandparent.name;
  const result = model.linealKinship(record);
  assert.equal(result.get(grandparent.key).status, 'related');
  assert.equal(result.get(grandchild.key).status, 'related');
  const withoutIntermediate = record.declared.filter(key => key !== elder.key);
  assert.equal(model.linealKinship(record, withoutIntermediate).get(grandparent.key).status, 'pending');
});

test('同父母的兄弟姊妹不誤判直系，同名父母候選保留待確認但畫面留白', () => {
  const { model, context, node } = setup('LA115A00000006');
  const record = withLodgers(model, model.cases[5]);
  const applicant = model.people(record).find(p => p.key === record.applicant);
  const sibling = model.people(record).find(p => p.key === 66);
  Object.assign(sibling, { father: applicant.father, mother: applicant.mother, adoptiveFather: applicant.adoptiveFather });
  record.declared.push(sibling.key);
  record.relationships[sibling.key] = '兄弟';
  assert.equal(model.linealKinship(record).get(sibling.key).status, 'pending', '共同父母不構成由本人向上或向下的單一路徑');
  const duplicate = model.people(record).find(p => p.key === 67);
  duplicate.name = '張大富';
  assert.equal(model.linealKinship(record).get(63).status, 'pending', '同名但不同人的父母候選不可任選');
  vm.runInContext(script, context);
  const family = node('detailBody').innerHTML.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  const elderRow = [...family.matchAll(/<tr class="rules-member-row--declared">([\s\S]*?)<\/tr>/g)].find(m => m[1].includes('data-th="與申請人關係">父親</td>'))[1];
  assert.match(elderRow, /<td data-th="直系親屬初判"><\/td>/);
  const siblingRow = [...family.matchAll(/<tr class="rules-member-row--declared">([\s\S]*?)<\/tr>/g)].find(m => m[1].includes('data-th="姓名">陳OO</td>'))[1];
  assert.match(siblingRow, /<td data-th="直系親屬初判"><\/td>/);
});

test('配偶任一方可單獨符合，雙親一二亦可連結；多列者不額外查調或自動改狀態', () => {
  const { model } = setup('LB115B00000005');
  const record = model.cases[4];
  const applicant = model.people(record).find(p => p.key === record.applicant);
  const spouse = model.people(record).find(p => p.key === record.spouse);
  applicant.adoptiveFather = '';
  for (const field of ['father', 'mother', 'adoptiveFather', 'adoptiveMother', 'dualParent1', 'dualParent2']) {
    const original = spouse[field];
    spouse[field] = '張大富';
    assert.deepEqual(Array.from(model.linealKinship(record).get(53).via), ['申請人配偶']);
    spouse[field] = original;
  }
  const extra = model.cases[10];
  const result = model.linealKinship(extra);
  assert.equal(result.get(114).status, 'pending', '不使用多列者未查調的父母資料');
  assert.equal(model.status(extra), '成員未完備');
  assert.equal(model.assessment(extra), null);
  const waiting = setup(extra.id);
  const info = waiting.html.match(/<section class="item" id="caseInfo"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(info, /直系親屬初判/);
  const family = waiting.html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(family, /不適用|>待確認<\/span>/);
});

test('人數依案件已列成員加胎兒數，未填列成員的胎兒不先計入', () => {
  const before = setup('CH115F00000003');
  const record = before.model.cases[2];
  assert.equal(before.model.population(record).memberCount, 4);
  assert.equal(before.model.population(record).fetusCount, 0);
  assert.equal(before.model.population(record).total, 4);
  assert.match(before.html, /總人數：<strong>4 人/);
  const after = setup('CH115F00000003', true);
  const counts = after.model.population(after.model.cases[2], after.model.requiredKeys(after.model.cases[2]));
  assert.equal(counts.memberCount, 5);
  assert.equal(counts.fetusCount, 1);
  assert.equal(counts.total, 6);
  assert.match(after.html, /總人數：<strong>6 人/);
  const historical = setup('CH115F00000003', true, false, 'INQ-003');
  assert.match(historical.html, /總人數：<strong>4 人/);
  const filled = setup('LB115B00000005');
  assert.match(filled.html, /<h3 class="rules-members-heading">案件成員<\/h3><p class="rules-population">總人數：<strong>6 人/);
  const duplicated = record.declared.concat(record.declared);
  assert.equal(before.model.population(record, duplicated).total, 4);
});

test('平均所得分母含胎兒，列表初判、案件總人數與明細計算一致', () => {
  const sample = setup('CH115D00000007');
  const record = sample.model.cases[6];
  assert.equal(sample.model.assessment(record)[1].value, 3000);
  assert.match(sample.html, /總人數：6 人（含胎兒）/);
  assert.match(sample.html, /÷ 總人數（含胎兒）/);
  const clone = JSON.parse(JSON.stringify(record));
  clone.households[1].members[0].fetus = 2;
  assert.equal(sample.model.population(clone).total, 7);
  assert.equal(sample.model.assessment(clone)[1].value, 2571);
  const { html } = setup('', false, true);
  const row = html.match(/<tr data-case-id="CH115D00000007">[\s\S]*?<\/tr>/)[0];
  assert.match(row, /每人每月平均所得：3,000 元/);
  for (const record of sample.model.cases.slice(0, 11)) {
    const spouse = sample.model.people(record).find(p => p.key === record.spouse);
    assert.equal(spouse.fetus, 1);
    assert.equal(sample.model.population(record).fetusCount, Number(record.declared.includes(record.spouse)));
    if (record.querying) continue;
    const supplemented = !sample.model.ready(record);
    const detail = setup(record.id, supplemented).html;
    const declared = sample.model.requiredKeys(record);
    if (!sample.model.ready(record, declared)) {
      assert.equal(sample.model.assessment(record, declared), null, '多列成員待排除前不計算平均所得');
      assert.doesNotMatch(detail, /id="incomeInfo"/);
      continue;
    }
    const expectedAverage = Math.round(sample.model.totals(record).income / 12 / 6);
    assert.equal(sample.model.population(record, declared).total, 6);
    assert.equal(sample.model.assessment(record, declared)[1].value, expectedAverage);
    const info = detail.match(/<section class="item" id="caseInfo"[\s\S]*?<\/section>/)[0];
    assert.match(info, /案件成員<\/h3><p class="rules-population">總人數：<strong>6 人/);
    assert.match(info, /劉欣慧<small class="rules-muted d-block">胎兒 1 人<\/small>/);
    assert.ok(detail.includes(`每人每月平均所得<strong>${new Intl.NumberFormat('zh-TW').format(expectedAverage)} 元`));
  }
});

test('動產以參數利率換算本金，加中獎及其他所得且排除證券，畫面算法同步且限額嚴格小於', () => {
  const { model, html, context, node } = setup('CH115D00000007');
  assert.equal(model.parameters.interestRate, 1.67, '利率參數以百分比數值設定');
  const person = { interest: 1500, securities: 20000, prizeIncome: 30000, oneTimeIncome: 5000 };
  assert.equal(model.movable(person).deposit, 89820);
  assert.equal(model.movable(person).total, 124820);
  model.parameters.interestRate = 3;
  assert.equal(model.movable(person).deposit, 50000);
  assert.equal(model.movable(person).total, 85000);
  vm.runInContext(script, context);
  const changedSection = node('detailBody').innerHTML.match(/<section class="item" id="movableInfo"[\s\S]*?<\/section>/)[0];
  assert.match(changedSection, /動產價值 = \(利息 ÷ 3%\) \+ 中獎所得 \+ 其他所得/);
  model.parameters.interestRate = 1.67;
  const record = model.cases[6];
  model.parameters.movableLimit = 118802;
  assert.equal(model.assessment(record)[3].value, 118802);
  assert.equal(model.assessment(record)[3].limit, 118802);
  assert.equal(model.assessment(record)[3].pass, false);
  model.parameters.movableLimit = 118803;
  assert.equal(model.assessment(record)[3].pass, true);
  const section = html.match(/<section class="item" id="movableInfo"[\s\S]*?<\/section>/)[0];
  assert.match(section, /利率：1\.67%/);
  assert.deepEqual([...section.matchAll(/<th scope="col">(.*?)<\/th>/g)].map(m => m[1]), ['姓名', '利息（存款本金）', '中獎所得', '其他所得', '小計']);
  assert.match(section, /data-th="利息（存款本金）">750 元<\/td>/);
  assert.doesNotMatch(section, /（存款本金 [\d,]+ 元）/);
  assert.match(section, /data-th="中獎所得">12,000 元/);
  assert.match(section, /data-th="其他所得">8,000 元/);
  assert.match(section, /data-th="小計">64,910 元/);
  assert.doesNotMatch(section, /有價證券|參數設定/);
  assert.match(section, /動產價值 = \(利息 ÷ 1\.67%\) \+ 中獎所得 \+ 其他所得/);
  assert.match(section, /全案動產價值合計<strong>118,802 元/);
  const list = setup('', false, true).html;
  assert.match(list.match(/<tr data-case-id="CH115D00000007">[\s\S]*?<\/tr>/)[0], /動產價值：118,802 元，未超標/);
  model.parameters.interestRate = 0;
  assert.throws(() => model.movable(person), /利率參數/);
});

test('不動產標記原住民保留地與道路用地，一般房屋為否', () => {
  for (const [id, uses] of [['LA115A00000006', [false, true]], ['CH115D00000007', [true, false, true, false]]]) {
    const { html } = setup(id);
    const section = html.match(/<section class="item" id="propertyInfo"[\s\S]*?<\/section>/)[0];
    const cells = [...section.matchAll(/<td data-th="原住民保留地、道路用地">([\s\S]*?)<\/td>/g)];
    assert.equal(cells.length, uses.length);
    cells.forEach((cell, index) => assert.ok(cell[1].includes(`aria-label="${uses[index] ? '是' : '否'}"`)));
  }
});

test('不動產呈現十欄、持分分子分母與總面積，房屋顯示地址且總額一致', () => {
  for (const [id, supplemented, expected] of [['CH115F00000003', true, 1200000], ['LA115A00000006', false, 7500000], ['CH115D00000007', false, 800000]]) {
    const { html, model } = setup(id, supplemented);
    const propertySection = html.match(/<section class="item" id="propertyInfo"[\s\S]*?<\/section>/)[0];
    const propertyTable = propertySection.match(/<table[^>]*rules-property-table[^>]*>[\s\S]*?<\/table>/)[0];
    const headers = [...propertyTable.matchAll(/<th scope="col">(.*?)<\/th>/g)].map(match => match[1]);
    assert.deepEqual(headers, ['持有者', '類別', '地段地號建號／房屋座落', '戶籍地', '持分分子', '持分分母', '總面積', '公同共有', '原住民保留地、道路用地', '房地現值金額']);
    assert.equal((propertySection.match(/<td data-th="持有者">/g) || []).length, id === 'CH115D00000007' ? 4 : 2);
    assert.match(propertySection, /張忠政/);
    assert.match(propertySection, /劉欣慧/);
    assert.match(propertySection, /㎡/);
    assert.doesNotMatch(propertySection, /平方公尺/);
    assert.doesNotMatch(propertySection, /undefined|未提供/);
    assert.match(propertySection, /aria-label="是"/);
    assert.match(propertySection, /aria-label="否"/);
    const record = model.cases.find(c => c.id === id);
    const rows = [...propertyTable.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(match => match[1]);
    for (const person of model.people(record).filter(p => model.requiredKeys(record).includes(p.key))) {
      for (const property of person.properties) {
        const row = rows.find(content => content.includes(`data-th="持有者">${person.name}</td>`) && content.includes(`data-th="類別">${property.type}</td>`));
        assert.ok(row, `${person.name} 的${property.type}應有明細`);
        assert.ok(row.includes(`data-th="持分分子">${property.shareNumerator}</td>`));
        assert.ok(row.includes(`data-th="持分分母">${property.shareDenominator}</td>`));
        const areaCell = row.match(/<td data-th="總面積">([\s\S]*?)<\/td>/)[1];
        assert.equal(areaCell.replace(/\s+/g, ''), `${new Intl.NumberFormat('zh-TW').format(property.totalArea)}㎡`);
        const valueCell = row.match(/<td data-th="房地現值金額">([\s\S]*?)<\/td>/)[1];
        const landUseCell = row.match(/<td data-th="原住民保留地、道路用地">([\s\S]*?)<\/td>/)[1];
        if (model.excludedProperty(property)) {
          assert.match(valueCell, />--<\/span>/);
          assert.doesNotMatch(valueCell, /元|不納入價值計算/);
          assert.match(landUseCell, /aria-label="是"[\s\S]*不納入價值計算/);
        } else {
          assert.equal(valueCell, `${new Intl.NumberFormat('zh-TW').format(property.value)} 元`);
          assert.doesNotMatch(landUseCell, /不納入價值計算/);
        }
        if (property.type === '房屋') {
          assert.match(property.location, /[市縣].+[區鄉鎮市].+(?:路|街).+號/);
          assert.doesNotMatch(property.location, /地號|建號|／|\d{4,5}-\d{3,4}/);
        } else {
          assert.match(property.location, /段/);
        }
      }
    }
    assert.equal(model.totals(record).property, expected);
    assert.equal(model.assessment(record, model.requiredKeys(record))[2].value, expected);
    assert.ok(propertySection.includes(new Intl.NumberFormat('zh-TW').format(expected) + ' 元'));
  }
});

test('列表入口、交集篩選、重設與無結果提示', () => {
  const { node } = setup('', false, true);
  assert.deepEqual(pageRows(node), listOrder.slice(0, 20));
  assert.equal((node('enquiryCaseList').innerHTML.match(/href="enquiry-detail.html\?case=/g) || []).length, 19);
  node('enquiryAgency').value = '新北市政府';
  node('enquiryStage').value = 'members';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.equal((node('enquiryCaseList').innerHTML.match(/href="enquiry-detail.html\?case=/g) || []).length, 1);
  assert.match(node('enquiryCaseList').innerHTML, /LF115F00000002/);
  node('enquiryKeyword').value = '找不到的名字';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.match(node('enquiryCaseList').innerHTML, /查無符合條件/);
  node('enquiryFilter').handlers.reset({ preventDefault() {} });
  assert.match(node('enquirySummary').textContent, /共 22 筆查調案件/);
});

test('列表隱藏情境欄，拆分社宅機關，六項初判有勾號與注意圖示', () => {
  const { html } = setup('', false, true);
  assert.doesNotMatch(html, /<th[^>]*>案件情境<\/th>|申請社宅／權責機關/);
  assert.match(html, /<th[^>]*>申請社宅<\/th>/);
  assert.match(html, /<th[^>]*>權責機關<\/th>/);
  assert.match(html, /colspan="6" scope="colgroup">資格初判/);
  assert.equal((html.match(/rules-info"/g) || []).length, 20);
  assert.match(html, /rules-verdict--pass/);
  assert.match(html, /rules-verdict--fail/);
  assert.match(html, /rules-result-cell--waiting/);
  assert.match(html, /rules-result-cell--loading/);
});

test('Excel 匯出採目前已套用的篩選及順序，查無資料時停用', async () => {
  const { node, context } = setup('', false, true);
  let downloaded = [];
  context.EnquiryRuleExport = { async download(records) { downloaded = Array.from(records, r => r.id); } };
  node('enquiryAgency').value = '國家住都中心';
  node('enquiryStage').value = 'complete';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  await node('enquiryExport').handlers.click();
  assert.deepEqual(downloaded, ['CH115D00000007', 'CH115F00000018']);
  assert.equal(node('enquiryExportStatus').textContent, '已匯出 2 筆案件。');
  assert.equal(node('enquiryExport').disabled, false);
  node('enquiryKeyword').value = '不存在的案件';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.equal(node('enquiryExport').disabled, true);
  await node('enquiryExport').handlers.click();
  assert.equal(downloaded.length, 2);
});

test('Excel 匯出失敗顯示原因，且可重試', async () => {
  const { node, context } = setup('', false, true);
  context.EnquiryRuleExport = { async download() { throw new Error('下載暫時失敗'); } };
  await node('enquiryExport').handlers.click();
  assert.equal(node('enquiryExportStatus').textContent, '匯出失敗：下載暫時失敗');
  assert.equal(node('enquiryExport').disabled, false);
});

test('未齊全不初判、完整回傳五項判定與參考門檻一致', () => {
  const { model } = setup();
  assert.equal(model.assessment(model.cases[0]), null);
  const over = model.assessment(model.cases[5]);
  assert.equal(over.length, 5);
  assert.ok(over.every(c => c.pass === false));
  const lowIncome = model.assessment(model.cases[6]);
  assert.ok(lowIncome.every(c => c.pass));
  assert.equal(lowIncome[4].value, 1);
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  record.households[0].members[0].income = 1450000;
  record.households[0].members.slice(1).forEach(p => { p.income = 0; });
  assert.equal(model.assessment(record)[0].value, 1450000);
  assert.equal(model.assessment(record)[0].pass, false, '總所得須小於門檻');
});

test('列表成員未完備六格黃底留白，明細保留等待提示', () => {
  const { html } = setup('', false, true);
  for (const n of [1, 2, 3, 4, 11]) {
    const row = html.match(new RegExp(`<tr data-case-id="${caseIds[n - 1]}">[\\s\\S]*?<\\/tr>`))[0];
    assert.doesNotMatch(row, /fa-hourglass-half|fa-circle-exclamation|fa-circle-check/);
    assert.equal((row.match(/class="rules-result-cell rules-result-cell--waiting" aria-label="[^"]+"><\/td>/g) || []).length, 6);
    const detail = setup(`${caseIds[n - 1]}`).html;
    const summary = detail.match(/<section class="item" id="enquirySummary"[\s\S]*?<\/section>/)[0];
    assert.equal((summary.match(/fa-hourglass-half/g) || []).length, 5);
    assert.doesNotMatch(summary, /fa-circle-exclamation|fa-circle-check/);
  }
});

test('租金級距僅呈現文字，超出級距時留白，列表明細均無圖示', () => {
  const { html } = setup('', false, true);
  const rents = [...html.matchAll(/<td data-th="租金級距" class="rules-result-cell[^"]*"[^>]*>(.*?)<\/td>/g)];
  assert.equal(rents.length, 20);
  rents.forEach(cell => assert.doesNotMatch(cell[1], /<button|<i |超標|注意/));
  assert.match(rents[listOrder.indexOf('LB115B00000005')][1], /第1級/);
  assert.equal(rents[listOrder.indexOf('LA115A00000006')][1], '');
  assert.match(rents[listOrder.indexOf('CH115D00000007')][1], /第1級/);
  for (const id of ['LB115B00000005', 'LA115A00000006', 'CH115D00000007']) {
    const cells = [...setup(id).html.matchAll(/<td data-th="租金級距">([\s\S]*?)<\/td>/g)];
    assert.equal(cells.length, 3);
    cells.forEach(cell => assert.doesNotMatch(cell[1], /<i |fa-circle|超標|注意/));
    if (id === 'LA115A00000006') assert.equal(cells[0][1] + cells[2][1], '');
  }
});

test('查調中案例操作留白、可篩選且直接網址無法開啟明細或累計檢視', () => {
  const { node, model } = setup('', false, true);
  const record = model.cases[9];
  assert.equal(model.ready(record), true);
  assert.equal(model.canView(record), false);
  assert.equal(model.assessment(record), null);
  node('enquiryStage').value = 'querying';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  const row = node('enquiryCaseList').innerHTML;
  assert.match(row, /LH115H00000010/);
  assert.doesNotMatch(row, /href="enquiry-detail.html/);
  assert.match(row, /<td data-th="操作"><\/td>/);
  assert.doesNotMatch(row, /尚未開放|disabled/);
  assert.doesNotMatch(row, /fa-spinner|rules-spin/);
  assert.equal((row.match(/class="rules-result-cell rules-result-cell--loading" aria-label="[^"]+"><\/td>/g) || []).length, 6);
  for (const supplemented of [false, true]) {
    const detail = setup('LH115H00000010', supplemented, false, 'INQ-003');
    assert.match(detail.html, /查調中，暫不開放明細/);
    assert.doesNotMatch(detail.html, /id="(?:caseInfo|familyInfo|incomeInfo)"|身分證字號/);
    assert.equal(detail.node('viewHistoryCount').textContent, '');
  }
});

test('三代稱謂相對戶長，配偶同戶與分戶的名單一致', () => {
  const { model } = setup();
  const same = model.cases[0];
  assert.equal(same.households.length, 1);
  assert.deepEqual(Array.from(same.households[0].members, p => p.title), ['戶長', '長子', '長孫女', '長媳', '長孫', '寄居', '寄居']);
  const separate = model.cases[2];
  assert.equal(separate.households.length, 2);
  assert.deepEqual(Array.from(separate.households[0].members, p => p.title), ['戶長', '長子', '長孫女', '寄居', '寄居']);
  assert.equal(separate.households[1].members[0].title, '戶長');
  for (const record of model.cases.slice(0, 11).filter(c => c.separate)) {
    const son = model.people(record).find(p => p.name === '張曉晨');
    assert.equal(record.households[0].members.some(p => p.key === son.key), false);
    assert.equal(record.households[1].members.some(p => p.key === son.key), true);
    assert.equal(son.title, '長子');
    assert.equal(model.relationship(record, son.key), '兒子');
    assert.equal(model.requiredKeys(record).includes(son.key), true);
    assert.equal(model.ready(record, model.requiredKeys(record).filter(key => key !== son.key)), false);
    assert.equal(model.population(record, model.requiredKeys(record)).memberCount, 5);
  }
  assert.deepEqual(Array.from(model.missing(model.cases[0]), p => p.name), ['張曉雯']);
  assert.deepEqual(Array.from(model.missing(model.cases[3]), p => p.name).sort(), ['劉欣慧', '張大富']);
});

test('歷次查調保留補齊前後名單，歷史版本及不存在批次正確顯示', () => {
  const historical = setup('CH115F00000003', true, false, 'INQ-003');
  assert.match(historical.node('enquiryVersionInfo').innerHTML, /歷史版本/);
  assert.doesNotMatch(historical.html, /id="incomeInfo"/);
  assert.match(historical.html, /尚未查調/);
  const current = setup('CH115F00000003', true, false, 'INQ-004');
  assert.match(current.node('enquiryVersionInfo').innerHTML, /目前採用版本/);
  assert.match(current.html, /id="incomeInfo"/);
  const invalid = setup('CH115F00000003', false, false, 'INVALID');
  assert.match(invalid.html, /此批次不存在或已超過保存期限/);
  assert.doesNotMatch(invalid.html, /id="incomeInfo"/);
  assert.equal(historical.context.EnquiryRuleHistory.available(historical.model.cases[2], false, new Date('2027-05-19T00:00:00+08:00')).length, 0);
});

test('檢視次數本機累加並包含批次，無儲存權限時可正常顯示', () => {
  const { model, context } = setup();
  const store = new Map();
  const storage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  const history = context.EnquiryRuleHistory;
  const first = history.trackView(model.cases[0], 'INQ-003', storage);
  assert.equal(first.count, 4);
  assert.equal(first.persisted, true);
  const next = history.trackView(model.cases[0], 'INQ-001', storage);
  assert.equal(next.count, 5);
  assert.equal(next.visits[0].batchId, 'INQ-001');
  const blocked = history.trackView(model.cases[0], 'INQ-003', { getItem() { throw Error(); }, setItem() { throw Error(); } });
  assert.equal(blocked.count, 4);
  assert.equal(blocked.persisted, false);
});

test('無效案件有可返回的錯誤訊息', () => {
  const { html } = setup('INVALID');
  assert.match(html, /查無此案件情境/);
  assert.doesNotMatch(html, /id="incomeInfo"/);
});

test('頁面相對資源均存在', () => {
  for (const name of ['enquiry-hub.html', 'enquiry-detail.html']) {
    const fullPath = path.join(root, 'backend', name);
    const html = fs.readFileSync(fullPath, 'utf8');
    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const target = match[1];
      if (target.startsWith('#') || target.startsWith('.js-') || /^https?:/.test(target)) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(fullPath), target.split(/[?#]/)[0])), `${name}: ${target}`);
    }
  }
});

function housingCase(model, holdings) {
  const record = withLodgers(model, JSON.parse(JSON.stringify(model.cases[5])));
  model.people(record).forEach(person => { person.properties = []; });
  holdings.forEach(({ owner = '張忠政', ...property }) => {
    model.people(record).find(person => person.name === owner).properties.push({
      type: '房屋', propertyId: 'F-HOUSE-1', cityCode: 'F', isResidential: true,
      shareNumerator: 1, shareDenominator: 4, totalArea: 80, household: false,
      location: '新北市／同一住宅', ...property
    });
  });
  return record;
}

test('明細註記不顯示代碼，關係為本人，社福來源包含戶政司', () => {
  const { html } = setup('LA115A00000006');
  const family = html.match(/<section class="item" id="familyInfo"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(family, /代碼：|2003900001|2004900001|申請人本人/);
  assert.match(family, /民國115年5月20日與陳怡君結婚/);
  assert.match(family, /data-th="與申請人關係">本人<\/td>/);
  assert.match(html, /社福資格（衛福部、戶政司）/);
});

test('先逐間認定自有住宅再比對該住宅公告縣市，不以申請人戶籍縣市替代', () => {
  const { model } = setup();
  const result = holdings => model.selfOwnedHousing(housingCase(model, holdings));
  const outside = result([{ cityCode: 'E', shareNumerator: 1, shareDenominator: 1, household: true }]);
  assert.equal(outside.ownedHousing, true);
  assert.equal(outside.checks[0].met, true, '範圍外的完全持有仍顯示於第一階段');
  assert.equal(outside.scopeMet, false);
  assert.equal(outside.pass, true);
  assert.equal(result([{ type: '土地', household: true }]).pass, true);
  assert.equal(result([{ isResidential: false, household: true }]).pass, true);
  const record = housingCase(model, [{ shareNumerator: 1, shareDenominator: 1 }]);
  model.people(record).find(person => person.key === record.applicant).registration.cityCode = 'E';
  assert.equal(model.selfOwnedHousing(record).pass, false);
  model.parameters.selfOwnedHousing.cityCodes = ['E'];
  assert.equal(model.selfOwnedHousing(record).pass, true);
});

test('個別共有面積達40㎡含邊界，完全持有及設籍各自構成持有，小持分不送範圍比對', () => {
  const { model } = setup();
  const result = property => model.selfOwnedHousing(housingCase(model, [property]));
  const small = result({ totalArea: 159.6 });
  assert.equal(small.ownedHousing, false);
  assert.equal(small.scopeMet, false);
  assert.equal(small.checks[2].met, false);
  assert.equal(small.pass, true, '公告範圍內的小持分且未設籍，不直接判為有住宅');
  assert.equal(result({ totalArea: 160 }).checks[2].met, true);
  assert.equal(result({ totalArea: 160 }).pass, false);
  assert.equal(result({ totalArea: 160.4 }).checks[2].met, true);
  assert.equal(result({ totalArea: 1, shareNumerator: 1, shareDenominator: 1 }).pass, false);
  assert.equal(result({ totalArea: 1, household: true }).pass, false);
});

test('同一共有住宅跨家庭成員合計：面積40㎡含邊界，持分合計1亦構成持有', () => {
  const { model } = setup();
  const result = holdings => model.selfOwnedHousing(housingCase(model, holdings));
  const belowForty = result([{ totalArea: 79.8 }, { owner: '張大富', totalArea: 79.8 }]);
  assert.equal(belowForty.checks[3].met, false);
  assert.equal(belowForty.pass, true, '同宅持分未滿全部、合計未滿40㎡且未設籍，資料完整即可判無');
  assert.equal(result([{ totalArea: 79.8 }, { owner: '張大富', totalArea: 79.8, household: true }]).pass, false, '任一持有人設籍該住宅即判有');
  assert.equal(result([{ totalArea: 79.8 }, { owner: '張大富', totalArea: undefined }]).pass, null, '缺少面積時仍保留待確認');
  const atForty = result([{}, { owner: '張大富' }]);
  assert.equal(atForty.pass, false);
  assert.ok(atForty.matches.some(match => match.rules.includes('家庭成員換算面積合計達 40㎡')));
  const full = result([{ totalArea: 10, shareDenominator: 2 }, { owner: '張大富', totalArea: 10, shareDenominator: 2 }]);
  assert.equal(full.pass, false);
  assert.ok(full.matches.some(match => match.rules.includes('家庭成員持分合計為 1')));
  assert.equal(result([{}, { owner: '張大富', propertyId: 'OTHER-HOUSE' }]).checks[3].met, false);
  assert.equal(result([{}, { owner: '張大富', cityCode: 'E' }]).checks[3].met, false);
  assert.equal(result([{}, { owner: '張大富', cityCode: undefined }]).pass, null, '可能同宅但缺縣市識別時，不遺漏家庭合計而誤判無');
  assert.equal(result([{}, {}]).checks[3].met, false, '同一人重複回傳的持分不可累加');
  assert.equal(result([{}, { owner: '陳OO' }]).checks[3].met, false, '未列為家庭成員的寄居者不併入');
});

test('公同共有住宅採個人潛在持分，原始持分為1不直接視為個人完全持有', () => {
  const { model } = setup();
  const result = property => model.selfOwnedHousing(housingCase(model, [{ common: true, shareNumerator: 1, shareDenominator: 1, ...property }]));
  assert.equal(result({}).pass, null, '潛在持分不明時不推定有或無');
  const small = result({ potentialShareNumerator: 1, potentialShareDenominator: 4 });
  assert.equal(small.pass, true);
  assert.equal(small.checks[0].met, false);
  assert.equal(result({ potentialShareNumerator: 1, potentialShareDenominator: 2 }).checks[2].met, true);
  assert.equal(result({ potentialShareNumerator: 1, potentialShareDenominator: 1 }).checks[0].met, true);
});

test('未完成或資料不齊不推定無住宅，無財產及可確認的無持有才顯示符合', () => {
  const { model } = setup();
  assert.equal(model.selfOwnedHousing(model.cases[0]), null);
  assert.equal(model.selfOwnedHousing(model.cases[9]), null);
  assert.equal(model.selfOwnedHousing(housingCase(model, [])).pass, true);
  assert.equal(model.selfOwnedHousing(housingCase(model, [{ totalArea: undefined }])).pass, null, '僅知範圍內有住宅，缺面積不可直接判有或無');
  assert.equal(model.selfOwnedHousing(housingCase(model, [{ totalArea: undefined, household: true }])).pass, false, '已確認設籍持有住宅時可判有，不受另一項缺面積影響');
  assert.equal(model.selfOwnedHousing(housingCase(model, [{ cityCode: undefined, shareDenominator: 1 }])).pass, null);
  assert.equal(model.selfOwnedHousing(housingCase(model, [{ cityCode: undefined }])).pass, true, '已確認不構成自有住宅，不因缺縣市而轉為待確認');
  model.parameters.selfOwnedHousing.cityCodes = [];
  assert.equal(model.selfOwnedHousing(housingCase(model, [])).pass, true, '無自有住宅不需公告範圍即可判符合');
  assert.equal(model.selfOwnedHousing(housingCase(model, [{ shareDenominator: 1 }])).pass, null, '已認定持有住宅但缺公告範圍時不可判無');
});

test('原住民保留地及道路土地排除價值，住宅不套用土地價值排除', () => {
  const { model } = setup();
  for (const landUse of ['原住民保留地', '道路用地']) {
    const record = housingCase(model, [{ type: '土地', landUse, value: 9000000, shareDenominator: 1, household: true }]);
    assert.equal(model.totals(record).property, 0);
    assert.equal(model.assessment(record)[2].pass, true);
    const result = model.selfOwnedHousing(record);
    assert.equal(result.pass, true);
    assert.ok(result.checks.every(check => check.met === false));
    model.people(record).find(person => person.name === '張忠政').properties[0].landUse = '一般用地';
    assert.equal(model.totals(record).property, 9000000);
    assert.equal(model.assessment(record)[2].pass, false);
    assert.equal(model.selfOwnedHousing(record).pass, true, '一般土地也不直接視為住宅');
    const housing = housingCase(model, [{ landUse, value: 9000000, shareDenominator: 1 }]);
    assert.equal(model.totals(housing).property, 9000000, '住宅不因土地用途文字而排除金額');
    assert.equal(model.selfOwnedHousing(housing).pass, false, '住宅不得套用土地價值排除而誤判無住宅');
  }
  const mixed = housingCase(model, [{ value: 100 }, { owner: '張大富', type: '土地', value: 9000000, landUse: '道路用地' }]);
  assert.equal(model.totals(mixed).property, 100);
  assert.equal(model.selfOwnedHousing(mixed).checks[3].met, false, '排除的持分與面積不併入家庭共有');
  assert.equal(model.selfOwnedHousing(mixed).pass, true, '剩餘單一小持分且未設籍，符合無自有住宅例外');
});

test('排除財產在用地勾號旁標示不納入價值計算，最後一欄隱藏金額且初判同步扣除', () => {
  const { html, model } = setup('CH115D00000007');
  const section = html.match(/<section class="item" id="propertyInfo"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(section, /180,000 元|320,000 元/);
  assert.equal((section.match(/<small class="rules-empty ms-2">不納入價值計算<\/small>/g) || []).length, 2);
  assert.equal((section.match(/<td data-th="房地現值金額"><span class="rules-empty">--<\/span><\/td>/g) || []).length, 2);
  assert.equal(model.people(model.cases[6]).flatMap(person => person.properties).reduce((sum, property) => sum + property.value, 0), 1300000, '原始金額保留於資料中');
  assert.match(section, /納入計算不動產總額<strong>800,000 元<\/strong>/);
  const list = setup('', false, true).html;
  assert.equal(model.assessment(model.cases[6])[2].value, 800000);
  assert.match(list, /不動產價值：800,000 元，未超標/);
});

test('不動產明細顯示獨立的無持有自有住宅結果，含個人與家庭40㎡邊界情境', () => {
  const expected = { 'LB115B00000005': true, 'LA115A00000006': false, 'CH115D00000007': true, 'LE115E00000008': false, 'LF115F00000009': false };
  for (const [id, pass] of Object.entries(expected)) {
    const { html, model } = setup(id);
    const result = model.selfOwnedHousing(model.cases.find(record => record.id === id));
    assert.equal(result.pass, pass, id);
    const block = html.match(/<section class="item" id="propertyInfo"[\s\S]*?<\/section>/)[0];
    assert.match(block, /無持有自有住宅/);
    assert.match(block, /<span class="rules-housing-cities">\(臺北市、新北市\)<\/span>/);
    assert.ok(block.includes(pass ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation'));
    assert.ok(block.indexOf('無持有自有住宅：</strong>') < block.indexOf('rules-housing-verdict'));
  }
});

test('恢復四張住宅指標卡，依完全持有、個別面積、設籍、同宅家庭合計排序，公告範圍另列', () => {
  const labels = [
    '完全持有住宅(持分為1)',
    '個別持有共有住宅面積≥40㎡',
    '戶籍設於持有住宅地址',
    '多名家庭成員持有同一共有住宅:持分合計為1(完全持有)或換算面積≥40㎡'
  ];
  const expected = {
    'LB115B00000005': [false, false, false, false],
    'LA115A00000006': [true, false, true, false],
    'CH115D00000007': [true, false, false, false],
    'LE115E00000008': [false, false, false, true],
    'LF115F00000009': [false, true, false, false]
  };
  for (const [id, flags] of Object.entries(expected)) {
    const { html, model } = setup(id);
    const result = model.selfOwnedHousing(model.cases.find(record => record.id === id));
    const summary = html.match(/<section class="item" id="propertyInfo"[\s\S]*?<\/section>/)[0];
    const cards = summary.match(/<dl class="rules-housing-checks"[\s\S]*?<\/dl>/)[0];
    const shownLabels = [...cards.matchAll(/<span class="rules-housing-label">(.*?)<\/span>/g)].map(match => match[1].replaceAll('&gt;', '>'));
    assert.deepEqual(shownLabels, labels, '畫面完整顯示使用者提供的名稱');
    const answers = [...cards.matchAll(/<dd class="rules-housing-answer[^"]*">(是|否)<\/dd>/g)].map(match => match[1]);
    assert.deepEqual(answers, flags.map(flag => flag ? '是' : '否'));
    assert.deepEqual([...cards.matchAll(/class="rules-housing-check( is-hit)?" data-housing-check="\d"/g)].map(match => Boolean(match[1])), flags);
    assert.ok(summary.indexOf('rules-housing-conclusion') < summary.indexOf('data-housing-stage="1"'));
    assert.ok(summary.indexOf('data-housing-stage="1"') < summary.indexOf('rules-housing-checks'));
    assert.ok(summary.indexOf('rules-housing-checks') < summary.indexOf('data-housing-stage="2"'));
    if (id !== 'LB115B00000005') assert.ok(summary.indexOf('rules-housing-checks') < summary.indexOf('rules-property-table'));
    else assert.match(summary, /<strong class="rules-housing-stage-answer">不適用<\/strong>/);
    assert.equal(result.ownedHousing, flags.some(Boolean));
    assert.match(summary, new RegExp(`1\\. 是否有自有住宅：</strong><strong class="rules-housing-stage-answer ${result.ownedHousing ? 'is-yes' : 'is-no'}">${result.ownedHousing ? '是' : '否'}</strong>`));
    if (result.ownedHousing) assert.match(summary, new RegExp(`2\\. 自有住宅是否位於公告範圍內：</span><strong class="rules-housing-stage-answer ${result.scopeMet ? 'is-yes' : 'is-no'}">${result.scopeMet ? '是' : '否'}</strong><span class="rules-housing-cities">\\(臺北市、新北市\\)</span>`));
    assert.doesNotMatch(summary, /<details class="rules-housing-scope">|查看公告範圍縣市/);
    assert.doesNotMatch(summary, /rules-housing-audit|rules-housing-definition|住宅／持有人|① 符合自有住宅定義/);
    assert.doesNotMatch(html, />不動產明細<\/h3>/);
  }
  const { model } = setup();
  const pending = model.selfOwnedHousing(housingCase(model, [{ cityCode: undefined, shareDenominator: 1 }]));
  assert.equal(pending.pass, null);
  assert.equal(pending.ownedHousing, true, '住宅已認定，缺縣市只影響第二階段');
  assert.equal(pending.scopeMet, null);
  assert.equal(pending.checks[0].met, true);
});

test('住宅指標未知不當成否，已知範圍外不誤判不符，財產位置安全轉義', () => {
  const { model, context, node } = setup('LB115B00000005');
  const record = model.cases[4];
  const applicant = model.people(record).find(person => person.key === record.applicant);
  const property = { type: '房屋', propertyId: 'PENDING', cityCode: 'F', isResidential: true, shareNumerator: 1, shareDenominator: 4, totalArea: undefined, household: false, value: 100, location: '<img src=x onerror=alert(1)>' };
  applicant.properties = [property];
  const renderHousing = () => {
    vm.runInContext(script, context);
    return node('detailBody').innerHTML.match(/<section class="item" id="propertyInfo"[\s\S]*?<\/section>/)[0];
  };
  let section = renderHousing();
  assert.equal(model.selfOwnedHousing(record).pass, null);
  assert.match(section, /無持有自有住宅：<\/strong><span class="rules-housing-verdict"><span class="rules-empty">待確認/);
  assert.match(section, /data-housing-check="2">[\s\S]*?<dd class="rules-housing-answer">待確認/);
  assert.match(section, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(section, /<img src=x/);
  property.cityCode = 'D';
  section = renderHousing();
  assert.equal(model.selfOwnedHousing(record).pass, true);
  assert.match(section, /無持有自有住宅：符合/);
  assert.match(section, /2\. 自有住宅是否位於公告範圍內：<\/span><strong class="rules-housing-stage-answer is-no">否/);
});

test('不同住宅不交叉套用：範圍外完全持有加範圍內小持分仍符合，調換縣市則不符', () => {
  const { model, html } = setup('CH115D00000007');
  const sample = model.selfOwnedHousing(model.cases[6]);
  assert.equal(sample.ownedHousing, true);
  assert.equal(sample.scopeMet, false);
  assert.equal(sample.pass, true);
  assert.match(html, /1\. 是否有自有住宅：<\/strong><strong class="rules-housing-stage-answer is-yes">是/);
  assert.match(html, /2\. 自有住宅是否位於公告範圍內：<\/span><strong class="rules-housing-stage-answer is-no">否/);
  const record = housingCase(model, [
    { cityCode: 'D', propertyId: 'OUTSIDE', shareDenominator: 1 },
    { cityCode: 'F', propertyId: 'INSIDE' }
  ]);
  assert.equal(model.selfOwnedHousing(record).pass, true);
  const properties = model.people(record).find(person => person.key === record.applicant).properties;
  properties[0].cityCode = 'F'; properties[1].cityCode = 'D';
  assert.equal(model.selfOwnedHousing(record).pass, false);
  properties[0].cityCode = 'D'; properties[1].totalArea = undefined;
  assert.equal(model.selfOwnedHousing(record).pass, true, '未知資料明確只在範圍外，不妨礙範圍內判斷');
  properties[1].cityCode = 'F';
  assert.equal(model.selfOwnedHousing(record).pass, null, '範圍內面積不足時才待確認');
});

test('戶籍設於持有住宅地址即有自有住宅，不需同時滿足完全持有或面積門檻', () => {
  const { model } = setup();
  const record = housingCase(model, [{ household: true, totalArea: 1 }]);
  const result = model.selfOwnedHousing(record);
  assert.equal(result.pass, false);
  assert.deepEqual(Array.from(result.checks, check => check.met), [false, true, false, false]);
  model.people(record).find(person => person.key === record.applicant).properties[0].household = false;
  assert.equal(model.selfOwnedHousing(record).pass, true, '戶籍條件改為否，單一小持分可適用無住宅例外');
});

test('列表新增無自有住宅置於不動產價值左邊，與各案明細結果一致', () => {
  const { node, model } = setup('', false, true);
  node('enquiryPageSize').value = '50';
  node('enquiryPageSize').handlers.change();
  const html = node('enquiryCaseList').innerHTML;
  const headings = [...html.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]);
  assert.deepEqual(headings, ['總所得', '每人每月平均所得', '無自有住宅', '不動產價值', '動產價值', '租金級距']);
  for (const record of model.cases) {
    const row = html.match(new RegExp(`<tr data-case-id="${record.id}">[\\s\\S]*?<\\/tr>`))[0];
    const cell = row.match(/<td data-th="無自有住宅"[^>]*>([\s\S]*?)<\/td>/)[1];
    const result = model.selfOwnedHousing(record);
    if (!result) assert.equal(cell, '');
    else assert.ok(cell.includes(result.pass ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-exclamation'));
    assert.doesNotMatch(cell, /[\d,]+ 元/);
  }
});

test('明細查調結果包含無自有住宅，三列內容與住宅判斷一致，未查或未知不誤判符合', () => {
  const { model } = setup();
  const cellsOf = html => {
    const summary = html.match(/<section class="item" id="enquirySummary"[\s\S]*?<\/section>/)[0];
    const headings = [...summary.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]);
    assert.deepEqual(headings, ['項目', '總所得', '每人每月平均所得', '無自有住宅', '不動產價值', '動產價值', '租金級距']);
    const cells = [...summary.matchAll(/<td data-th="無自有住宅">([\s\S]*?)<\/td>/g)].map(match => match[1]);
    assert.equal(cells.length, 3);
    assert.equal(cells[1], '無持有自有住宅');
    assert.ok(cells.every(cell => !cell.includes(' 元')));
    return cells;
  };
  for (const record of model.cases.filter(r => model.canView(r))) {
    const cells = cellsOf(setup(record.id).html);
    const result = model.selfOwnedHousing(record);
    if (!result) {
      assert.match(cells[0], /尚未查調/);
      assert.match(cells[2], /等待確認/);
      assert.doesNotMatch(cells[2], /fa-circle-check|fa-circle-exclamation/);
    } else {
      assert.equal(cells[0], result.pass ? '無持有' : '有持有');
      assert.ok(cells[2].includes(result.pass ? 'fa-circle-check' : 'fa-circle-exclamation'));
      assert.match(cells[2], result.pass ? />符合<\/span>/ : />不符合<\/span>/);
    }
  }
  const unknown = setup('LB115B00000005');
  unknown.model.people(unknown.model.cases[4]).find(p => p.key === unknown.model.cases[4].applicant).properties = [
    { type: '房屋', isResidential: true, value: 0 }
  ];
  vm.runInContext(script, unknown.context);
  const cells = cellsOf(unknown.node('detailBody').innerHTML);
  assert.match(cells[0], /待確認/);
  assert.match(cells[2], /待確認/);
  assert.doesNotMatch(cells[2], /fa-circle-check|fa-circle-exclamation/);
});

function pageRows(node) {
  return [...node('enquiryCaseList').innerHTML.matchAll(/<tr data-case-id="([^"]+)"/g)].map(match => match[1]);
}

test('同戶配偶少列只顯示姓名關係，配偶戶子女少列只顯示姓名稱謂', () => {
  for (const [number, name, homeLabel] of [[12, '劉欣慧', '申請人戶籍'], [22, '張曉晨', '配偶戶籍（分戶）']]) {
    const id = caseIds[number - 1];
    const before = setup(id);
    const record = before.model.cases[number - 1];
    assert.equal(before.model.status(record), '成員未完備');
    const views = before.model.householdView(record);
    const member = views.find(h => h.label === homeLabel).members.find(p => p.name === name);
    assert.equal(member.relation, number === 12 ? '配偶' : '未填列');
    if (number === 12) assert.equal(member.unlistedSpouse, true);
    assert.equal(member.idNumber, undefined);
    assert.equal(member.birth, undefined);
    assert.doesNotMatch(before.html, /id="undeterminedCaseMembers"|id="otherCaseMembers"|id="incomeInfo"/);
    assert.equal(views.length, number === 12 ? 1 : 2);
    const after = setup(id, true);
    assert.match(after.html, /id="incomeInfo"/);
    assert.match(after.node('enquiryVersionInfo').innerHTML, /INQ-004/);
    assert.match(after.html, /總人數：<strong>6 人/);
    assert.doesNotMatch(setup(id, true, false, 'INQ-003').html, /id="incomeInfo"/);
  }
});

test('已知分戶但配偶未填列仍列配偶區兩欄，不能補出個資、戶內其他人或改變案件人口', () => {
  for (const number of [2, 3, 4]) {
    const id = caseIds[number - 1];
    const before = setup(id);
    const record = before.model.cases[number - 1];
    const population = before.model.population(record);
    const declared = [...record.declared];
    const view = before.model.householdView(record)[1];
    assert.equal(view.label, '配偶戶籍（分戶）');
    assert.equal(view.summaryOnly, true);
    assert.equal(view.members.length, 1);
    const person = view.members[0];
    assert.equal(person.name, '劉欣慧');
    assert.equal(person.relation, '配偶');
    assert.equal(person.unlistedSpouse, true);
    assert.equal(person.summaryOnly, true);
    for (const field of ['idNumber', 'birth', 'title', 'father', 'mother', 'notes', 'fetus', 'properties']) assert.equal(person[field], undefined);
    const block = before.html.match(/<div class="rules-household" data-household-summary="spouse">[\s\S]*?<\/table>/)[0];
    assert.deepEqual([...block.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]), ['姓名', '與申請人關係']);
    assert.equal((block.match(/<tbody><tr /g) || []).length, 1);
    assert.match(block, /rules-member-row--unlisted/);
    assert.match(block, /姓名">劉欣慧 <span class="rules-unfilled ms-2">未填列/);
    assert.match(block, /與申請人關係">配偶<\/td>/);
    assert.doesNotMatch(block, /張曉晨|身分證字號|生日|與戶長關係|父母|個人記事|胎兒/);
    assert.equal(before.model.spouseCheck(record).householdKnown, false);
    assert.equal(before.model.status(record), '成員未完備');
    assert.deepEqual(Array.from(before.model.undeterminedCaseMembers(record), p => p.name), ['張曉晨']);
    assert.deepEqual([...record.declared], declared);
    assert.deepEqual(before.model.population(record), population);
    assert.equal(before.model.assessment(record), null);
    assert.doesNotMatch(before.html, /id="incomeInfo"/);
    const after = setup(id, true);
    assert.doesNotMatch(after.html, /data-household-summary="spouse"/);
    assert.match(after.html, /id="incomeInfo"/);
    const history = setup(id, true, false, 'INQ-003');
    assert.match(history.html, /data-household-summary="spouse"/);
    assert.doesNotMatch(history.html, /id="incomeInfo"/);
  }
});

test('配偶戶待回傳與查詢失敗分成兩案，原始及歷史版本只列配偶摘要，不補出全戶', () => {
  for (const [number, status, reason] of [[13, 'PENDING', '配偶戶籍待回傳'], [14, 'ERROR', '配偶戶籍查詢失敗']]) {
    const id = caseIds[number - 1];
    const before = setup(id);
    const record = before.model.cases[number - 1];
    const spouse = before.model.spouseCheck(record);
    assert.equal(spouse.separate, true);
    assert.ok(spouse.member && spouse.idNumber);
    assert.equal(spouse.householdStatus, status);
    assert.equal(spouse.householdKnown, false);
    assert.equal(before.model.householdView(record).length, 2);
    assert.equal(before.model.householdView(record)[1].summaryOnly, true);
    assert.deepEqual(Array.from(before.model.undeterminedCaseMembers(record), p => p.name), ['張曉晨']);
    assert.equal(before.model.otherCaseMembers(record).length, 0);
    assert.ok(before.html.includes(reason));
    assert.match(before.html, /data-household-summary="spouse"/);
    assert.doesNotMatch(before.html, /id="incomeInfo"|案件多列成員，須排除/);
    const after = setup(id, true);
    assert.match(after.html, /<h3>配偶戶籍（分戶）<\/h3>/);
    assert.match(after.html, /id="incomeInfo"/);
    assert.match(after.node('enquiryHistoryBody').innerHTML, /INQ-004[\s\S]*?查調完成/);
    const old = setup(id, true, false, 'INQ-003');
    assert.ok(old.html.includes(reason));
    assert.match(old.html, /data-household-summary="spouse"/);
    assert.doesNotMatch(old.html, /id="incomeInfo"/);
    assert.equal(record.households[1].status, status, '補正不覆寫原始來源狀態');
  }
});

test('戶內多列留在實際戶籍逐列提醒，少列與多列必須同時解除才完整查調', () => {
  for (const [number, homeLabel] of [[15, '申請人戶籍'], [16, '配偶戶籍（分戶）'], [17, '申請人戶籍']]) {
    const id = caseIds[number - 1];
    const before = setup(id);
    const record = before.model.cases[number - 1];
    const extraKey = number * 10 + 6;
    const home = before.model.householdView(record).find(h => h.label === homeLabel);
    assert.equal(home.members.find(p => p.key === extraKey).excluded, true);
    assert.equal(before.model.status(record), '成員未完備');
    assert.equal(before.model.otherCaseMembers(record).length, 0);
    assert.equal(before.model.undeterminedCaseMembers(record).length, 0);
    assert.doesNotMatch(before.html, /id="otherCaseMembers"|id="undeterminedCaseMembers"|id="incomeInfo"/);
    const row = before.html.match(/<tr class="rules-member-row--excluded">[\s\S]*?<\/tr>/)[0];
    assert.match(row, /姓名">陳OO<\/td><td data-th="與申請人關係">其他<\/td><td data-th="提醒"><span class="rules-unfilled">案件多列成員，須排除/);
    assert.match(row, /data-th="身分證字號"><\/td><td data-th="生日"><\/td>/);
    assert.doesNotMatch(row, /data-th="註記">[^<]+|N1\d{8}/);
    const corrected = before.model.correctedCase(record);
    assert.equal(corrected.declared.includes(extraKey), false);
    assert.equal(before.model.ready(corrected), true);
    const after = setup(id, true);
    assert.match(after.html, /id="incomeInfo"/);
    assert.doesNotMatch(after.html, /rules-member-row--excluded/);
    assert.match(setup(id, true, false, 'INQ-003').html, /rules-member-row--excluded/);
    if (number === 17) {
      assert.equal(before.model.ready(record, record.declared.filter(key => key !== extraKey)), false, '只排除仍少列子女');
      assert.equal(before.model.ready(record, [...record.declared, 174]), false, '只補子女仍有多列');
      assert.equal(before.model.missing(record)[0].name, '張曉雯');
    }
  }
});

test('明確無偶案僅查申請人戶、四人無胎兒，平均所得分母隨實際情境調整', () => {
  const result = setup(caseIds[17]);
  const record = result.model.cases[17];
  assert.equal(result.model.status(record), '查調完成');
  assert.equal(result.model.spouseCheck(record), null);
  assert.equal(result.model.population(record).total, 4);
  assert.equal(result.model.population(record).fetusCount, 0);
  assert.equal(result.model.householdView(record).length, 1);
  assert.equal(result.model.assessment(record)[1].value, 12500);
  assert.doesNotMatch(result.html, /<h3>配偶戶籍（分戶）<\/h3>|胎兒 1 人/);
  assert.match(result.html, /婚姻狀況：<strong>無偶/);
});

test('婚姻未取得、配偶同名及申請人戶籍不完整各有獨立可查看案例及補正歷史', () => {
  for (const [number, reason] of [[19, '婚姻狀況尚未取得'], [20, '配偶姓名無法唯一比對'], [21, '申請人戶籍名單尚未完整']]) {
    const id = caseIds[number - 1];
    const before = setup(id);
    const record = before.model.cases[number - 1];
    assert.equal(before.model.status(record), '成員未完備');
    assert.ok(before.html.includes(reason));
    assert.equal(before.model.assessment(record), null);
    assert.equal(before.model.otherCaseMembers(record).length, 0);
    assert.doesNotMatch(before.html, /id="incomeInfo"|案件多列成員，須排除/);
    if (number === 20) {
      assert.equal(before.model.spouseCheck(record).separate, null);
      assert.equal(before.model.spouseCheck(record).idNumber, '');
      const corrected = before.model.correctedCase(record);
      assert.equal(before.model.spouseCheck(corrected).person.key, 202);
      assert.equal(before.model.spouseCheck(corrected).separate, false);
      assert.equal(before.model.householdView(corrected)[0].members.find(p => p.key === 208).relation, '未填列');
    }
    if (number === 21) {
      assert.equal(before.model.spouseCheck(record).separate, null);
      assert.equal(before.model.householdView(record).length, 1);
      assert.equal(before.model.undeterminedCaseMembers(record).length, 2);
    }
    assert.match(setup(id, true).html, /id="incomeInfo"/);
    const historical = setup(id, true, false, 'INQ-003');
    assert.ok(historical.html.includes(reason));
    assert.doesNotMatch(historical.html, /id="incomeInfo"/);
  }
});

test('文件六個代表情境加查調中，補充折疊收納；順序、完整規則及明細連結與頁面一致', () => {
  const { model } = setup();
  const fullDoc = fs.readFileSync(path.join(root, '規格文件/跨機關查調機制.md'), 'utf8');
  const doc = fullDoc.split('#### 3.3.5 現有案例對照')[1].split('### 3.4')[0];
  assert.match(doc, /22 件模擬案件/);
  const rules = fullDoc.split('#### 3.3.3 情境與區塊對照')[1].split('#### 3.3.4')[0];
  assert.match(rules, /<details>[\s\S]*?<summary>完整情境規則 S01～S12/);
  for (let n = 1; n <= 12; n++) assert.ok(rules.includes(`| S${String(n).padStart(2, '0')} |`));
  assert.match(doc, /<details>[\s\S]*?<summary>補充案例（15 件）/);
  assert.match(doc, /enquiry-hub\.html\?examples=all/);
  const primaryDoc = doc.split('<details>')[0];
  const primaryLinks = [...primaryDoc.matchAll(/\]\(\.\.\/backend\/enquiry-detail\.html\?case=([^)&]+)\)/g)].map(match => match[1]);
  assert.deepEqual(primaryLinks, representativeOrder.filter(id => id !== caseIds[9]));
  const links = [...doc.matchAll(/\]\(\.\.\/backend\/enquiry-detail\.html\?case=([^)&]+)(&members=complete)?\)/g)];
  const ids = new Set();
  for (const [, id, correction] of links) {
    ids.add(id);
    const record = model.cases.find(r => r.id === id);
    assert.ok(record && model.canView(record), id);
    if (correction) assert.equal(model.canCorrect(record), true, id);
    const detail = setup(id, Boolean(correction));
    assert.ok(detail.html.includes(`<dd>${id}</dd>`));
    if (correction) assert.match(detail.html, /id="incomeInfo"/);
  }
  assert.equal(ids.size, 21);
  assert.deepEqual([...ids], listOrder.filter(id => id !== caseIds[9]));
  assert.ok(model.cases.filter(model.canView).every(record => ids.has(record.id)));
  assert.doesNotMatch(doc, /尚無獨立可點選案件|case=LH115H00000010/);
});

test('預設只顯示六個代表情境及查調中，切換全部案例才展開補充分頁，提示編號一致', () => {
  const { model, node } = setup('', false, true, '', 'representative');
  assert.deepEqual(pageRows(node), representativeOrder);
  assert.deepEqual(Array.from(model.exampleCases(), record => record.id), representativeOrder);
  assert.equal(node('enquiryRepresentativeCases').ariaPressed, 'true');
  assert.equal(node('enquiryAllCases').ariaPressed, 'false');
  assert.equal(node('enquiryPageNumber').disabled, true);
  assert.equal(node('enquiryPageSize').value, '20');
  assert.match(node('enquirySummary').textContent, /代表案例.*共 7 筆/);
  assert.deepEqual(Array.from(model.exampleCases(), record => model.status(record)), ['查調完成', '查調完成', '成員未完備', '成員未完備', '成員未完備', '成員未完備', '查調中']);
  representativeOrder.forEach((id, index) => {
    const row = node('enquiryCaseList').innerHTML.match(new RegExp(`<tr data-case-id="${id}">[\\s\\S]*?<\\/tr>`))[0];
    assert.ok(row.includes(`代表案例 ${index + 1}｜`));
  });
  assert.doesNotMatch(node('enquiryCaseList').innerHTML, /<th[^>]*>案件情境<\/th>|case=LH115H00000010/);
  node('enquiryAllCases').handlers.click();
  assert.deepEqual(pageRows(node), listOrder.slice(0, 20));
  assert.equal(node('enquiryAllCases').ariaPressed, 'true');
  assert.match(node('enquirySummary').textContent, /全部案例.*共 22 筆/);
  clickPage(node, 2);
  assert.deepEqual(pageRows(node), listOrder.slice(20));
  node('enquiryRepresentativeCases').handlers.click();
  assert.deepEqual(pageRows(node), representativeOrder);
  assert.equal(node('enquiryPageNumber').value, '1');
});

test('案例範圍切換保留已套用條件，不套用未送出輸入；網址可保留全部案例，重設保留目前範圍', () => {
  const { node, context } = setup('', false, true, '', 'representative');
  let url = '';
  context.history.replaceState = (_, __, next) => { url = next; };
  node('enquiryAgency').value = '國家住都中心';
  node('enquiryStage').value = 'complete';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.deepEqual(pageRows(node), [caseIds[6]]);
  node('enquiryKeyword').value = '尚未送出的條件';
  node('enquiryStage').value = 'querying';
  node('enquiryAllCases').handlers.click();
  assert.deepEqual(pageRows(node), [caseIds[6], caseIds[17]]);
  const params = new URLSearchParams(url.split('?')[1]);
  assert.equal(params.get('examples'), 'all');
  assert.equal(params.get('stage'), 'complete');
  assert.equal(params.get('q'), null);
  node('enquiryFilter').handlers.reset({ preventDefault() {} });
  assert.deepEqual(pageRows(node), listOrder.slice(0, 20));
  assert.match(url, /examples=all/);
  node('enquiryKeyword').value = 'S05';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.deepEqual(pageRows(node), [caseIds[12], caseIds[13]]);
  node('enquiryRepresentativeCases').handlers.click();
  assert.deepEqual(pageRows(node), []);
  assert.match(node('enquiryCaseList').innerHTML, /切換全部案例/);
  assert.equal(node('enquiryExport').disabled, true);
  node('enquiryFilter').handlers.reset({ preventDefault() {} });
  assert.deepEqual(pageRows(node), representativeOrder);
});

test('Excel隨代表或全部範圍匯出，順序與頁面相同且包含全部分頁', async () => {
  const { node, context } = setup('', false, true, '', 'representative');
  let exported;
  context.EnquiryRuleExport = { async download(records) { exported = Array.from(records, record => record.id); } };
  await node('enquiryExport').handlers.click();
  assert.deepEqual(exported, representativeOrder);
  node('enquiryAllCases').handlers.click();
  clickPage(node, 2);
  await node('enquiryExport').handlers.click();
  assert.deepEqual(exported, listOrder);
  assert.equal(exported.length, 22);
});

test('補充案件返回全部案例，代表案件返回代表列表，原有案件及批次網址仍有效', () => {
  const { model } = setup();
  assert.equal(new Set(model.exampleCatalog.map(entry => entry.caseId)).size, 22);
  for (const record of model.cases.filter(model.canView)) {
    const { html } = setup(record.id);
    const expected = model.isRepresentative(record) ? 'enquiry-hub.html' : 'enquiry-hub.html?examples=all';
    assert.ok(html.includes(`<a href="${expected}" class="btn btn-outline-primary">返回案件列表</a>`), record.id);
    assert.ok(html.includes(`<dd>${record.id}</dd>`));
  }
});
function clickPage(node, number) {
  node('enquiryPagination').handlers.click({ preventDefault() {}, target: { closest() { return { dataset: { page: String(number) } }; } } });
}
function addPageCases(model, count) {
  const template = JSON.parse(JSON.stringify(model.cases[4]));
  const start = model.cases.length + 1;
  for (let index = 0; index < count; index++) model.cases.push({ ...template, id: `LB115B${String(index + start).padStart(8, '0')}` });
}

test('分頁預設20筆，切換10筆可瀏覽第二頁並限制無效頁碼', () => {
  const { node } = setup('', false, true);
  assert.equal(node('enquiryPageSize').value, '20');
  assert.equal(pageRows(node).length, 20);
  assert.equal(node('enquiryPageNumber').disabled, false);
  clickPage(node, 2);
  assert.deepEqual(pageRows(node), listOrder.slice(20));
  assert.match(node('enquiryPagination').innerHTML, /aria-disabled="true"[^>]*aria-label="下一頁"/);
  clickPage(node, 1);
  node('enquiryPageSize').value = '10';
  node('enquiryPageSize').handlers.change();
  const first = pageRows(node);
  assert.equal(first.length, 10);
  clickPage(node, 2);
  assert.deepEqual(pageRows(node), listOrder.slice(10, 20));
  assert.match(node('enquirySummary').textContent, /第 11–20 筆.*第 2／3 頁/);
  assert.match(node('enquiryPagination').innerHTML, /aria-current="page" aria-label="第 2 頁"/);
  for (const invalid of [0, -1, 4, 1.5, NaN]) {
    node('enquiryPageNumber').value = String(invalid);
    node('enquiryPageJump').handlers.submit({ preventDefault() {} });
    assert.deepEqual(pageRows(node), listOrder.slice(10, 20));
  }
  clickPage(node, 1);
  assert.deepEqual(pageRows(node), first);
});

test('多頁可跳頁與切換筆數，匯出維持全部篩選結果，查詢與重設回第一頁', async () => {
  const { model, node, context } = setup('', false, true);
  addPageCases(model, 34);
  node('enquiryFilter').handlers.reset({ preventDefault() {} });
  assert.equal(pageRows(node).length, 20);
  assert.equal(node('enquiryPageNumber').max, '3');
  node('enquiryPageNumber').value = '3';
  node('enquiryPageJump').handlers.submit({ preventDefault() {} });
  assert.equal(pageRows(node).length, 16);
  assert.match(node('enquirySummary').textContent, /第 41–56 筆/);
  node('enquiryKeyword').value = '尚未送出的篩選';
  node('enquiryPageSize').value = '50';
  node('enquiryPageSize').handlers.change();
  assert.equal(pageRows(node).length, 50, '換頁或換筆數不套用尚未送出的條件');
  let exported;
  context.EnquiryRuleExport = { async download(records) { exported = Array.from(records, record => record.id); } };
  await node('enquiryExport').handlers.click();
  assert.equal(exported.length, 56, '匯出包含所有頁面');
  node('enquiryPageSize').value = '20';
  node('enquiryPageSize').handlers.change();
  clickPage(node, 3);
  node('enquiryKeyword').value = 'LB115B00000056';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.deepEqual(pageRows(node), ['LB115B00000056']);
  assert.equal(node('enquiryPageNumber').value, '1');
  node('enquiryKeyword').value = '無符合案件';
  node('enquiryFilter').handlers.submit({ preventDefault() {} });
  assert.deepEqual(pageRows(node), []);
  assert.equal(node('enquiryPageGo').disabled, true);
  assert.equal(node('enquiryExport').disabled, true);
  node('enquiryFilter').handlers.reset({ preventDefault() {} });
  assert.equal(pageRows(node).length, 20);
  assert.equal(node('enquiryPageNumber').value, '1');
});

test('多頁頁碼保留首末頁、目前頁與省略號，成員狀態同步改為成員未完備', () => {
  const { model, node } = setup('', false, true);
  addPageCases(model, 210);
  node('enquiryFilter').handlers.reset({ preventDefault() {} });
  clickPage(node, 7);
  const pager = node('enquiryPagination').innerHTML;
  assert.equal((pager.match(/…/g) || []).length, 2);
  assert.match(pager, /aria-current="page" aria-label="第 7 頁"/);
  assert.match(pager, /aria-label="第 1 頁"/);
  assert.match(pager, /aria-label="第 12 頁"/);
  const detail = setup('CH115F00000003');
  assert.equal(detail.model.status(detail.model.cases[2]), '成員未完備');
  assert.match(detail.node('detailStatus').innerHTML, /成員未完備/);
  assert.match(detail.node('enquiryHistoryBody').innerHTML, /成員未完備/);
  assert.doesNotMatch(detail.html + detail.node('enquiryHistoryBody').innerHTML, /待補齊成員/);
});
