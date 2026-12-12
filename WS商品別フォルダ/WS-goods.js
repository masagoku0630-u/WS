TcgViews.products = async main => {
  const {el, link, button, field, select, image, matches, byName, status} = TcgUI;
  const products = await TcgData.load('products');
  const selected = TcgUI.query.get('product');
  if (selected !== null) {
    const product = products.find(row => row.id === selected);
    main.replaceChildren(link('products', '商品一覧に戻る', undefined, 'back'),
      product ? el('div', {class: 'product-detail'}, productCard(product, true))
        : el('p', {role: 'status'}, '指定された商品は見つかりません。'));
    return;
  }
  const keyword = el('input', {type: 'search', placeholder: '商品名・商品番号'});
  const sort = select([['new', '発売日が新しい順'], ['old', '発売日が古い順']]);
  const grid = el('div', {class: 'product-grid', id: 'goodsList'});
  const count = status();
  const pagination = el('nav', {class: 'pagination', 'aria-label': '商品一覧のページ切り替え'});
  const categories = [...new Set([
    ...(game.productCategories || []),
    ...products.map(product => product.category).filter(Boolean)
  ])];
  const years = [...new Set(products.map(product => product.date?.slice(0, 4)).filter(Boolean))].sort().reverse();
  const perPage = 20;
  let currentPage = 1;

  function tabs(label, values, className) {
    const group = el('div', {class: className, role: 'group', 'aria-label': label});
    for (const value of ['', ...values]) {
      group.append(button(value || 'すべて', event => {
        for (const tab of group.children) tab.setAttribute('aria-pressed', String(tab === event.currentTarget));
        resetPage();
      }, {class: className === 'category-tabs' ? 'category-tab' : 'release-year-tab',
        'data-value': value, 'aria-pressed': String(!value)}));
    }
    return group;
  }
  const category = tabs('商品カテゴリー', categories, 'category-tabs');
  const year = tabs('発売年', years, 'release-year-tabs');
  const active = group => group.querySelector('[aria-pressed="true"]').dataset.value;

  function productCard(product, detail = false) {
    const release = product.releaseText || (product.date ? `${product.date.replaceAll('-', '/')} 発売` : '');
    const price = product.priceText || (product.price ? `¥${Number(product.price).toLocaleString('ja-JP')}` : '');
    const external = TcgUI.webURL(product.link);
    return el('article', {class: 'product-card'},
      el('div', {class: 'product-image'}, image(product.image, '') ||
        el('span', {}, `画像未登録（${product.id}）`)),
      el('p', {class: `product-type ${product.category === '構築済みデッキ' ? 'deck' : 'booster'}`},
        product.category || '商品情報'),
      el('div', {class: 'product-info'},
        el('h3', {class: 'multiline'}, `【${product.id}】\n${product.title || product.name}`),
        release ? el(product.date ? 'time' : 'p', {class: 'release-date', datetime: product.date || null}, release) : null,
        price ? el('p', {class: 'price multiline'}, '希望小売価格', el('strong', {}, price)) : null,
        product.description ? el('p', {class: 'multiline'}, product.description) : null,
        detail && external ? el('p', {}, el('a', {href: external, target: '_blank', rel: 'noopener noreferrer'}, '商品ページを開く')) : null,
        detail ? null : el('p', {}, link('products', '商品詳細を見る', {product: product.id})),
        link('cards', '収録カードを見る', {product: product.id})));
  }

  function render() {
    const selectedCategory = active(category);
    const selectedYear = active(year);
    const filtered = products.filter(product => matches(keyword.value.trim(), product.name, product.title, product.id) &&
      (!selectedCategory || product.category === selectedCategory) &&
      (!selectedYear || product.date?.startsWith(selectedYear)));
    filtered.sort((a, b) => {
      if (!a.date || !b.date) return Number(!a.date) - Number(!b.date) || byName(a, b);
      return (sort.value === 'new' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || byName(a, b);
    });
    const start = (currentPage - 1) * perPage;
    const last = Math.ceil(filtered.length / perPage);
    count.textContent = !products.length ? '商品はまだ登録されていません。' :
      filtered.length ? `${filtered.length}件` : '条件に一致する商品はありません。';
    grid.replaceChildren(...filtered.slice(start, start + perPage).map(product => productCard(product)));
    pagination.replaceChildren();
    if (last > 1) {
      const pages = new Set([1, currentPage - 1, currentPage, currentPage + 1, last]);
      const pageNumbers = [...pages].filter(page => page >= 1 && page <= last).sort((a, b) => a - b);
      const go = page => { currentPage = page; render(); heading.scrollIntoView({block: 'start'}); };
      const arrow = (label, text, page, disabled) =>
        button(text, () => go(page), {class: 'page-button', 'aria-label': label, disabled: disabled ? '' : null});
      pagination.append(arrow('前のページ', '‹', currentPage - 1, currentPage === 1));
      pageNumbers.forEach((page, index) => {
        if (index && page - pageNumbers[index - 1] > 1) pagination.append(el('span', {}, '…'));
        pagination.append(button(String(page), () => go(page),
          {class: 'page-button', 'aria-current': page === currentPage ? 'page' : null}));
      });
      pagination.append(arrow('次のページ', '›', currentPage + 1, currentPage === last));
    }
  }
  function resetPage() { currentPage = 1; render(); }
  const heading = el('h2', {id: 'productHeading'}, '商品一覧');
  keyword.addEventListener('input', resetPage);
  sort.addEventListener('change', resetPage);
  main.replaceChildren(category, ...(years.length ? [year] : []),
    el('section', {class: 'product-section', 'aria-labelledby': 'productHeading'},
      el('div', {class: 'goods-heading'}, heading, count,
        el('div', {class: 'toolbar goods-toolbar'}, field('商品を検索', keyword), field('並び順', sort))),
      grid, pagination));
  render();
};
