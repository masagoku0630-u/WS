const TcgViews = {};
const TcgUI = (() => {
  const id = game.id;
  const paths = {
    home: 'index.html',
    rules: `${id}-rule.html`,
    cards: `${id}カードリスト/${id}-list.html`,
    products: `${id}商品別フォルダ/${id}-goods-top.html`,
    decks: `${id}デッキ作成/${id}-Deck-top.html`,
    deckEditor: `${id}デッキ作成/${id}-Deck-menu.html`,
    fight: `${id}ファイト/${id}-fight.html`,
    admin: '登録・開発/index.html',
    cardEditor: '登録・開発/register.html',
    productEditor: `登録・開発/${id}-product-register.html`,
    recipeEditor: `登録・開発/${id}-Recipe-register.html`,
    missionEditor: `登録・開発/${id}-mission-editor.html`,
    termEditor: `登録・開発/${id}-Term-register.html`
  };
  const titles = {
    home: 'ホーム', rules: 'ルール紹介', cards: 'カードリスト',
    products: '商品情報', decks: 'デッキ作成', deckEditor: 'デッキ編集', fight: '練習対戦',
    admin: '登録・開発', cardEditor: 'カード登録', productEditor: '商品情報登録',
    recipeEditor: '再現デッキ登録', missionEditor: 'ミッション・盤面設定', termEditor: '能力用語登録'
  };
  const query = new URLSearchParams(location.search);
  const errorText = error => error.name === 'ConstraintError'
    ? '同じIDがすでに登録されています。' : error.message;
  const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ja');
  let fieldNumber = 0;

  function el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== null && value !== undefined) node.setAttribute(key, String(value));
    }
    node.append(...children.filter(child => child !== null && child !== undefined));
    return node;
  }

  function url(page, params = {}) {
    const search = new URLSearchParams(params).toString();
    return paths[page] + (search ? '?' + search : '');
  }

  function link(page, label = titles[page], params, className) {
    return el('a', {href: url(page, params), class: className}, label);
  }

  function button(label, action, attributes = {}) {
    const control = el('button', {type: 'button', ...attributes}, label);
    control.addEventListener('click', action);
    return control;
  }

  function field(label, control) {
    control.id ||= `tcg-field-${++fieldNumber}`;
    return el('div', {class: 'field'}, el('label', {for: control.id}, label), control);
  }

  function select(options, first, attributes = {}) {
    const control = el('select', attributes);
    if (first !== undefined) control.add(new Option(first, ''));
    for (const [value, label] of options) control.add(new Option(label, value));
    return control;
  }

  function image(source, alt = '') {
    if (typeof source !== 'string' || !source.trim()) return null;
    try {
      const url = new URL(source, document.baseURI);
      if (!['http:', 'https:', 'file:'].includes(url.protocol) &&
          !/^data:image\/(?:webp|png|jpeg|gif|avif);base64,/i.test(source)) return null;
      return el('img', {src: url.href, alt, loading: 'lazy'});
    } catch {
      return null;
    }
  }

  function webURL(source) {
    if (typeof source !== 'string' || !source.trim()) return null;
    try {
      const url = new URL(source, document.baseURI);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
      return null;
    }
  }

  function transfer(kind, status, onImport, {inline = false} = {}) {
    const file = el('input', {type: 'file', accept: '.json,application/json'});
    file.addEventListener('change', async () => {
      const selected = file.files[0];
      if (!selected) return;
      file.disabled = true;
      try {
        const count = await TcgData.importFile(kind, selected);
        await onImport();
        status.textContent = count ? `${count}件を取り込みました。` : '新しく追加・更新できるデータはありませんでした。';
      } catch (error) {
        status.textContent = errorText(error);
      } finally {
        file.value = '';
        file.disabled = false;
      }
    });
    const publish = button('公開JSONに上書き保存', async () => {
      publish.disabled = true;
      try {
        const count = await TcgData.publish(kind);
        status.textContent = '公開用JSONを上書きしました（' + count + '件）。';
      } catch (error) { status.textContent = errorText(error); }
      finally { publish.disabled = false; }
    });
    if (inline) {
      return el('div', {class: 'registration-transfer'}, publish,
        el('p', {}, '保存したカードを公開用JSONに反映できます。'),
        field('JSONを読み込む', file));
    }
    return el('details', {class: 'transfer'}, el('summary', {}, `${TcgData.labels[kind]}のJSON入出力`),
      el('div', {class: 'toolbar'}, field('JSONを読み込む', file), publish));
  }

  function dialog(title, ...content) {
    const view = el('dialog', {'aria-label': title}, el('h2', {}, title), ...content);
    view.append(button('閉じる', () => view.close()));
    view.addEventListener('close', () => view.remove(), {once: true});
    document.body.append(view);
    view.showModal();
  }

  function cardDetails(card, cards = []) {
    const details = [
      ['カード番号', card.id], ['フリガナ', card.furigana], ['収録商品', card.product],
      ['カードの種類', card.type], ['レアリティ', card.rarity],
      ...game.cardFields.map(field => [field.label, card.fields?.[field.id]])
    ].filter(([, value]) => value);
    const related = cards.filter(row => card.related?.includes(row.id));
    const otherPrints = cards.filter(row => row.id !== card.id && row.name === card.name);
    const showCards = (label, rows) => rows.length ? el('section', {}, el('h3', {}, label),
      el('div', {class: 'card-grid'}, ...rows.map(row => cardTile(row, cards)))) : null;
    dialog(card.name, el('div', {class: 'card-detail'},
      image(card.image, card.name),
      el('dl', {}, ...details.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]))),
    card.effect ? el('p', {class: 'multiline'}, card.effect) : null,
    showCards('同名カードの別バージョン', otherPrints),
    showCards('おすすめカード', related));
  }

  function cardTile(card, cards) {
    const art = image(card.image, '');
    const label = el('span', {class: 'tile-label'}, el('strong', {}, card.name),
      el('small', {}, card.id));
    const control = button('', () => cardDetails(card, cards), {class: 'card-tile'});
    control.replaceChildren(art || el('span', {class: 'card-placeholder'}, '画像未登録'), label);
    return control;
  }

  const status = () => el('p', {role: 'status', class: 'status'});
  const matches = (query, ...values) => values.some(value => normalize(value).includes(normalize(query)));
  const byName = (a, b) => a.name.localeCompare(b.name, 'ja') || a.id.localeCompare(b.id, 'ja', {numeric: true});
  return {titles, query, errorText, el, url, link, button, field, select, image, webURL, transfer,
    dialog, cardDetails, cardTile, status, matches, byName};
})();
