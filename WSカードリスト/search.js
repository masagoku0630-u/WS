TcgViews.cards = async main => {
  const {el, field, select, button, query, matches, cardTile, status} = TcgUI;
  const [cards, products] = await Promise.all([TcgData.load('cards'), TcgData.load('products')]);
  const keyword = el('input', {type: 'search', placeholder: 'カード名・カード番号・効果テキストなど'});
  const grid = el('div', {class: 'card-grid', id: 'cardList'});
  const count = status();
  const filters = [
    ['収録弾・商品', card => card.product, code => products.find(product => product.id === code)?.name || code],
    ['カードの種類', card => card.type],
    ['レアリティ', card => card.rarity],
    ...game.cardFields.filter(field => field.filter).map(field => [field.label, card => card.fields?.[field.id]])
  ].map(([label, valueOf, labelFor = value => value], index) => {
    const values = new Set(cards.map(valueOf).filter(Boolean));
    if (index === 0) {
      for (const product of products) values.add(product.id);
      if (query.get('product')) values.add(query.get('product'));
    }
    const control = select([...values].sort().map(value => [value, labelFor(value)]), 'すべて');
    return {label, valueOf, control};
  });
  const [product, ...additional] = filters;
  product.control.value = query.get('product') || '';
  const sorted = [...cards].sort((a, b) => a.id.localeCompare(b.id, 'ja', {numeric: true}));
  let visible = 40;
  const more = button('さらに表示', () => { visible += 40; render(); });
  function render() {
    const filtered = sorted.filter(card => matches(keyword.value.trim(), card.id, card.name,
      card.furigana, card.effect, ...Object.values(card.fields || {})) &&
      filters.every(({valueOf, control}) => !control.value || valueOf(card) === control.value));
    count.textContent = !cards.length ? 'カードはまだ登録されていません。' :
      filtered.length ? `${filtered.length}件` : '条件に一致するカードはありません。';
    grid.replaceChildren(...filtered.slice(0, visible).map(card => cardTile(card, cards)));
    more.hidden = filtered.length <= visible;
  }
  function resetPage() { visible = 40; render(); }
  keyword.addEventListener('input', resetPage);
  for (const {control} of filters) control.addEventListener('change', resetPage);
  const search = el('form', {class: 'panel search-area', 'aria-label': 'カード検索条件'},
    el('div', {class: 'form-grid'}, field(product.label, product.control), field('キーワード検索', keyword),
      ...additional.map(({label, control}) => field(label, control))),
    el('div', {class: 'toolbar'}, el('button', {type: 'submit'}, '検索'),
      button('リセット', () => {
        keyword.value = '';
        for (const {control} of filters) control.value = '';
        resetPage();
      })));
  search.addEventListener('submit', event => { event.preventDefault(); resetPage(); });
  main.replaceChildren(search, count, grid, more);
  render();
};
