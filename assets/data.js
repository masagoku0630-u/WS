const TcgData = (() => {
  const id = game.id;
  const paths = {
    cards: `${id}カードリスト/${id}-cards_data.json`,
    products: `${id}商品別フォルダ/${id}-products.json`,
    decks: `${id}デッキ作成/${id}-decks_data.json`,
    recipes: `${id}デッキ作成/${id}-registered-recipes.json`,
    missions: `${id}ファイト/${id}-missions.json`,
    terms: `${id}ファイト/${id}-ability-terms.json`
  };
  const labels = {
    cards: 'カード', products: '商品', decks: '保存デッキ',
    recipes: '再現デッキ', missions: 'ミッション', terms: '能力用語'
  };
  const deckPurposes = {
    template: 'デッキテンプレート',
    constructed: '構築済みデッキ',
    practice: '練習対戦用デッキ'
  };
  const database = kind => `tcg.${id}.${kind}`;
  const text = value => typeof value === 'string';
  const nonempty = value => text(value) && value.trim().length > 0;
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const entries = (rows, check) => Array.isArray(rows) && rows.every(row => object(row) && check(row));
  const optionalText = (row, ...keys) => keys.every(key => row[key] === undefined || text(row[key]));
  const quantity = count => Number.isSafeInteger(count) && count > 0 && count <= 999;
  const deckRow = row => nonempty(row.cardId) && nonempty(row.zone) && quantity(row.count);
  const deck = row => optionalText(row, 'format', 'character') &&
    (row.purpose === undefined || Object.hasOwn(deckPurposes, row.purpose)) &&
    (row.photos === undefined || Array.isArray(row.photos) && row.photos.every(nonempty)) &&
    (row.videos === undefined || Array.isArray(row.videos) && row.videos.every(nonempty)) &&
    (row.draft === undefined || typeof row.draft === 'boolean') && entries(row.cards, deckRow) &&
    new Set(row.cards.map(card => JSON.stringify([card.zone, card.cardId]))).size === row.cards.length;
  const validators = {
    cards: row => optionalText(row, 'furigana', 'type', 'rarity', 'effect', 'product') &&
      (row.fields === undefined || object(row.fields) && Object.values(row.fields).every(text)) &&
      (row.related === undefined || Array.isArray(row.related) && row.related.every(nonempty)),
    products: row => optionalText(row, 'category', 'date', 'title', 'releaseText', 'priceText', 'link') &&
      (!row.date || /^\d{4}-\d{2}-\d{2}$/.test(row.date)) &&
      (row.price === undefined || (text(row.price) || typeof row.price === 'number') &&
        Number.isFinite(Number(row.price)) && Number(row.price) >= 0),
    decks: deck,
    recipes: row => row.purpose === undefined && deck(row),
    missions: row => optionalText(row, 'description', 'intro', 'win', 'lose') && Array.isArray(row.decks) &&
      row.decks.length === 2 && row.decks.every(nonempty) &&
      entries(row.placements, placement => [0, 1].includes(placement.side) &&
        nonempty(placement.cardId) && nonempty(placement.from) &&
        nonempty(placement.zone) && quantity(placement.count) && typeof placement.faceDown === 'boolean'),
    terms: row => optionalText(row, 'description', 'action', 'cardId', 'phrase', 'source', 'destination') &&
      (row.count === undefined || quantity(row.count) && row.count <= 99)
  };

  function unpack(kind, data) {
    if (data?.game !== id || data.kind !== kind) {
      throw Error(`${game.name}の${labels[kind]}のJSONを選んでください。`);
    }
    if (!entries(data.records, row => nonempty(row.id) && nonempty(row.name) &&
        optionalText(row, 'image', 'updatedAt', 'description') &&
        validators[kind](row)) ||
        new Set(data.records.map(row => row.id)).size !== data.records.length) {
      throw Error(`${labels[kind]}のJSONに不正な行または重複したIDがあります。`);
    }
    return data.records;
  }

  async function load(kind, {fresh = /Editor$/.test(document.body.dataset.page || '') && kind !== 'cards'} = {}) {
    const getLocal = BrowserData.request(database(kind), 'records', store => store.getAll(), {keyPath: 'id'});
    const source = fresh ? fetch(paths[kind], {cache: 'no-cache'}) : BrowserData.cachedFetch(paths[kind]);
    const getPublished = source.then(response => {
      if (!response.ok) throw Error(`${labels[kind]}の公開JSONを読み込めませんでした。`);
      return response.json();
    }).catch(error => {
      if (location.protocol === 'file:') return {game: id, kind, records: []};
      throw error;
    }).then(data => unpack(kind, data));
    const [published, local] = await Promise.all([getPublished, getLocal]);
    // 公開JSONを配置し直したときは、更新日時の新しい方を使う。
    const records = new Map(published.map(record => [record.id, record]));
    for (const record of local) {
      const previous = records.get(record.id);
      if (!previous || (record.updatedAt || '') >= (previous.updatedAt || '')) {
        records.set(record.id, record);
      }
    }
    return [...records.values()];
  }

  async function save(kind, record, {create = false} = {}) {
    const saved = {...record, updatedAt: new Date().toISOString()};
    unpack(kind, {game: id, kind, records: [saved]});
    await BrowserData.request(database(kind), 'records',
      store => create ? store.add(saved) : store.put(saved), {keyPath: 'id', write: true});
    return saved;
  }

  async function importFile(kind, file) {
    const incoming = unpack(kind, JSON.parse(await file.text()));
    if (!incoming.length) return 0;
    const published = new Map((await load(kind, {fresh: true})).map(row => [row.id, row]));
    return BrowserData.request(database(kind), 'records', store => {
      // 同じトランザクション内で直前のローカル保存も確認する。
      const current = store.getAll();
      let imported = 0;
      current.onsuccess = () => {
        for (const row of current.result) {
          const previous = published.get(row.id);
          if (!previous || (row.updatedAt || '') >= (previous.updatedAt || '')) published.set(row.id, row);
        }
        for (const row of incoming) {
          const previous = published.get(row.id);
          if (previous && (previous.updatedAt || '') >= (row.updatedAt || '')) continue;
          store.put(row);
          imported++;
        }
      };
      return {get result() { return imported; }};
    }, {keyPath: 'id', write: true});
  }

  async function publish(kind) {
    const data = await JsonPublisher.publish(paths[kind], async current => {
      const published = unpack(kind, current);
      const local = await BrowserData.request(database(kind), 'records', store => store.getAll(), {keyPath: 'id'});
      const records = JsonPublisher.merge(published, local, row => row.id);
      const next = {...current, records};
      unpack(kind, next);
      return next;
    });
    return data.records.length;
  }

  return {labels, deckPurposes, load, save, importFile, publish};
})();
