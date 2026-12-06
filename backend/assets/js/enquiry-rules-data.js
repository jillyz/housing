/* 查調規則互動原型：所有案件、人員與金額均為虛構資料，未連接查調服務。 */
(() => {
  const parameters = { interestRate: 1.67, movableLimit: 4710000, selfOwnedHousing: { cityCodes: ['A', 'F'] } };
  const cityNames = { A: '臺北市', F: '新北市', H: '桃園市', B: '臺中市', D: '臺南市', E: '高雄市' };
  const note = (type, code, text) => ({ type, code, text });
  const marriage = name => note('結婚登記', '2003900001', `民國100年6月18日與${name}結婚（民國100年6月18日申登）。`);
  // 各登記名稱各一筆獨立範例；姓名及日期均為虛構，不代表同一人的連續登記歷程。
  const registrationNotes = () => [
    note('結婚登記', '2003900001', '民國115年5月20日與陳怡君結婚（民國115年5月20日申登）。'),
    note('終止結婚登記', '20F2900001', '民國115年6月10日與林志明兩願終止結婚（民國115年6月10日申登）。'),
    note('結婚撤銷登記', '8090900002', '民國115年7月15日經法院判決撤銷民國114年5月20日與陳怡君之結婚登記，民國115年7月22日申登。'),
    note('結婚廢止登記', 'G0D1900001', '民國115年9月1日經法院判決與陳怡君婚姻存在，民國115年9月20日廢止與林雅婷民國114年6月10日之結婚登記，民國115年9月20日申登。'),
    note('離婚登記', '2004900001', '民國115年6月15日與陳怡君兩願離婚（民國115年6月15日申登）。'),
    note('離婚撤銷登記', '8091900002', '民國115年8月5日經法院判決撤銷民國115年3月10日與陳怡君之離婚登記，民國115年8月12日申登。'),
    note('終止同性結婚撤銷登記', '20F5900002', '民國115年8月10日經法院判決撤銷民國115年4月15日與林志明之終止結婚登記，民國115年8月18日申登。'),
    note('監護登記', '2079900007', '民國115年10月1日經法院裁定由陳美華監護王小明，民國115年10月25日申登。'),
    note('監護撤銷登記', '809S900002', '因誤辦，民國115年10月30日撤銷監護王小明登記。'),
    note('監護廢止登記', 'G0DH900002', '民國115年11月2日經法院撤銷監護宣告，廢止監護王建宏登記，民國115年11月10日申登。'),
    note('未成年子女權利義務行使負擔登記', '2080900005', '因離婚，民國115年9月15日協議由陳美華行使負擔未成年子女王小明權利義務，民國115年9月20日申登。'),
    note('未成年子女權利義務行使負擔撤銷登記', '809T900002', '因誤辦，民國115年10月5日撤銷行使負擔未成年子女王小明權利義務登記。'),
    note('未成年子女權利義務行使負擔廢止登記', 'G0DI900003', '民國115年10月15日廢止未成年子女王小明權利義務行使負擔登記，民國115年10月20日申登。'),
    note('輔助登記', '2081900001', '民國115年8月3日法院裁定輔助，民國115年8月24日裁定生效，由林志明與林雅婷共同輔助，民國115年8月28日申登。'),
    note('輔助撤銷登記', '809U900002', '因誤辦，民國115年9月5日撤銷輔助林建宏登記。'),
    note('輔助廢止登記', 'G0DJ900002', '民國115年11月3日經法院撤銷輔助宣告，民國115年11月12日廢止輔助林建宏登記。')
  ];
  // 固定模擬字號：同一人跨情境使用同一字號，依健保署檢核規則計算末碼。
  const identityProfiles = {
    '張忠政': ['B', 1, '0001001'], '劉欣慧': ['A', 2, '0001002'],
    '張大富': ['E', 1, '0001003'], '張曉雯': ['B', 2, '0001004'],
    '張曉晨': ['B', 1, '0001005'], '陳OO': ['N', 1, '0001006'], '廖OO': ['N', 2, '0001007']
  };
  function demoId(name) {
    const [letter, gender, serial] = identityProfiles[name];
    const region = 'ABCDEFGHJKLMNPQRSTUVXYWZIO'.indexOf(letter) + 10;
    const prefix = `${gender}${serial}`;
    const digits = `${region}${prefix}`;
    const weights = [1, 9, 8, 7, 6, 5, 4, 3, 2, 1];
    const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
    return `${letter}${prefix}${(10 - sum % 10) % 10}`;
  }
  const person = (key, name, title, options = {}) => ({
    key, name, title, idNumber: demoId(name),
    birth: '1980/02/05', father: '未登載', mother: '未登載', adoptiveFather: '', adoptiveMother: '', dualParent1: '', dualParent2: '',
    generation: 2, caseRequired: true, fetus: 0, notes: [], welfare: [], income: 0, interest: 0, securities: 0, prizeIncome: 0, oneTimeIncome: 0, properties: [], ...options
  });
  const agencyCodes = { '國家住都中心': 'CH', '新北市政府': 'LF', '臺北市政府': 'LA', '桃園市政府': 'LH', '臺中市政府': 'LB', '臺南市政府': 'LD', '高雄市政府': 'LE', '臺東縣政府': 'LV' };
  const home = (label, members) => ({ label, members });
  // 全案共用五人家庭；寄居者保留於戶政名單，不自動列為案件成員。
  function familyCase(number, options = {}) {
    const key = number * 10;
    const agency = options.agency || '國家住都中心';
    const agencyCode = agencyCodes[agency];
    const caseYear = '115';
    const cityCode = options.cityCode;
    const sequence = String(number).padStart(8, '0');
    const separate = options.separate === true;
    const applicant = person(key + 1, '張忠政', '長子', { spouseName: '劉欣慧', adoptiveFather: '張大富', mother: '張陳梅', income: 600000, interest: 1500, notes: registrationNotes(), welfare: ['中低收入戶', '平地原住民', '育有未成年子女'], minorChildren: ['張曉雯', '張曉晨'] });
    const spouse = person(key + 2, '劉欣慧', separate ? '戶長' : '長媳', { birth: '1989/05/07', father: '劉志成', mother: '林秀芬', fetus: 1, income: 360000, interest: 1200, notes: [marriage('張忠政')] });
    const elder = person(key + 3, '張大富', '戶長', { generation: 1, birth: '1951/09/10', father: '張勇', mother: '張鄭平', welfare: ['65歲以上老人', '身心障礙（輕度）'], notes: [note('輔助宣告', '', '經法院裁定受輔助宣告，選定張忠政為張大富之輔助人。')] });
    const daughter = person(key + 4, '張曉雯', '長孫女', { generation: 3, birth: '2012/12/23', father: '張忠政', mother: '劉欣慧' });
    const son = person(key + 5, '張曉晨', separate ? '長子' : '長孫', { generation: 3, birth: '2014/12/23', father: '張忠政', mother: '劉欣慧' });
    const lodgers = [
      person(key + 6, '陳OO', '寄居', { generation: 0, caseRequired: false, birth: '2013/11/12', father: '陳OO', mother: '莊OO' }),
      person(key + 7, '廖OO', '寄居', { generation: 0, caseRequired: false, birth: '2018/04/06', father: '廖OO', mother: '賴OO' })
    ];
    // 房屋與土地範例沿用 backend2 主案的回傳內容與欄位，不再省略面積及共有資訊。
    applicant.properties = [{ type: '房屋', propertyId: 'F-SANCHONG-00123-000', cityCode: 'F', isResidential: true, shareNumerator: 2, shareDenominator: 5, potentialShareNumerator: 2, potentialShareDenominator: 5, totalArea: 36, location: '新北市三重區重陽路一段100號3樓', household: true, share: '5 分之 2', area: '36 平方公尺', value: 1200000, common: true, landUse: '一般用地' }];
    spouse.properties = [{ type: '土地', location: '南投縣／南投段／0427-0013', household: false, shareNumerator: 5, shareDenominator: 100, totalArea: 18.5, share: '100 分之 5', area: '18.5 平方公尺', value: 320000, common: false, landUse: '原住民保留地' }];
    const members = [elder, applicant, daughter, ...(separate ? [] : [spouse, son]), ...lodgers];
    return {
      id: `${agencyCode}${caseYear}${cityCode}${sequence}`, agencyCode, caseYear, cityCode, sequence, applicant: applicant.key, spouse: spouse.key, marriage: '有偶',
      agency: '國家住都中心', housing: '世大運選手村D區', roomType: '三房型', scenario: '', description: '',
      applicationDate: '2026-11-18', housingDistrict: ({ 1: '大同區', 2: '新店區', 3: '新店區', 4: '桃園區', 5: '北屯區', 6: '松山區', 7: '安南區', 8: '苓雅區', 9: '三重區', 10: '桃園區', 11: '新店區' })[number],
      declared: [elder.key, applicant.key, daughter.key, spouse.key, son.key],
      familyMemberKeys: [elder.key, applicant.key, daughter.key, spouse.key, son.key],
      caseMembers: [elder, applicant, daughter, spouse, son],
      relationships: { [elder.key]: '父親', [applicant.key]: '本人', [spouse.key]: '配偶', [daughter.key]: '女兒', [son.key]: '兒子' },
      households: [home('申請人戶籍', members), ...(separate ? [home('配偶戶籍（分戶）', [spouse, son])] : [])],
      ...options
    };
  }
  const cases = [
    familyCase(1, { cityCode: 'A', scenario: '三代同戶・漏列長孫女', description: '張大富、張忠政、劉欣慧及張曉晨已填入；長孫女張曉雯尚未填列。', declared: [13, 11, 12, 15], agency: '臺北市政府', housing: '明倫社會住宅' }),
    familyCase(2, { cityCode: 'F', scenario: '配偶姓名未比對到案件成員・配偶分戶', description: '申請人有偶，配偶姓名為劉欣慧；案件成員未比對到配偶，另查配偶戶。張曉晨在配偶戶且已填列。', separate: true, declared: [23, 21, 24, 25], agency: '新北市政府', housing: '中央新村社會住宅' }),
    familyCase(3, { cityCode: 'F', scenario: '三代分戶・漏列申請人配偶', description: '申請人戶內家庭成員均已填入；分戶配偶劉欣慧仍須補入案件。', separate: true, declared: [33, 31, 34, 35], housing: '新店央北社會住宅' }),
    familyCase(4, { cityCode: 'H', scenario: '三代分戶・漏列長輩及配偶', description: '已填申請人張忠政及兩名子女；同戶長輩張大富及分戶配偶劉欣慧都尚未填列。', separate: true, declared: [41, 44, 45], agency: '桃園市政府', housing: '中路二號社會住宅' }),
    familyCase(5, { cityCode: 'B', scenario: '三代同戶・齊全且無財產', description: '五位家庭成員皆齊全，寄居者僅列於戶政名單；保留家庭社福資格，查調無財產紀錄。', agency: '臺中市政府', housing: '北屯好宅' }),
    familyCase(6, { cityCode: 'A', scenario: '三代同戶・多筆記事及超標', description: '五位家庭成員皆齊全；展示16種登記記事範例及所得、財產超標，租金級距留白。', agency: '臺北市政府', housing: '健康社會住宅' }),
    familyCase(7, { cityCode: 'D', scenario: '範圍外完全持有・範圍內小持分', description: '公告範圍為臺北市、新北市。張忠政完全持有臺南住宅；劉欣慧持有新北住宅 10㎡且未設籍，未達自有住宅認定條件。配偶分戶且有 1 名胎兒。', separate: true, housing: '臺南和順安居' }),
    familyCase(8, { cityCode: 'E', scenario: '三代同戶・養父及輔助宣告', description: '張大富為張忠政養父；張忠政註記有養父母，張大富受輔助宣告並由張忠政擔任輔助人。', agency: '高雄市政府', housing: '凱旋青樹社會住宅' }),
    familyCase(9, { cityCode: 'F', scenario: '三代同戶・長輩有偶', description: '五位家庭成員皆已填列；張大富有偶，其分戶配偶不延伸查調，配偶核對僅限申請人張忠政。', agency: '新北市政府', housing: '三重社會住宅' }),
    familyCase(10, { cityCode: 'H', scenario: '三代同戶・完整查調中', description: '五位家庭成員已齊全，正在等待完整資料回傳；暫不開放案件明細。', querying: true, agency: '桃園市政府', housing: '桃園示範社宅' }),
    familyCase(11, { cityCode: 'F', scenario: '案件成員不在申請人戶及配偶戶', description: '張曉雯已列案件成員，設籍於外祖父戶，不在申請人戶或配偶戶，另列於其他案件成員。配偶劉欣慧與兒子張曉晨同戶。', separate: true, housing: '新店央北社會住宅' })
  ];
  const people = record => {
    const keys = new Set();
    return [...record.households.flatMap(h => h.members), ...(record.caseMembers || [])].filter(p => {
      if (keys.has(p.key)) return false;
      keys.add(p.key);
      return true;
    });
  };
  const find = (number, key) => people(cases[number - 1]).find(p => p.key === key);
  Object.assign(find(5, 51), { income: 300000, interest: 0, properties: [] });
  Object.assign(find(5, 52), { income: 180000, interest: 0, properties: [] });
  Object.assign(find(6, 61), { income: 4320000, interest: 75000, securities: 180000, prizeIncome: 200000, oneTimeIncome: 100000, properties: [{ type: '房屋', propertyId: 'A-01234-000', cityCode: 'A', isResidential: true, shareNumerator: 1, shareDenominator: 1, totalArea: 95.6, location: '臺北市松山區南京東路五段100號6樓', household: true, share: '1 分之 1', area: '95.6 平方公尺', value: 7500000, common: false, landUse: '一般用地' }] });
  Object.assign(find(6, 62), { income: 480000, interest: 2400, notes: [note('結婚登記', '2003900001', '民國100年6月18日與張忠政結婚（民國100年6月18日申登）。')] });
  Object.assign(find(7, 71), { income: 120000, interest: 750, prizeIncome: 12000, oneTimeIncome: 8000, properties: [{ type: '土地', location: '臺南市／安南區○○段／0123 地號', household: false, shareNumerator: 1, shareDenominator: 6, totalArea: 30, share: '6 分之 1', area: '30 平方公尺', value: 180000, common: true, landUse: '道路用地' }] });
  Object.assign(find(7, 72), { income: 96000, interest: 900, securities: 20000, welfare: ['中低收入戶'] });
  find(7, 71).properties.push({ type: '房屋', propertyId: 'D-ANNAN-01001-000', cityCode: 'D', isResidential: true, shareNumerator: 1, shareDenominator: 1, totalArea: 80, location: '臺南市安南區安中路一段100號2樓', household: false, value: 600000, common: false, landUse: '一般用地' });
  find(7, 72).properties.push({ type: '房屋', propertyId: 'F-XINDIAN-02002-000', cityCode: 'F', isResidential: true, shareNumerator: 1, shareDenominator: 10, totalArea: 100, location: '新北市新店區中央路100號5樓', household: false, value: 200000, common: false, landUse: '一般用地' });
  Object.assign(find(8, 81), { father: '未登載', adoptiveFather: '張大富' });
  // 兩人各持有四分之一，合計換算面積恰為 40㎡。
  Object.assign(find(8, 81).properties[0], { household: false, common: false, shareNumerator: 1, shareDenominator: 4, totalArea: 80, share: '4 分之 1', area: '80 平方公尺', value: 600000 });
  find(8, 83).properties = [{ ...find(8, 81).properties[0] }];
  cases[7].relationships[83] = '父親';
  // 個人恰為 40㎡已達門檻；另一案個人為 44㎡，亦達門檻。
  Object.assign(find(9, 91).properties[0], { household: false, common: false, totalArea: 100, area: '100 平方公尺' });
  Object.assign(find(11, 111).properties[0], { household: false, totalArea: 110, area: '110 平方公尺' });
  Object.assign(find(9, 93), { marriage: '有偶', spouseName: '張陳梅' });
  find(9, 93).notes.push(note('結婚登記', '2003900001', '民國65年6月18日與張陳梅結婚（民國65年6月18日申登）。'));
  const outsideCase = cases[10];
  outsideCase.households[0].members = outsideCase.households[0].members.filter(p => p.key !== 114);
  Object.assign(find(11, 114), { title: '外孫女', interest: 600 });
  // 設籍範例涵蓋同縣市同區、不同縣市、不同區、未滿一年與剛滿一年。
  cases.forEach((record, index) => {
    people(record).forEach(p => {
      p.registration = { cityCode: record.cityCode, district: record.housingDistrict, movedInDate: '2024-06-01' };
    });
    const applicant = people(record).find(p => p.key === record.applicant);
    if (index === 4) applicant.registration.district = '西屯區';
    if (index === 5) applicant.registration = { cityCode: 'F', district: '新店區', movedInDate: '2024-06-01' };
    if (index === 6) applicant.registration.movedInDate = '2026-05-01';
    if (index === 7) applicant.registration.movedInDate = '2025-11-18';
  });
  cases.forEach(record => { record.authorizations = record.declared.map(key => ({ key, consent: true })); });
  function spouseCheck(record, declared = record.declared) {
    if (record.marriage !== '有偶') return null;
    const applicant = people(record).find(p => p.key === record.applicant);
    const name = (applicant?.spouseName || '').trim();
    const person = people(record).find(p => p.name.trim() === name);
    const member = people(record).find(p => declared.includes(p.key) && p.name.trim() === name);
    const applicantHome = record.households.find(h => h.members.some(p => p.key === record.applicant));
    return { name, person, member, separate: !member || !applicantHome?.members.some(p => p.name.trim() === name) };
  }
  // 僅延伸申請人配偶，不追查其他家庭成員的分戶配偶或配偶的整戶親屬。
  const requiredKeys = record => [...new Set([
    ...record.households.filter(h => h.members.some(p => p.key === record.applicant)).flatMap(h => h.members.filter(p => p.caseRequired !== false).map(p => p.key)),
    ...(record.familyMemberKeys || []),
    ...(record.marriage === '有偶' && record.spouse ? [record.spouse] : [])
  ])];
  const missing = (record, declared = record.declared) => {
    const spouse = spouseCheck(record, declared);
    const members = people(record).filter(p => requiredKeys(record).includes(p.key) && p.key !== spouse?.person?.key && !declared.includes(p.key));
    if (spouse?.name && !spouse.member) members.push(spouse.person || { name: spouse.name });
    return members;
  };
  const ready = (record, declared = record.declared) => missing(record, declared).length === 0 && otherCaseMembers(record, declared).length === 0 && (record.marriage !== '有偶' || Boolean(spouseCheck(record, declared)?.member));
  const canView = record => !record.querying;
  const status = (record, declared = record.declared) => record.querying ? '查調中' : ready(record, declared) ? '查調完成' : '成員未完備';
  // 與申請人關係取自案件填列資料；未列入案件時不以戶籍稱謂推定。
  const relationship = (record, key, declared = record.declared) => declared.includes(key) ? record.relationships?.[key] || '未填列' : '未填列';
  const population = (record, declared = record.declared) => {
    const keys = new Set(declared);
    const members = [...new Map(people(record).filter(p => keys.has(p.key)).map(p => [p.key, p])).values()];
    const fetusCount = members.reduce((sum, p) => sum + (Number.isInteger(p.fetus) && p.fetus > 0 ? p.fetus : 0), 0);
    return { memberCount: members.length, fetusCount, total: members.length + fetusCount };
  };
  // 未填列者只提供姓名、戶籍稱謂及填列狀態；已列案件成員可檢視完整戶政資料。
  const householdView = (record, declared = record.declared) => record.households.map(h => ({ label: h.label, members: h.members.map(p => ({ ...(declared.includes(p.key) ? p : { key: p.key, name: p.name, title: p.title }), relation: relationship(record, p.key, declared) })) }));
  const otherCaseMembers = (record, declared = record.declared) => {
    const householdKeys = new Set(record.households.flatMap(h => h.members.map(p => p.key)));
    return people(record).filter(p => declared.includes(p.key) && !householdKeys.has(p.key)).map(p => ({ key: p.key, name: p.name, relation: relationship(record, p.key, declared) }));
  };
  // 僅以已回傳且可檢視的父母姓名初判；找不到連結不代表確定無親屬關係。
  function linealKinship(record, declared = record.declared) {
    const persons = people(record);
    const normalize = value => typeof value === 'string' ? value.trim() : '';
    const byName = new Map();
    for (const person of persons) {
      const name = normalize(person.name);
      if (!name) continue;
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(person.key);
    }
    const spouseName = normalize(spouseCheck(record, declared)?.name);
    const spouseKeys = byName.get(spouseName) || [];
    const roots = [{ key: record.applicant, label: '申請人' }];
    if (record.marriage === '有偶' && spouseKeys.length === 1) roots.push({ key: spouseKeys[0], label: '申請人配偶' });
    const rootKeys = new Set(roots.map(root => root.key));
    if (record.marriage === '有偶') rootKeys.add(record.spouse);
    const parents = new Map(), children = new Map();
    const sourcePersons = record.querying ? [] : householdView(record, declared).flatMap(h => h.members);
    const sourceKeys = new Set(sourcePersons.filter(p => declared.includes(p.key)).map(p => p.key));
    const connect = (graph, from, to) => {
      if (!graph.has(from)) graph.set(from, new Set());
      graph.get(from).add(to);
    };
    for (const child of sourcePersons) {
      for (const value of [child.father, child.mother, child.adoptiveFather, child.adoptiveMother, child.dualParent1, child.dualParent2]) {
        const name = normalize(value);
        if (!name || ['未登載', '未提供', '無資料', '無'].includes(name)) continue;
        const candidates = byName.get(name) || [];
        if (candidates.length !== 1 || candidates[0] === child.key) continue;
        connect(parents, child.key, candidates[0]);
        connect(children, candidates[0], child.key);
      }
    }
    const reachable = (graph, start) => {
      const visited = new Set([start]), queue = [start];
      for (let i = 0; i < queue.length; i++) {
        for (const next of graph.get(queue[i]) || []) if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
      visited.delete(start);
      return visited;
    };
    // 上溯、下溯分開走，避免將共同父母的其他子女（兄弟姊妹）算成直系。
    const lines = roots.map(root => ({ ...root, ancestors: reachable(parents, root.key), descendants: reachable(children, root.key) }));
    return new Map(persons.filter(person => declared.includes(person.key)).map(person => {
      if (rootKeys.has(person.key)) return [person.key, { status: 'not-applicable', via: [], reason: '本人及申請人配偶為比對基準，本欄不適用。' }];
      const via = lines.filter(line => line.ancestors.has(person.key) || line.descendants.has(person.key)).map(line => line.label);
      if (via.length) return [person.key, { status: 'related', via, reason: `依已回傳父母姓名，初步比對為${via.join('、')}的直系親屬；仍須核對身分。` }];
      return [person.key, { status: 'pending', via: [], reason: sourceKeys.has(person.key) ? '未建立明確的上下世代連結；同名或缺少中間世代資料時，須人工核對，不推定為否。' : '尚無可供比對的個人戶政資料，待確認；不為此欄額外查調。' }];
    }));
  }
  function movable(person) {
    if (!Number.isFinite(parameters.interestRate) || parameters.interestRate <= 0) throw new RangeError('利率參數須為大於 0 的數值');
    const deposit = Math.round(person.interest / (parameters.interestRate / 100));
    return { deposit, total: deposit + person.prizeIncome + person.oneTimeIncome };
  }
  const excludedProperty = property => ['土地', '田賦'].includes(property.type) && ['原住民保留地', '道路用地'].includes(property.landUse);
  const totals = record => people(record).filter(p => requiredKeys(record).includes(p.key)).reduce((sum, p) => ({ income: sum.income + p.income, property: sum.property + p.properties.filter(a => !excludedProperty(a)).reduce((v, a) => v + a.value, 0), movable: sum.movable + movable(p).total }), { income: 0, property: 0, movable: 0 });
  function selfOwnedHousing(record, declared = record.declared) {
    if (record.querying || !ready(record, declared)) return null;
    const scope = parameters.selfOwnedHousing.cityCodes;
    const cityCodes = Array.isArray(scope) ? scope : [];
    const checks = [
      { label: '完全持有住宅(持分為1)', met: false },
      { label: '戶籍設於持有住宅地址', met: false },
      { label: '個別持有共有住宅面積≥40㎡', met: false },
      { label: '多名家庭成員持有同一共有住宅:持分合計為1(完全持有)或換算面積≥40㎡', met: false }
    ];
    const matches = [];
    const groups = new Map();
    const seen = new Set();
    const uncertain = [];
    const pendingReasons = new Set();
    const unknown = checks.map(() => false);
    const members = people(record).filter(p => requiredKeys(record).includes(p.key));
    for (const person of members) for (const property of person.properties) {
      if (property.type && property.type !== '房屋' || property.isResidential === false) continue;
      // 第一階段不看公告範圍，逐間住宅認定；土地價值排除也不套用在房屋認定。
      if (property.type !== '房屋' || property.isResidential !== true) { uncertain.push(property); unknown.fill(true); pendingReasons.add('財產是否為住宅尚未確認。'); continue; }
      // 公同共有的原始持分可能屬於整個公同關係，住宅面積須採個人的潛在持分。
      const numerator = property.common === true ? property.potentialShareNumerator : property.shareNumerator;
      const denominator = property.common === true ? property.potentialShareDenominator : property.shareDenominator;
      const area = property.totalArea;
      const validShare = Number.isFinite(numerator) && Number.isFinite(denominator) && numerator > 0 && denominator > 0 && numerator <= denominator;
      const validArea = Number.isFinite(area) && area >= 0;
      const rules = [];
      if (validShare && numerator === denominator) { checks[0].met = true; rules.push('完全持有住宅'); }
      if (property.household === true) { checks[1].met = true; rules.push('戶籍設於持有住宅地址'); }
      if (validShare && numerator < denominator && validArea && area * numerator >= 40 * denominator) { checks[2].met = true; rules.push('個別持有共有住宅面積達 40㎡'); }
      if (!validShare) { unknown[0] = true; unknown[2] = true; unknown[3] = true; pendingReasons.add(property.common === true ? '公同共有住宅的個人潛在持分未確認。' : '住宅持分未提供或格式不正確。'); }
      if (!validArea) { unknown[2] = true; unknown[3] = true; pendingReasons.add('住宅總面積未提供。'); }
      if (typeof property.household !== 'boolean') { unknown[1] = true; pendingReasons.add('是否設籍於持有住宅尚未確認。'); }
      if (!property.propertyId) { unknown[3] = true; pendingReasons.add('同一住宅識別資料未提供。'); }
      if (rules.length) matches.push({ names: [person.name], cityCode: property.cityCode, propertyId: property.propertyId, location: property.location, rules });
      if (!validShare || !validArea || typeof property.household !== 'boolean' || !property.propertyId) uncertain.push(property);
      if (!validShare || !property.propertyId) continue;
      const id = `${property.cityCode}:${property.propertyId}`;
      const ownerKey = `${person.key}:${id}`;
      if (seen.has(ownerKey)) continue;
      seen.add(ownerKey);
      if (!groups.has(id)) groups.set(id, { names: [], cityCode: property.cityCode, propertyId: property.propertyId, location: property.location, share: 0, area: 0 });
      const group = groups.get(id);
      group.names.push(person.name);
      group.share += numerator / denominator;
      if (validArea) group.area += area * numerator / denominator;
    }
    for (const group of groups.values()) {
      if (group.names.length < 2) continue;
      if (group.share > 1 + Number.EPSILON * 8) { uncertain.push(group); unknown[3] = true; pendingReasons.add('同一住宅持分合計超過 1，須確認來源資料。'); continue; }
      const rules = [];
      if (Math.abs(group.share - 1) <= Number.EPSILON * 8) rules.push('家庭成員持分合計為 1');
      if (group.area >= 40 || Math.abs(group.area - 40) <= Number.EPSILON * 40 * 8) rules.push('家庭成員換算面積合計達 40㎡');
      if (rules.length) { checks[3].met = true; matches.push({ names: group.names, cityCode: group.cityCode, propertyId: group.propertyId, location: group.location, rules }); }
    }
    // 缺縣市而無法確認是否同宅時，不能漏掉可能成立的跨成員合計。
    const holdings = members.flatMap(person => person.properties.map(property => ({ person, property })));
    for (const { person, property } of holdings) {
      if (property.type !== '房屋' || property.isResidential !== true || property.cityCode || !property.propertyId) continue;
      if (holdings.some(other => other.person.key !== person.key && other.property.type === '房屋' && other.property.isResidential !== false && other.property.propertyId === property.propertyId)) {
        uncertain.push(property); unknown[3] = true; pendingReasons.add('同一住宅的縣市識別資料未齊，無法確認家庭合計。');
      }
    }
    checks.forEach((check, index) => { if (!check.met && unknown[index]) check.met = null; });
    const ownedHousing = matches.length ? true : uncertain.length ? null : false;
    // 第二階段只比對已認定住宅的所在地，不能將不同住宅的持有條件與縣市交叉套用。
    const inScope = matches.some(match => cityCodes.includes(match.cityCode));
    const geographyUnknown = matches.some(match => !cityCodes.length || !match.cityCode);
    const ownershipUnknownInScope = uncertain.some(property => !cityCodes.length || !property.cityCode || cityCodes.includes(property.cityCode));
    const scopeUnknown = !inScope && (geographyUnknown || ownershipUnknownInScope);
    if (scopeUnknown && !cityCodes.length) pendingReasons.add('公告範圍尚未設定。');
    if (scopeUnknown && [...matches, ...uncertain].some(property => !property.cityCode)) pendingReasons.add('住宅所在縣市未提供。');
    const scopeMet = inScope ? true : scopeUnknown ? null : false;
    return { pass: scopeMet === null ? null : !scopeMet, ownedHousing, checks, matches, scopeMet, pendingReasons: [...pendingReasons], cityCodes: [...cityCodes] };
  }
  // 沿用 backend2 參考頁門檻作為模擬，不代表正式審查標準。
  const columns = [
    { key: 'totalIncome', label: '總所得', limit: 1450000, inclusive: false },
    { key: 'monthlyIncome', label: '每人每月平均所得', limit: 62125, inclusive: true },
    { key: 'propertyValue', label: '不動產價值', limit: 7080000, inclusive: false },
    { key: 'movableValue', label: '動產價值', get limit() { return parameters.movableLimit; }, inclusive: false },
    { key: 'rentTier', label: '租金級距' }
  ];
  function assessment(record, declared = record.declared) {
    if (record.querying || !ready(record, declared)) return null;
    const sum = totals(record);
    const monthly = Math.round(sum.income / 12 / population(record, requiredKeys(record)).total);
    const lowIncome = people(record).filter(p => requiredKeys(record).includes(p.key)).some(p => p.welfare.some(w => /^(?:低收入戶|中低收入戶)$/.test(w)));
    const tier = monthly > 62125 ? null : lowIncome ? 1 : monthly <= 26624 ? 2 : 3;
    const values = { totalIncome: sum.income, monthlyIncome: monthly, propertyValue: sum.property, movableValue: sum.movable, rentTier: tier };
    return columns.map(column => ({ ...column, value: values[column.key], pass: column.key === 'rentTier' ? tier !== null : column.inclusive ? values[column.key] <= column.limit : values[column.key] < column.limit }));
  }
  function batches(record, supplemented = false) {
    const snapshots = [1, 2, 3].map(n => ({ id: `INQ-00${n}`, sentAt: `2026/11/${15 + n} 09:30:00`, completedAt: `2026/11/${15 + n} 09:35:00`, declared: [...record.declared], current: !supplemented && n === 3 }));
    if (supplemented) snapshots.push({ id: 'INQ-004', sentAt: '2026/11/18 10:00:00', completedAt: '2026/11/18 10:05:00', declared: requiredKeys(record), current: true });
    return snapshots.reverse();
  }
  function expiry(sentAt) {
    const [year, month, day, hour, minute, second] = sentAt.match(/\d+/g).map(Number);
    const maxDay = new Date(Date.UTC(year, month + 6, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1 + 6, Math.min(day, maxDay), hour - 8, minute, second));
  }
  window.EnquiryRuleDemo = { parameters, cityNames, movable, excludedProperty, selfOwnedHousing, cases, people, spouseCheck, requiredKeys, missing, ready, canView, status, relationship, population, householdView, otherCaseMembers, linealKinship, totals, columns, assessment, batches, expiry };
})();
