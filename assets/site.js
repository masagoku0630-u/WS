(() => {
  const {el, link, titles, errorText} = TcgUI;
  const page = document.body.dataset.page;
  const admin = page === 'admin' || (page.endsWith('Editor') && page !== 'deckEditor');
  const deckAdmin = page === 'recipeEditor' ||
    (page === 'deckEditor' && TcgUI.query.has('purpose'));
  const plainAdmin = admin && !deckAdmin;
  document.body.classList.toggle('registration-page', plainAdmin);
  const heading = el('h1', {}, ['cards', 'admin', 'cardEditor', 'deckEditor'].includes(page)
    ? `${game.name} ${page === 'cards' ? 'カード検索' : titles[page]}` : titles[page]);
  const title = page === 'products'
    ? el('section', {class: 'page-title product-heading'}, el('span', {class: 'title-en'}, 'PRODUCT INFORMATION'),
      heading, el('p', {}, `${game.name}の商品情報をご紹介します。`))
    : page === 'rules'
      ? el('section', {class: 'rules-heading'}, el('span', {}, 'RULE GUIDE'), heading)
      : el('div', {class: 'page-title'}, heading);
  const body = el('div', {class: page === 'home' ? 'home-view' : 'page-content'},
    el('p', {role: 'status'}, '読み込み中…'));
  const layout = el('main', {class: page === 'home' ? 'home-main' : `container page-${page}`},
    (admin || deckAdmin) && page !== 'admin' ? link('admin', '登録・開発トップへ', undefined, 'back') : null,
    ['home', 'decks'].includes(page) ? null : title, body);
  if (page === 'rules') layout.classList.add('rules-page');
  if (page === 'deckEditor' || deckAdmin) layout.classList.add('deck-editor-view');
  if (plainAdmin) {
    document.body.append(layout);
  } else {
    document.body.append(createTcgHeader(page), layout,
      el('footer', {class: page === 'home' ? 'home-footer' : 'site-footer'},
        page === 'home' ? el('span', {}, `${game.brand} CARD DATABASE`) : link('home', 'ホームに戻る'),
        admin ? null : el('a', {href: gameSelectionURL}, 'ゲーム選択に戻る')));
  }
  if (!plainAdmin && !document.querySelector('script[src$="/portfolio-return.js"]')) {
    const assets = new URL('.', document.currentScript.src);
    const style = el('link', {rel: 'stylesheet', href: new URL('portfolio-return.css', assets)});
    const script = el('script', {src: new URL('portfolio-return.js', assets)});
    document.head.append(style, script);
  }
  Promise.resolve().then(() => TcgViews[page](body)).catch(error => {
    body.replaceChildren(el('p', {role: 'alert'}, errorText(error)));
    console.error(error);
  });
})();
