(() => {
  const {el, link, titles, errorText} = TcgUI;
  const page = document.body.dataset.page;
  const admin = page === 'admin' || (page.endsWith('Editor') && page !== 'deckEditor');
  const heading = el('h1', {}, page === 'cards' ? `${game.name} カード検索` :
    page === 'decks' ? `${game.name} デッキ作成` : titles[page]);
  const body = el('div', {class: page === 'home' ? 'home-view' : 'page-content'},
    el('p', {role: 'status'}, '読み込み中…'));
  document.body.append(
    createTcgHeader(page),
    el('main', {class: page === 'home' ? 'home-main' : `container page-${page}`},
      admin && page !== 'admin' ? link('admin', '登録・開発に戻る', undefined, 'back') : null,
      page === 'home' ? null : el('div', {class: 'page-title'}, heading), body),
    el('footer', {class: page === 'home' ? 'home-footer' : 'site-footer'},
      page === 'home' ? el('span', {}, `${game.name} CARD DATABASE`) : link('home', 'ホームに戻る'),
      admin ? null : el('a', {href: gameSelectionURL}, 'ゲーム選択に戻る'))
  );
  if (!document.querySelector('script[src$="/portfolio-return.js"]')) {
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
