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
