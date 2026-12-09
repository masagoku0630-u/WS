/* カード・デッキの配信JSONとブラウザ内の保存データを扱う。 */
const BrowserData = {
  request(database, storeName, operation, {write = false, keyPath} = {}) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(database, 1);
      open.onerror = () => reject(open.error);
      open.onupgradeneeded = () => open.result.createObjectStore(storeName, keyPath ? {keyPath} : undefined);
      open.onsuccess = () => {
        const db = open.result;
        try {
          const tx = db.transaction(storeName, write ? 'readwrite' : 'readonly');
          const request = operation(tx.objectStore(storeName));
          tx.oncomplete = () => { db.close(); resolve(request.result); };
          tx.onabort = () => { db.close(); reject(tx.error || request.error); };
        } catch (error) {
          db.close();
          reject(error);
        }
      };
    });
  },
  async fallback(key) {
    return this.request('card-site-data', 'backups', store => store.get(key)).catch(() => undefined);
  },
  async save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { await this.request('card-site-data', 'backups', store => store.put(value, key), {write: true}); }
  }
};

const cardCatalogScript = typeof document === 'undefined' ? null : document.currentScript;
const cardCatalogImageBase = cardCatalogScript?.dataset.cardFolder
  ? new URL(cardCatalogScript.dataset.cardFolder, cardCatalogScript.src)
  : null;

const CardCatalog = {
  imageReference(source) {
    return typeof source === 'string'
      ? source.match(/(?:^|\/)((?:DM-)?cards_data\.images\/[a-f0-9]{64}\.webp)$/)?.[1]
      : undefined;
  },
  resolveImages(card) {
    if (!cardCatalogImageBase) return card;
    for (const side of [card, card?.sideA, card?.sideB]) {
      const reference = this.imageReference(side?.image);
      if (!reference) continue;
      side.image = new URL(reference, cardCatalogImageBase).href;
    }
    return card;
  },
  async readCardImage(file) {
    const source = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return this.toWebP(source);
  },
  async toWebP(source) {
    if (/^data:image\/webp[;,]/i.test(source)) return source;
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    const webp = canvas.toDataURL('image/webp', 0.94);
    if (!webp.startsWith('data:image/webp;')) {
      throw Error('カード画像をWebPとして保存できませんでした。');
    }
    return webp;
  },
  async convertExportImages(cards) {
    for (const card of cards) {
      for (const side of [card, card.sideA, card.sideB]) {
        const reference = this.imageReference(side?.image);
        if (reference) {
          side.image = reference;
          continue;
        }
        if (!/^data:image\/(?!webp[;,])/i.test(side?.image)) continue;
        try {
          side.image = await this.toWebP(side.image);
        } catch (error) {
          throw Error('カード番号「' + card.cardId + '」の画像をWebPに変換できませんでした。', {cause: error});
        }
      }
    }
  },
  async withLocal(published, database) {
    try {
      const local = await BrowserData.request(database, 'cards', store => store.getAll(), {keyPath: 'cardId'});
      const byId = new Map(published.map(card => [card.cardId, card]));
      for (const card of local) byId.set(card.cardId, this.resolveImages(card));
      return [...byId.values()];
    } catch (error) {
      console.warn('ブラウザ内の登録カードを読み込めませんでした。', error);
      return published;
    }
  },
  async fetch(input, options) {
    const response = await fetch(input, options);
    if (!response.ok) return response;
    let raw;
    const index = () => raw ??= response.json();
    const resolveImages = rows => rows.map(card => this.resolveImages(card));
    return {
      ok: true,
      index,
      async json() {
        const data = await index();
        if (data?.format !== 'card-catalog-parts-v1') return Array.isArray(data) ? resolveImages(data) : data;
        if (!Array.isArray(data.parts) || !data.parts.length || !Number.isSafeInteger(data.count) || data.count < 0 ||
            new Set(data.parts).size !== data.parts.length ||
            data.parts.some(part => typeof part !== 'string' || !/^[\w-]+\.parts\/[^/\\:%?#]+-\d+-[a-f0-9]+\.json$/.test(part)) ||
            (data.field !== undefined && data.field !== 'recipes')) {
          throw Error('分割JSONの一覧が不正です。');
        }
        const base = response.url || new URL(input, document.baseURI);
        async function readPart(part) {
          const file = await fetch(new URL(part, base), options);
          if (!file.ok) throw Error('分割JSONを読み込めませんでした。 ' + part);
          const batch = await file.json();
          if (!Array.isArray(batch)) throw Error('分割JSONの内容が不正です。 ' + part);
          return batch;
        }
        const batches = new Array(data.parts.length);
        let nextPart = 0;
        let failed = false;
        async function readParts() {
          while (!failed && nextPart < data.parts.length) {
            const i = nextPart++;
            try {
              batches[i] = await readPart(data.parts[i]);
            } catch (error) {
              failed = true;
              throw error;
            }
          }
        }
        const parallel = Math.min(data.parts.length, data.groupBy === 'set' ? 6 : data.groupBy ? 4 : 1);
        await Promise.all(Array.from({length: parallel}, readParts));
        const rows = batches.flat();
        if (rows.length !== data.count) throw Error('分割JSONの件数が一致しません。');
        let ordered = rows;
        if (data.order !== undefined) {
          if (!Array.isArray(data.order) || data.order.length !== rows.length ||
              new Set(data.order).size !== rows.length ||
              data.order.some(i => !Number.isSafeInteger(i) || i < 0 || i >= rows.length)) {
            throw Error('分割JSONの順序が不正です。');
          }
          ordered = data.order.map(i => rows[i]);
        }
        return data.field === 'recipes' ? {...data.metadata, recipes: ordered} : resolveImages(ordered);
      }
    };
  }
};
