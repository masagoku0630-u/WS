TcgViews.home = async main => {
  const {el, link, image, url} = TcgUI;
  const tools = [
    ['cards', 'カードを探す', '収録商品やキーワードからカードを検索できます。'],
    ['decks', 'デッキを作る', 'デッキ作成・保存と再現デッキはこちら。'],
    ['products', '商品を見る', 'カテゴリーと発売年で商品を探せます。'],
    ['rules', 'ルールを学ぶ', 'ルール紹介、練習対戦、ミッションを開けます。']
  ];
  const grid = el('div', {class: 'release-grid', id: 'release-grid'});
  const releaseStatus = el('p', {class: 'data-note', role: 'status'});
  const art = el('div', {class: 'hero-art', id: 'hero-art'});
  const label = el('span', {class: 'status', id: 'hero-status'}, '新商品情報');
  main.replaceChildren(
    el('section', {class: 'release-hero', 'aria-labelledby': 'hero-title'},
      el('div', {class: 'hero-inner'},
        el('div', {class: 'hero-copy'}, el('p', {class: 'eyebrow'}, `${game.brand} / PRODUCT NEWS`), label,
          el('p', {class: 'hero-category', id: 'hero-category'}),
          el('h1', {id: 'hero-title'}, '新商品情報'),
          el('p', {class: 'hero-date', id: 'hero-date'}),
          el('p', {class: 'hero-description'}, '新しいカードや、次のデッキに使う商品を探せます。'),
          link('products', '商品情報を見る →', undefined, 'primary-link')), art)),
    el('div', {class: 'home-content'},
      el('section', {class: 'release-section', 'aria-labelledby': 'release-title'},
        el('div', {class: 'section-heading'},
          el('div', {}, el('p', {class: 'eyebrow'}, 'RELEASE CALENDAR'),
            el('h2', {id: 'release-title'}, '発売予定・最近の商品')), link('products', 'すべての商品を見る →')),
        grid, releaseStatus),
      el('section', {class: 'tools-section', 'aria-labelledby': 'tools-title'},
        el('div', {class: 'section-heading'}, el('div', {}, el('p', {class: 'eyebrow'}, "LET'S PLAY"),
          el('h2', {id: 'tools-title'}, '次は、何をする？'))),
        el('div', {class: 'tools-grid'}, ...tools.map(([page, title, description]) =>
          el('a', {href: url(page), class: 'tool-card'},
            el('h3', {}, title, el('span', {'aria-hidden': 'true'}, '→')), el('p', {}, description)))))));

  try {
    const products = (await TcgData.load('products'))
      .filter(product => product.date && Number.isFinite(Date.parse(product.date)))
      .map(product => ({...product, code: product.id, category: product.category || '',
        image: image(product.image)?.src}));
    if (products.length) {
      label.hidden = false;
      HomeProducts.render(products, url('products'));
    }
    if (!grid.childElementCount) {
      releaseStatus.textContent = products.length ? 'ほかの発売予定・最近の商品はありません。' :
        '発売日が登録された商品はまだありません。';
    }
  } catch (error) {
    releaseStatus.textContent = TcgUI.errorText(error);
  }
};
