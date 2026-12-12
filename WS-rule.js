TcgViews.rules = async main => {
  const {el, link, button, dialog, byName} = TcgUI;
  const [missions, terms] = await Promise.all([TcgData.load('missions'), TcgData.load('terms')]);
  const ruleButton = (title, action) => {
    const control = button('', action, {class: 'rules-button', 'aria-haspopup': 'dialog'});
    control.append(el('strong', {}, title));
    return control;
  };
  const explain = (title, text) => ruleButton(title, () => dialog(title, el('p', {class: 'multiline'}, text)));
  const zones = () => dialog('プレイマットの見方', el('dl', {class: 'zone-guide'},
    ...game.boardZones.flatMap(zone => [el('dt', {}, zone.label),
      el('dd', {}, zone.description || 'このゾーンの説明は準備中です。')])));
  main.replaceChildren(
    el('section', {class: 'learn-game'}, el('h2', {}, 'ゲームで覚える'),
      el('p', {}, '保存したデッキや再現デッキで、盤面操作を練習できます。'),
      link('fight', '練習対戦を始める', undefined, 'game-start')),
    el('section', {class: 'terms-section'}, el('h2', {}, 'ミッションファイト'),
      missions.length ? el('ul', {class: 'rule-options'}, ...missions.sort(byName).map(mission =>
        el('li', {}, link('fight', mission.name, {mission: mission.id}, 'rules-button')))) :
        el('p', {}, '登録済みのミッションはありません。')),
    el('section', {class: 'terms-section term-group'}, el('h2', {}, '基本ルール'),
      el('div', {class: 'terms-grid'}, ruleButton('プレイマットの見方', zones),
        ...game.rules.map(rule => explain(rule.title, rule.text))),
      game.rules.length ? null : el('p', {}, '基本ルールの本文は準備中です。')),
    el('section', {class: 'terms-section term-group'}, el('h2', {}, '能力用語'),
      terms.length ? el('div', {class: 'terms-grid'},
        ...terms.sort(byName).map(term => explain(term.name, term.description))) :
        el('p', {}, '登録済みの用語はありません。')));
};
