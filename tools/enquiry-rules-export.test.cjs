const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ExcelJS = require('../backend/assets/vendor/exceljs/exceljs.min.js');
function setup(withExcel = false) {
  const context = { window: null, Intl, Date, setTimeout, clearTimeout, TextEncoder, TextDecoder };
  context.window = context;
  vm.createContext(context);
  if (withExcel) vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/assets/vendor/exceljs/exceljs.min.js'), 'utf8'), context);
  for (const name of ['enquiry-rules-data.js', 'enquiry-rules-export.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../backend/assets/js', name), 'utf8'), context);
  return { model: context.EnquiryRuleDemo, report: context.EnquiryRuleExport, Excel: context.ExcelJS };
}
test('年齡以申請日判斷 18 歲、65 歲週歲邊界，資料不足不推定否', () => {
  const { report } = setup();
  assert.equal(report.ageAt('2008/11/18', '2026-11-18'), 18);
  assert.equal(report.ageAt('2008/11/19', '2026-11-18'), 17);
  assert.equal(report.ageAt('1961/11/18', '2026-11-18'), 65);
  assert.equal(report.ageAt('1961/11/19', '2026-11-18'), 64);
  assert.equal(report.ageAt('2026/02/01', '2026-11-18'), 0);
  assert.equal(report.ageAt('2026/12/01', '2026-11-18'), null);
  assert.equal(report.ageAt('2008/02/30', '2026-11-18'), null);
  assert.equal(report.ageAt('', '2026-11-18'), null);
  assert.equal(report.oneYear('2025-11-18', '2026-11-18'), true);
  assert.equal(report.oneYear('2025-11-19', '2026-11-18'), false);
  assert.equal(report.oneYear('2024-02-29', '2025-02-28'), true);
});
test('二十欄保留原有十六欄順序，姓名斷行與財務、住宅結果一致', () => {
  const { model, report } = setup();
  assert.equal(report.headers.length, 20);
  assert.deepEqual(Array.from(report.headers.slice(16)), ['自有住宅', '公同共有', '財產（不動產）', '不動產排除項目（原住民保留地、道路用地）']);
  const row = report.row(model.cases[4]);
  assert.deepEqual(Array.from(row.slice(0, 3)), ['LB115B00000005', '北屯好宅', '張忠政']);
  assert.equal(row[3], '!\n張曉雯\n張曉晨');
  assert.equal(row[4], 'V\n張大富');
  assert.equal(row[9], 2);
  assert.match(row[10], /張大富：!\n張忠政：V/);
  assert.match(row[11], /張大富：!\n張忠政：V/);
  assert.equal(row[10].split('\n').length, 5);
  assert.equal(row[11].split('\n').length, 5);
  for (const record of model.cases) {
    const output = report.row(record), checks = model.assessment(record);
    assert.equal(output.length, 20);
    if (checks) {
      for (const [index, key] of [[12, 'totalIncome'], [13, 'monthlyIncome'], [15, 'movableValue'], [18, 'propertyValue']]) assert.equal(output[index], checks.find(c => c.key === key).pass ? 'V' : '!');
      const housing = model.selfOwnedHousing(record);
      assert.equal(output[16], housing.pass ? 2 : 1);
    }
  }
  assert.deepEqual(Array.from(report.row(model.cases[5]).slice(12, 16)), ['!', '!', '', '!']);
  assert.deepEqual(Array.from(report.row(model.cases[4]).slice(16)), [2, 2, 'V', '!']);
  assert.deepEqual(Array.from(report.row(model.cases[5]).slice(16)), [1, 2, '!', 'V']);
  assert.deepEqual(Array.from(report.row(model.cases[6]).slice(16)), [2, 2, 'V', 'V']);
  assert.equal(report.row(model.cases[8])[16], 1, '與畫面一致，個人持分面積恰為40㎡即輸出有');
});

test('匯出自有住宅與畫面共用範圍及四項條件，小持分輸出2、恰40㎡輸出1、未知留白', () => {
  const { model, report } = setup();
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  const property = { type: '房屋', cityCode: 'F', propertyId: 'F-SMALL-HOUSE', isResidential: true, totalArea: 80, shareNumerator: 1, shareDenominator: 4, common: false, household: false, value: 100, landUse: '一般用地' };
  model.people(record).find(person => person.key === record.applicant).properties = [property];
  assert.equal(report.row(record)[16], 2);
  property.totalArea = 160;
  assert.equal(report.row(record)[16], 1);
  property.totalArea = undefined;
  assert.equal(report.row(record)[16], '');
  property.household = true;
  assert.equal(report.row(record)[16], 1);
  Object.assign(property, { totalArea: 80, household: false, common: true, shareDenominator: 1 });
  assert.equal(report.row(record)[16], '', '公同共有的原始持分1不代替個人潛在持分');
  Object.assign(property, { potentialShareNumerator: 1, potentialShareDenominator: 4 });
  assert.equal(report.row(record)[16], 2);
  property.totalArea = 79.8;
  const coOwnerProperty = { ...property };
  model.people(record).find(person => person.name === '張大富').properties = [coOwnerProperty];
  assert.equal(report.row(record)[16], 2, '同宅合計39.9㎡、持分合計1/2且未設籍，與畫面一致輸出無');
  property.totalArea = coOwnerProperty.totalArea = 80;
  assert.equal(report.row(record)[16], 1, '同宅合計恰40㎡即輸出有');
  property.totalArea = coOwnerProperty.totalArea = 79.8;
  coOwnerProperty.household = true;
  assert.equal(report.row(record)[16], 1, '同宅未滿40㎡但有人設籍仍輸出有');
  coOwnerProperty.household = false;
  coOwnerProperty.totalArea = undefined;
  assert.equal(report.row(record)[16], '', '同宅資料不完整時留白');
});

test('匯出先認定各間住宅再比對縣市，不混用範圍外完全持有與範圍內小持分', () => {
  const { model, report } = setup();
  const record = JSON.parse(JSON.stringify(model.cases[6]));
  assert.equal(model.selfOwnedHousing(record).ownedHousing, true);
  assert.equal(model.selfOwnedHousing(record).scopeMet, false);
  assert.equal(report.row(record)[16], 2);
  const house = model.people(record).find(person => person.key === record.applicant).properties.find(property => property.type === '房屋');
  house.cityCode = 'F';
  assert.equal(report.row(record)[16], 1);
  house.cityCode = undefined;
  assert.equal(report.row(record)[16], '', '已認定住宅缺所在地時留白');
});

test('公同共有須同時有註記及原始持分為1，缺漏不當成無，也不納入寄居者', () => {
  const { model, report } = setup();
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  const applicant = model.people(record).find(p => p.key === record.applicant);
  const property = { type: '土地', value: 100, landUse: '一般用地', common: true, shareNumerator: 1, shareDenominator: 1, share: '100 分之 1' };
  applicant.properties = [property];
  assert.equal(report.row(record)[17], 1, '依原始分子分母判斷，不採格式化顯示值');
  property.shareDenominator = 2;
  property.share = '1 分之 1';
  assert.equal(report.row(record)[17], 2, '公同共有但原始持分不為1仍輸出無');
  property.shareDenominator = 1;
  property.common = false;
  assert.equal(report.row(record)[17], 2, '持分為1但非公同共有仍輸出無');
  property.common = undefined;
  assert.equal(report.row(record)[17], '');
  property.common = true;
  property.shareDenominator = 0;
  assert.equal(report.row(record)[17], '');
  property.shareDenominator = undefined;
  assert.equal(report.row(record)[17], '', '不能以顯示文字推定原始持分');
  applicant.properties.push({ ...property, shareDenominator: 1 });
  assert.equal(report.row(record)[17], 1, '已有確定符合者時不受其他缺漏影響');
  applicant.properties = [];
  const lodger = JSON.parse(JSON.stringify(model.people(model.cases[0]).find(p => p.caseRequired === false)));
  record.households[0].members.push(lodger);
  lodger.properties = [{ ...property, shareDenominator: 1 }];
  assert.equal(report.row(record)[17], 2);
});

test('不動產金額嚴格低於限額為V；排除項目V代表存在土地或田賦排除用地', () => {
  const { model, report } = setup();
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  const applicant = model.people(record).find(p => p.key === record.applicant);
  const property = { type: '土地', value: 100, landUse: '一般用地', common: false, shareNumerator: 1, shareDenominator: 1 };
  applicant.properties = [property];
  model.columns.find(c => c.key === 'propertyValue').limit = 100;
  assert.deepEqual(Array.from(report.row(record).slice(18)), ['!', '!']);
  property.value = 99;
  assert.equal(report.row(record)[18], 'V');
  property.value = 10000000;
  for (const type of ['土地', '田賦']) for (const landUse of ['原住民保留地', '道路用地']) {
    Object.assign(property, { type, landUse });
    assert.deepEqual(Array.from(report.row(record).slice(18)), ['V', 'V'], '排除用地保留存在標記，但不計不動產總額');
  }
  Object.assign(property, { type: '土地', landUse: '一般用地', value: undefined });
  assert.equal(report.row(record)[18], '', '缺金額不輸出超標或未超標');
  Object.assign(property, { value: 0, landUse: undefined });
  assert.equal(report.row(record)[19], '');
  applicant.properties.push({ ...property, landUse: '道路用地' });
  assert.equal(report.row(record)[19], 'V');
  applicant.properties = [{ ...property, type: '房屋', landUse: '道路用地' }];
  assert.equal(report.row(record)[19], '!', '此欄只檢查土地與田賦');
  applicant.properties = [];
  const lodger = JSON.parse(JSON.stringify(model.people(model.cases[0]).find(p => p.caseRequired === false)));
  record.households[0].members.push(lodger);
  lodger.properties = [{ ...property, landUse: '道路用地' }];
  assert.equal(report.row(record)[19], '!');
});

test('自有住宅缺必要資料留白，不以2代替未知，未完成案件四個新增欄位均留白', () => {
  const { model, report } = setup();
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  model.people(record).find(p => p.key === record.applicant).properties = [{ type: '房屋', isResidential: true, value: 0, common: false }];
  assert.equal(report.row(record)[16], '');
  for (const pending of model.cases.filter(r => model.status(r) !== '查調完成')) {
    assert.ok(report.row(pending).slice(16).every(value => value === ''), pending.id);
  }
});
test('設籍僅判斷申請人，區別同縣市不同區、異縣市、未滿及剛滿一年', () => {
  const { model, report } = setup();
  assert.deepEqual(Array.from(report.row(model.cases[4]).slice(5, 7)), ['V', '!']);
  assert.deepEqual(Array.from(report.row(model.cases[5]).slice(5, 7)), ['!', '!']);
  assert.deepEqual(Array.from(report.row(model.cases[6]).slice(5, 7)), ['V', '!']);
  assert.deepEqual(Array.from(report.row(model.cases[7]).slice(5, 7)), ['V', 'V']);
  model.people(model.cases[7]).find(p => p.key === model.cases[7].spouse).registration = null;
  assert.deepEqual(Array.from(report.row(model.cases[7]).slice(5, 7)), ['V', 'V']);
});

test('已由完整申請人戶確認分戶時即匯出V，缺配偶統號不清空；來源不足才留白', () => {
  const { model, report } = setup();
  for (const record of model.cases.slice(1, 4)) {
    assert.equal(report.row(record)[7], 'V', '已知婚姻狀況有偶');
    assert.equal(report.row(record)[8], 'V', '完整申請人戶名單確認配偶不在戶內，分戶已知');
    const supplemented = JSON.parse(JSON.stringify(record));
    supplemented.declared = model.requiredKeys(supplemented);
    assert.equal(report.row(supplemented)[8], 'V', '補齊配偶統號後，分戶結果一致');
    const partial = JSON.parse(JSON.stringify(record));
    partial.households[0].complete = false;
    assert.equal(report.row(partial)[8], '', '名單不完整不能依姓名未出現推定分戶');
  }
  assert.equal(report.row(model.cases[4])[8], '!', '已查得配偶同戶');
  assert.equal(report.row(model.cases[6])[8], 'V', '已填配偶且已查得配偶戶');
  const unknownName = JSON.parse(JSON.stringify(model.cases[4]));
  model.people(unknownName).find(person => person.key === unknownName.applicant).spouseName = '';
  assert.equal(report.row(unknownName)[8], '', '缺明確配偶姓名才保留未知');
});
test('子女人數依父母姓名和未成年年齡比對，不依稱謂或胎兒數推定', () => {
  const { model, report } = setup();
  const record = JSON.parse(JSON.stringify(model.cases[4]));
  const children = record.households[0].members.filter(p => p.generation === 3);
  children[0].father = '其他人'; children[0].mother = '其他人';
  assert.equal(report.row(record)[9], 1);
  children[1].birth = '2008/11/18';
  assert.equal(report.row(record)[9], 0);
  record.marriage = '無偶';
  assert.deepEqual(Array.from(report.row(record).slice(7, 9)), ['!', '!']);
});
test('查調中和待補齊的未查資料留白，不輸出未填列者隱藏資料', () => {
  const { model, report } = setup();
  assert.ok(report.row(model.cases[9]).slice(3).every(value => value === ''));
  const pending = report.row(model.cases[0]);
  assert.equal(pending[10], '');
  assert.ok(pending.slice(12).every(value => value === ''));
  assert.equal(pending.join('\n').includes('張曉雯'), false);
  assert.equal(pending[9], 1);
  const extra = report.row(model.cases[10]);
  assert.equal(model.status(model.cases[10]), '成員未完備');
  assert.equal(extra[10], '');
  assert.ok(extra.slice(12).every(value => value === ''), '多列成員未排除前不匯出財務及租金初判');
});
test('新增來源未知案例不匯出否或財務結論，無偶與補正完成可正確匯出', () => {
  const { model, report } = setup();
  for (const number of [12, 13, 14, 15, 16, 17, 19, 20, 21, 22]) {
    const record = model.cases[number - 1];
    const row = report.row(record);
    assert.ok(row.slice(12).every(value => value === ''), record.id);
    const corrected = report.row(model.correctedCase(record));
    assert.equal(corrected[12], 'V', `${record.id} 補正後總所得`);
    assert.equal(corrected[13], 'V', `${record.id} 補正後平均所得`);
    if ([13, 14].includes(number)) assert.equal(row[8], 'V', '配偶戶失敗或待回傳不清除已確認分戶');
    if ([20, 21].includes(number)) assert.equal(row[8], '', '同名或申請人戶不完整時分戶未知');
    if (number === 19) assert.deepEqual(Array.from(row.slice(7, 9)), ['', ''], '婚姻未取得不可輸出無偶');
  }
  const single = report.row(model.cases[17]);
  assert.deepEqual(Array.from(single.slice(7, 9)), ['!', '!']);
  assert.equal(single[12], 'V');
  assert.equal(single[13], 'V');
  assert.doesNotMatch(single.join('\n'), /劉欣慧/);
});

test('實際 xlsx 往返讀取保留多行、欄位次序、數字型人數、凍結及篩選', async () => {
  const { model, report, Excel } = setup(true);
  const publicRecord = JSON.parse(JSON.stringify(model.cases[5]));
  publicRecord.id = 'LA115A00000042';
  model.people(publicRecord).find(p => p.key === publicRecord.applicant).properties[0].common = true;
  const workbook = report.buildWorkbook([model.cases[4], model.cases[5], publicRecord], Excel);
  const buffer = await workbook.xlsx.writeBuffer();
  assert.equal(buffer[0], 0x50); assert.equal(buffer[1], 0x4b);
  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(new Uint8Array(buffer));
  const sheet = loaded.getWorksheet('查調案件');
  assert.equal(sheet.rowCount, 4);
  assert.equal(sheet.columnCount, 20);
  assert.deepEqual(sheet.getRow(1).values.slice(1), Array.from(report.headers));
  assert.equal(sheet.getCell('D2').value, '!\n張曉雯\n張曉晨');
  assert.equal(sheet.getCell('J2').value, 2);
  assert.equal(sheet.getCell('D2').alignment.wrapText, true);
  assert.equal(sheet.views[0].ySplit, 1);
  assert.equal(sheet.autoFilter, 'A1:T4');
  assert.ok(sheet.getRow(2).height >= 100);
  assert.equal(sheet.getCell('M3').value, '!');
  assert.deepEqual(['Q2', 'R2', 'Q3', 'R3', 'R4'].map(address => sheet.getCell(address).value), [2, 2, 1, 2, 1]);
  assert.equal(typeof sheet.getCell('Q3').value, 'number');
  assert.equal(typeof sheet.getCell('R4').value, 'number');
  assert.equal(sheet.getCell('S3').value, '!');
  assert.equal(sheet.getCell('T3').value, 'V');
});
