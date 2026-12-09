const game = {
  id: 'WS',
  name: 'ヴァイスシュヴァルツ',
  productCategories: ['構築済みデッキ', 'ブースターパック'],

  // {id: 'type', label: 'カードの種類', options: ['分類名'], filter: true}
  cardFields: [],
  // {id: 'format', label: 'フォーマット名'}
  formats: [],
  // {id: 'main', label: 'メインデッキ', min: 0, max: 0, copyLimit: 0}
  // 枚数や同名カードの上限を設定する場合は、必要な項目のみ指定する。
  deckZones: [{id: 'main', label: 'メインデッキ', start: 'deck'}],
  boardZones: [
    {id: 'deck', label: '山札', faceDown: true},
    {id: 'hand', label: '手札'},
    {id: 'field', label: '場'},
    {id: 'discard', label: '捨て札'}
  ],
  phases: [],
  // {title: '見出し', text: 'ルールの説明'}
  rules: []
};
