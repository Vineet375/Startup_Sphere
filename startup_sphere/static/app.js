(() => {
  const html = document.documentElement;
  const theme = document.querySelector('#themeToggle');
  function syncTheme() {
    const dark = html.dataset.bsTheme === 'dark';
    theme.setAttribute('aria-pressed', String(dark));
    document.querySelector('#themeIcon').className = dark ? 'bi bi-sun' : 'bi bi-moon-stars';
  }
  syncTheme();
  theme.addEventListener('click', () => {
    html.dataset.bsTheme = html.dataset.bsTheme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', html.dataset.bsTheme); } catch {}
    syncTheme();
  });
  const search = document.querySelector('#global-search');
  document.addEventListener('keydown', e => {
    if (!search || e.key !== '/' || e.target.closest('input,textarea,select,[contenteditable]')) return;
    e.preventDefault();
    const menu = document.querySelector('#navbarNav');
    if (!search.offsetWidth && window.bootstrap) {
      menu.addEventListener('shown.bs.collapse', () => search.focus(), {once:true});
      bootstrap.Collapse.getOrCreateInstance(menu, {toggle:false}).show();
    } else search.focus();
  });
  for (const table of document.querySelectorAll('main table')) {
    if (table.closest('.table-responsive')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-responsive';
    table.before(wrapper);
    wrapper.append(table);
  }
  const nav = document.querySelector('.desktop-nav');
  if (nav) {
    try {
      nav.scrollTop = Number(sessionStorage.getItem('menuPosition') || 0);
      nav.addEventListener('scroll', () => sessionStorage.setItem('menuPosition', nav.scrollTop));
    } catch {}
  }
  for (const label of document.querySelectorAll('form label:not([for])')) {
    const field = label.parentNode.querySelector('input[id],select[id],textarea[id]');
    if (field) label.htmlFor = field.id;
  }
})();

// Only refresh a visible, current conversation. Keep drafts and history in place.
(() => {
  const log = document.querySelector('[data-chat]');
  if (!log) return;
  log.scrollTop = log.scrollHeight;
  if (new URLSearchParams(location.search).has('page')) return;
  const viewer = log.firstElementChild.dataset.viewer;
  const readingLatest = () => !document.hidden && log.scrollHeight - log.scrollTop - log.clientHeight < 50;
  let busy = false;
  const timer = setInterval(async () => {
    if (busy || !readingLatest() || window.getSelection()?.toString()) return;
    busy = true;
    try {
      const response = await fetch(log.dataset.chat + '?fragment=chat', {
        cache: 'no-store', signal: AbortSignal.timeout(10000)
      });
      if (response.redirected || [403, 404].includes(response.status)) {
        clearInterval(timer);
        log.textContent = 'Conversation unavailable. Reload to check access.';
        return;
      }
      if (!response.ok) return;
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const next = doc.querySelector('[data-message-page]');
      if (!next || next.dataset.viewer !== viewer) {
        clearInterval(timer);
        log.textContent = 'Session changed. Reload to continue.';
      } else if (readingLatest() && !next.isEqualNode(log.firstElementChild)) {
        log.replaceChildren(next);
        log.scrollTop = log.scrollHeight;
      }
    } catch {
      // Keep the visible history on a transient network failure.
    } finally {
      busy = false;
    }
  }, 15000);
})();
