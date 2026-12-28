// 首頁和完整列表共用。只處理招租外連，不攔截站內公告、內文網址和附件。
(() => {
  'use strict';
  const rows = document.querySelectorAll(
    '#rental-news a.rental-news-link[target="_blank"], ' +
    '#announcementList a.announcement-entry[data-kind="rental"][target="_blank"]'
  );
  if (!rows.length) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'newsExitDialog';
  dialog.setAttribute('aria-labelledby', 'newsExitMessage');
  dialog.innerHTML = `
    <div class="news-exit-content">
      <button class="news-exit-close" type="button" aria-label="關閉">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <div class="news-exit-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M14 4h6v6m0-6L10 14M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/></svg>
      </div>
      <p id="newsExitMessage" tabindex="-1" autofocus>
        <span>您即將前往</span>
        <strong><span id="newsExitAgency"></span> 網站</strong>
        <span>查看招租資訊</span>
      </p>
      <a class="news-exit-confirm" target="_blank" rel="noopener noreferrer" aria-label="確定（另開新分頁）">確定</a>
    </div>`;
  document.body.append(dialog);
  const agency = dialog.querySelector('#newsExitAgency');
  const confirm = dialog.querySelector('.news-exit-confirm');
  let trigger;

  function ask(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    event.preventDefault();
    if (dialog.open) return;
    const row = event.currentTarget;
    const name = row.querySelector('.announcement-agency')?.textContent.trim();
    if (!name || !['http:', 'https:'].includes(row.protocol)) return;
    trigger = row;
    agency.textContent = name;
    confirm.href = row.href;
    dialog.showModal();
  }

  for (const row of rows) {
    row.setAttribute('aria-haspopup', 'dialog');
    row.setAttribute('aria-controls', dialog.id);
    row.addEventListener('click', ask);
    row.addEventListener('auxclick', ask);
  }
  dialog.querySelector('.news-exit-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  // 由瀏覽器處理使用者親自按下的連結，避免非同步開窗遭攔截。
  confirm.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    confirm.removeAttribute('href');
    trigger?.focus({ preventScroll: true });
    trigger = null;
  });
  window.addEventListener('hashchange', () => {
    if (dialog.open) dialog.close();
  });
})();
