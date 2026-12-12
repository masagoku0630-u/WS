(() => {
  const {el, field, select, button, link, image, status, transfer, errorText, byName} = TcgUI;
  const imageField = {id: 'image', label: '画像', type: 'file'};
  const cardFields = Object.fromEntries(game.cardFields.map(def => [def.id, {...def, extra: true}]));
  const definitions = {
    cardEditor: {
      kind: 'cards', idLabel: 'カード番号',
      fields: [
        {...imageField, label: 'カード画像'},
        {id: 'name', label: 'カード名', required: true}, {id: 'furigana', label: 'フリガナ'},
        cardFields.level, {id: 'type', label: 'カードの種類'}, cardFields.trigger, cardFields.power,
        cardFields.side, cardFields.color, cardFields.cost, cardFields.soul, cardFields.traits,
        {id: 'rarity', label: 'レアリティ'}, {id: 'effect', label: '効果テキスト', type: 'textarea'},
        {id: 'product', label: '収録商品番号'},
        {id: 'related', label: 'おすすめカード番号（1行に1件）', type: 'textarea'}
      ]
    },
    productEditor: {
      kind: 'products', idLabel: '商品番号',
      fields: [
        {id: 'name', label: 'ホームの商品名', required: true},
        {id: 'title', label: '一覧の題名（1行ずつ入力）', type: 'textarea'},
        {id: 'category', label: 'カテゴリー', options: game.productCategories},
        {id: 'date', label: '発売日', type: 'date'}, {id: 'releaseText', label: '発売日の表示文'},
        {id: 'price', label: '価格（円）', type: 'number'},
        {id: 'priceText', label: '希望小売価格（パック・ボックスなどを1行ずつ入力）', type: 'textarea'},
        {id: 'link', label: '商品ページのURL・パス'},
        {id: 'description', label: '商品説明', type: 'textarea'}, imageField
      ]
    },
    termEditor: {
      kind: 'terms', idLabel: '用語ID',
      fields: [
        {id: 'name', label: '用語名', required: true},
        {id: 'description', label: '説明', type: 'textarea', required: true},
        {id: 'action', label: '能力処理名'},
        {id: 'cardId', label: '対象カード番号（共通用語なら空欄）'},
        {id: 'phrase', label: '効果テキストの一致語句'},
        {id: 'source', label: '処理元のゾーン', choices: game.boardZones.map(zone => [zone.id, zone.label])},
        {id: 'destination', label: '移動先のゾーン', choices: game.boardZones.map(zone => [zone.id, zone.label])},
        {id: 'count', label: '上から移動する枚数', type: 'number'}
      ]
    }
  };

  TcgViews.admin = main => {
    const tools = [
      ['cardEditor', 'カード情報・画像・関連カードを登録・編集します。'],
      ['productEditor', '新商品・表紙画像・発売日・価格を登録し、公開用JSONを上書きできます。'],
      ['recipeEditor', '再現デッキのカード構成や画像を登録します。'],
      ['missionEditor', '使用デッキと開始時の盤面を設定します。'],
      ['termEditor', '共通用語・カード別の説明と、練習対戦で使う処理を登録します。']
    ];
    const presets = Object.entries(TcgData.deckPurposes).map(([purpose, label]) =>
      el('a', {href: TcgUI.url('deckEditor', {purpose}), class: 'panel admin-tool'},
        el('strong', {}, `${label}登録`), el('span', {}, 'カード構成を登録し、保存デッキのJSONに書き出します。')));
    main.replaceChildren(el('div', {class: 'tiles'}, ...tools.map(([page, description]) =>
      el('a', {href: TcgUI.url(page), class: 'panel admin-tool'},
        el('strong', {}, TcgUI.titles[page]), el('span', {}, description))), ...presets));
  };

  function bindManualDropdown(node, input, dropdown, label) {
    input.classList.add('registration-manual-input');
    input.placeholder = '直接入力、または下の候補から選択';
    dropdown.setAttribute('aria-label', `${label}の候補`);
    node.append(dropdown);

    let locked = false;
    let composing = false;
    let setInitial = () => {};
    let updateLock = () => {};

    function setValue(value) {
      if (!value) setInitial('');
      if (locked) value = input.value;
      if (value && !Array.from(dropdown.options).some(option => option.value === value)) {
        dropdown.add(new Option(value, value));
      }
      input.value = value;
      dropdown.value = value;
      updateLock();
    }

    dropdown.addEventListener('change', () => setValue(dropdown.value));
    input.addEventListener('input', () => {
      if (!composing) setValue(input.value);
    });
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => {
      composing = false;
      setValue(input.value);
    });

    if (dropdown.id === 'rarity') {
      const group = el('div', {class: 'rarity-initials', role: 'group', 'aria-label': 'レアリティの頭文字'});
      const initials = [...new Set(Array.from(dropdown.options, option => option.value.trim().charAt(0))
        .filter(Boolean))].sort();
      let active = '';
      const filters = ['', ...initials].map(initial => button(initial || 'すべて', () => {
        setInitial(initial === active ? '' : initial);
        dropdown.focus({preventScroll: true});
        try {
          dropdown.showPicker?.();
        } catch {
          // ブラウザが自動表示を許可しない場合も通常の選択操作は維持する。
        }
      }, {'data-initial': initial, 'aria-pressed': String(initial === active)}));
      setInitial = initial => {
        active = initial;
        for (const option of dropdown.options) {
          option.hidden = !!active && !!option.value && !option.value.startsWith(active);
          option.disabled = option.hidden;
        }
        for (const filter of filters) {
          filter.setAttribute('aria-pressed', String(filter.dataset.initial === active));
        }
      };

      const lock = button('レアリティを固定', () => setLocked(!locked), {class: 'rarity-lock'});
      updateLock = () => {
        lock.disabled = !locked && !input.value.trim();
        lock.textContent = locked ? '固定を解除' : 'レアリティを固定';
        lock.setAttribute('aria-pressed', String(locked));
      };
      function setLocked(value) {
        locked = value;
        dropdown.disabled = input.disabled = locked;
        for (const filter of filters) filter.disabled = locked;
        updateLock();
      }
      window.addEventListener('pageshow', event => {
        if (event.persisted && locked) setLocked(false);
      });
      group.append(...filters, lock);
      input.before(group);
      updateLock();
    }
    return setValue;
  }

  async function register(main, {kind, idLabel, fields}) {
    let rows = await TcgData.load(kind);
    const products = kind === 'cards' ? await TcgData.load('products') : [];
    const cardForm = kind === 'cards';
    const existing = select([], '新規登録');
    const id = el('input', {required: true});
    const notice = status();
    const preview = el('div', {class: 'image-preview'});
    const removeImage = el('input', {type: 'checkbox'});
    const form = el('form', {class: 'form panel'});
    const dropdowns = cardForm ? document.getElementById('card-registration-options').content : null;
    const inputFields = fields.map((def, index) => {
      const attributes = {required: def.required ? '' : null};
      const control = def.choices ? select(def.choices, '指定なし') :
        def.type === 'textarea' ? el('textarea', {...attributes, rows: 4}) :
        el('input', {...attributes, type: def.type || 'text',
          accept: def.type === 'file' ? 'image/*' : null,
          min: def.type === 'number' ? '0' : null});
      const node = field(def.label, control);
      const options = def.id === 'product' ? products.map(product => [product.id, product.name]) :
        (def.options || []).map(value => [value, value]);
      if (options.length) {
        const list = `options-${index}`;
        control.setAttribute('list', list);
        node.append(el('datalist', {id: list}, ...options.map(([value, label]) =>
          el('option', {value, label}))));
      }
      const dropdown = dropdowns?.getElementById(def.id)?.cloneNode(true);
      const setValue = dropdown ? bindManualDropdown(node, control, dropdown, def.label) :
        value => { control.value = value; };
      return {def, control, node, setValue};
    });
    let editing = null;
    const imageInput = inputFields.find(({def}) => def.type === 'file')?.control;
    const productForm = kind === 'products';
    const controlFor = key => inputFields.find(({def}) => def.id === key).control;
    const imageUrl = el('input', {placeholder: 'https://…'});
    const pricePreset = select([], '登録済みの価格を選択');
    const relatedPicker = button('カード画像からおすすめを選ぶ', () => {
      const related = controlFor('related');
      const selected = new Set(related.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
      const search = el('input', {type: 'search', placeholder: 'カード名・カード番号'});
      const results = el('div', {class: 'card-grid'});
      const limit = status();
      function render() {
        const candidates = rows.filter(row => row.id !== id.value.trim() &&
          TcgUI.matches(search.value.trim(), row.id, row.name, row.furigana));
        results.replaceChildren(...candidates.slice(0, 36).map(row => {
          const checked = el('input', {type: 'checkbox'});
          checked.checked = selected.has(row.id);
          checked.addEventListener('change', () => checked.checked ? selected.add(row.id) : selected.delete(row.id));
          return el('label', {class: 'card-tile'}, image(row.image), row.name, el('small', {}, row.id), checked);
        }));
        limit.textContent = candidates.length > 36 ? '検索語を追加すると候補を絞れます。' : '';
      }
      search.addEventListener('input', render);
      render();
      TcgUI.dialog('おすすめカードを選択', field('カード検索', search), limit, results, button('選択を反映', () => {
        related.value = [...selected].join('\n');
        search.closest('dialog').close();
      }));
    });
    const copySameName = button('同名カードから入力をコピー', () => {
      const name = controlFor('name').value.trim();
      const matches = rows.filter(row => row.name === name && row.id !== id.value.trim());
      if (!matches.length) {
        notice.textContent = '同じ名前の登録済みカードはありません。';
        return;
      }
      const choices = select(matches.map(row => [row.id, `${row.name}（${row.id}）`]));
      TcgUI.dialog('コピー元を選択', field('同名カード', choices), button('入力に反映', () => {
        const source = matches.find(row => row.id === choices.value);
        for (const {def, setValue} of inputFields) {
          if (def.type === 'file' || ['name', 'product', 'rarity'].includes(def.id)) continue;
          const value = def.extra ? source.fields?.[def.id] : source[def.id];
          setValue(Array.isArray(value) ? value.join('\n') : value ?? '');
        }
        choices.closest('dialog').close();
      }));
    });
    if (cardForm) {
      controlFor('name').addEventListener('change', () => {
        const name = controlFor('name').value.trim();
        if (!controlFor('furigana').value && /^[ァ-ヶー・\s]+$/.test(name)) {
          controlFor('furigana').value = name.replace(/[ァ-ヶ]/g, char => String.fromCharCode(char.charCodeAt(0) - 0x60));
        }
      });
    }
    function populatePrices() {
      const category = controlFor('category').value.trim();
      const prices = new Set(rows.filter(row => !category || row.category === category)
        .map(row => row.priceText || (row.price ? `${Number(row.price).toLocaleString('ja-JP')}円` : ''))
        .filter(Boolean));
      pricePreset.replaceChildren(new Option('登録済みの価格を選択', ''),
        ...[...prices].map(price => new Option(price.replaceAll('\n', ' ／ '), price)));
    }
    if (productForm) {
      controlFor('date').addEventListener('change', event => {
        const date = event.target.value;
        const weekday = '日月火水木金土'[new Date(date).getUTCDay()];
        controlFor('releaseText').value = date ? `${date.replaceAll('-', '/')}(${weekday}) 発売` : '';
      });
      controlFor('category').addEventListener('change', populatePrices);
      pricePreset.addEventListener('change', () => {
        if (pricePreset.value) controlFor('priceText').value = pricePreset.value;
      });
      imageUrl.addEventListener('change', () => {
        if (imageUrl.value.trim()) {
          imageInput.value = '';
          removeImage.checked = false;
        }
        showImage(imageUrl.value.trim() || editing?.image);
      });
    }
    let previewUrl;
    function showImage(source) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = undefined;
      preview.replaceChildren();
      if (imageInput?.files[0]) {
        previewUrl = URL.createObjectURL(imageInput.files[0]);
        preview.append(el('img', {src: previewUrl, alt: '選択した画像'}));
      } else if (!removeImage.checked) {
        const art = image(source, '登録済み画像');
        if (art) preview.append(art);
      }
    }
    function loadRow(row) {
      editing = row || null;
      existing.value = row?.id || '';
      id.value = row?.id || '';
      id.readOnly = Boolean(row);
      removeImage.checked = false;
      imageUrl.value = '';
      for (const {def, setValue} of inputFields) {
        const value = def.extra ? row?.fields?.[def.id] : row?.[def.id];
        setValue(def.type === 'file' ? '' : Array.isArray(value) ? value.join('\n') : value ?? '');
      }
      if (productForm) populatePrices();
      showImage(row?.image);
    }
    function populate() {
      existing.replaceChildren(new Option('新規登録', ''),
        ...rows.sort(byName).map(row => new Option(`${row.name}（${row.id}）`, row.id)));
    }
    existing.addEventListener('change', () => loadRow(rows.find(row => row.id === existing.value)));
    imageInput?.addEventListener('change', () => {
      removeImage.checked = false;
      imageUrl.value = '';
      showImage(editing?.image);
    });
    removeImage.addEventListener('change', () => {
      if (removeImage.checked) {
        imageInput.value = '';
        imageUrl.value = '';
      }
      showImage(editing?.image);
    });
    const submit = el('button', {type: 'submit'}, '保存する');
    const removeImageField = imageInput ? field('保存済み画像を削除', removeImage) : null;
    const fieldNodes = inputFields.map(({node}) => node);
    const idField = field(idLabel, id);
    if (cardForm) {
      fieldNodes[0].append(preview, removeImageField);
      fieldNodes.splice(1, 0, idField);
    } else {
      fieldNodes.unshift(idField);
    }
    form.append(el('div', {class: 'form-grid'}, ...fieldNodes),
      cardForm ? el('div', {class: 'toolbar'}, relatedPicker, copySameName) : null,
      productForm ? field('登録済みの価格から入力', pricePreset) : null,
      productForm ? field('表紙画像のURL・パス', imageUrl) : null,
      productForm ? preview : null, productForm ? removeImageField : null,
      el('div', {class: 'toolbar'}, submit, button('新規登録に切り替える', () => loadRow(null))));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      form.inert = true;
      existing.disabled = true;
      try {
        const record = {...editing, id: id.value.trim()};
        if (!record.id) throw Error(`${idLabel}を入力してください。`);
        if (!editing && rows.some(row => row.id === record.id)) throw Error('同じIDがすでに登録されています。');
        for (const {def, control} of inputFields) {
          if (def.type === 'file') continue;
          const value = control.value.trim();
          if (def.required && !value) throw Error(`${def.label}を入力してください。`);
          if (def.extra) record.fields = {...record.fields, [def.id]: value};
          else if (def.id === 'related') record.related = [...new Set(value.split(/\r?\n/).map(line => line.trim())
            .filter(code => code && code !== record.id))];
          else if (def.id === 'count') {
            if (value) record.count = Number(value);
            else delete record.count;
          }
          else record[def.id] = value;
        }
        if (removeImage.checked) delete record.image;
        if (imageInput?.files[0]) record.image = await CardCatalog.readCardImage(imageInput.files[0]);
        if (productForm && imageUrl.value.trim()) {
          record.image = imageUrl.value.trim();
          if (!image(record.image)) throw Error('表紙画像のURLを確認してください。');
        }
        if (productForm && record.link && !TcgUI.webURL(record.link)) throw Error('商品ページのURLを確認してください。');
        if (kind === 'terms' && (record.source || record.destination || record.count !== undefined)) {
          if (!record.source || !record.destination || record.source === record.destination ||
              !record.count || (!record.cardId && !record.phrase)) {
            throw Error('カード番号か一致語句を入力し、異なる2つのゾーンと枚数を指定してください。');
          }
        }
        const saved = await TcgData.save(kind, record, {create: !editing});
        rows = [...rows.filter(row => row.id !== saved.id), saved];
        populate();
        loadRow(saved);
        notice.textContent = `「${saved.name}」を保存しました。`;
      } catch (error) {
        notice.textContent = errorText(error);
      } finally {
        submit.disabled = false;
        form.inert = false;
        existing.disabled = false;
      }
    });
    populate();
    loadRow(rows.find(row => row.id === TcgUI.query.get('id')));
    const publication = productForm
      ? [el('p', {}, '商品を登録したら「公開JSONに上書き保存」で商品一覧に反映できます。')] : [];
    main.replaceChildren(...publication,
      field('既存データを開く', existing), form, notice, transfer(kind, notice, async () => {
      rows = await TcgData.load(kind);
      const current = editing?.id;
      populate();
      loadRow(rows.find(row => row.id === current));
    }));
  }

  for (const [page, definition] of Object.entries(definitions)) {
    if (page !== 'admin') TcgViews[page] = main => register(main, definition);
  }
})();
