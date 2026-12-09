(() => {
  const {el, field, select, button, link, image, status, transfer, query, errorText, matches,
    cardTile, dialog, byName} = TcgUI;
  const size = rows => rows.reduce((count, row) => count + row.count, 0);
  const zoneName = id => game.deckZones.find(zone => zone.id === id)?.label || id;

  function showDeck(deck, catalog, kind) {
    const groups = Map.groupBy(deck.cards, row => row.zone);
    dialog(deck.name,
      deck.character ? el('p', {}, deck.character) : null,
      image(deck.image, deck.name),
      ...Array.from(groups, ([id, rows]) => el('section', {},
        el('h3', {}, `${zoneName(id)}（${size(rows)}枚）`),
        el('ul', {class: 'deck-preview'}, ...rows.map(row => {
          const card = catalog.get(row.cardId);
          return el('li', {}, image(card?.image, ''),
            el('span', {}, card?.name || row.cardId), el('strong', {}, `× ${row.count}`));
        })))),
      !deck.cards.length ? el('p', {}, 'デッキにカードは入っていません。') : null,
      kind === 'decks' ? link('deckEditor', '編集する', {id: deck.id}, 'action') :
        link('deckEditor', 'このレシピで作成', {recipe: deck.id}, 'action'));
  }

  TcgViews.decks = async main => {
    const cards = new Map((await TcgData.load('cards')).map(card => [card.id, card]));
    const notice = status();
    const saved = el('div', {id: 'savedDeckList'});
    const recipes = el('div', {id: 'recipeList'});
    const format = select(game.formats.map(item => [item.id, item.label]), 'すべて');
    const backup = transfer('decks', notice, render);
    let savedDecks = [];
    function showList(target, rows, kind, empty) {
      target.replaceChildren(rows.length ? el('ul', {class: 'deck-list'},
        ...rows.sort(byName).map(deck => {
          const control = button('', () => showDeck(deck, cards, kind),
            {class: 'deck-list-button', 'aria-haspopup': 'dialog'});
          const art = image(deck.image, '');
          if (art) control.append(art);
          control.append(el('strong', {}, deck.name),
            el('small', {}, `${size(deck.cards)}枚${deck.draft ? '・下書き' : ''}`));
          return el('li', {}, control);
        }))
        : el('p', {}, empty));
    }
    function renderSaved() {
      const rows = savedDecks.filter(deck => !format.value || deck.format === format.value);
      showList(saved, rows, 'decks', format.value ? 'このレギュレーションの保存デッキはありません。' :
        '保存したデッキはまだありません。');
    }
    async function render() {
      const [decks, recipeRows] = await Promise.all([TcgData.load('decks'), TcgData.load('recipes')]);
      savedDecks = decks;
      renderSaved();
      showList(recipes, recipeRows, 'recipes', '再現デッキはまだ登録されていません。');
    }
    await render();
    format.addEventListener('change', renderSaved);
    const choices = game.formats.length ? game.formats : [{label: '新しいデッキを作る'}];
    main.replaceChildren(el('section', {class: 'panel'},
      el('h2', {}, game.formats.length ? 'レギュレーションを選択' : '新規デッキ'),
      el('div', {class: 'format-selection'}, ...choices.map(item =>
        el('a', {class: 'new-deck', href: TcgUI.url('deckEditor', item.id ? {format: item.id} : {})},
          el('strong', {}, item.label), item.description ? el('small', {}, item.description) : null)))),
    el('section', {class: 'panel'}, el('h2', {}, '保存したデッキ'),
      backup, notice, game.formats.length ? field('レギュレーション', format) : null, saved),
    el('section', {class: 'panel'}, el('h2', {}, '再現デッキ'), recipes));
  };

  async function editDeck(main, kind) {
    const [catalog, saved, recipes] = await Promise.all([
      TcgData.load('cards'), TcgData.load(kind),
      kind === 'decks' && query.has('recipe') ? TcgData.load('recipes') : []
    ]);
    catalog.sort(byName);
    const cards = new Map(catalog.map(card => [card.id, card]));
    const recipeMode = kind === 'recipes';
    const existing = saved.find(deck => deck.id === query.get('id'));
    const source = recipes.find(recipe => recipe.id === query.get('recipe'));
    if ((query.has('id') && !existing) || (query.has('recipe') && !source)) {
      throw Error('指定されたデッキが見つかりません。');
    }
    let currentId = existing?.id;
    let rows = (existing || source)?.cards.map(row => ({...row})) || [];
    const formatOptions = game.formats.map(format => [format.id, format.label]);
    const requestedFormat = query.get('format');
    const initialFormat = (existing || source)?.format ||
      (formatOptions.some(([id]) => id === requestedFormat) ? requestedFormat : '');
    if (initialFormat && !formatOptions.some(([id]) => id === initialFormat)) {
      formatOptions.push([initialFormat, initialFormat]);
    }
    const name = el('input', {required: true, value: (existing || source)?.name || ''});
    const format = select(formatOptions, '指定なし');
    format.value = initialFormat;
    const character = el('input', {value: existing?.character || ''});
    const art = el('input', {type: 'file', accept: 'image/*'});
    const removeImage = el('input', {type: 'checkbox'});
    let savedImage = existing?.image;
    const artPreview = el('div', {class: 'image-preview'}, image(savedImage, ''));
    const zones = game.deckZones.map(zone => [zone.id, zone.label]);
    for (const row of rows) {
      if (!zones.some(([id]) => id === row.zone)) zones.push([row.zone, row.zone]);
    }
    const zone = select(zones);
    const keyword = el('input', {type: 'search'});
    const candidates = el('div', {class: 'card-grid'});
    const summary = el('section', {id: 'deck-summary', class: 'panel deck-summary'});
    const count = status();
    const notice = status();
    const form = el('form', {class: 'form panel'});
    const complete = el('button', {type: 'submit', value: 'complete'}, '保存する');
    const draft = el('button', {type: 'submit', value: 'draft'}, '下書き保存');
    let visible = 30;
    const more = button('さらに表示', () => { visible += 30; renderCandidates(); });

    function change(cardId, zoneId, delta) {
      const row = rows.find(item => item.cardId === cardId && item.zone === zoneId);
      if (row && row.count + delta === 0) rows = rows.filter(item => item !== row);
      else if (row) row.count = Math.min(999, row.count + delta);
      else rows.push({cardId, zone: zoneId, count: delta});
      renderSummary();
      for (const output of candidates.querySelectorAll('output')) {
        output.value = rows.find(row => row.cardId === output.dataset.card && row.zone === zone.value)?.count || 0;
        output.previousElementSibling.disabled = Number(output.value) === 0;
      }
    }

    function counter(cardId, zoneId, inCatalog = false) {
      const quantity = rows.find(row => row.cardId === cardId && row.zone === zoneId)?.count || 0;
      const title = cards.get(cardId)?.name || cardId;
      return el('div', {class: 'counter'},
        button('−', () => change(cardId, zoneId, -1), {'aria-label': `${title}を1枚減らす`, disabled: quantity ? null : ''}),
        el(inCatalog ? 'output' : 'span', {'aria-label': '枚数', 'data-card': inCatalog ? cardId : null}, quantity),
        button('＋', () => change(cardId, zoneId, 1), {'aria-label': `${title}を1枚追加`}));
    }

    function renderCandidates() {
      const filtered = catalog.filter(card => matches(keyword.value.trim(), card.id, card.name, card.furigana, card.effect));
      count.textContent = catalog.length ? `${filtered.length}件` : 'カードを登録すると候補に表示されます。';
      candidates.replaceChildren(...filtered.slice(0, visible).map(card =>
        el('article', {class: 'deck-candidate'}, cardTile(card, catalog), counter(card.id, zone.value, true))));
      more.hidden = filtered.length <= visible;
    }

    function renderSummary() {
      summary.replaceChildren(el('h2', {tabindex: '-1'}, `デッキの内容（合計${size(rows)}枚）`),
        ...zones.map(([id, label]) => {
          const group = rows.filter(row => row.zone === id);
          return el('section', {}, el('h3', {}, `${label}（${size(group)}枚）`), group.length ?
            el('ul', {class: 'deck-rows'}, ...group.map(row => el('li', {'data-row': row.cardId},
              el('span', {}, cards.get(row.cardId)?.name || `${row.cardId}（未登録）`),
              counter(row.cardId, id)))) : el('p', {}, 'カードが入っていません。'));
        }));
    }

    function validate(record) {
      for (const id of new Set(record.cards.map(row => row.zone))) {
        if (!game.deckZones.some(zone => zone.id === id)) throw Error(`ゾーン「${id}」を設定してください。`);
      }
      for (const zone of game.deckZones) {
        const group = record.cards.filter(row => row.zone === zone.id);
        if (size(group) < (zone.min ?? 0) || size(group) > (zone.max ?? Infinity)) {
          throw Error(`${zone.label}の枚数が設定された範囲外です。`);
        }
        const names = Map.groupBy(group, row => cards.get(row.cardId)?.name || row.cardId);
        if ([...names.values()].some(group => size(group) > (zone.copyLimit ?? Infinity))) {
          throw Error(`${zone.label}に同名カードの上限を超えるカードがあります。`);
        }
      }
      const issue = game.validateDeck?.(record, cards);
      if (issue) throw Error(issue);
    }

    function setPage(id) {
      const page = recipeMode ? 'recipeEditor' : 'deckEditor';
      history.replaceState(null, '', new URL(TcgUI.url(page, {id}), document.baseURI));
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      form.inert = true;
      const isDraft = event.submitter?.value === 'draft';
      try {
        const record = {
          id: currentId || crypto.randomUUID(), name: name.value.trim(), format: format.value,
          cards: rows, draft: isDraft
        };
        if (!record.name) throw Error('デッキ名を入力してください。');
        if (!isDraft) validate(record);
        if (recipeMode) {
          record.character = character.value.trim();
          if (art.files[0]) record.image = await CardCatalog.readCardImage(art.files[0]);
          else if (!removeImage.checked && savedImage) record.image = savedImage;
        }
        const result = await TcgData.save(kind, record, {create: !currentId});
        currentId = result.id;
        art.value = '';
        removeImage.checked = false;
        savedImage = result.image;
        const preview = image(savedImage, '');
        artPreview.replaceChildren(...(preview ? [preview] : []));
        setPage(result.id);
        notice.textContent = `「${result.name}」を${isDraft ? '下書き保存' : '保存'}しました。`;
        if (recipeMode) await recipeLinks();
      } catch (error) {
        notice.textContent = errorText(error);
      } finally {
        form.inert = false;
      }
    });
    keyword.addEventListener('input', () => { visible = 30; renderCandidates(); });
    zone.addEventListener('change', renderCandidates);
    art.addEventListener('change', () => { removeImage.checked = false; });
    removeImage.addEventListener('change', () => { if (removeImage.checked) art.value = ''; });
    form.append(el('div', {class: 'form-grid'}, field('デッキ名', name),
      formatOptions.length ? field('フォーマット', format) : null,
      recipeMode ? field('キャラクター名', character) : null,
      recipeMode ? field('画像', art) : null,
      recipeMode ? field('保存済み画像を削除', removeImage) : null),
    recipeMode ? artPreview : null,
    el('div', {class: 'toolbar'}, field('追加先のゾーン', zone), field('カードを検索', keyword),
      button('デッキ内容・枚数を確認', () => {
        summary.scrollIntoView({block: 'start'});
        summary.querySelector('h2').focus({preventScroll: true});
      })), count,
    candidates, more, summary,
    el('div', {class: 'toolbar'}, complete, recipeMode ? null : draft));
    async function recipeLinks() {
      const records = await TcgData.load('recipes');
      recipeList.replaceChildren(new Option('新規登録', ''),
        ...records.sort(byName).map(row => new Option(row.name, row.id)));
      recipeList.value = currentId || '';
    }
    const recipeList = select([], '新規登録');
    recipeList.addEventListener('change', () => {
      location.href = TcgUI.url('recipeEditor', recipeList.value ? {id: recipeList.value} : {});
    });
    if (recipeMode) await recipeLinks();
    main.replaceChildren(recipeMode ? field('既存レシピを開く', recipeList) : link('decks', 'デッキ一覧に戻る'),
      form, notice, transfer(kind, notice, recipeMode ? recipeLinks : async () => {}));
    renderSummary();
    renderCandidates();
  }

  TcgViews.deckEditor = main => editDeck(main, 'decks');
  TcgViews.recipeEditor = main => editDeck(main, 'recipes');
})();
