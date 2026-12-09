function createTcgHeader(page) {
  const {el, link, url, button} = TcgUI;
  const active = page === 'deckEditor' ? 'decks' : page === 'fight' ? 'rules' : page;
  const nav = el('nav', {id: 'global-nav', class: 'global-nav', 'aria-label': 'サイト内メニュー'},
    ...['home', 'products', 'cards', 'rules', 'decks'].map(item => {
      const anchor = link(item);
      if (item === active) {
        anchor.classList.add('active');
        anchor.setAttribute('aria-current', 'page');
      }
      return anchor;
    }));
  const menu = button('☰', () => setMenu(!nav.classList.contains('is-open')),
    {class: 'menu-button', 'aria-label': 'メニュー', 'aria-controls': nav.id, 'aria-expanded': 'false'});
  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  const header = el('header', {class: 'site-header'}, el('div', {class: 'header-inner'},
    el('a', {href: url('home'), class: 'site-logo'},
      el('span', {class: 'logo-mark', 'aria-hidden': 'true'}, game.id.charAt(0)),
      el('span', {class: 'logo-text'}, el('span', {}, game.name), el('small', {}, 'CARD DATABASE'))),
    el('span', {class: 'portfolio-notice'}, 'ポートフォリオのみで使用'),
    nav, menu));
  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      setMenu(false);
      menu.focus();
    }
  });
  return header;
}
