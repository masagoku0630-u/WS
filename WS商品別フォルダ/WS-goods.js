TcgViews.products = async main => {
  const {el, link, button, field, select, image, matches, byName, status} = TcgUI;
  const products = await TcgData.load('products');
  const selected = TcgUI.query.get('product');
  if (selected !== null) {
    const product = products.find(row => row.id === selected);
    main.replaceChildren(link('products', '商品一覧に戻る', undefined, 'back'),
      product ? productCard(product, true) : el('p', {role: 'status'}, '指定された商品は見つかりません。'));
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
      }, {'data-value': value, 'aria-pressed': String(!value)}));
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
      el('div', {class: 'product-info'},
        product.category ? el('p', {class: 'product-type'}, product.category) : null,
        el('h2', {class: 'multiline'}, product.title || product.name),
        el('p', {}, product.id),
        release ? el(product.date ? 'time' : 'p', {datetime: product.date || null}, release) : null,
        price ? el('p', {class: 'multiline'}, price) : null,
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
    grid.replaceChildren(...filtered.slice(start, start + perPage).map(productCard));
    pagination.hidden = last <= 1;
    previous.disabled = currentPage === 1;
    next.disabled = currentPage >= last;
    position.textContent = `${currentPage} / ${last}`;
  }
  function resetPage() { currentPage = 1; render(); }
  const previous = button('前のページ', () => { currentPage--; render(); });
  const next = button('次のページ', () => { currentPage++; render(); });
  const position = el('span', {'aria-live': 'polite'});
  pagination.append(previous, position, next);
  keyword.addEventListener('input', resetPage);
  sort.addEventListener('change', resetPage);
  main.replaceChildren(category, ...(years.length ? [year] : []),
    el('div', {class: 'toolbar goods-toolbar'}, field('商品を検索', keyword), field('並び順', sort)),
    count, grid, pagination);
  render();
};
