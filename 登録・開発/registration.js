(() => {
  const {el, field, select, button, link, image, status, transfer, errorText, byName} = TcgUI;
  const imageField = {id: 'image', label: '画像', type: 'file'};
  const definitions = {
    cardEditor: {
      kind: 'cards', idLabel: 'カード番号',
      fields: [
        {id: 'name', label: 'カード名', required: true}, {id: 'furigana', label: 'フリガナ'},
        {id: 'product', label: '収録商品番号'}, {id: 'type', label: 'カードの種類'},
        {id: 'rarity', label: 'レアリティ'}, {id: 'effect', label: '効果テキスト', type: 'textarea'},
        ...game.cardFields.map(definition => ({...definition, extra: true})),
        {id: 'related', label: 'おすすめカード番号（1行に1件）', type: 'textarea'}, imageField
      ]
    },
    productEditor: {
      kind: 'products', idLabel: '商品番号',
      fields: [
        {id: 'name', label: '商品名', required: true},
        {id: 'category', label: 'カテゴリー', options: game.productCategories},
        {id: 'date', label: '発売日', type: 'date'}, {id: 'price', label: '価格（円）', type: 'number'},
        {id: 'description', label: '商品説明', type: 'textarea'}, imageField
      ]
    },
    termEditor: {
      kind: 'terms', idLabel: '用語ID',
      fields: [
        {id: 'name', label: '用語名', required: true},
        {id: 'description', label: '説明', type: 'textarea', required: true},
        {id: 'action', label: '能力処理名'}
      ]
    }
  };

  TcgViews.admin = main => {
    const tools = [
      ['cardEditor', 'カード情報・画像・関連カードを登録・編集します。'],
      ['productEditor', '商品情報と発売日を登録し、商品一覧に反映します。'],
      ['recipeEditor', '再現デッキのカード構成や画像を登録します。'],
      ['missionEditor', '使用デッキと開始時の盤面を設定します。'],
      ['termEditor', 'ルール紹介に載せる用語と説明を登録します。']
    ];
    main.replaceChildren(el('div', {class: 'tiles'}, ...tools.map(([page, description]) =>
      el('a', {href: TcgUI.url(page), class: 'panel admin-tool'},
        el('strong', {}, TcgUI.titles[page]), el('span', {}, description)))));
  };

  async function register(main, {kind, idLabel, fields}) {
    let rows = await TcgData.load(kind);
    const products = kind === 'cards' ? await TcgData.load('products') : [];
    const existing = select([], '新規登録');
    const id = el('input', {required: true});
    const notice = status();
    const preview = el('div', {class: 'image-preview'});
    const removeImage = el('input', {type: 'checkbox'});
    const form = el('form', {class: 'form panel'});
    const inputFields = fields.map((def, index) => {
      const attributes = {required: def.required ? '' : null};
      const control = def.type === 'textarea' ? el('textarea', {...attributes, rows: 4}) :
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
      return {def, control, node};
    });
    let editing = null;
    const imageInput = inputFields.find(({def}) => def.type === 'file')?.control;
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
      for (const {def, control} of inputFields) {
        const value = def.extra ? row?.fields?.[def.id] : row?.[def.id];
        control.value = def.type === 'file' ? '' : Array.isArray(value) ? value.join('\n') : value ?? '';
      }
      showImage(row?.image);
    }
    function populate() {
      existing.replaceChildren(new Option('新規登録', ''),
        ...rows.sort(byName).map(row => new Option(`${row.name}（${row.id}）`, row.id)));
    }
    existing.addEventListener('change', () => loadRow(rows.find(row => row.id === existing.value)));
    imageInput?.addEventListener('change', () => {
      removeImage.checked = false;
      showImage(editing?.image);
    });
    removeImage.addEventListener('change', () => {
      if (removeImage.checked) imageInput.value = '';
      showImage(editing?.image);
    });
    const submit = el('button', {type: 'submit'}, '保存する');
    form.append(el('div', {class: 'form-grid'},
      field(idLabel, id), ...inputFields.map(({node}) => node)),
      imageInput ? preview : null, imageInput ? field('保存済み画像を削除', removeImage) : null,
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
          else record[def.id] = value;
        }
        if (removeImage.checked) delete record.image;
        if (imageInput?.files[0]) record.image = await CardCatalog.readCardImage(imageInput.files[0]);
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
    main.replaceChildren(field('既存データを開く', existing), form, notice, transfer(kind, notice, async () => {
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
