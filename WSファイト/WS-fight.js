(() => {
  const {el, field, select, button, link, status, transfer, query, errorText, byName, cardDetails} = TcgUI;
  const players = ['プレイヤー1', 'プレイヤー2'];
  const boardZones = new Map(game.boardZones.map(zone => [zone.id, zone]));
  const zoneOptions = game.boardZones.map(zone => [zone.id, zone.label]);
  const initialZone = id => {
    const zone = game.deckZones.find(zone => zone.id === id)?.start || 'deck';
    if (!boardZones.has(zone)) throw Error(`開始ゾーン「${zone}」を設定してください。`);
    return zone;
  };

  async function readFightData() {
    const [cards, decks, recipes, missions] = await Promise.all(
      ['cards', 'decks', 'recipes', 'missions'].map(kind => TcgData.load(kind)));
    const choices = new Map();
    for (const [kind, rows] of [['deck', decks], ['recipe', recipes]]) {
      for (const row of rows.sort(byName)) {
        if (!row.draft && row.cards.length && row.purpose !== 'template') choices.set(`${kind}:${row.id}`, row);
      }
    }
    return {cards, choices, missions};
  }

  function deckSelectors(choices) {
    const options = Array.from(choices, ([id, deck]) => {
      const label = id.startsWith('recipe:') ? '再現デッキ' : TcgData.deckPurposes[deck.purpose];
      return [id, label ? `${label}：${deck.name}` : deck.name];
    });
    return players.map(() => select(options, '選択してください', {required: true}));
  }

  function shuffle(cards) {
    for (let end = cards.length - 1; end > 0; end--) {
      const index = Math.floor(Math.random() * (end + 1));
      [cards[index], cards[end]] = [cards[end], cards[index]];
    }
  }

  function createBoard(decks, placements = []) {
    const allocation = decks.map(deck => {
      const counts = new Map();
      for (const row of deck.cards) {
        const key = JSON.stringify([row.zone, row.cardId]);
        counts.set(key, (counts.get(key) || 0) + row.count);
      }
      return counts;
    });
    const positions = players.map(() => new Map(zoneOptions.map(([id]) => [id, []])));
    function place(side, zone, id, count, faceDown) {
      const pile = positions[side].get(zone);
      for (let i = 0; i < count; i++) pile.push({id, faceDown});
    }
    for (const row of placements) {
      const key = JSON.stringify([row.from, row.cardId]);
      const count = allocation[row.side].get(key) || 0;
      if (row.count > count) throw Error(`「${row.cardId}」の配置枚数がデッキの枚数を超えています。`);
      if (!boardZones.has(row.zone)) throw Error(`配置先「${row.zone}」は現在の設定にありません。`);
      allocation[row.side].set(key, count - row.count);
      place(row.side, row.zone, row.cardId, row.count, row.faceDown);
    }
    allocation.forEach((counts, side) => {
      for (const [key, count] of counts) {
        if (!count) continue;
        const [from, cardId] = JSON.parse(key);
        const zone = initialZone(from);
        place(side, zone, cardId, count, !!boardZones.get(zone).faceDown);
      }
    });
    return positions;
  }

  function play(main, decks, cards, mission, terms) {
    const byId = new Map(cards.map(card => [card.id, card]));
    const board = createBoard(decks, mission?.placements);
    if (!mission) for (const zones of board) shuffle(zones.get('deck') || []);
    const notice = status();
    const stage = el('div', {class: 'board'});
    const actions = el('div', {class: 'toolbar board-actions'});
    const turnLabel = status();
    turnLabel.classList.add('fight-turn');
    let selected;
    let active = 0;
    let turn = 1;
    let phase = 0;

    function move(side, source, card, destination, toSide = side) {
      const pile = board[side].get(source);
      pile.splice(pile.indexOf(card), 1);
      card.faceDown = Boolean(boardZones.get(destination).faceDown);
      board[toSide].get(destination).unshift(card);
      selected = undefined;
      notice.textContent = `${players[toSide]}の${boardZones.get(destination).label}に移動しました。`;
      render();
    }

    function runAbility(side, term) {
      const zones = board[side];
      const source = zones.get(term.source);
      const destination = zones.get(term.destination);
      const moved = source.splice(0, term.count);
      moved.forEach(card => { card.faceDown = Boolean(boardZones.get(term.destination).faceDown); });
      destination.unshift(...moved);
      selected = undefined;
      notice.textContent = `${term.name}：${moved.length}枚を${boardZones.get(term.destination).label}に移動しました。`;
      render();
    }

    function renderActions() {
      if (!selected) {
        actions.replaceChildren(el('p', {}, '盤面のカードを選ぶと、移動や表裏の切り替えができます。'));
        return;
      }
      const {side, zone, card} = selected;
      const details = byId.get(card.id);
      const target = select(players.map((player, index) => [index, player]));
      target.value = side;
      const destination = select(zoneOptions);
      destination.value = zone;
      const moveControl = button('移動する', () =>
        move(side, zone, card, destination.value, Number(target.value)), {disabled: ''});
      function sync() { moveControl.disabled = Number(target.value) === side && destination.value === zone; }
      target.addEventListener('change', sync);
      destination.addEventListener('change', sync);
      const available = card.faceDown ? [] : terms.filter(term => (term.cardId || term.phrase) &&
        (!term.cardId || term.cardId === card.id) && (!term.phrase || details?.effect?.includes(term.phrase)) &&
        term.source !== term.destination && Number.isSafeInteger(term.count) &&
        board[side].has(term.source) && board[side].has(term.destination));
      actions.replaceChildren(
        el('strong', {}, card.faceDown ? '裏向きカード' : details?.name || card.id),
        field('移動先プレイヤー', target), field('移動先ゾーン', destination), moveControl,
        button(card.faceDown ? '表にする' : '裏にする', () => { card.faceDown = !card.faceDown; render(); }),
        ...(!card.faceDown && details ? [button('詳細を見る', () => cardDetails(details, cards))] : []),
        ...available.map(term => button(`能力を使う：${term.name}`, () =>
          TcgUI.dialog(term.name, el('p', {class: 'multiline'}, term.description),
            button('処理する', event => {
              event.currentTarget.closest('dialog').close();
              runAbility(side, term);
            })))),
        button('選択を解除', () => { selected = undefined; render(); }));
    }

    function render() {
      const phaseLabel = game.phases[phase];
      turnLabel.textContent = `ターン ${turn} ／ ${players[active]}${phaseLabel ? ` ／ ${phaseLabel}` : ''}`;
      stage.replaceChildren(...[1, 0].map(side => {
        const zones = board[side];
        return el('section', {class: 'panel player-board', 'data-side': side === 1 ? 'opponent' : 'player'},
        el('h2', {}, `${players[side]} — ${decks[side].name}`),
        ...Array.from(zones, ([zone, pile]) => {
          const name = boardZones.get(zone).label;
          const canDraw = zone === 'deck' && zones.has('hand') && pile.length;
          return el('section', {class: 'board-zone'},
            el('h3', {}, `${name}（${pile.length}枚）`),
            zone === 'deck' ? el('div', {class: 'toolbar'},
              canDraw ? button('1枚引く', () => move(side, zone, pile[0], 'hand'),
                {'aria-label': `${players[side]}が1枚引く`}) : null,
              pile.length > 1 ? button('シャッフル', () => {
                shuffle(pile); selected = undefined; render();
              }) : null) : null,
            el('div', {class: 'board-pile'}, ...(zone === 'deck' ? pile.slice(0, 1) : pile).map(card =>
              button(card.faceDown ? '裏向きカード' : byId.get(card.id)?.name || card.id,
                () => { selected = {side, zone, card}; render(); },
                {'aria-pressed': selected?.card === card, class: card.faceDown ? 'board-card is-hidden' : 'board-card'}))));
        }));
      }));
      renderActions();
    }

    const missionPanel = mission ? [el('section', {class: 'panel'}, el('h2', {}, mission.name),
      mission.description ? el('p', {class: 'multiline'}, mission.description) : null,
      mission.intro ? button('開始前の会話を読む', () => TcgUI.dialog('開始前', el('p', {class: 'multiline'}, mission.intro))) : null,
      ...[['勝利', mission.win], ['敗北', mission.lose]].filter(([, text]) => text).map(([label, text]) =>
        button(`${label}で終了`, () => TcgUI.dialog(label, el('p', {class: 'multiline'}, text),
          button('もう一度挑戦する', () => location.reload()), link('rules', 'ルール紹介に戻る')))))] : [];
    main.replaceChildren(...missionPanel, turnLabel, stage,
      el('div', {class: 'toolbar fight-controls'},
        game.phases.length > 1 ? button('次のフェイズ', () => {
          phase = (phase + 1) % game.phases.length;
          render();
        }) : null,
        button('ターンを交代', () => { active = 1 - active; turn++; phase = 0; render(); }),
        button('盤面をリセット', () => play(main, decks, cards, mission, terms)),
        link('fight', 'デッキ選択に戻る')),
      actions, notice);
    render();
  }

  TcgViews.fight = async main => {
    const [{cards, choices, missions}, terms] = await Promise.all([readFightData(), TcgData.load('terms')]);
    const notice = status();
    const missionId = query.get('mission');
    const mission = missions.find(mission => mission.id === missionId);
    if (missionId) {
      if (!mission) throw Error('指定したミッションが見つかりません。');
      const decks = mission.decks.map(id => choices.get(id));
      if (decks.some(deck => !deck)) throw Error('ミッションで使うデッキが見つかりません。');
      play(main, decks, cards, mission, terms);
      return;
    }
    const controls = deckSelectors(choices);
    const form = el('form', {class: 'panel form fight-setup'},
      el('div', {class: 'form-grid'}, ...controls.map((control, side) => field(players[side], control))),
      el('button', {type: 'submit'}, '対戦を始める'));
    form.addEventListener('submit', event => {
      event.preventDefault();
      try { play(main, controls.map(control => choices.get(control.value)), cards, null, terms); }
      catch (error) { notice.textContent = errorText(error); }
    });
    const missionList = missions.length ? [el('section', {class: 'panel'}, el('h2', {}, 'ミッション'),
      el('ul', {class: 'record-list'}, ...missions.sort(byName).map(mission =>
        el('li', {}, link('fight', mission.name, {mission: mission.id})))))] : [];
    main.replaceChildren(choices.size ? form : el('section', {class: 'panel'},
      el('p', {}, '練習対戦に使うデッキを登録してください。'), link('decks')),
    notice, ...missionList);
  };

  TcgViews.missionEditor = async main => {
    const {cards, choices, missions} = await readFightData();
    let saved = missions;
    let current = saved.find(mission => mission.id === query.get('id'));
    if (query.has('id') && !current) throw Error('指定したミッションが見つかりません。');
    const byId = new Map(cards.map(card => [card.id, card]));
    const notice = status();
    const existing = select([], '新規登録');
    const id = el('input', {required: true, value: current?.id || '', readonly: current ? '' : null});
    const name = el('input', {required: true, value: current?.name || ''});
    const description = el('textarea', {rows: 3}, current?.description || '');
    const story = Object.fromEntries([['intro', '開始前の会話'], ['win', '勝利時の会話'], ['lose', '敗北時の会話']]
      .map(([key, label]) => [key, {label, input: el('textarea', {rows: 3}, current?.[key] || '')}]));
    const controls = deckSelectors(choices);
    for (const [side, deck] of (current?.decks || []).entries()) {
      if (!choices.has(deck)) controls[side].add(new Option(`未登録：${deck}`, deck));
      controls[side].value = deck;
    }
    const form = el('form', {class: 'panel form'});
    const layout = el('div', {class: 'placements'});
    const rows = [];
    function addRow(side, initial = {}) {
      const deck = choices.get(controls[side].value);
      const options = (deck?.cards || []).map(row => [JSON.stringify([row.zone, row.cardId]),
        `${byId.get(row.cardId)?.name || row.cardId}（${row.cardId}・${row.zone}・${row.count}枚）`]);
      const card = select(options, '選択してください', {required: true});
      if (initial.cardId) {
        const key = JSON.stringify([initial.from, initial.cardId]);
        if (!options.some(([value]) => value === key)) card.add(new Option(`未登録：${initial.cardId}`, key));
        card.value = key;
      }
      const count = el('input', {type: 'number', min: 1, max: 999, required: true, value: initial.count || 1});
      const zone = select(zoneOptions);
      if (initial.zone && !boardZones.has(initial.zone)) zone.add(new Option(`未設定：${initial.zone}`, initial.zone));
      zone.value = initial.zone || zoneOptions[0][0];
      const faceDown = el('input', {type: 'checkbox'});
      faceDown.checked = initial.faceDown ?? Boolean(boardZones.get(zone.value)?.faceDown);
      zone.addEventListener('change', () => { faceDown.checked = Boolean(boardZones.get(zone.value)?.faceDown); });
      const row = {side, card, count, zone, faceDown};
      const view = el('div', {class: 'toolbar placement'},
        el('strong', {}, players[side]), field('配置するカード', card), field('枚数', count),
        field('配置先', zone), field('裏向き', faceDown),
        button('この配置を外す', () => {
          rows.splice(rows.indexOf(row), 1);
          view.remove();
        }));
      row.view = view;
      rows.push(row);
      layout.append(view);
    }
    const add = controls.map((control, side) => button(`${players[side]}の配置を追加`, () => addRow(side),
      {disabled: choices.has(control.value) ? null : ''}));
    controls.forEach((control, side) => control.addEventListener('change', () => {
      add[side].disabled = !choices.has(control.value);
      for (let index = rows.length - 1; index >= 0; index--) {
        if (rows[index].side !== side) continue;
        rows[index].view.remove();
        rows.splice(index, 1);
      }
    }));
    for (const placement of current?.placements || []) addRow(placement.side, placement);
    const preview = el('a', {class: 'action', href: current ? TcgUI.url('fight', {mission: current.id}) : '#',
      hidden: current ? null : ''}, '保存した盤面を開く');
    function populate() {
      existing.replaceChildren(new Option('新規登録', ''),
        ...saved.sort(byName).map(row => new Option(row.name, row.id)));
      existing.value = current?.id || '';
    }
    existing.addEventListener('change', () => {
      location.href = TcgUI.url('missionEditor', existing.value ? {id: existing.value} : {});
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      form.inert = true;
      try {
        if (!id.value.trim() || !name.value.trim()) throw Error('ミッションIDと名称を入力してください。');
        if (!current && saved.some(row => row.id === id.value.trim())) throw Error('同じIDがすでに登録されています。');
        const record = {
          id: id.value.trim(), name: name.value.trim(), description: description.value.trim(),
          ...Object.fromEntries(Object.entries(story).map(([key, {input}]) => [key, input.value.trim()])),
          decks: controls.map(control => control.value),
          placements: rows.map(row => {
            const [from, cardId] = JSON.parse(row.card.value);
            return {side: row.side, from, cardId, zone: row.zone.value,
              count: Number(row.count.value), faceDown: row.faceDown.checked};
          })
        };
        const decks = record.decks.map(id => choices.get(id));
        if (decks.some(deck => !deck)) throw Error('登録済みのデッキを選んでください。');
        createBoard(decks, record.placements);
        current = await TcgData.save('missions', record, {create: !current});
        saved = [...saved.filter(row => row.id !== current.id), current];
        populate();
        id.readOnly = true;
        preview.href = TcgUI.url('fight', {mission: current.id});
        preview.hidden = false;
        history.replaceState(null, '', new URL(TcgUI.url('missionEditor', {id: current.id}), document.baseURI));
        notice.textContent = `「${current.name}」を保存しました。`;
      } catch (error) {
        notice.textContent = errorText(error);
      } finally {
        form.inert = false;
      }
    });
    form.append(el('div', {class: 'form-grid'}, field('ミッションID', id), field('ミッション名', name),
      field('説明', description), ...controls.map((control, side) => field(players[side], control))),
    el('details', {}, el('summary', {}, 'ミッションの会話'),
      el('div', {class: 'form-grid'}, ...Object.values(story).map(({label, input}) => field(label, input)))),
    el('h2', {}, '開始時の配置'), el('p', {}, '配置を追加しなかったカードは、設定済みの開始ゾーンに入ります。'),
    el('div', {class: 'toolbar'}, ...add), layout,
    el('div', {class: 'toolbar'}, el('button', {type: 'submit'}, '保存する'), preview));
    populate();
    main.replaceChildren(field('既存ミッションを開く', existing), form, notice,
      transfer('missions', notice, async () => { saved = await TcgData.load('missions'); populate(); }));
  };
})();
