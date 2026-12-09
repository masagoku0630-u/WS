TcgViews.rules = async main => {
  const {el, link, button, dialog, byName} = TcgUI;
  const [missions, terms] = await Promise.all([TcgData.load('missions'), TcgData.load('terms')]);
  const explain = (title, text) => button(title, () => dialog(title, el('p', {class: 'multiline'}, text)),
    {'aria-haspopup': 'dialog'});
  const zones = () => dialog('プレイマットの見方', el('dl', {class: 'zone-guide'},
    ...game.boardZones.flatMap(zone => [el('dt', {}, zone.label),
      el('dd', {}, zone.description || 'このゾーンの説明は準備中です。')])));
  main.replaceChildren(
    el('section', {class: 'panel rule-section'}, el('h2', {}, 'ゲームで覚える'),
      link('fight', '練習対戦を始める', undefined, 'action'),
      el('p', {}, '保存したデッキや再現デッキで、盤面操作を練習できます。')),
    el('section', {class: 'panel rule-section'}, el('h2', {}, 'ミッションファイト'),
      missions.length ? el('ul', {class: 'rule-options'}, ...missions.sort(byName).map(mission =>
        el('li', {}, link('fight', mission.name, {mission: mission.id}, 'action')))) :
        el('p', {}, '登録済みのミッションはありません。')),
    el('section', {class: 'panel rule-section'}, el('h2', {}, '基本ルール'),
      el('div', {class: 'rule-options'}, button('プレイマットの見方', zones, {'aria-haspopup': 'dialog'}),
        ...game.rules.map(rule => explain(rule.title, rule.text))),
      game.rules.length ? null : el('p', {}, '基本ルールの本文は準備中です。')),
    el('section', {class: 'panel rule-section'}, el('h2', {}, '能力用語'),
      terms.length ? el('div', {class: 'rule-options'},
        ...terms.sort(byName).map(term => explain(term.name, term.description))) :
        el('p', {}, '登録済みの用語はありません。')));
};
