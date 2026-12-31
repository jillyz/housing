/* 兩階段查調展示；不發送查調請求、不修改正式案件。 */
(() => {
  'use strict';
  const model = window.EnquiryRuleDemo;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const emptyText = value => `<span class="rules-empty">${escape(value)}</span>`;
  const hasParentName = name => typeof name === 'string' && name.trim() && !['未登載', '未提供', '無資料', '無'].includes(name.trim());
  const amount = value => new Intl.NumberFormat('zh-TW').format(value);
  const badge = (text, state = '') => `<span class="rules-status ${state}">${escape(text)}</span>`;
  const relationCell = value => value === '未填列' ? '<span class="rules-unfilled">未填列</span>' : escape(value);
  const propertyBoolean = value => typeof value !== 'boolean' ? emptyText('未提供') : `<span class="rules-property-boolean ${value ? 'text-success' : 'rules-property-no'}" role="img" aria-label="${value ? '是' : '否'}" title="${value ? '是' : '否'}"><i class="fa-solid ${value ? 'fa-circle-check' : 'fa-circle-xmark'}" aria-hidden="true"></i></span>`;
  const table = (headers, rows, caption, className = '', rowClass = () => '', formatHeader = escape) => `<table class="table table-list table-rwd rules-table ${className}"><caption class="visually-hidden">${escape(caption)}</caption><thead><tr>${headers.map(h => `<th scope="col">${formatHeader(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((row, rowIndex) => `<tr${rowClass(rowIndex) ? ` class="${escape(rowClass(rowIndex))}"` : ''}>${row.map((cell, index) => `<td data-th="${escape(headers[index])}">${cell}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}" class="text-center py-4 rules-empty">無資料</td></tr>`}</tbody></table>`;
  const orderMembers = (record, members) => {
    const positions = new Map(model.people(record).map((person, index) => [person.key, index + 2]));
    positions.set(record.applicant, 0);
    positions.set(record.spouse, 1);
    const priority = person => positions.get(person.key) ?? Number.MAX_SAFE_INTEGER;
    return [...members].sort((a, b) => priority(a) - priority(b));
  };
  const section = (id, title, body) => `<section class="item" id="${id}" aria-labelledby="${id}Title"><div class="collapse-wrap position-relative"><h2 class="collapse-title" id="${id}Title"><span class="text">${escape(title)}</span></h2><a href="#${id}Body" class="collapse-btn stretched-link" data-bs-toggle="collapse" role="button" aria-expanded="true" aria-controls="${id}Body" aria-label="展開或收合${escape(title)}"><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></a></div><div class="collapse show" id="${id}Body"><div class="body">${body}</div></div></section>`;
  const fields = items => `<dl class="rules-meta">${items.map(([name, value, wide]) => `<div${wide ? ' class="rules-meta-wide"' : ''}><dt>${escape(name)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
  const steps = complete => `<ol class="rules-steps" aria-label="查調流程"><li class="rules-step ${complete ? 'done' : 'current'}" ${complete ? '' : 'aria-current="step"'}><span class="rules-step-number">1</span><div><strong>確認案件成員</strong><small>${complete ? '成員及申請人配偶已核對齊全' : '比對全戶戶籍與申請人配偶'}</small></div></li><li class="rules-step ${complete ? 'current' : ''}" ${complete ? 'aria-current="step"' : ''}><span class="rules-step-number">2</span><div><strong>完整資料查調</strong><small>${complete ? '個人資料、社福、所得及財產已回傳' : '待成員齊全後才可查調'}</small></div></li></ol>`;
  const hint = (label, icon, className = '') => `<button type="button" class="rules-tip ${className}" data-rule-tip title="${escape(label)}" aria-label="${escape(label)}"><i class="fa-solid ${icon}" aria-hidden="true"></i></button>`;
  function activateTips() {
    document.querySelectorAll('[data-rule-tip]').forEach(element => window.bootstrap?.Tooltip.getOrCreateInstance(element, { container: 'body', trigger: 'hover focus', placement: 'top' }));
  }
  function disposeTips() {
    document.querySelectorAll('[data-rule-tip]').forEach(element => window.bootstrap?.Tooltip.getInstance(element)?.dispose());
  }
  function resultIcon(check, state, label) {
    if (state === '成員未完備') return hint(`${label}：等待成員確認後查調`, 'fa-hourglass-half', 'rules-verdict rules-verdict--waiting');
    if (state === '授權未完備') return hint(`${label}：尚未取得必要授權`, 'fa-lock', 'rules-verdict rules-verdict--waiting');
    if (state === '查調失敗') return hint(`${label}：查調失敗，請查看原因`, 'fa-triangle-exclamation', 'rules-verdict rules-verdict--fail');
    if (state === '查調中' || !check) return '';
    const text = `${amount(check.value)} 元，${check.pass ? '未超標' : '超標'}`;
    return hint(`${label}：${text}`, check.pass ? 'fa-circle-check' : 'fa-circle-exclamation', `rules-verdict rules-verdict--${check.pass ? 'pass' : 'fail'}`);
  }
  const rentTier = check => check?.value ? `<span class="rules-tier">第${check.value}級</span>` : '';
  const housingIcon = (result, label = '無持有自有住宅') => result?.pass == null ? emptyText('待確認') : hint(`${label}：${result.pass ? '符合' : '不符合'}`, result.pass ? 'fa-circle-check' : 'fa-circle-exclamation', `rules-verdict rules-verdict--${result.pass ? 'pass' : 'fail'}`);
  const assessmentColumns = () => [...model.columns.slice(0, 2), { key: 'noOwnedHousing', label: '無自有住宅' }, ...model.columns.slice(2)];
  function comparison(record, declared) {
    const assessment = model.assessment(record, declared);
    const complete = Boolean(assessment);
    const state = model.status(record, declared);
    const columns = assessmentColumns();
    const housing = model.selfOwnedHousing(record, declared);
    const checks = columns.map(column => column.key === 'noOwnedHousing' ? housing : assessment?.find(check => check.key === column.key));
    const headers = ['項目', ...columns.map(c => c.label)];
    const rows = [
      ['本案', ...columns.map((column, i) => {
        if (column.key === 'rentTier') return rentTier(checks[i]);
        if (!complete) return '<span class="rules-muted rules-empty">尚未查調</span>';
        if (column.key === 'noOwnedHousing') return housing?.pass == null ? emptyText('待確認') : housing.pass ? '無持有' : '有持有';
        return `${amount(checks[i].value)} 元`;
      })],
      ['標準值', ...columns.map(column => {
        if (column.key === 'noOwnedHousing') return '無持有自有住宅';
        return column.key === 'rentTier' ? '<details class="rules-notes"><summary>查看級距</summary><ul class="ps-3 mt-2 mb-0"><li>第 1 級：低收入戶或中低收入戶</li><li>第 2 級：每人每月平均所得 0～26,624 元</li><li>第 3 級：每人每月平均所得 26,625～62,125 元</li></ul></details>' : `${column.inclusive ? '≤' : '&lt;'} ${amount(column.limit)} 元`;
      })],
      ['資格初判', ...columns.map((column, i) => {
        if (column.key === 'rentTier') return rentTier(checks[i]);
        if (column.key === 'noOwnedHousing' && complete) return housing?.pass == null ? emptyText('待確認') : `${housingIcon(housing, column.label)}<span class="rules-verdict-label">${housing.pass ? '符合' : '不符合'}</span>`;
        return `${resultIcon(checks[i], state, column.label)}<span class="rules-verdict-label">${!complete ? '等待確認' : checks[i].pass ? '未超標' : '超標'}</span>`;
      })]
    ];
    return table(headers, rows, '本案查調結果、標準值與資格初判', 'rules-comparison');
  }
  function listTable(records) {
    const columns = assessmentColumns();
    const stateMessage = (record, state) => {
      if (state === '查調中') return '查調進行中';
      if (state === '查調失敗') return record.failureSource ? `查調失敗：${record.failureSource}，已達重試上限` : '查調失敗：必要資料來源介接失敗，已達重試上限';
      if (state === '授權未完備') {
        const people = model.people(record).filter(person => record.declared.includes(person.key) && person.authorizationPending);
        return `尚有 ${people.length || 1} 位成員待授權查調`;
      }
      if (state === '成員未完備') {
        const declared = record.declared;
        const missing = model.missing(record, declared);
        const excluded = [...model.otherCaseMembers(record, declared), ...model.excludedHouseholdMembers(record, declared)];
        const undetermined = model.undeterminedCaseMembers(record, declared);
        return [
          missing.length ? `尚有 ${missing.length} 位成員待確認` : '',
          excluded.length ? `尚有 ${excluded.length} 位多列成員待排除` : '',
          undetermined.length ? `尚有 ${undetermined.length} 位成員戶籍歸屬待確認` : ''
        ].filter(Boolean).join('、') || '案件成員資料待確認';
      }
      return '';
    };
    const labels = ['統一案件編號', '申請人', '申請社宅', '權責機關', '查調狀態', ...columns.map(c => c.label), '操作'];
    const headings = labels.slice(0, 5).map(label => `<th rowspan="2" scope="col">${label}</th>`).join('') + `<th colspan="${columns.length}" scope="colgroup">資格初判</th><th rowspan="2" scope="col">操作</th>`;
    return `<table class="table table-list table-rwd rules-table rules-list-table"><caption class="visually-hidden">查調案件與六項資格初判</caption><colgroup>${labels.map((_, i) => `<col class="rules-list-col-${i}">`).join('')}</colgroup><thead><tr>${headings}</tr><tr>${columns.map(column => `<th scope="col">${column.label}</th>`).join('')}</tr></thead><tbody>${records.map(record => {
      const state = model.status(record);
      const checks = model.assessment(record);
      const cellState = ['查調中','成員未完備','授權未完備','查調失敗'].includes(state) ? 'notice' : '';
      const action = model.canView(record) && state !== '查調失敗' ? `<a class="btn btn-sm btn-outline-primary" href="enquiry-detail.html?case=${encodeURIComponent(record.id)}" aria-label="查看案件 ${escape(record.id)} 詳細資料">查看詳細</a>` : '';
      const baseCells = [`<span class="rules-case-id">${escape(record.id)}${hint(`${record.exampleLabel ? record.exampleLabel + '｜' : ''}${record.scenario}：${record.description}`, 'fa-circle-question', 'rules-info')}</span>`, escape(model.people(record).find(p => p.key === record.applicant).name), escape(record.housing), escape(record.agency), badge(state, ({'查調中':'loading','成員未完備':'pending','授權未完備':'pending','查調失敗':'failed'})[state] || '')];
      const resultCells = cellState
        ? [`<td data-th="資格初判" colspan="${columns.length}" class="rules-result-cell rules-result-cell--notice" aria-label="資格初判：${escape(state)}"><span class="rules-state-message${state === '查調失敗' ? ' rules-state-message--failed' : state === '查調中' ? ' rules-state-message--loading' : ''}">${escape(stateMessage(record, state))}</span></td>`]
        : columns.map(column => `<td data-th="${column.label}" class="rules-result-cell">${column.key === 'noOwnedHousing' ? housingIcon(model.selfOwnedHousing(record), column.label) : column.key === 'rentTier' ? rentTier(checks?.find(check => check.key === column.key)) : resultIcon(checks?.find(check => check.key === column.key), state, column.label)}</td>`);
      return `<tr data-case-id="${escape(record.id)}">${baseCells.map((cell, i) => `<td data-th="${labels[i]}">${cell}</td>`).join('')}${resultCells.join('')}<td data-th="操作">${action}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  function initList() {
    const form = document.getElementById('enquiryFilter');
    const keyword = document.getElementById('enquiryKeyword');
    const agency = document.getElementById('enquiryAgency');
    const stage = document.getElementById('enquiryStage');
    const submittedFrom = document.getElementById('enquirySubmittedFrom');
    const submittedTo = document.getElementById('enquirySubmittedTo');
    const completedFrom = document.getElementById('enquiryCompletedFrom');
    const completedTo = document.getElementById('enquiryCompletedTo');
    const summary = document.getElementById('enquirySummary');
    const exportButton = document.getElementById('enquiryExport');
    const exportStatus = document.getElementById('enquiryExportStatus');
    const pageSizeSelect = document.getElementById('enquiryPageSize');
    const pagination = document.getElementById('enquiryPagination');
    const pageNumber = document.getElementById('enquiryPageNumber');
    const representativeButton = document.getElementById('enquiryRepresentativeCases');
    const allCasesButton = document.getElementById('enquiryAllCases');
    let exportRecords = [];
    let exporting = false;
    let pageSize = 20;
    let page = 1;
    const params = new URLSearchParams(location.search);
    let exampleView = params.get('examples') === 'all' ? 'all' : 'representative';
    let appliedFilters;
    keyword.value = params.get('q') || '';
    agency.value = params.get('agency') || '';
    stage.value = params.get('stage') || '';
    submittedFrom.value = params.get('submittedFrom') || ''; submittedTo.value = params.get('submittedTo') || '';
    completedFrom.value = params.get('completedFrom') || ''; completedTo.value = params.get('completedTo') || '';
    function applyFilters() {
      appliedFilters = { query: keyword.value.trim(), agency: agency.value, stage: stage.value, submittedFrom: submittedFrom.value, submittedTo: submittedTo.value, completedFrom: completedFrom.value, completedTo: completedTo.value };
      renderFilteredRecords();
    }
    function updateUrl() {
      const next = new URLSearchParams();
      if (appliedFilters.query) next.set('q', appliedFilters.query);
      if (appliedFilters.agency) next.set('agency', appliedFilters.agency);
      if (appliedFilters.stage) next.set('stage', appliedFilters.stage);
      for (const key of ['submittedFrom','submittedTo','completedFrom','completedTo']) if (appliedFilters[key]) next.set(key, appliedFilters[key]);
      if (exampleView === 'all') next.set('examples', 'all');
      if (params.get('notice')) next.set('notice', params.get('notice'));
      if (params.get('result')) next.set('result', params.get('result'));
      history.replaceState(null, '', `${location.pathname}${next.size ? '?' + next : ''}`);
    }
    function renderFilteredRecords() {
      const query = appliedFilters.query.toLocaleLowerCase('zh-TW');
      const statusMap = { '查調完成':'complete', '成員未完備':'members', '授權未完備':'auth', '查調失敗':'failed', '查調中':'querying' };
      const inRange = (value, from, to) => (!from || (value && value >= from)) && (!to || (value && value <= to));
      const records = model.exampleCases(exampleView).filter(record => {
        const applicant = model.people(record).find(p => p.key === record.applicant);
        const savedMeta = window.EnquiryNoticeMeta?.[record.id] || {};
        const normalizeDate = value => String(value || '').replaceAll('/', '-').slice(0, 10);
        const fallbackDate = normalizeDate(record.applicationDate);
        const meta = { submittedAt: savedMeta.submittedAt || fallbackDate, resultAt: savedMeta.resultAt || (model.status(record) === '查調完成' ? fallbackDate : '') };
        return (!query || [record.id, applicant.name, record.scenario, record.description, record.exampleGroup || '', record.exampleRule || ''].some(v => v.toLocaleLowerCase('zh-TW').includes(query)))
          && (!appliedFilters.agency || record.agency === appliedFilters.agency)
          && (!appliedFilters.stage || statusMap[model.status(record)] === appliedFilters.stage)
          && inRange(meta.submittedAt, appliedFilters.submittedFrom, appliedFilters.submittedTo)
          && inRange(meta.resultAt, appliedFilters.completedFrom, appliedFilters.completedTo);
      });
      exportRecords = records;
      page = 1;
      exportStatus.textContent = '';
      render();
    }
    function renderPager(pages) {
      pageSizeSelect.value = String(pageSize);
      pageNumber.max = String(pages);
      pageNumber.value = String(page);
      pageNumber.disabled = pages === 1;
      document.getElementById('enquiryPageGo').disabled = pages === 1;
      const numbers = [...new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
      const link = (number, content, label, disabled = false, current = false) => `<li class="${disabled ? 'disabled' : current ? 'active' : ''}"><a ${disabled ? 'aria-disabled="true" tabindex="-1"' : `href="#enquiryCaseList" data-page="${number}"`}${current ? ' aria-current="page"' : ''} aria-label="${label}" title="${label}">${content}</a></li>`;
      const icon = name => `<i class="fas fa-${name}" aria-hidden="true"></i>`;
      const links = [link(1, icon('backward-step'), '第一頁', page === 1), link(page - 1, icon('chevron-left'), '上一頁', page === 1)];
      numbers.forEach((number, index) => {
        const previous = numbers[index - 1];
        if (previous && number - previous === 2) links.push(link(previous + 1, previous + 1, `第 ${previous + 1} 頁`));
        else if (previous && number - previous > 2) links.push('<li class="disabled" aria-hidden="true"><a>…</a></li>');
        links.push(link(number, number, `第 ${number} 頁`, false, number === page));
      });
      links.push(link(page + 1, icon('chevron-right'), '下一頁', page === pages), link(pages, icon('forward-step'), '最後一頁', page === pages));
      pagination.innerHTML = links.join('');
    }
    function render() {
      const total = exportRecords.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.min(page, pages);
      const start = (page - 1) * pageSize;
      const end = Math.min(start + pageSize, total);
      exportButton.disabled = exporting || total === 0;
      const scopeName = exampleView === 'all' ? '全部案例' : '代表案例';
      summary.textContent = `${scopeName}｜` + (total ? `顯示第 ${amount(start + 1)}–${amount(end)} 筆，共 ${amount(total)} 筆查調案件（第 ${amount(page)}／${amount(pages)} 頁）` : '共 0 筆查調案件');
      representativeButton.textContent = `代表案例（${model.exampleCases().length}）`;
      allCasesButton.textContent = `全部案例（${model.exampleCases('all').length}）`;
      representativeButton.ariaPressed = String(exampleView === 'representative');
      allCasesButton.ariaPressed = String(exampleView === 'all');
      representativeButton.className = `btn ${exampleView === 'representative' ? 'btn-primary' : 'btn-outline-primary'}`;
      allCasesButton.className = `btn ${exampleView === 'all' ? 'btn-primary' : 'btn-outline-primary'}`;
      renderPager(pages);
      disposeTips();
      document.getElementById('enquiryCaseList').innerHTML = total ? listTable(exportRecords.slice(start, end)) : `<p class="text-center py-5 rules-empty" role="status">查無符合條件的案件，請調整查詢條件${exampleView === 'representative' ? '、切換全部案例' : ''}或重設。</p>`;
      activateTips();
    }
    function goToPage(number) {
      if (!Number.isSafeInteger(number) || number < 1 || number > Math.ceil(exportRecords.length / pageSize)) return;
      page = number;
      render();
      summary.focus();
      summary.scrollIntoView({ block: 'start' });
    }
    pagination.addEventListener('click', event => {
      const link = event.target.closest('a[data-page]');
      if (!link) return;
      event.preventDefault();
      goToPage(Number(link.dataset.page));
    });
    document.getElementById('enquiryPageJump').addEventListener('submit', event => {
      event.preventDefault();
      goToPage(Number(pageNumber.value));
    });
    pageSizeSelect.addEventListener('change', () => {
      const nextSize = Number(pageSizeSelect.value);
      if (![10, 20, 50, 100].includes(nextSize)) return;
      const firstRecord = (page - 1) * pageSize;
      pageSize = nextSize;
      page = Math.floor(firstRecord / pageSize) + 1;
      render();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      applyFilters();
      updateUrl();
    });
    form.addEventListener('reset', event => {
      event.preventDefault();
      keyword.value = agency.value = stage.value = '';
      applyFilters();
      updateUrl();
    });
    function selectExampleView(view) {
      if (exampleView === view) return;
      exampleView = view;
      renderFilteredRecords();
      updateUrl();
    }
    representativeButton.addEventListener('click', () => selectExampleView('representative'));
    allCasesButton.addEventListener('click', () => selectExampleView('all'));
    exportButton.addEventListener('click', async () => {
      if (exporting || !exportRecords.length) return;
      exporting = true;
      exportButton.disabled = true;
      exportStatus.textContent = '正在匯出 Excel…';
      const records = [...exportRecords];
      try {
        await window.EnquiryRuleExport.download(records);
        exportStatus.textContent = `已匯出 ${records.length} 筆案件。`;
      } catch (error) {
        exportStatus.textContent = `匯出失敗：${error.message || '請稍後再試。'}`;
      } finally {
        exporting = false;
        exportButton.disabled = exportRecords.length === 0;
      }
    });
    applyFilters();
  }

  function initDetail() {
    const params = new URLSearchParams(location.search);
    let record = model.cases.find(c => c.id === (params.get('case') || model.exampleCases()[0].id));
    const root = document.getElementById('detailBody');
    if (!record) {
      document.getElementById('detailStatus').textContent = '查無案件';
      root.innerHTML = '<div class="rules-warning" role="alert">查無此案件情境，請返回列表選擇案件。</div>';
      return;
    }
    const listHref = model.isRepresentative(record) ? 'enquiry-hub.html' : 'enquiry-hub.html?examples=all';
    document.querySelectorAll('a[href="enquiry-hub.html"]').forEach(link => { link.href = listHref; });
    if (!model.canView(record)) {
      document.getElementById('detailStatus').innerHTML = badge('查調中', 'loading');
      root.innerHTML = `<div class="rules-scope" role="status"><strong>查調中，暫不開放明細</strong><p class="mt-2 mb-0">案件資料仍在回傳中，請待查調完成後再檢視。</p></div><a href="${listHref}" class="btn btn-outline-primary align-self-start">返回案件列表</a>`;
      return;
    }
    const historyState = window.EnquiryRuleHistory.select(record, params);
    window.EnquiryRuleHistory.init(record, historyState);
    if (!historyState.selected) {
      document.getElementById('detailStatus').textContent = '批次無法檢視';
      root.innerHTML = '<p class="rules-warning" role="alert">此批次不存在或已超過保存期限，請返回目前採用版本。</p>';
      return;
    }
    record = historyState.selected.record || record;
    const declared = [...historyState.selected.declared];
    const kinship = model.linealKinship(record, declared);
    const population = model.population(record, declared);
    const supplemented = historyState.supplemented && historyState.selected.current;
    const complete = model.ready(record, declared);
    const missing = model.missing(record, declared);
    const applicant = model.people(record).find(p => p.key === record.applicant);
    const spouse = model.spouseCheck(record, declared);
    const applicantHome = record.households.find(h => h.members.some(p => p.key === record.applicant));
    const householdPendingReason = !['有偶', '無偶'].includes(record.marriage) ? '申請人婚姻狀況尚未取得，待補正後確認是否須查配偶戶籍。'
      : applicantHome?.complete === false ? '申請人戶籍名單尚未完整，待資料齊備後核對成員及配偶是否分戶。'
      : spouse && !spouse.householdKnown
      ? spouse.ambiguous ? '配偶姓名無法唯一比對，須補正配偶統號（身分證字號）後核對，不能自行指定同名者。'
        : spouse.separate === false ? '申請人戶籍名單尚未完整，待資料齊備後核對成員。'
        : spouse.separate === null ? '配偶姓名或申請人戶籍名單不足，尚無法判定同戶或分戶。'
          : spouse.householdStatus === 'ERROR' ? '配偶已確認分戶；配偶戶籍查詢失敗，待重查成功後核對。'
            : spouse.householdStatus === 'PENDING' ? '配偶已確認分戶；配偶戶籍待回傳，尚無法核對其戶內成員。'
          : spouse.idNumber ? '配偶已確認分戶，配偶戶籍資料尚未查得。'
            : '配偶已確認分戶；缺少配偶統號（身分證字號），尚無法查詢配偶戶籍。'
      : '';
    const otherMembers = orderMembers(record, model.otherCaseMembers(record, declared));
    const excludedMembers = [...otherMembers, ...model.excludedHouseholdMembers(record, declared)];
    const undeterminedMembers = orderMembers(record, model.undeterminedCaseMembers(record, declared));
    const memberIssues = [missing.length ? `尚有 ${missing.length} 位成員待確認` : '', undeterminedMembers.length ? `有 ${undeterminedMembers.length} 位成員戶籍歸屬無法判定` : '', excludedMembers.length ? `有 ${excludedMembers.length} 位多列成員待排除` : '', !complete && householdPendingReason ? '必要戶籍資料待確認' : ''].filter(Boolean);
    const status = document.getElementById('detailStatus');
    status.innerHTML = complete ? badge('查調完成') : badge('成員未完備', 'pending');
    document.title = `${record.id}｜${record.scenario}｜查調案件詳細資料`;
    const notices = complete
      ? '<div class="rules-success" role="status"><strong>案件成員齊全，查調完成。</strong></div>'
      : `<div class="rules-warning" role="status"><h2>${memberIssues.join('；') || '案件成員待確認'}</h2><ul>${missing.map(p => `<li>${escape(p.name)}${p.key === record.spouse ? '（申請人配偶）' : '（家庭成員）'}：待確認</li>`).join('')}${undeterminedMembers.map(p => `<li>${escape(p.name)}：戶籍歸屬無法判定，待必要戶籍資料齊備後核對</li>`).join('')}${excludedMembers.map(p => `<li>${escape(p.name)}（多列案件成員）：待排除</li>`).join('')}${householdPendingReason ? `<li>${escape(householdPendingReason)}</li>` : ''}</ul></div>`;
    const overview = fields([['統一案件編號', record.id], ['申請人', applicant.name], ['申請時間', '2026/11/18 09:30'], ['查調基準日', '2026/11/18'], ['申請社宅', record.housing], ['申請房型', record.roomType], ['社宅所在縣市行政區', `${model.cityNames[record.cityCode] || record.cityCode}${record.housingDistrict}`], ['權責機關', record.agency]])
      + `<h3 class="rules-members-heading">案件成員</h3><p class="rules-population">總人數：<strong>${population.total} 人</strong>（含胎兒）</p>`
      + table(['姓名', '與申請人關係', '身分證字號', '是否同意授權查調'], orderMembers(record, model.people(record).filter(p => declared.includes(p.key))).map(p => [escape(p.name) + (p.fetus ? `<small class="rules-muted d-block">胎兒 ${p.fetus} 人</small>` : ''), relationCell(model.relationship(record, p.key, declared)), escape(p.idNumber), (record.authorizations.find(a => a.key === p.key)?.consent === true || supplemented && !record.declared.includes(p.key)) ? '<span class="text-success"><i class="fa-solid fa-circle-check me-2" aria-hidden="true"></i>是</span>' : '否']), '案件成員與申請人關係及授權查調狀態');
    const family = `<div class="rules-scope mb-4">申請人婚姻狀況：<strong>${escape(record.marriage)}</strong>${spouse ? `　｜　申請人配偶姓名：<strong>${escape(spouse.name)}</strong>（${spouse.separate === null ? '是否分戶無法判定' : spouse.separate ? '分戶' : '同戶'}）　｜　${spouse.member ? '配偶已填列' : relationCell('未填列')}` : ''}</div>`
      //+ '<p class="rules-muted mb-3">直系親屬初判：依已回傳父母姓名比對，符合申請人或配偶任一方的直系關係即顯示「是」；本人、配偶及無法判定者留白。</p>'
      + model.householdView(record, declared).map(h => `<div class="rules-household"${h.summaryOnly ? ' data-household-summary="spouse"' : ''}><h3>${escape(h.label)}</h3>${h.summaryOnly ? table(['姓名', '與申請人關係'], h.members.map(p => [p.unlistedSpouse ? `<div class="rules-member-name-stack"><span class="rules-member-name">${escape(p.name)}</span><span class="rules-member-flag rules-member-flag--incomplete">待確認</span></div>` : escape(p.name), '配偶']), '配偶姓名與申請人關係（戶籍名單尚未取得）', 'rules-spouse-summary-table', () => h.members[0].unlistedSpouse ? 'rules-member-row--unlisted' : '') : personalTable(orderMembers(record, h.members), kinship, { undetermined: new Set(undeterminedMembers.map(person => person.key)) })}</div>`).join('')
      + (householdPendingReason ? `<div class="rules-scope mb-4" role="status">${escape(householdPendingReason)}</div>` : '')
      + (otherMembers.length ? `<div class="rules-household" id="otherCaseMembers"><h3>非申請人戶籍、非配偶戶籍</h3>${table(['姓名', '與申請人關係', '提醒'], otherMembers.map(p => [escape(p.name), relationCell(p.relation), '<span class="rules-unfilled">案件多列成員，須排除</span>']), '非申請人戶籍、非配偶戶籍的案件成員', 'rules-other-members-table', () => 'rules-member-row--declared')}</div>` : '')
      + (undeterminedMembers.length ? `<div class="rules-household" id="undeterminedCaseMembers"><h3>戶籍歸屬無法判定</h3>${table(['姓名', '與申請人關係', '提醒'], undeterminedMembers.map(p => [escape(p.name), relationCell(p.relation), `<span class="rules-unfilled">戶籍歸屬待確認</span> ${spouse?.separate === true && !spouse.householdKnown ? '配偶戶籍尚未查得' : '必要戶籍資料尚未齊備'}`]), '戶籍歸屬無法判定的案件成員', 'rules-other-members-table', () => 'rules-member-row--unlisted')}</div>` : '');
    const summary = section('enquirySummary', '查調結果', comparison(record, declared));
    let html = `${steps(complete)}${notices}${section('caseInfo', '案件資料', overview)}${summary}${section('familyInfo', '家庭成員／共居者（戶政司）', family)}`;
    if (complete) {
      const members = orderMembers(record, model.people(record).filter(p => model.requiredKeys(record).includes(p.key)));
      const totals = model.totals(record);
      const serviceLinks = [['familyInfo', '個人資料'], ['welfareInfo', '社福資格'], ['incomeInfo', '所得'], ['propertyInfo', '不動產'], ['movableInfo', '動產']];
      const serviceSummary = `<div class="rules-service-summary mt-4">${serviceLinks.map(([id, name]) => `<a href="#${id}">${name}<small>查調完成</small></a>`).join('')}</div>`;
      html = `${steps(complete)}${notices}${section('caseInfo', '案件資料', overview)}${section('enquirySummary', '查調結果', comparison(record, declared) + serviceSummary)}${section('familyInfo', '家庭成員／共居者（戶政司）', family)}`;
      html += section('welfareInfo', '社福資格（衛福部、戶政司）', table(['姓名', '社福資格'], members.map(p => [escape(p.name), p.welfare.length ? `<ul class="mb-0 ps-3">${p.welfare.map(w => `<li>${w === '育有未成年子女' && p.minorChildren?.length ? `${escape(w)} ${p.minorChildren.length} 名：${p.minorChildren.map(escape).join('、')}` : escape(w)}</li>`).join('')}</ul>` : emptyText('無符合之社福資格紀錄')]), '案件成員社福資格', 'rules-welfare-table'));
      html += section('incomeInfo', '所得（財政部）', `<p class="rules-muted">所得年度：114 年度（2025 年）；總人數：${population.total} 人（含胎兒）。</p><p class="rules-muted">所得查調年度依查調基準日判定：4 月 28 日前採前二年度所得；4 月 28 日起（含當日）採前一年度所得。</p>` + table(['姓名', '所得年度', '年所得合計'], members.map(p => [escape(p.name), '114 年度', `${amount(p.income)} 元`]), '案件成員年所得') + `<div class="rules-total">全案年所得合計<strong>${amount(totals.income)} 元</strong><div class="mt-2">每人每月平均所得<strong>${amount(Math.round(totals.income / 12 / population.total))} 元</strong></div><div class="rules-muted mt-2">年所得合計 ÷ 12 個月 ÷ 總人數（含胎兒）</div></div>`);
      const properties = members.flatMap(p => p.properties.map(a => {
        const excluded = model.excludedProperty(a);
        return [escape(p.name), escape(a.type), escape(a.location), propertyBoolean(a.household), Number.isFinite(a.shareNumerator) ? escape(a.shareNumerator) : emptyText('未提供'), Number.isFinite(a.shareDenominator) ? escape(a.shareDenominator) : emptyText('未提供'), Number.isFinite(a.totalArea) ? `${amount(a.totalArea)} ㎡` : emptyText('未提供'), propertyBoolean(a.common), `${propertyBoolean(excluded)}${excluded ? '<small class="rules-empty ms-2">不納入價值計算</small>' : ''}`, excluded ? emptyText('--') : `${amount(a.value)} 元`];
      }));
      html += section('propertyInfo', '不動產（地政司）', housingResult(record, declared) + (properties.length ? '<div class="rules-property-scroll">' + table(['持有者', '類別', '地段地號建號／房屋座落', '戶籍地', '持分分子', '持分分母', '總面積', '公同共有', '原住民保留地、道路用地', '房地現值金額'], properties, '案件成員不動產明細', 'rules-property-table') + `</div><div class="rules-total">納入計算不動產總額<strong>${amount(totals.property)} 元</strong></div>` : '<p class="mb-0 rules-empty">查調完成，全案成員均無不動產紀錄（合計 0 元）。</p>'));
      html += section('movableInfo', '動產（財政部）', `<p class="rules-muted">利率：${amount(model.parameters.interestRate)}%　｜　動產限額：${amount(model.parameters.movableLimit)} 元</p>` + table(['姓名', '利息（存款本金）', '中獎所得', '其他所得', '小計'], members.map(p => {
        const value = model.movable(p);
        return [escape(p.name), `${amount(p.interest)} 元`, `${amount(p.prizeIncome)} 元`, `${amount(p.oneTimeIncome)} 元`, `${amount(value.total)} 元`];
      }), '案件成員動產明細') + `<div class="rules-total">全案動產價值合計<strong>${amount(totals.movable)} 元</strong><div class="rules-muted mt-2">動產價值 = (利息 ÷ ${amount(model.parameters.interestRate)}%) + 中獎所得 + 其他所得</div></div>`);
    }
    const correctionLabel = record.resolution ? '模擬資料回傳後重查' : excludedMembers.length ? '模擬補正名單並重查' : '模擬補齊成員並查調';
    html += `<div class="rules-toolbar pb-4"><a href="${listHref}" class="btn btn-outline-primary">返回案件列表</a>${!complete && model.canCorrect(record) ? `<button type="button" id="simulateComplete" class="btn btn-primary">${correctionLabel}</button>` : supplemented ? `<a href="enquiry-detail.html?case=${encodeURIComponent(record.id)}" class="btn btn-outline-primary">還原原始情境</a>` : ''}</div>`;
    root.innerHTML = html;
    activateTips();
    document.getElementById('simulateComplete')?.addEventListener('click', () => {
      const next = new URL(location.href);
      next.searchParams.set('members', 'complete');
      next.searchParams.delete('batch');
      location.assign(next.href);
    });
  }
  function kinshipCell(result) {
    return result?.status === 'related' ? badge('是') : '';
  }
  function housingResult(record, declared) {
    const result = model.selfOwnedHousing(record, declared);
    if (!result) return '';
    const verdict = `<span class="rules-housing-verdict">${housingIcon(result)}</span>`;
    const cities = result.cityCodes.map(code => escape(model.cityNames[code] || code));
    const scope = `<span class="rules-housing-cities">(${cities.length ? cities.join('、') : '未設定'})</span>`;
    const stageAnswer = value => `<strong class="rules-housing-stage-answer${value === true ? ' is-yes' : value === false ? ' is-no' : ''}">${value === null ? '待確認' : value ? '是' : '否'}</strong>`;
    const ownership = `<div class="rules-housing-stage" data-housing-stage="1"><strong>1. 是否有自有住宅：</strong>${stageAnswer(result.ownedHousing)}</div>`;
    const filter = `<div class="rules-housing-filter" data-housing-stage="2"><span>2. 自有住宅是否位於公告範圍內：</span>${result.ownedHousing === false ? '<strong class="rules-housing-stage-answer">不適用</strong>' : stageAnswer(result.scopeMet)}${scope}</div>`;
    const checks = `<dl class="rules-housing-checks" aria-label="持有住宅四項判斷規則">${[0, 2, 1, 3].map(index => {
      const check = result.checks[index];
      return `<div class="rules-housing-check${check.met ? ' is-hit' : ''}" data-housing-check="${index}"><dt><span class="rules-housing-label">${escape(check.label)}</span></dt><dd class="rules-housing-answer${check.met === false ? ' rules-empty' : ''}">${check.met === null ? '待確認' : check.met ? '是' : '否'}</dd></div>`;
    }).join('')}</dl>`;
    const reason = result.pass === null ? ` ${result.pendingReasons.join(' ')}` : '';
    const resultHint = hint(`此結果指公告範圍內無自有住宅。先逐間住宅檢核下列四項，任一項為是即認定該間為自有住宅，再比對該間住宅的縣市。只有範圍外自有住宅仍為符合；不同住宅的條件不可交叉套用。公同共有依個人潛在持分換算。${reason}`, 'fa-circle-question', 'rules-info');
    return `<div class="rules-housing-summary mb-4" id="selfOwnedHousingResult"><div class="rules-housing-conclusion${result.pass === false ? ' is-fail' : ''}"><strong>無持有自有住宅：</strong>${verdict}${resultHint}</div>${ownership}${checks}${filter}</div>`;
  }
  function notesCell(person) {
    const adoption = [person.adoptiveFather, person.adoptiveMother].some(hasParentName) ? '<div class="rules-adopted">有養父母：是</div>' : '';
    const assistance = person.notes.some(note => note.type === '輔助宣告') ? '<div class="rules-note-tag">輔助宣告</div>' : '';
    const notes = person.notes.length ? `<details class="rules-notes"><summary>查看 ${person.notes.length} 筆個人記事</summary><ol>${person.notes.map(note => `<li><strong>${escape(note.type)}</strong><p>${escape(note.text)}</p></li>`).join('')}</ol></details>` : '';
    return adoption + assistance + notes;
  }
  function personalTable(members, kinship, flags = {}) {
    const headerLines = { '與申請人關係': '與申請人<br>關係', '與戶長關係': '與戶長<br>關係', '直系親屬初判': '直系親屬<br>初判' };
    const headers = ['姓名', '與申請人關係', '身分證字號', '生日', '與戶長關係', '父母', '直系親屬初判', '註記'];
    const nameWithFlag = (person, label, className) => `<div class="rules-member-name-stack"><span class="rules-member-name">${escape(person.name)}</span>${label ? `<span class="rules-member-flag ${className}">${label}</span>` : ''}</div>`;
    const rows = members.map(p => {
      const isUnlisted = p.unlistedSpouse || p.relation === '未填列';
      const relation = p.unlistedSpouse ? '配偶' : p.relation === '未填列' ? '' : relationCell(p.relation);
      if (flags.undetermined?.has(p.key)) return [nameWithFlag(p, '待確認', 'rules-member-flag--incomplete'), relation, '', '', escape(p.title || ''), '', '', ''];
      if (p.authorizationPending) return [nameWithFlag(p, '未授權查調', 'rules-member-flag--authorization'), relation, '', '', '', '', '', ''];
      if (p.excluded) return [nameWithFlag(p, '待排除', 'rules-member-flag--excluded'), relation, '', '', escape(p.title), '', '', ''];
      if (isUnlisted) return [nameWithFlag(p, '未填列', 'rules-member-flag--incomplete'), relation, '', '', escape(p.title || '寄居'), '', '', ''];
      return [escape(p.name), relation, escape(p.idNumber), escape(p.birth), escape(p.title), parentCell(p), kinshipCell(kinship.get(p.key)), notesCell(p)];
    });
    return `<div class="rules-personal-scroll">${table(headers, rows, '戶政個人資料與個人記事', 'rules-personal-table', index => members[index].excluded ? 'rules-member-row--excluded' : members[index].authorizationPending || members[index].unlistedSpouse || members[index].relation === '未填列' ? 'rules-member-row--unlisted' : 'rules-member-row--declared', label => headerLines[label] || escape(label))}</div>`;
  }
  function parentCell(person) {
    const parents = [['父', person.father], ['母', person.mother], ['養父', person.adoptiveFather], ['養母', person.adoptiveMother], ['雙親一', person.dualParent1], ['雙親二', person.dualParent2]]
      .filter(([, name]) => hasParentName(name));
    return parents.length ? `<div class="rules-parent">${parents.map(([label, name]) => `<span>${label}：${escape(name.trim())}</span>`).join('')}</div>` : emptyText('未登載');
  }
  if (document.getElementById('enquiryCaseList')) initList();
  if (document.getElementById('detailBody')) initDetail();
})();
