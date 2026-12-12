function createTcgHeader(page) {
  const {el, link, url, button} = TcgUI;
  const active = page === 'deckEditor' ? 'decks' : page === 'fight' ? 'rules' : page;
  const editor = page === 'deckEditor' || page === 'recipeEditor';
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
  const editorControls = editor ? [
    el('output', {id: 'headerDeckCount', 'aria-live': 'polite'}, '現在 0枚'),
    button('デッキ内容・枚数を確認', () => {
      const heading = document.querySelector('#deck-summary h2');
      heading?.scrollIntoView({block: 'start'});
      heading?.focus({preventScroll: true});
    }, {id: 'openDeckReview', disabled: ''}),
    link('decks', 'デッキ作成トップへ戻る', undefined, 'editor-home')
  ] : [];
  const header = el('header', {class: editor ? 'site-header editor-header' : 'site-header'}, el('div', {class: 'header-inner'},
    el('a', {href: url('home'), class: 'site-logo'},
      el('span', {class: 'logo-mark', 'aria-hidden': 'true'}, game.id.charAt(0)),
      el('span', {class: 'logo-text'}, el('span', {}, game.brand), el('small', {}, 'CARD DATABASE'))),
    el('span', {class: 'portfolio-notice'}, 'ポートフォリオのみで使用'),
    ...editorControls, nav, menu));
  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      setMenu(false);
      menu.focus();
    }
  });
  return header;
}
