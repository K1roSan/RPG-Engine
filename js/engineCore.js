'use strict';

// =========================================================================
// Open JSON RPG Engine - Core Engine (js/engineCore.js) v1.7.2 (NPC常時足踏みアニメーション・安全ランダム歩行対応)
// ・$ref 再帰外部JSONローダー ＆ バリデータ
// ・無限ネスト・マップツリー (worldTree.children) ＆ スタック自動復元
// ・ペーパードール重ね着合成 (64x64 4x4 方向別Z順) ＆ 装備連動
// ・上半身立ち絵 (左/右スロット・表情シート・掛け合い暗転・フォールバック)
// ・フラグ/変数連動 NPC状態変化・オブジェクト出現・イベント床・転送ポイント
// ・状態異常対応ターン制バトル ＆ 外部GIF/SE再生
// ・魔導書習得・習熟度(Lv1〜10=300回)・仲間からの見取り習得(術者Lv5以上・ランダム30〜50回)
// ・多言語JSON({ja,en} / i18n辞書 / $ref外部言語パック) ＆ ブラウザ内蔵AI翻訳フォールバック
// ・冒険者パスポート（別ゲーム間 キャラ・仲間・装備・習熟度引継ぎ）
// =========================================================================
(function (global) {
  const TILE_PX = 48;
  const SHEET_SIZE = 512; // ペーパードール合成解像度 (128x128 x 4x4)
  const ASSET_CACHE_BUST = String(Date.now());
  const SAVE_PREFIX = 'open_json_rpg_save_v1_';
  const LANG_STORAGE_KEY = 'open_json_rpg_lang_v1';
  const TR_CACHE_PREFIX = 'open_json_rpg_tr_cache_v1_';
  const PROFILE_SCHEMA = 'open_json_rpg_profile_v1';
  const MOVE_KEY_CODES = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const OBSERVE_LEARN_MIN_DEFAULT = 30;
  const OBSERVE_LEARN_MAX_DEFAULT = 50;
  const OBSERVE_LEARN_MIN_CASTER_LV_DEFAULT = 5;
  // 習熟度テーブル（Lv.1は非常に弱い35%からスタートし、300回でLv.10極意210%に到達）
  const SKILL_MASTERY_TABLE = [
    { lv: 1,  uses: 0,   mult: 0.35, magicLv: 1, title: { ja: '見習い', en: 'Novice' } },
    { lv: 2,  uses: 6,   mult: 0.50, magicLv: 1, title: { ja: '初歩',   en: 'Beginner' } },
    { lv: 3,  uses: 15,  mult: 0.65, magicLv: 1, title: { ja: '入門',   en: 'Apprentice' } },
    { lv: 4,  uses: 28,  mult: 0.80, magicLv: 2, title: { ja: '熟練',   en: 'Skilled' } },
    { lv: 5,  uses: 45,  mult: 1.00, magicLv: 2, title: { ja: '一人前', en: 'Adept' } },
    { lv: 6,  uses: 70,  mult: 1.18, magicLv: 2, title: { ja: '達人',   en: 'Expert' } },
    { lv: 7,  uses: 105, mult: 1.38, magicLv: 3, title: { ja: '熟達',   en: 'Veteran' } },
    { lv: 8,  uses: 155, mult: 1.60, magicLv: 3, title: { ja: '奥義',   en: 'Master' } },
    { lv: 9,  uses: 220, mult: 1.82, magicLv: 3, title: { ja: '極致',   en: 'Virtuoso' } },
    { lv: 10, uses: 300, mult: 2.10, magicLv: 3, title: { ja: '極意',   en: 'Grandmaster' } }
  ];

  const AI_PROMPT_TEMPLATE = `あなたは「Open JSON RPG Engine (v1.7.0)」用のゲームデータJSONを作成するRPGシナリオライター兼ゲームデザイナーです。
以下の仕様を厳守し、説明文は付けずに有効なJSONのみを出力してください。

【ルール】
1. ルートキー: engineVersion("1.5.0"), meta, assets, databases, player, worldTree（任意で i18n）
2. worldTree は無限に children で枝分かれ可能（フィールド→街→建物→ダンジョンB1F→B2F…）。
   - 子マップ接続: { "entryOnParent": {"x":7,"y":7,"tile":[1,1],"label":"街名"}, "returnToParent": {"x":7,"y":7,"dir":"down"}, "map": { ... } }
   - 子マップには spawnFromParent と exitTiles を設定。
3. tileLegend + grid(文字列配列) でマップを描画。passable: true/false を指定。
4. NPCは states 配列でフラグ(flags)や変数(varsGte)に応じてセリフ・立ち絵表情(expression)・見た目(appearance)を変化させる。
5. イベントコマンド: dialog, choice, setFlag, setVar, incVar, if, healAll, giveGold, giveItem, takeItem, shop, inn, recruit, battle, warp, playBgm, playSe, learnSkill, toast。
6. テキスト内で {{vars.変数名}} や {{gold}} を展開可能。
7. 転送ポイント: warps (直接ワープ床) と waypoints (ファストトラベル拠点)。
8. イベント床: tileEvents (trigger: "onStep" | "onInspect" | "onEnterMap", once: true, when: {...}, events: [...])。
9. 敵は renderType: "sprite" または "paperdoll"（着せ替え人型）を指定可能。状態異常(statuses: poison, paralysis等)も使用可能。
10. 魔導書・指南書アイテム: items に {"type": "book", "teachesSkill": "fire", "consumeOnRead": true} を定義可能。魔法・スキルは使い込むほど習熟度Lvが上がり（最大Lv.10=300回）、習熟Lv.5以上の仲間が使うのを30〜50回(ランダム)見ると他メンバーも見取り習得可能。
11. 多言語対応: 各テキストは {"ja":"日本語","en":"English"} 形式か、ルートの "i18n": {"en": {"日本語原文":"English"}}（または "$ref" 外部ファイル）で翻訳を同梱可能。

【ユーザー要望】
ここにあなたの作りたいRPGのストーリーや世界観を書いてください：
（例：剣と魔法の学園を舞台に、地下遺跡の魔王を倒す短編RPGを作って）`;

  // =========================================================================
  // 1. 共通ヘルパー・I18N ＆ 多言語JSON・ブラウザ内蔵AI翻訳フォールバック
  // =========================================================================
  const I18N = {
    ja: {
      langBtn: '🌐 EN',
      soundOn: '🔊 音: ON',
      soundOff: '🔇 音: OFF',
      launcherBtn: '📂 JSON読込・切替',
      profileBtn: '👤 キャラ引継ぎ',
      debugBtn: '🔧 デバッグ [D]',
      dpadBtn: '十字キー',
      warpBtn: '転送 [T]',
      interactBtn: 'しらべる [Enter]',
      menuBtn: 'メニュー [M]',
      sideLauncherBtn: '📂 自分のJSONを読み込む',
      sideProfileBtn: '👤 キャラ・仲間を引継ぎ',
      cmdAttack: 'こうげき',
      cmdMagic: 'まほう',
      cmdDefend: 'ぼうぎょ',
      cmdItem: 'どうぐ',
      cmdScout: 'スカウト',
      cmdRun: 'にげる',
      dialogHint: '[Enter / Space / クリックで進む]',
      noAction: '特に変わったものはないようだ',
      saved: '冒険データをセーブしました！',
      loaded: '冒険データをロードしました！',
      saveFailed: 'セーブに失敗しました',
      loadFailed: 'ロードに失敗しました',
      noSave: 'このゲームのセーブデータはまだありません',
      promptCopied: 'AI用プロンプトをクリップボードにコピーしました！',
      promptShown: 'テキスト欄にAIプロンプトを表示しました',
      profileCopied: '冒険者プロフィールJSONをコピーしました！',
      profileShown: 'テキスト欄にプロフィールJSONを表示しました',
      profilePreviewShown: '現在のプロフィールJSONを表示しました',
      profileExported: '冒険者プロフィールJSONを保存しました！',
      profileImported: '冒険者プロフィールを現在のゲームへ反映しました！',
      adPlaceholderNote: 'config/ads.js でタグを設定',
      errExternalRef: '外部JSON読込失敗 ({status}): {url}',
      errMissingMapId: 'マップ定義に id がありません',
      errMissingWorldTree: 'JSONに必須の "worldTree" プロパティがありません。',
      errInvalidProfile: 'プロフィールJSONが不正です。',
      errUnsupportedSchema: '未対応の形式です（schema: "{schema}" が必要です）。',
      errImportForbidden: 'このゲームでは外部キャラクターの引き継ぎが禁止されています。',
      errJsonSyntax: 'JSON構文エラー: {msg}',
      errUrlLoad: 'URL読込エラー: {msg}',
      errJsonLoad: 'JSON読込エラー: {msg}',
      errJsonLoadToast: 'JSONの読み込みに失敗しました',
      errImportPrefix: 'インポートエラー: {msg}',
      heroDefaultName: '主人公',
      choiceFallback: '選択肢{n}',
      choicePromptDefault: 'どうする？',
      evHealedAll: 'パーティ全員のHP・MPが全回復した！',
      evGotGold: '{amt} G を手に入れた！',
      evGotItem: '{name} ×{qty} を手に入れた！',
      evInnSpeaker: '宿屋',
      evInnDefault: '一泊 {cost} G です。お休みになりますか？',
      evInnStay: '泊まる ({cost} G)',
      evCancel: 'やめる',
      evNotEnoughGold: 'お金が足りません',
      evInnRested: 'ぐっすり眠って全回復した！',
      evShopSpeaker: 'ショップ',
      evShopDefault: 'いらっしゃい！何をお求めですか？',
      evShopBought: '{name}を購入した！',
      evLearnedSkill: '📖 {actor}は「{skill}」を覚えた！（習熟Lv.1）',
      evAlreadyAlly: '{name}はすでに仲間です',
      evJoinedParty: '{name}がパーティに加わった！',
      evJoinedRoster: '{name}が待機メンバーに加わった！',
      evMapNotFound: 'マップが見つかりません: {id}',
      evLeftToMap: '{name}へ出た',
      evEnteredMap: '{name}に入った',
      evWarpedTo: '{name}へ転送した！',
      evWaypointUnlocked: '転送ポイント「{name}」が解放された！',
      chestEmpty: '宝箱は空っぽだ',
      chestSpeaker: '宝箱',
      chestSomething: 'なにか',
      chestJoiner: ' と ',
      chestGot: '{items} を手に入れた！',
      targetSingle: '単',
      targetEnemyAll: '敵全',
      targetAllyAll: '味全',
      targetAllySingle: '味単',
      obsStage4: 'あと少しで習得！',
      obsStage3: 'コツを掴みかけている',
      obsStage2: '動きを覚えている',
      obsStage1: '観察中',
      battleAppear: '{names} があらわれた！',
      battleJoiner: '・',
      battleCmdTitle: '▶ {name} のコマンド',
      battleStatusDmg: '{unit}は{status}のダメージを {dmg} 受けた！',
      battleStatusSkip: '{unit}は{status}で動けない！',
      battleStatusCured: '{unit}の{status}が治った！',
      battleAttack: '{actor}の攻撃！ {target}に {dmg} のダメージ！',
      battleNotEnoughMp: '{actor}はMPが足りない！',
      battleHealCast: '{actor}は{skill}[Lv.{lv}]を唱えた！ 味方全体のHPが {amt} 回復！',
      battleStatusApplied: '{target}は{status}になった！',
      battleEnemiesAll: '魔物全体',
      battleSkillHit: '{actor}の{skill}[Lv.{lv}]！ {target}に {dmg} のダメージ！',
      battleTeachUnlocked: '（仲間が見取り習得できるようになった！）',
      battleMasteryUp: '✨ {actor}の「{skill}」が習熟 Lv.{lv}（威力{pct}%）に成長した！{note}',
      battleObserveLearned: '💡 {member}は{caster}の動きを見て「{skill}」を見取り習得した！（習熟Lv.1）',
      battleObserveLearnedToast: '💡 {member}は「{skill}」を覚えた！',
      battleObserveStarted: '👀 {member}は「{skill}」のコツを観察し始めた…',
      battleDefend: '{actor}は防御している！',
      battleItemHeal: '{actor}は{item}を使った！ HPが {amt} 回復！',
      battleItemCure: '{actor}の状態異常が回復した！',
      battleCannotScout: '{target}はスカウトできない！',
      battleScoutOk: '{target}のスカウトに成功！仲間になった！',
      battleScoutFail: '{target}は警戒している…',
      battleCannotRun: 'この戦いからは逃げられない！',
      battleRunOk: 'うまく逃げ切った！',
      battleRunFail: '逃げられなかった！',
      battleEnemySkill: '{enemy}の{skill}！ {target}は {dmg} のダメージ！',
      battleEnemyAttack: '{enemy}の攻撃！ {target}に {dmg} のダメージ！',
      battleDefeat: 'パーティは全滅してしまった…',
      battleVictory: '勝利した！ {gold} G と SP+{sp} を獲得！',
      battleNoSkills: '{actor}は使える魔法・スキルがありません（魔導書か仲間の見取りで習得できます）',
      battleNoItems: '使えるどうぐがありません',
      battleSkillCount: '習得スキル ({n})',
      battleItemStatusCure: ' 状態回復',
      hudDefaultComplete: '★ サンプル依頼コンプリート！',
      hudDefaultBossHint: '目標: 草原北(7,2)のはぐれ騎士へ',
      hudDefaultSlimeQuest: '依頼: スライム討伐 ({n}/2)',
      hudCompanions: '同行: {names}',
      profileNoData: 'キャラクターデータがありません',
      profileCounts: '（パーティ {p}名 / 待機 {r}名）',
      profileStatsLine: 'HP {hp}/{maxHp} ・ MP {mp}/{maxMp} ・ 攻{atk} ・ 防{def} ・ 魔{matk}',
      profileMoneyLine: '所持金: <strong style="color:#fde047;">{gold} G</strong> ・ SP:{sp} ・ 所持品:{inv}種',
      profileEquipLine: '装備中: {list}',
      noneLabel: 'なし',
      noneParen: '（なし）',
      memberSwitchLabel: 'キャラ切替:',
      targetMemberLabel: '対象キャラ:',
      tagLeader: '[リーダー]',
      tagStandby: '[待機]',
      tagAlly: '[同行]',
      tagEquipped: '[装備中]',
      statAtk: '攻撃力',
      statDef: '防御力',
      statMatk: '魔力',
      statSpd: '素早さ',
      statSharedSp: '共有SP',
      tabEquip: '⚔ 装備・強化',
      tabSkills: '✨ スキル ({n})',
      tabObserve: '👀 見取り中 ({n})',
      slotWeapon: '武器',
      slotArmor: '鎧・服',
      slotHead: '兜・頭',
      slotShield: '盾',
      slotLegs: '脚',
      slotBack: 'マント',
      notEnoughSp: 'SPが足りません',
      spBtnHp: 'SP5: 最大HP +15',
      spBtnAtk: 'SP5: 攻撃力 +3',
      spBtnDef: 'SP5: 防御力 +2',
      spBtnMatk: 'SP5: 魔力 +3',
      noSkillsDesc: 'まだ魔法・スキルを覚えていません。どうぐ画面で「魔導書・指南書」を読むか、戦闘中に仲間の技を見続けると習得できます。',
      catAll: 'すべて',
      catAttackMagic: '攻撃魔法',
      catAttackShort: '攻撃',
      catHeal: '回復',
      catSkill: '特技',
      sortMastery: '順: 習熟Lv↓',
      sortOrder: '順: 習得順',
      masteryMax: '★MAX（極意）',
      masteryProgress: '使用 {uses}/{next}回（次Lvまであと{rem}回）',
      masteryPower: 'Lv.{lv}{star}（威力 {pct}%）',
      skillBtnTitle: '習熟Lv.{lv}（威力{pct}%）{extra}',
      skillBtnTitleMax: ' ★極意',
      skillBtnTitleNext: ' / 次Lvまであと{rem}回',
      observeNote: '戦闘中に習熟Lv.{lv}以上の仲間が使う魔法・スキルを見続けると、各キャラごとにランダムな回数（{min}〜{max}回）で見取り習得できます。',
      observeEmpty: '現在、見取り中の魔法・スキルはありません。仲間と戦闘して技を見せてもらいましょう！',
      observeCountLine: '観察回数: {count}回（必要回数はキャラ毎にランダム）',
      itemsSelected: '選択中: <strong style="color:#fbbf24;">{name}</strong> (HP {hp}/{maxHp} / MP {mp}/{maxMp} / 攻{atk} / 防{def})',
      itemsEmpty: 'どうぐを持っていません',
      itemsCatEmpty: 'このカテゴリにアイテムはありません',
      itemCatConsumable: '回復・消耗',
      itemCatBook: '📖 魔導書・本',
      itemCatEquip: '⚔ 装備',
      bookSubText: '習得: {skill} (MP{mp}){once}',
      bookOneTime: ' ・ 1回限り',
      btnLearned: '習得済',
      btnRead: '📖 よむ',
      btnUse: 'つかう',
      btnEquip: '装備',
      alreadyKnowsSkill: '{actor}はすでに「{skill}」を覚えている',
      usedItemToast: '{actor}に{item}を使った！',
      equippedItemToast: '{actor}に{item}を装備した！',
      partyEquipBtn: '装備・つよさ',
      partyLeadBtn: '先頭へ',
      partyLeadToast: '{name}を先頭（リーダー）にした！',
      partyWaitBtn: '待機へ',
      partyJoinBtn: '同行させる',
      partyMaxToast: 'パーティは最大4人までです',
      partyStandbyHeader: '待機メンバー',
      warpEmpty: '解放済みの転送ポイントがありません',
      warpGoBtn: '転送する',
      debugInfo: '現在マップ: {map} ({x}, {y}) / 階層パス: {stack} / 変数: {vars}',
      debugFlagsHeader: 'フラグ一覧（クリックでON/OFF切替テスト）',
      debugNoFlags: 'フラグなし',
      debugHealedAll: '全員全回復した',
      gameLoadedToast: '「{title}」を読み込みました！{note}',
      carriedOk: '（パーティを引き継ぎました！）',
      carriedSkip: '（引継ぎスキップ: {msg}）',
      langSwitchedEn: 'Switched to English',
      langSwitchedJa: '日本語に切り替えました',
      autoTrReady: '🌐 ブラウザAI自動翻訳を使用中'
    },
    en: {
      langBtn: '🌐 日本語',
      soundOn: '🔊 Sound: ON',
      soundOff: '🔇 Sound: OFF',
      launcherBtn: '📂 Load JSON',
      profileBtn: '👤 Transfer Party',
      debugBtn: '🔧 Debug [D]',
      dpadBtn: 'D-Pad',
      warpBtn: 'Warp [T]',
      interactBtn: 'Inspect [Enter]',
      menuBtn: 'Menu [M]',
      sideLauncherBtn: '📂 Load Custom JSON',
      sideProfileBtn: '👤 Transfer Party',
      cmdAttack: 'Attack',
      cmdMagic: 'Magic',
      cmdDefend: 'Defend',
      cmdItem: 'Item',
      cmdScout: 'Scout',
      cmdRun: 'Run',
      dialogHint: '[Enter / Space / Click to continue]',
      noAction: 'Nothing unusual here.',
      saved: 'Game progress saved!',
      loaded: 'Saved game loaded!',
      saveFailed: 'Failed to save game.',
      loadFailed: 'Failed to load saved game.',
      noSave: 'No save data found for this game.',
      promptCopied: 'AI prompt template copied to clipboard!',
      promptShown: 'AI prompt shown in the text box.',
      profileCopied: 'Adventurer Profile JSON copied!',
      profileShown: 'Profile JSON shown in the text box.',
      profilePreviewShown: 'Current Profile JSON displayed.',
      profileExported: 'Adventurer Profile JSON downloaded!',
      profileImported: 'Adventurer Profile imported into current game!',
      adPlaceholderNote: 'Configure tags in config/ads.js',
      errExternalRef: 'Failed to load external JSON ({status}): {url}',
      errMissingMapId: 'Map definition is missing "id".',
      errMissingWorldTree: 'Required "worldTree" property is missing in JSON.',
      errInvalidProfile: 'Invalid Profile JSON.',
      errUnsupportedSchema: 'Unsupported format (requires schema: "{schema}").',
      errImportForbidden: 'Importing external characters is disabled in this game.',
      errJsonSyntax: 'JSON Syntax Error: {msg}',
      errUrlLoad: 'URL Load Error: {msg}',
      errJsonLoad: 'JSON Load Error: {msg}',
      errJsonLoadToast: 'Failed to load JSON.',
      errImportPrefix: 'Import Error: {msg}',
      heroDefaultName: 'Hero',
      choiceFallback: 'Option {n}',
      choicePromptDefault: 'What will you do?',
      evHealedAll: 'Party HP and MP fully restored!',
      evGotGold: 'Obtained {amt} G!',
      evGotItem: 'Obtained {name} ×{qty}!',
      evInnSpeaker: 'Inn',
      evInnDefault: 'A night costs {cost} G. Would you like to rest?',
      evInnStay: 'Stay ({cost} G)',
      evCancel: 'Cancel',
      evNotEnoughGold: 'Not enough Gold.',
      evInnRested: 'Slept soundly! Fully restored!',
      evShopSpeaker: 'Shop',
      evShopDefault: 'Welcome! What would you like to buy?',
      evShopBought: 'Purchased {name}!',
      evLearnedSkill: '📖 {actor} learned "{skill}"! (Mastery Lv.1)',
      evAlreadyAlly: '{name} is already in your party.',
      evJoinedParty: '{name} joined the party!',
      evJoinedRoster: '{name} joined the standby roster!',
      evMapNotFound: 'Map not found: {id}',
      evLeftToMap: 'Exited to {name}',
      evEnteredMap: 'Entered {name}',
      evWarpedTo: 'Warped to {name}!',
      evWaypointUnlocked: 'Waypoint "{name}" unlocked!',
      chestEmpty: 'The treasure chest is empty.',
      chestSpeaker: 'Treasure Chest',
      chestSomething: 'something',
      chestJoiner: ', ',
      chestGot: 'Found {items}!',
      targetSingle: '1',
      targetEnemyAll: 'All',
      targetAllyAll: 'Party',
      targetAllySingle: 'Ally',
      obsStage4: 'Almost learned!',
      obsStage3: 'Getting the hang of it',
      obsStage2: 'Learning the moves',
      obsStage1: 'Observing',
      battleAppear: '{names} appeared!',
      battleJoiner: ', ',
      battleCmdTitle: '▶ {name}\'s Command',
      battleStatusDmg: '{unit} took {dmg} {status} damage!',
      battleStatusSkip: '{unit} is afflicted by {status} and cannot move!',
      battleStatusCured: '{unit} recovered from {status}!',
      battleAttack: '{actor} attacks! {dmg} damage to {target}!',
      battleNotEnoughMp: '{actor} does not have enough MP!',
      battleHealCast: '{actor} cast {skill}[Lv.{lv}]! Party recovered {amt} HP!',
      battleStatusApplied: '{target} was inflicted with {status}!',
      battleEnemiesAll: 'all enemies',
      battleSkillHit: '{actor} used {skill}[Lv.{lv}]! {dmg} damage to {target}!',
      battleTeachUnlocked: ' (Allies can now learn by watching!)',
      battleMasteryUp: '✨ {actor}\'s "{skill}" reached Mastery Lv.{lv} ({pct}% power)!{note}',
      battleObserveLearned: '💡 {member} learned "{skill}" by watching {caster}! (Mastery Lv.1)',
      battleObserveLearnedToast: '💡 {member} learned "{skill}"!',
      battleObserveStarted: '👀 {member} started observing "{skill}"...',
      battleDefend: '{actor} is defending!',
      battleItemHeal: '{actor} used {item}! Recovered {amt} HP!',
      battleItemCure: '{actor}\'s status ailments were cured!',
      battleCannotScout: '{target} cannot be scouted!',
      battleScoutOk: 'Successfully scouted {target}! They joined you!',
      battleScoutFail: '{target} is on guard...',
      battleCannotRun: 'Cannot escape from this battle!',
      battleRunOk: 'Got away safely!',
      battleRunFail: 'Couldn\'t escape!',
      battleEnemySkill: '{enemy} used {skill}! {dmg} damage to {target}!',
      battleEnemyAttack: '{enemy} attacks! {dmg} damage to {target}!',
      battleDefeat: 'The party was wiped out...',
      battleVictory: 'Victory! Gained {gold} G and SP+{sp}!',
      battleNoSkills: '{actor} has no usable skills yet (read a tome or observe allies).',
      battleNoItems: 'No usable items.',
      battleSkillCount: 'Skills ({n})',
      battleItemStatusCure: ' Cure',
      hudDefaultComplete: '★ Sample Quest Complete!',
      hudDefaultBossHint: 'Goal: Meet Stray Knight at North Field (7,2)',
      hudDefaultSlimeQuest: 'Quest: Defeat Slimes ({n}/2)',
      hudCompanions: 'Allies: {names}',
      profileNoData: 'No character data available.',
      profileCounts: ' (Party {p} / Standby {r})',
      profileStatsLine: 'HP {hp}/{maxHp} · MP {mp}/{maxMp} · ATK {atk} · DEF {def} · MAG {matk}',
      profileMoneyLine: 'Gold: <strong style="color:#fde047;">{gold} G</strong> · SP:{sp} · Items:{inv}',
      profileEquipLine: 'Equipped: {list}',
      noneLabel: 'None',
      noneParen: '(None)',
      memberSwitchLabel: 'Member:',
      targetMemberLabel: 'Target:',
      tagLeader: '[Leader]',
      tagStandby: '[Standby]',
      tagAlly: '[Ally]',
      tagEquipped: '[Equipped]',
      statAtk: 'ATK',
      statDef: 'DEF',
      statMatk: 'MAG',
      statSpd: 'SPD',
      statSharedSp: 'Shared SP',
      tabEquip: '⚔ Equip & SP',
      tabSkills: '✨ Skills ({n})',
      tabObserve: '👀 Learning ({n})',
      slotWeapon: 'Weapon',
      slotArmor: 'Armor',
      slotHead: 'Head',
      slotShield: 'Shield',
      slotLegs: 'Legs',
      slotBack: 'Back',
      notEnoughSp: 'Not enough SP.',
      spBtnHp: 'SP5: Max HP +15',
      spBtnAtk: 'SP5: ATK +3',
      spBtnDef: 'SP5: DEF +2',
      spBtnMatk: 'SP5: MAG +3',
      noSkillsDesc: 'No skills learned yet. Read a Magic Tome / Skill Book in Items, or watch allies use Lv.5+ skills in battle.',
      catAll: 'All',
      catAttackMagic: 'Attack Magic',
      catAttackShort: 'Attack',
      catHeal: 'Heal',
      catSkill: 'Skills',
      sortMastery: 'Sort: Mastery↓',
      sortOrder: 'Sort: Learned',
      masteryMax: '★MAX (Grandmaster)',
      masteryProgress: 'Uses {uses}/{next} ({rem} to next Lv)',
      masteryPower: 'Lv.{lv}{star} ({pct}% power)',
      skillBtnTitle: 'Mastery Lv.{lv} ({pct}% power){extra}',
      skillBtnTitleMax: ' ★MAX',
      skillBtnTitleNext: ' / {rem} to next Lv',
      observeNote: 'Watch allies use Mastery Lv.{lv}+ skills in battle to learn them after a random {min}–{max} uses (different per character).',
      observeEmpty: 'Not currently observing any skills. Fight alongside allies using Lv.5+ skills!',
      observeCountLine: 'Observed: {count} times (target count is random per character)',
      itemsSelected: 'Selected: <strong style="color:#fbbf24;">{name}</strong> (HP {hp}/{maxHp} / MP {mp}/{maxMp} / ATK {atk} / DEF {def})',
      itemsEmpty: 'No items in inventory.',
      itemsCatEmpty: 'No items in this category.',
      itemCatConsumable: 'Consumables',
      itemCatBook: '📖 Tomes & Books',
      itemCatEquip: '⚔ Equipment',
      bookSubText: 'Learns: {skill} (MP{mp}){once}',
      bookOneTime: ' · One-time',
      btnLearned: 'Learned',
      btnRead: '📖 Read',
      btnUse: 'Use',
      btnEquip: 'Equip',
      alreadyKnowsSkill: '{actor} already knows "{skill}".',
      usedItemToast: 'Used {item} on {actor}!',
      equippedItemToast: 'Equipped {item} on {actor}!',
      partyEquipBtn: 'Equip & Stats',
      partyLeadBtn: 'Make Leader',
      partyLeadToast: '{name} is now the party leader!',
      partyWaitBtn: 'Standby',
      partyJoinBtn: 'Join Party',
      partyMaxToast: 'Party is full (max 4 members).',
      partyStandbyHeader: 'Standby Members',
      warpEmpty: 'No unlocked waypoints yet.',
      warpGoBtn: 'Warp',
      debugInfo: 'Map: {map} ({x}, {y}) / Stack: {stack} / Vars: {vars}',
      debugFlagsHeader: 'Flags (click to toggle for testing)',
      debugNoFlags: 'No flags',
      debugHealedAll: 'Fully restored party!',
      gameLoadedToast: 'Loaded "{title}"!{note}',
      carriedOk: ' (Party transferred!)',
      carriedSkip: ' (Transfer skipped: {msg})',
      langSwitchedEn: 'Switched to English',
      langSwitchedJa: '日本語に切り替えました',
      autoTrReady: '🌐 Browser AI auto-translate active'
    }
  };

  // index.html 内の静的要素（日本語原文→英語）を非破壊で翻訳する辞書
  const STATIC_DOM_EN_BY_ID = {
    'open-status': '⚔ Status & Equipment',
    'open-items': '🎒 Items & Tomes',
    'open-party': '👥 Party Formation',
    'open-warp': '✨ Fast Travel',
    'open-profile': '👤 Adventurer Passport',
    'btn-save': '💾 Save Game',
    'btn-load': '📂 Load Game',
    'btn-side-launcher': '📂 Load Custom JSON',
    'btn-side-profile': '👤 Transfer Party',
    'btn-load-default': '🏠 Load Default RPG',
    'btn-open-json-file': '📁 Select JSON File',
    'btn-copy-ai-prompt': '📋 Copy AI Prompt',
    'btn-run-pasted-json': '▶ Play Pasted JSON',
    'btn-load-url': '🌐 Load from URL',
    'btn-profile-download': '💾 Download Profile JSON',
    'btn-profile-copy': '📋 Copy JSON',
    'btn-profile-preview': '👁 Preview JSON',
    'btn-profile-file': '📁 Import Profile File',
    'btn-profile-apply': '✨ Apply Profile JSON',
    'dbg-test-battle': '⚔ Test Battle',
    'dbg-heal-all': '💚 Full Heal',
    'dbg-add-gold': '💰 +500 G',
    'dbg-export-json': '⬇ Export Current JSON'
  };

  const STATIC_TEXT_EN_MAP = {
    '操作ガイド': 'Controls Guide',
    '移動: 矢印キー / WASD / 十字キー': 'Move: Arrow Keys / WASD / D-Pad',
    '会話・調査: Enter / Space': 'Talk / Inspect: Enter / Space',
    'メニュー: Mキー': 'Menu: M Key',
    '転送ポイント: Tキー': 'Waypoints: T Key',
    'キャラ引継ぎ: Pキー': 'Transfer Party: P Key',
    'デバッグ: Dキー': 'Debug: D Key',
    '閉じる': 'Close',
    'メインメニュー': 'Main Menu',
    'つよさ・装備': 'Status & Equipment',
    'どうぐ': 'Items',
    'パーティ編成': 'Party Formation',
    '転送ポイント': 'Waypoints',
    'デバッグコンソール': 'Debug Console',
    'JSONゲームランチャー': 'JSON Game Launcher',
    '冒険者パスポート（キャラ・仲間引継ぎ）': 'Adventurer Passport (Party Transfer)',
    '現在のキャラ・仲間を引き継いで新しいJSONを開始する': 'Carry over current party & items into the new JSON',
    'ここにJSONファイルをドラッグ＆ドロップ': 'Drag & drop a JSON file here',
    'ここにプロフィールJSONをドラッグ＆ドロップ': 'Drag & drop a Profile JSON file here',
    '主人公を引き継ぐ': 'Import Hero',
    '仲間・待機メンバーを引き継ぐ': 'Import Allies & Roster',
    '装備・所持品を引き継ぐ': 'Import Equipment & Items',
    '所持金・SPを引き継ぐ': 'Import Gold & SP'
  };

  function getSourceLang() {
    return state.game?.meta?.defaultLang || state.game?.meta?.sourceLang || 'ja';
  }

  function getBaseText(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
      const src = getSourceLang();
      if (typeof val[src] === 'string') return val[src];
      if (typeof val.ja === 'string') return val.ja;
      if (typeof val.en === 'string') return val.en;
      const first = Object.values(val).find(v => typeof v === 'string');
      return first || '';
    }
    return String(val);
  }

  // ブラウザ内蔵AI翻訳 (Chrome Translator API / ai.translator) + 任意カスタム翻訳エンドポイント対応
  const autoTranslator = {
    translators: {},
    memCache: {},
    pending: new Set(),
    availabilityCache: {},
    refreshTimer: null,

    _pairKey(src, dst) { return `${src}->${dst}`; },

    _loadStore(pair) {
      if (this.memCache[pair]) return this.memCache[pair];
      let obj = {};
      try {
        const raw = localStorage.getItem(TR_CACHE_PREFIX + pair);
        if (raw) obj = JSON.parse(raw) || {};
      } catch (_) {}
      this.memCache[pair] = obj;
      return obj;
    },

    _saveStore(pair) {
      try {
        const store = this.memCache[pair];
        if (!store) return;
        const keys = Object.keys(store);
        if (keys.length > 600) {
          keys.slice(0, keys.length - 500).forEach(k => delete store[k]);
        }
        localStorage.setItem(TR_CACHE_PREFIX + pair, JSON.stringify(store));
      } catch (_) {}
    },

    getCached(src, dst, text) {
      if (!text || src === dst) return null;
      const store = this._loadStore(this._pairKey(src, dst));
      return typeof store[text] === 'string' ? store[text] : null;
    },

    setCached(src, dst, text, translated) {
      if (!text || !translated || src === dst) return;
      const pair = this._pairKey(src, dst);
      const store = this._loadStore(pair);
      store[text] = translated;
      this._saveStore(pair);
    },

    hasNativeSupport() {
      return Boolean(global.Translator || (global.ai && global.ai.translator));
    },

    async getTranslatorInstance(src, dst) {
      const pair = this._pairKey(src, dst);
      if (this.translators[pair]) return this.translators[pair];
      if (this.availabilityCache[pair] === 'no') return null;

      try {
        if (global.Translator && typeof global.Translator.create === 'function') {
          if (typeof global.Translator.availability === 'function') {
            const avail = await global.Translator.availability({ sourceLanguage: src, targetLanguage: dst });
            if (avail === 'unavailable' || avail === 'no') {
              this.availabilityCache[pair] = 'no';
              return null;
            }
          }
          const inst = await global.Translator.create({ sourceLanguage: src, targetLanguage: dst });
          this.translators[pair] = inst;
          this.availabilityCache[pair] = 'yes';
          return inst;
        }
        if (global.ai && global.ai.translator && typeof global.ai.translator.create === 'function') {
          if (typeof global.ai.translator.capabilities === 'function') {
            const caps = await global.ai.translator.capabilities();
            const avail = caps?.languagePairAvailable?.(src, dst);
            if (avail === 'no') {
              this.availabilityCache[pair] = 'no';
              return null;
            }
          }
          const inst = await global.ai.translator.create({ sourceLanguage: src, targetLanguage: dst });
          this.translators[pair] = inst;
          this.availabilityCache[pair] = 'yes';
          return inst;
        }
      } catch (_) {
        this.availabilityCache[pair] = 'no';
      }
      return null;
    },

    async translate(text, src, dst, timeoutMs = 2500) {
      if (!text || typeof text !== 'string' || src === dst) return text;
      if (src === 'ja' && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(text)) return text;
      const cached = this.getCached(src, dst, text);
      if (cached) return cached;

      // テンプレート変数 {{...}} を保護してから翻訳
      const tokens = [];
      const masked = text.replace(/\{\{\s*[^}]+?\s*\}\}/g, (m) => {
        const idx = tokens.length;
        tokens.push(m);
        return `__RPGVAR${idx}__`;
      });
      const restore = (s) => String(s || '').replace(/__\s*RPGVAR(\d+)\s*__/gi, (_, i) => tokens[Number(i)] ?? '');

      const runWithTimeout = (promise) => Promise.race([
        promise,
        new Promise(resolve => setTimeout(() => resolve(null), timeoutMs))
      ]);

      // 1. ブラウザ内蔵AI翻訳 (Chrome Translator API)
      const inst = await runWithTimeout(this.getTranslatorInstance(src, dst));
      if (inst && typeof inst.translate === 'function') {
        try {
          const raw = await runWithTimeout(inst.translate(masked));
          if (raw && typeof raw === 'string') {
            const out = restore(raw).trim();
            if (out) {
              this.setCached(src, dst, text, out);
              return out;
            }
          }
        } catch (_) {}
      }

      // 2. 任意カスタム翻訳API (meta.translateApiUrl が設定されている場合)
      const apiUrl = state.game?.meta?.translateApiUrl;
      if (apiUrl) {
        try {
          const res = await runWithTimeout(fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: masked, source: src, target: dst })
          }));
          if (res && res.ok) {
            const data = await res.json();
            const raw = data?.translatedText || data?.text || data?.result;
            if (raw && typeof raw === 'string') {
              const out = restore(raw).trim();
              if (out) {
                this.setCached(src, dst, text, out);
                return out;
              }
            }
          }
        } catch (_) {}
      }

      return text;
    },

    scheduleUiRefresh() {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = setTimeout(() => {
        syncTitleTexts();
        updateHud();
        if (state.battle.active) {
          renderBattleBars();
          updateBattleCmdButtons();
        }
        refreshActiveModal();
      }, 120);
    },

    queueLazy(text, src, dst) {
      if (!text || src === dst) return;
      if (src === 'ja' && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(text)) return;
      if (!this.hasNativeSupport() && !state.game?.meta?.translateApiUrl) return;
      const key = `${src}|${dst}|${text}`;
      if (this.pending.has(key) || this.getCached(src, dst, text)) return;
      this.pending.add(key);
      this.translate(text, src, dst, 4000).then(res => {
        this.pending.delete(key);
        if (res && res !== text) this.scheduleUiRefresh();
      }).catch(() => this.pending.delete(key));
    },

    async pretranslateGameData() {
      const src = getSourceLang();
      const dst = state.lang;
      if (!state.game || src === dst) return;
      if (!this.hasNativeSupport() && !state.game?.meta?.translateApiUrl) return;

      const dict = state.game.i18n?.[dst] || {};
      const candidates = new Set();
      const collect = (val) => {
        if (typeof val !== 'string' || !val.trim()) return;
        if (dict[val] || this.getCached(src, dst, val)) return;
        candidates.add(val);
      };

      collect(state.game.meta?.title);
      collect(state.game.meta?.subtitle);
      Object.values(state.game.databases?.statuses || {}).forEach(x => collect(x?.name));
      Object.values(state.game.databases?.items || {}).forEach(x => collect(x?.name));
      Object.values(state.game.databases?.skills || {}).forEach(x => collect(x?.name));
      Object.values(state.game.databases?.enemies || {}).forEach(x => collect(x?.name));
      Object.values(state.game.databases?.actors || {}).forEach(x => collect(x?.name));
      state.player.party.forEach(m => collect(m?.name));
      state.player.roster.forEach(m => collect(m?.name));
      Object.values(state.mapRegistry).forEach(m => {
        collect(m?.name);
        (m?.childrenEntries || []).forEach(c => collect(c?.label));
        (m?.waypoints || []).forEach(w => collect(w?.name));
        (m?.npcs || []).forEach(n => collect(n?.name));
      });

      if (candidates.size === 0) return;
      let translatedAny = false;
      for (const str of candidates) {
        if (state.lang !== dst) return;
        const out = await this.translate(str, src, dst, 3500);
        if (out && out !== str) translatedAny = true;
      }
      if (translatedAny) this.scheduleUiRefresh();
    }
  };

  function locText(val, fallback = '') {
    if (val === null || val === undefined || val === '') return fallback;
    const lang = state.lang;
    const src = getSourceLang();

    if (typeof val === 'object') {
      if (typeof val[lang] === 'string') return val[lang];
      if (lang !== 'ja' && typeof val.en === 'string') return val.en;
      if (typeof val[src] === 'string') return val[src];
      const first = Object.values(val).find(v => typeof v === 'string');
      return first || fallback;
    }

    const str = String(val);
    if (lang === src) return str;
    const gameDict = state.game?.i18n?.[lang];
    if (gameDict && typeof gameDict[str] === 'string') return gameDict[str];
    const cached = autoTranslator.getCached(src, lang, str);
    if (cached) return cached;
    autoTranslator.queueLazy(str, src, lang);
    return str;
  }

  async function locTextAsync(val, fallback = '') {
    if (val === null || val === undefined || val === '') return fallback;
    const lang = state.lang;
    const src = getSourceLang();

    if (typeof val === 'object') return locText(val, fallback);

    const str = String(val);
    if (lang === src) return str;
    const gameDict = state.game?.i18n?.[lang];
    if (gameDict && typeof gameDict[str] === 'string') return gameDict[str];
    const cached = autoTranslator.getCached(src, lang, str);
    if (cached) return cached;
    return await autoTranslator.translate(str, src, lang, 2500);
  }

  function syncTitleTexts() {
    if (!state.game) return;
    const title = locText(state.game.meta?.title, 'Open JSON RPG Engine');
    const sub = locText(state.game.meta?.subtitle, 'Open JSON RPG Engine');
    document.title = title;
    const tEl = document.getElementById('engineTitle');
    const sEl = document.getElementById('gameSubtitle');
    if (tEl) tEl.textContent = title;
    if (sEl) sEl.textContent = sub;
  }

  function refreshActiveModal() {
    const id = state.ui.activeModal;
    if (id === 'modal-status') renderStatusModal();
    else if (id === 'modal-items') renderItemsModal();
    else if (id === 'modal-party') renderPartyModal();
    else if (id === 'modal-warp') renderWarpModal();
    else if (id === 'modal-profile') renderProfileModal();
    else if (id === 'modal-debug') renderDebugModal();
  }

  function translateStaticDom() {
    const isEn = state.lang === 'en';
    Object.entries(STATIC_DOM_EN_BY_ID).forEach(([id, enTxt]) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.dataset.i18nJa === undefined) el.dataset.i18nJa = el.textContent;
      el.textContent = isEn ? enTxt : el.dataset.i18nJa;
    });

    document.querySelectorAll('h2, h3, h4, li, button, label, span, p, div').forEach(el => {
      if (el.children.length > 0) return;
      const cur = (el.textContent || '').trim();
      if (!cur) return;
      if (el.dataset.i18nJa === undefined) {
        const cleanCur = cur.replace(/^[・•]\s*/, '');
        if (STATIC_TEXT_EN_MAP[cur] || STATIC_TEXT_EN_MAP[cleanCur]) {
          el.dataset.i18nJa = el.textContent;
        } else {
          return;
        }
      }
      const orig = el.dataset.i18nJa;
      const origTrim = orig.trim();
      const origClean = origTrim.replace(/^[・•]\s*/, '');
      const hasBullet = /^[・•]\s*/.test(origTrim);
      if (isEn) {
        const en = STATIC_TEXT_EN_MAP[origTrim] || STATIC_TEXT_EN_MAP[origClean];
        if (en) el.textContent = hasBullet ? `• ${en}` : en;
      } else {
        el.textContent = orig;
      }
    });
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function deepClone(obj) {
    return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
  }

  function isAbsoluteUrl(u) {
    return /^(https?:|data:|blob:|\/)/i.test(String(u || ''));
  }

  function joinUrl(base, rel) {
    if (!rel) return '';
    if (isAbsoluteUrl(rel)) return rel;
    if (!base) return rel;
    try {
      const absBase = new URL(base, window.location.href).href;
      return new URL(rel, absBase).href;
    } catch (_) {
      const b = base.endsWith('/') ? base : base + '/';
      return b + rel.replace(/^\.\//, '');
    }
  }

  // =========================================================================
  // 2. ゲームエンジン状態
  // =========================================================================
  const state = {
    lang: 'ja',
    animTick: 0,
    keys: {},
    rawGameJson: null,
    game: null,
    gameBaseUrl: '',
    assetBaseUrl: './assets/',
    mapRegistry: {},
    waypointRegistry: {},
    currentMapId: null,
    mapStack: [],
    player: {
      x: 0, y: 0, rx: 0, ry: 0, fromX: 0, fromY: 0,
      dir: 'down', moving: false, moveProg: 0, stepCount: 0,
      gold: 0, sp: 0,
      party: [],
      roster: [],
      inventory: [],
      flags: {},
      vars: {},
      openedChests: {},
      doneTileEvents: {},
      unlockedWaypoints: {},
      encGauge: 0,
      safeSteps: 3,
      transitionLockTicks: 0,
      ignoreRepeatMoveKeys: false
    },
    npcsRuntime: [],
    ui: {
      activeModal: null,
      selectedActorId: null,
      statusTab: 'equip',
      statusSkillCat: 'all',
      statusSkillSort: 'mastery',
      itemsTab: 'all',
      battleSkillCat: 'all',
      battleSkillSort: 'mastery'
    },
    dialog: {
      active: false,
      choices: [],
      resolveWait: null
    },
    eventRunning: false,
    battle: {
      active: false,
      canEscape: true,
      enemies: [],
      targetIdx: 0,
      actorIdx: 0,
      defendingIds: {},
      busy: false,
      renderer: null,
      turnTimer: null,
      resolveBattle: null
    }
  };

  function t(key, params = null) {
    const dict = I18N[state.lang] || I18N.ja;
    let str = dict[key] ?? I18N.ja[key] ?? key;
    if (params && typeof params === 'object') {
      str = str.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : ''));
    }
    return str;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  // =========================================================================
  // 3. アフィリエイト枠初期化 (config/ads.js)
  // =========================================================================
  function initAdSlots() {
    const cfg = global.RPG_ENGINE_ADS || { showPlaceholder: true, slots: {} };
    document.querySelectorAll('[data-ad-slot]').forEach(el => {
      const slotName = el.dataset.adSlot;
      const slotCfg = cfg.slots && cfg.slots[slotName];
      if (!slotCfg || slotCfg.enabled === false) {
        el.classList.add('is-hidden');
        return;
      }
      el.classList.remove('is-hidden');
      const html = (slotCfg.html || '').trim();
      if (html) {
        el.classList.add('has-ad');
        el.innerHTML = html;
        el.querySelectorAll('script').forEach(oldScript => {
          const s = document.createElement('script');
          Array.from(oldScript.attributes).forEach(attr => s.setAttribute(attr.name, attr.value));
          s.textContent = oldScript.textContent;
          oldScript.replaceWith(s);
        });
      } else if (cfg.showPlaceholder) {
        el.classList.remove('has-ad');
        el.innerHTML = `<div class="ad-placeholder-inner"><strong>${slotCfg.label || 'PR / Affiliate Slot'}</strong><span>${t('adPlaceholderNote')}</span></div>`;
      } else {
        el.classList.add('is-hidden');
      }
    });
  }

  // =========================================================================
  // 4. サウンドマネージャー
  // =========================================================================
  const audio = {
    enabled: true,
    unlocked: false,
    bgmVolume: 0.42,
    seVolume: 0.78,
    map: {},
    blobUrls: {},
    currentBgmId: null,
    currentBgmEl: null,
    synthCtx: null,

    configure(audioDict) {
      this.stopBgm();
      Object.values(this.blobUrls).forEach(u => URL.revokeObjectURL(u));
      this.blobUrls = {};
      this.map = {};
      this.registerEntries(audioDict);
    },

    registerEntries(audioDict) {
      if (!audioDict || typeof audioDict !== 'object') return;
      Object.entries(audioDict).forEach(([id, relUrl]) => {
        if (!relUrl || this.map[id]) return;
        const url = resolveAssetUrl(relUrl);
        this.map[id] = url;
        fetch(url, { mode: 'cors' })
          .then(res => { if (!res.ok) throw new Error('404'); return res.blob(); })
          .then(blob => {
            if (blob.size > 64) this.blobUrls[id] = URL.createObjectURL(blob);
          })
          .catch(() => {});
      });
    },

    unlock() {
      this.unlocked = true;
      if (this.synthCtx && this.synthCtx.state === 'suspended') {
        this.synthCtx.resume().catch(() => {});
      }
      if (this.enabled) this.syncSceneBgm();
    },

    toggle() {
      this.enabled = !this.enabled;
      this.unlocked = true;
      const btn = document.getElementById('btn-sound');
      if (btn) btn.textContent = this.enabled ? t('soundOn') : t('soundOff');
      if (!this.enabled) this.stopBgm();
      else this.syncSceneBgm(true);
    },

    stopBgm() {
      if (this.currentBgmEl) {
        this.currentBgmEl.pause();
        this.currentBgmEl.currentTime = 0;
        this.currentBgmEl = null;
      }
      this.currentBgmId = null;
    },

    playBgm(bgmId, forceRestart = false) {
      if (!this.enabled || !this.unlocked || !bgmId) return;
      if (!forceRestart && this.currentBgmId === bgmId && this.currentBgmEl) {
        if (this.currentBgmEl.paused) this.currentBgmEl.play().catch(() => {});
        return;
      }
      const src = this.blobUrls[bgmId] || this.map[bgmId] || (isAbsoluteUrl(bgmId) ? bgmId : null);
      if (!src) return;
      this.stopBgm();
      const el = new Audio(src);
      el.loop = true;
      el.volume = this.bgmVolume;
      el.play().catch(() => {});
      this.currentBgmId = bgmId;
      this.currentBgmEl = el;
    },

    syncSceneBgm(forceRestart = false) {
      if (!this.enabled || !this.unlocked) return;
      if (state.battle.active) {
        const bId = state.game?.assets?.audio?.bgm_battle ? 'bgm_battle' : null;
        if (bId) this.playBgm(bId, forceRestart);
        return;
      }
      const curMap = getCurrentMap();
      if (curMap && curMap.bgm) this.playBgm(curMap.bgm, forceRestart);
    },

    playSe(seId) {
      if (!this.enabled || !seId) return;
      const src = this.blobUrls[seId] || this.map[seId] || (isAbsoluteUrl(seId) ? seId : null);
      if (src) {
        const el = new Audio(src);
        el.volume = this.seVolume;
        el.play().catch(() => this.playBeepFallback(seId));
      } else {
        this.playBeepFallback(seId);
      }
    },

    playBeepFallback(kind) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.synthCtx) this.synthCtx = new AudioCtx();
        if (this.synthCtx.state === 'suspended') this.synthCtx.resume().catch(() => {});
        const now = this.synthCtx.currentTime;
        const osc = this.synthCtx.createOscillator();
        const gain = this.synthCtx.createGain();
        osc.type = kind === 'se_magic' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(kind === 'se_magic' ? 660 : 280, now);
        osc.frequency.exponentialRampToValueAtTime(kind === 'se_magic' ? 1100 : 90, now + 0.14);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(this.synthCtx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      } catch (_) {}
    }
  };

  // =========================================================================
  // 5. アセットローダー ＆ ペーパードール合成エンジン
  // =========================================================================
  const assets = {
    images: {},
    cleanImages: {},
    imagePromises: {},
    tilesets: {},
    tileCellCache: {},
    paperdollCache: {},
    paperdollFront: {},
    portraitCache: {}
  };

  function resolveAssetUrl(path) {
    if (!path) return '';
    if (isAbsoluteUrl(path)) return path;
    return joinUrl(state.assetBaseUrl, path);
  }

  function withCacheBust(url) {
    if (!url || /^(data:|blob:)/i.test(url)) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}v=${ASSET_CACHE_BUST}`;
  }

  /**
   * 四隅が不透明な純白背景だった場合のみ、外周から繋がる白背景を自動透過する安全フィルタ
   * （すでに透過PNGの場合は何もしないため高速・無劣化）
   */
  function stripOuterWhiteBgIfOpaque(srcCanvas) {
    const w = srcCanvas.width, h = srcCanvas.height;
    if (w < 2 || h < 2) return srcCanvas;
    const g = srcCanvas.getContext('2d', { willReadFrequently: true });
    let imgData;
    try {
      imgData = g.getImageData(0, 0, w, h);
    } catch (_) {
      return srcCanvas;
    }
    const d = imgData.data;
    const isNearWhite = (idx) => d[idx + 3] > 235 && d[idx] >= 242 && d[idx + 1] >= 242 && d[idx + 2] >= 242;
    const corners = [0, (w - 1) * 4, ((h - 1) * w) * 4, (w * h - 1) * 4];
    if (!corners.every(isNearWhite)) return srcCanvas;

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    const enqueue = (x, y) => {
      const p = y * w + x;
      if (visited[p]) return;
      const i = p * 4;
      if (d[i + 3] < 16 || (d[i] >= 236 && d[i + 1] >= 236 && d[i + 2] >= 236)) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };
    for (let x = 0; x < w; x++) { enqueue(x, 0); enqueue(x, h - 1); }
    for (let y = 0; y < h; y++) { enqueue(0, y); enqueue(w - 1, y); }

    while (head < tail) {
      const p = queue[head++];
      d[p * 4 + 3] = 0;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) enqueue(x - 1, y);
      if (x < w - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < h - 1) enqueue(x, y + 1);
    }
    g.putImageData(imgData, 0, 0);
    return srcCanvas;
  }

  function getCleanSpriteCanvas(url, img, targetSize = SHEET_SIZE) {
    if (!img) return null;
    const key = `${url}|${targetSize}`;
    if (assets.cleanImages[key]) return assets.cleanImages[key];
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const c = document.createElement('canvas');
    c.width = targetSize;
    c.height = targetSize;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = iw > targetSize;
    if (g.imageSmoothingEnabled) g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, iw, ih, 0, 0, targetSize, targetSize);
    stripOuterWhiteBgIfOpaque(c);
    assets.cleanImages[key] = c;
    return c;
  }

  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    if (assets.images[url]) return Promise.resolve(assets.images[url]);
    if (assets.imagePromises[url]) return assets.imagePromises[url];

    const p = new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        assets.images[url] = img;
        assets.paperdollCache = {};
        assets.paperdollFront = {};
        assets.tileCellCache = {};
        if (state.ui.activeModal === 'modal-status') renderStatusModal();
        else if (state.ui.activeModal === 'modal-party') renderPartyModal();
        else if (state.ui.activeModal === 'modal-profile') renderProfileModal();
        resolve(img);
      };
      img.onerror = () => {
        assets.images[url] = null;
        resolve(null);
      };
      img.src = withCacheBust(url);
    });
    assets.imagePromises[url] = p;
    return p;
  }

  function resolvePaperdollLayerUrl(refKey) {
    if (!refKey) return '';
    const dict = state.game?.assets?.paperdoll || {};
    const raw = dict[refKey] || refKey;
    return resolveAssetUrl(raw);
  }

  function buildEffectiveAppearance(baseAppearance = {}, equipment = {}) {
    const out = { ...(baseAppearance || {}) };
    const itemsDb = state.game?.databases?.items || {};
    const equipSlots = ['back', 'legs', 'armor', 'head', 'shield', 'weapon'];
    equipSlots.forEach(slot => {
      const itemId = equipment && equipment[slot];
      if (itemId && itemsDb[itemId] && itemsDb[itemId].layerSprite) {
        out[slot] = itemsDb[itemId].layerSprite;
      }
    });
    return out;
  }

  function getPaperDollSheet(appearance = {}, equipment = {}) {
    const eff = buildEffectiveAppearance(appearance, equipment);
    const slots = ['back', 'body', 'face', 'hair', 'legs', 'armor', 'head', 'shield', 'weapon'];
    const urls = {};
    const sigParts = [];
    slots.forEach(s => {
      const u = eff[s] ? resolvePaperdollLayerUrl(eff[s]) : '';
      urls[s] = u;
      if (u) {
        sigParts.push(`${s}:${u}`);
        if (assets.images[u] === undefined) loadImage(u);
      }
    });
    const sig = sigParts.join('|');
    if (!sig) return null;
    if (assets.paperdollCache[sig]) return assets.paperdollCache[sig];

    const c = document.createElement('canvas');
    c.width = SHEET_SIZE;
    c.height = SHEET_SIZE;
    const g = c.getContext('2d');
    const splitY = Math.round(SHEET_SIZE * 0.75); // 上3行(正面・左・右) / 下1行(背面)

    const frontOrder = ['back', 'body', 'face', 'hair', 'legs', 'armor', 'head', 'shield', 'weapon'];
    const backOrder  = ['weapon', 'shield', 'body', 'face', 'hair', 'legs', 'armor', 'back', 'head'];

    let drewAny = false;
    frontOrder.forEach(slot => {
      const u = urls[slot];
      const img = u ? assets.images[u] : null;
      if (img) {
        const layerCanvas = getCleanSpriteCanvas(u, img, SHEET_SIZE);
        g.drawImage(layerCanvas, 0, 0, SHEET_SIZE, splitY, 0, 0, SHEET_SIZE, splitY);
        drewAny = true;
      }
    });
    backOrder.forEach(slot => {
      const u = urls[slot];
      const img = u ? assets.images[u] : null;
      if (img) {
        const layerCanvas = getCleanSpriteCanvas(u, img, SHEET_SIZE);
        g.drawImage(layerCanvas, 0, splitY, SHEET_SIZE, SHEET_SIZE - splitY, 0, splitY, SHEET_SIZE, SHEET_SIZE - splitY);
        drewAny = true;
      }
    });

    if (drewAny) {
      assets.paperdollCache[sig] = c;
      return c;
    }
    return null;
  }

  function getPaperDollFrontFrame(appearance = {}, equipment = {}) {
    const sheet = getPaperDollSheet(appearance, equipment);
    if (!sheet) return null;
    const cellW = sheet.width / 4;
    const cellH = sheet.height / 4;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = cellW > 128;
    g.drawImage(sheet, 0, 0, cellW, cellH, 0, 0, 128, 128);
    return c;
  }

  function preloadGameAssets(game) {
    assets.tilesets = {};
    assets.tileCellCache = {};
    assets.cleanImages = {};
    assets.paperdollCache = {};
    assets.paperdollFront = {};
    assets.portraitCache = {};

    const a = game.assets || {};
    Object.entries(a.tilesets || {}).forEach(([id, def]) => {
      const url = resolveAssetUrl(def.url);
      assets.tilesets[id] = {
        url,
        tileSize: def.tileSize || 48,
        cols: def.cols || 4,
        rows: def.rows || null,
        img: null
      };
      loadImage(url).then(img => {
        if (assets.tilesets[id]) assets.tilesets[id].img = img;
      });
    });

    Object.values(a.paperdoll || {}).forEach(rel => loadImage(resolveAssetUrl(rel)));

    Object.values(a.portraits || {}).forEach(def => {
      if (typeof def === 'string') loadImage(resolveAssetUrl(def));
      else if (def?.url) loadImage(resolveAssetUrl(def.url));
      else if (Array.isArray(def?.layers)) def.layers.forEach(l => loadImage(resolveAssetUrl(l)));
    });

    Object.values(game.databases?.enemies || {}).forEach(en => {
      if (en.renderType !== 'paperdoll' && en.sprite?.url) {
        loadImage(resolveAssetUrl(en.sprite.url));
      }
    });

    audio.configure(a.audio || {});
    if (state.battle.renderer) {
      state.battle.renderer.configure({
        resolveUrl: resolveAssetUrl,
        effects: a.effects || {}
      });
    }
  }

  // =========================================================================
  // 6. $ref 再帰外部JSONローダー ＆ 無限ネスト・ワールドツリー展開
  // =========================================================================
  async function resolveRefs(node, baseUrl, depth = 0) {
    if (depth > 16 || node === null || typeof node !== 'object') return node;

    if (Array.isArray(node)) {
      const out = [];
      for (const item of node) out.push(await resolveRefs(item, baseUrl, depth + 1));
      return out;
    }

    let working = { ...node };
    if (typeof working.$ref === 'string') {
      const refUrl = joinUrl(baseUrl, working.$ref);
      const res = await fetch(refUrl, { mode: 'cors' });
      if (!res.ok) throw new Error(t('errExternalRef', { status: res.status, url: refUrl }));
      const loaded = await res.json();
      const resolvedLoaded = await resolveRefs(loaded, refUrl, depth + 1);
      delete working.$ref;
      if (resolvedLoaded && typeof resolvedLoaded === 'object' && !Array.isArray(resolvedLoaded)) {
        working = { ...resolvedLoaded, ...working };
      } else {
        return resolvedLoaded;
      }
    }

    for (const k of Object.keys(working)) {
      working[k] = await resolveRefs(working[k], baseUrl, depth + 1);
    }
    return working;
  }

  function compileWorldTree(rootNode) {
    state.mapRegistry = {};
    state.waypointRegistry = {};

    function walk(mapNode, parentId, entryOnParent, returnToParent, ancestors) {
      if (!mapNode || !mapNode.id) throw new Error(t('errMissingMapId'));
      const id = mapNode.id;
      const grid = Array.isArray(mapNode.grid) ? mapNode.grid : [];
      const height = mapNode.height || grid.length;
      const width = mapNode.width || (grid[0] ? grid[0].length : 0);

      const childrenEntries = [];
      const rawChildren = Array.isArray(mapNode.children) ? mapNode.children : [];

      const record = {
        ...mapNode,
        width,
        height,
        parentId: parentId || null,
        entryOnParent: entryOnParent || null,
        returnToParent: returnToParent || null,
        ancestors: [...ancestors],
        childrenEntries
      };
      state.mapRegistry[id] = record;

      (mapNode.waypoints || []).forEach(wp => {
        if (!wp.id) return;
        state.waypointRegistry[wp.id] = {
          ...wp,
          mapId: id,
          mapName: mapNode.name || id
        };
        if (wp.unlockedByDefault) state.player.unlockedWaypoints[wp.id] = true;
      });

      rawChildren.forEach(child => {
        if (!child || !child.map) return;
        const childMap = child.map;
        const entry = child.entryOnParent || null;
        const ret = child.returnToParent || (entry ? { x: entry.x, y: entry.y, dir: 'down' } : { x: 1, y: 1, dir: 'down' });
        if (entry) {
          childrenEntries.push({ ...entry, targetMapId: childMap.id });
        }
        walk(childMap, id, entry, ret, [...ancestors, id]);
      });
    }

    walk(rootNode, null, null, null, []);
  }

  function getCurrentMap() {
    return state.mapRegistry[state.currentMapId] || null;
  }

  // =========================================================================
  // 7. ポータブル冒険者プロフィール（別ゲーム間 キャラ・仲間・装備引継ぎ）
  // =========================================================================
  function buildPortableProfile() {
    const allMembers = [...state.player.party, ...state.player.roster];
    const itemsDb = state.game?.databases?.items || {};
    const skillsDb = state.game?.databases?.skills || {};
    const statusesDb = state.game?.databases?.statuses || {};
    const assetsDef = state.game?.assets || {};

    const embeddedItems = {};
    const embeddedSkills = {};
    const embeddedStatuses = {};
    const embeddedPaperdoll = {};
    const embeddedPortraits = {};
    const embeddedEffects = {};
    const embeddedAudio = {};

    const collectPaperdollKey = (key) => {
      if (!key) return;
      const raw = assetsDef.paperdoll?.[key] || key;
      const absUrl = resolveAssetUrl(raw);
      if (absUrl) embeddedPaperdoll[key] = absUrl;
    };

    const collectItem = (itemId) => {
      if (!itemId || embeddedItems[itemId]) return;
      const def = itemsDb[itemId];
      if (!def) return;
      embeddedItems[itemId] = deepClone(def);
      if (def.layerSprite) collectPaperdollKey(def.layerSprite);
      if (def.teachesSkill) collectSkill(def.teachesSkill);
      if (Array.isArray(def.cureStatuses)) {
        def.cureStatuses.forEach(sid => {
          if (statusesDb[sid]) embeddedStatuses[sid] = deepClone(statusesDb[sid]);
        });
      }
    };

    const collectSkill = (skId) => {
      if (!skId || embeddedSkills[skId]) return;
      const def = skillsDb[skId];
      if (!def) return;
      embeddedSkills[skId] = deepClone(def);
      if (def.applyStatus?.id && statusesDb[def.applyStatus.id]) {
        embeddedStatuses[def.applyStatus.id] = deepClone(statusesDb[def.applyStatus.id]);
      }
      if (Array.isArray(def.cureStatuses)) {
        def.cureStatuses.forEach(sid => {
          if (statusesDb[sid]) embeddedStatuses[sid] = deepClone(statusesDb[sid]);
        });
      }
      if (def.effectGif && assetsDef.effects?.[def.effectGif]) {
        const fx = deepClone(assetsDef.effects[def.effectGif]);
        if (typeof fx === 'string') {
          embeddedEffects[def.effectGif] = resolveAssetUrl(fx);
        } else if (fx && fx.url) {
          fx.url = resolveAssetUrl(fx.url);
          embeddedEffects[def.effectGif] = fx;
        }
      }
      if (def.se && assetsDef.audio?.[def.se]) {
        embeddedAudio[def.se] = resolveAssetUrl(assetsDef.audio[def.se]);
      }
    };

    allMembers.forEach(m => {
      Object.values(m.appearance || {}).forEach(collectPaperdollKey);
      Object.values(m.equipment || {}).forEach(collectItem);
      (m.skills || []).forEach(collectSkill);

      if (typeof m.portrait === 'string' && assetsDef.portraits?.[m.portrait]) {
        const pDef = deepClone(assetsDef.portraits[m.portrait]);
        if (typeof pDef === 'string') {
          embeddedPortraits[m.portrait] = resolveAssetUrl(pDef);
        } else if (pDef && typeof pDef === 'object') {
          if (pDef.url) pDef.url = resolveAssetUrl(pDef.url);
          if (Array.isArray(pDef.layers)) pDef.layers = pDef.layers.map(resolveAssetUrl);
          embeddedPortraits[m.portrait] = pDef;
        }
      }
    });

    state.player.inventory.forEach(inv => collectItem(inv.id));

    // 関連する多言語辞書(i18n)も同梱して別ゲームへ持ち越し可能にする
    const embeddedI18n = {};
    const gameI18n = state.game?.i18n || {};
    const textKeysToCarry = new Set();
    allMembers.forEach(m => { if (typeof m.name === 'string') textKeysToCarry.add(m.name); });
    Object.values(embeddedItems).forEach(x => { if (typeof x?.name === 'string') textKeysToCarry.add(x.name); });
    Object.values(embeddedSkills).forEach(x => { if (typeof x?.name === 'string') textKeysToCarry.add(x.name); });
    Object.values(embeddedStatuses).forEach(x => { if (typeof x?.name === 'string') textKeysToCarry.add(x.name); });
    Object.entries(gameI18n).forEach(([langCode, dict]) => {
      if (!dict || typeof dict !== 'object') return;
      const picked = {};
      textKeysToCarry.forEach(k => { if (typeof dict[k] === 'string') picked[k] = dict[k]; });
      if (Object.keys(picked).length > 0) embeddedI18n[langCode] = picked;
    });

    // バトル一時状態異常は持ち越さずクリーンに書き出す
    const cleanMember = (m) => {
      const c = deepClone(m);
      c.statuses = [];
      return c;
    };

    return {
      schema: PROFILE_SCHEMA,
      engineVersion: '1.5.0',
      exportedAt: new Date().toISOString(),
      originTitle: getBaseText(state.game?.meta?.title) || 'Unknown RPG',
      profile: {
        gold: state.player.gold,
        sp: state.player.sp,
        party: state.player.party.map(cleanMember),
        roster: state.player.roster.map(cleanMember),
        inventory: deepClone(state.player.inventory)
      },
      embeddedDefs: {
        items: embeddedItems,
        skills: embeddedSkills,
        statuses: embeddedStatuses,
        i18n: embeddedI18n,
        assets: {
          paperdoll: embeddedPaperdoll,
          portraits: embeddedPortraits,
          effects: embeddedEffects,
          audio: embeddedAudio
        }
      }
    };
  }

  /**
   * 外部プロフィールJSONを現在のゲームへ安全に統合・反映する
   * ・別ゲームに未定義の装備・スキル・状態異常・画像URLを embeddedDefs から自動補完
   * ・ストーリー進行（flags/vars/マップ座標）は一切破壊しない
   */
  function importPortableProfile(rawObj, opts = {}) {
    if (!rawObj || typeof rawObj !== 'object') {
      throw new Error(t('errInvalidProfile'));
    }
    if (rawObj.schema !== PROFILE_SCHEMA && !rawObj.profile) {
      throw new Error(t('errUnsupportedSchema', { schema: PROFILE_SCHEMA }));
    }
    if (state.game?.meta?.allowProfileImport === false) {
      throw new Error(t('errImportForbidden'));
    }

    const rules = state.game?.meta?.profileImportRules || {};
    const prof = rawObj.profile || {};
    const emb = rawObj.embeddedDefs || {};

    const importHero  = opts.importHero !== false;
    const importParty = opts.importParty !== false;
    const importItems = opts.importItems !== false;
    const importGold  = (opts.importGold !== false) && (rules.keepGold !== false);

    // 1. 不足しているデータベース定義（アイテム・スキル・状態異常）を現在ゲームへ安全マージ
    if (!state.game.databases) state.game.databases = {};
    if (!state.game.databases.items) state.game.databases.items = {};
    if (!state.game.databases.skills) state.game.databases.skills = {};
    if (!state.game.databases.statuses) state.game.databases.statuses = {};
    if (!state.game.assets) state.game.assets = {};
    if (!state.game.assets.paperdoll) state.game.assets.paperdoll = {};
    if (!state.game.assets.portraits) state.game.assets.portraits = {};
    if (!state.game.assets.effects) state.game.assets.effects = {};
    if (!state.game.assets.audio) state.game.assets.audio = {};

    const mergeMissing = (target, source) => {
      if (!source || typeof source !== 'object') return;
      Object.entries(source).forEach(([k, v]) => {
        if (target[k] === undefined) target[k] = deepClone(v);
      });
    };

    mergeMissing(state.game.databases.items, emb.items);
    mergeMissing(state.game.databases.skills, emb.skills);
    mergeMissing(state.game.databases.statuses, emb.statuses);
    if (emb.i18n && typeof emb.i18n === 'object') {
      if (!state.game.i18n) state.game.i18n = {};
      Object.entries(emb.i18n).forEach(([langCode, dict]) => {
        if (!state.game.i18n[langCode]) state.game.i18n[langCode] = {};
        mergeMissing(state.game.i18n[langCode], dict);
      });
    }

    const embAssets = emb.assets || {};
    mergeMissing(state.game.assets.paperdoll, embAssets.paperdoll);
    mergeMissing(state.game.assets.portraits, embAssets.portraits);
    mergeMissing(state.game.assets.effects, embAssets.effects);
    mergeMissing(state.game.assets.audio, embAssets.audio);

    // 追加された外部画像・エフェクト・音声を即座にプリロード
    Object.values(embAssets.paperdoll || {}).forEach(u => loadImage(resolveAssetUrl(u)));
    Object.values(embAssets.portraits || {}).forEach(def => {
      if (typeof def === 'string') loadImage(resolveAssetUrl(def));
      else if (def?.url) loadImage(resolveAssetUrl(def.url));
      else if (Array.isArray(def?.layers)) def.layers.forEach(l => loadImage(resolveAssetUrl(l)));
    });
    if (embAssets.audio) audio.registerEntries(embAssets.audio);
    if (state.battle.renderer && embAssets.effects && Object.keys(embAssets.effects).length > 0) {
      state.battle.renderer.configure({
        resolveUrl: resolveAssetUrl,
        effects: state.game.assets.effects
      });
    }
    assets.paperdollCache = {};
    assets.paperdollFront = {};

    // ステータス上限ルールがあれば適用
    const capMemberStats = (m) => {
      const cap = Number(rules.maxStatCap);
      if (cap > 0 && m.stats) {
        ['atk', 'def', 'matk', 'mdef', 'spd'].forEach(k => {
          if (typeof m.stats[k] === 'number') m.stats[k] = Math.min(cap, m.stats[k]);
        });
      }
      m.statuses = [];
      return m;
    };

    const incomingParty = Array.isArray(prof.party) ? prof.party.map(m => capMemberStats(deepClone(m))) : [];
    const incomingRoster = Array.isArray(prof.roster) ? prof.roster.map(m => capMemberStats(deepClone(m))) : [];

    // 2. 主人公の反映
    if (importHero && incomingParty.length > 0) {
      const curHero = getHero();
      const newHero = incomingParty[0];
      if (!importItems && curHero) {
        newHero.equipment = deepClone(curHero.equipment || {});
      }
      state.player.party[0] = newHero;
    } else if (!importHero && importItems && incomingParty.length > 0 && getHero()) {
      getHero().equipment = deepClone(incomingParty[0].equipment || {});
    }

    // 3. 仲間・待機メンバーの反映
    if (importParty) {
      const curHero = getHero();
      const companions = incomingParty.slice(1, 4);
      state.player.party = curHero ? [curHero, ...companions] : incomingParty.slice(0, 4);
      state.player.roster = incomingRoster;
    }

    // 4. 所持アイテムの反映
    if (importItems && Array.isArray(prof.inventory)) {
      state.player.inventory = deepClone(prof.inventory);
    }

    // 5. 所持金・SPの反映
    if (importGold) {
      if (typeof prof.gold === 'number') state.player.gold = Math.max(0, Math.floor(prof.gold));
      if (typeof prof.sp === 'number') state.player.sp = Math.max(0, Math.floor(prof.sp));
    }

    updateHud();
  }

  // =========================================================================
  // 8. 条件評価（フラグ・変数・所持品）＆ テキストテンプレート展開
  // =========================================================================
  function getInventoryQty(itemId) {
    const slot = state.player.inventory.find(i => i.id === itemId);
    return slot ? slot.qty : 0;
  }

  function evaluateCondition(cond) {
    if (!cond || typeof cond !== 'object') return true;

    if (typeof cond.flag === 'string') {
      const expected = cond.equals !== undefined ? cond.equals : true;
      if (Boolean(state.player.flags[cond.flag]) !== Boolean(expected)) return false;
    }
    if (cond.flags && typeof cond.flags === 'object') {
      for (const [k, v] of Object.entries(cond.flags)) {
        if (Boolean(state.player.flags[k]) !== Boolean(v)) return false;
      }
    }
    if (cond.varsGte && typeof cond.varsGte === 'object') {
      for (const [k, v] of Object.entries(cond.varsGte)) {
        if (Number(state.player.vars[k] || 0) < Number(v)) return false;
      }
    }
    if (cond.varsLte && typeof cond.varsLte === 'object') {
      for (const [k, v] of Object.entries(cond.varsLte)) {
        if (Number(state.player.vars[k] || 0) > Number(v)) return false;
      }
    }
    if (cond.varsEq && typeof cond.varsEq === 'object') {
      for (const [k, v] of Object.entries(cond.varsEq)) {
        if (state.player.vars[k] !== v) return false;
      }
    }
    if (cond.hasItem) {
      const list = Array.isArray(cond.hasItem) ? cond.hasItem : [cond.hasItem];
      for (const itemId of list) {
        if (getInventoryQty(itemId) <= 0) return false;
      }
    }
    return true;
  }

  function interpolateRaw(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, expr) => {
      const key = expr.trim();
      if (key === 'gold') return String(state.player.gold);
      if (key === 'sp') return String(state.player.sp);
      if (key === 'player.name') return locText(getHero()?.name, t('heroDefaultName'));
      if (key.startsWith('vars.')) return String(state.player.vars[key.slice(5)] ?? 0);
      if (key.startsWith('flags.')) return String(Boolean(state.player.flags[key.slice(6)]));
      return '';
    });
  }

  function interpolateText(val) {
    return interpolateRaw(locText(val, ''));
  }

  function resolveNpcState(npcDef) {
    const base = npcDef.defaultState || {};
    const baseAppearance = base.appearance || npcDef.appearance || {};
    const basePortrait = base.portrait !== undefined ? base.portrait : (npcDef.portrait || null);
    const baseExpression = base.expression || npcDef.expression || 'normal';
    const baseVisible = base.visible !== undefined ? base.visible : true;
    const baseEvents = npcDef.events || [];

    if (Array.isArray(npcDef.states) && npcDef.states.length > 0) {
      for (const st of npcDef.states) {
        if (evaluateCondition(st.when || st.condition)) {
          return {
            visible: st.visible !== undefined ? st.visible : baseVisible,
            appearance: st.appearance ? { ...baseAppearance, ...st.appearance } : baseAppearance,
            portrait: st.portrait !== undefined ? st.portrait : basePortrait,
            expression: st.expression || baseExpression,
            events: Array.isArray(st.events) ? st.events : baseEvents
          };
        }
      }
    }

    return {
      visible: baseVisible,
      appearance: baseAppearance,
      portrait: basePortrait,
      expression: baseExpression,
      events: baseEvents
    };
  }

  // =========================================================================
  // 9. ステータス計算・インベントリ・装備
  // =========================================================================
  function getHero() {
    return state.player.party[0] || null;
  }

  function computeActorStats(actor) {
    const base = actor.stats || {};
    const itemsDb = state.game?.databases?.items || {};
    const out = {
      hp: actor.hp ?? base.hp ?? 100,
      maxHp: actor.maxHp ?? base.maxHp ?? base.hp ?? 100,
      mp: actor.mp ?? base.mp ?? 30,
      maxMp: actor.maxMp ?? base.maxMp ?? base.mp ?? 30,
      atk: Number(base.atk) || 10,
      def: Number(base.def) || 5,
      matk: Number(base.matk) || 10,
      mdef: Number(base.mdef) || 5,
      spd: Number(base.spd) || 10
    };

    Object.values(actor.equipment || {}).forEach(itemId => {
      const it = itemId && itemsDb[itemId];
      if (!it || !it.stats) return;
      if (it.stats.atk) out.atk += Number(it.stats.atk);
      if (it.stats.def) out.def += Number(it.stats.def);
      if (it.stats.matk) out.matk += Number(it.stats.matk);
      if (it.stats.mdef) out.mdef += Number(it.stats.mdef);
      if (it.stats.spd) out.spd += Number(it.stats.spd);
      if (it.stats.maxHp) out.maxHp += Number(it.stats.maxHp);
      if (it.stats.maxMp) out.maxMp += Number(it.stats.maxMp);
    });

    const statusesDb = state.game?.databases?.statuses || {};
    (actor.statuses || []).forEach(st => {
      const def = statusesDb[st.id];
      if (def && def.statMod) {
        if (def.statMod.atk) out.atk = Math.floor(out.atk * def.statMod.atk);
        if (def.statMod.def) out.def = Math.floor(out.def * def.statMod.def);
        if (def.statMod.matk) out.matk = Math.floor(out.matk * def.statMod.matk);
      }
    });

    return out;
  }

  function addItem(itemId, qty = 1) {
    if (!itemId || qty <= 0) return;
    const slot = state.player.inventory.find(i => i.id === itemId);
    if (slot) slot.qty += qty;
    else state.player.inventory.push({ id: itemId, qty });
  }

  function removeItem(itemId, qty = 1) {
    const idx = state.player.inventory.findIndex(i => i.id === itemId);
    if (idx < 0) return false;
    if (state.player.inventory[idx].qty < qty) return false;
    state.player.inventory[idx].qty -= qty;
    if (state.player.inventory[idx].qty <= 0) state.player.inventory.splice(idx, 1);
    return true;
  }

  function equipItem(actor, slot, itemId) {
    if (!actor) return;
    if (!actor.equipment) actor.equipment = {};
    const prev = actor.equipment[slot] || null;
    const next = itemId || null;
    if (prev === next) return;
    if (prev) addItem(prev, 1);
    if (next) {
      if (!removeItem(next, 1)) {
        if (prev) removeItem(prev, 1);
        return;
      }
      actor.equipment[slot] = next;
    } else {
      actor.equipment[slot] = null;
    }
    const st = computeActorStats(actor);
    if (typeof actor.hp === 'number') actor.hp = Math.min(actor.hp, st.maxHp);
    if (typeof actor.mp === 'number') actor.mp = Math.min(actor.mp, st.maxMp);
    updateHud();
  }

  function healPartyAll() {
    state.player.party.forEach(m => {
      const st = computeActorStats(m);
      m.hp = st.maxHp;
      m.mp = st.maxMp;
      m.statuses = [];
    });
    updateHud();
  }

  // =========================================================================
  // 9.5 魔法・スキル習熟度 ＆ 魔導書習得 ＆ 仲間見取り習得システム
  // =========================================================================
  function ensureActorSkillMeta(actor) {
    if (!actor) return;
    if (!Array.isArray(actor.skills)) actor.skills = [];
    if (!actor.skillMastery || typeof actor.skillMastery !== 'object') actor.skillMastery = {};
    if (!actor.skillObserve || typeof actor.skillObserve !== 'object') actor.skillObserve = {};
  }

  function isBookItem(def) {
    return Boolean(def && (def.type === 'book' || def.type === 'skillbook' || def.teachesSkill));
  }

  function classifySkillCategory(sk) {
    if (!sk) return 'attack';
    if (sk.effectType === 'heal' || sk.target === 'allyAll' || sk.target === 'allySingle') return 'heal';
    if (sk.category === 'skill') return 'skill';
    return 'attack';
  }

  function getSkillTargetShort(sk) {
    if (!sk) return '';
    if (sk.target === 'enemyAll') return t('targetEnemyAll');
    if (sk.target === 'allyAll') return t('targetAllyAll');
    if (sk.target === 'allySingle') return t('targetAllySingle');
    return t('targetSingle');
  }

  function getSkillMasteryInfo(actor, skillId) {
    ensureActorSkillMeta(actor);
    const uses = Math.max(0, Math.floor(Number(actor.skillMastery[skillId]) || 0));
    let cur = SKILL_MASTERY_TABLE[0];
    let next = SKILL_MASTERY_TABLE[1] || null;
    for (let i = 0; i < SKILL_MASTERY_TABLE.length; i++) {
      if (uses >= SKILL_MASTERY_TABLE[i].uses) {
        cur = SKILL_MASTERY_TABLE[i];
        next = SKILL_MASTERY_TABLE[i + 1] || null;
      } else {
        break;
      }
    }
    const progress = next
      ? clamp((uses - cur.uses) / Math.max(1, next.uses - cur.uses), 0, 1)
      : 1;
    return {
      lv: cur.lv,
      uses,
      mult: cur.mult,
      percent: Math.round(cur.mult * 100),
      magicLv: cur.magicLv,
      title: locText(cur.title),
      isMax: !next,
      nextUses: next ? next.uses : null,
      remaining: next ? Math.max(0, next.uses - uses) : 0,
      progress
    };
  }

  function recordSkillUse(actor, skillId) {
    ensureActorSkillMeta(actor);
    const before = getSkillMasteryInfo(actor, skillId);
    actor.skillMastery[skillId] = before.uses + 1;
    const after = getSkillMasteryInfo(actor, skillId);
    return { before, after, leveledUp: after.lv > before.lv };
  }

  function learnSkillForActor(actor, skillId, initialUses = 0) {
    if (!actor || !skillId) return false;
    ensureActorSkillMeta(actor);
    if (actor.skills.includes(skillId)) return false;
    actor.skills.push(skillId);
    if (actor.skillMastery[skillId] === undefined) {
      actor.skillMastery[skillId] = Math.max(0, Math.floor(Number(initialUses) || 0));
    }
    if (actor.skillObserve[skillId]) delete actor.skillObserve[skillId];
    return true;
  }

  function getObserveRange(skillDef) {
    const minRaw = skillDef?.observeMin ?? state.game?.meta?.observeLearnMin ?? OBSERVE_LEARN_MIN_DEFAULT;
    const maxRaw = skillDef?.observeMax ?? state.game?.meta?.observeLearnMax ?? OBSERVE_LEARN_MAX_DEFAULT;
    const min = Math.max(1, Math.floor(Number(minRaw) || OBSERVE_LEARN_MIN_DEFAULT));
    const max = Math.max(min, Math.floor(Number(maxRaw) || OBSERVE_LEARN_MAX_DEFAULT));
    return { min, max };
  }

  function getObserveMinCasterLv(skillDef) {
    const raw = skillDef?.observeMinCasterLv ?? state.game?.meta?.observeLearnMinCasterLv ?? OBSERVE_LEARN_MIN_CASTER_LV_DEFAULT;
    return Math.max(1, Math.floor(Number(raw) || OBSERVE_LEARN_MIN_CASTER_LV_DEFAULT));
  }

  function rollUniqueObserveTarget(skillId, min, max) {
    const usedTargets = new Set();
    [...state.player.party, ...state.player.roster].forEach(m => {
      const tVal = m?.skillObserve?.[skillId]?.target;
      if (typeof tVal === 'number') usedTargets.add(tVal);
    });
    const span = max - min + 1;
    let picked = min + Math.floor(Math.random() * span);
    if (span > 1) {
      for (let tries = 0; tries < 24 && usedTargets.has(picked); tries++) {
        picked = min + Math.floor(Math.random() * span);
      }
    }
    return picked;
  }

  function processAllyObservation(caster, skillId, skillDef, casterLv = null) {
    if (!caster || !skillId || !skillDef || skillDef.learnableByWatch === false) return [];
    const effectiveCasterLv = casterLv !== null ? Number(casterLv) : getSkillMasteryInfo(caster, skillId).lv;
    if (effectiveCasterLv < getObserveMinCasterLv(skillDef)) return [];
    const results = [];
    const { min, max } = getObserveRange(skillDef);

    state.player.party.forEach(m => {
      if (!m || m.id === caster.id || m.hp <= 0) return;
      ensureActorSkillMeta(m);
      if (m.skills.includes(skillId)) return;

      if (!m.skillObserve[skillId] || typeof m.skillObserve[skillId].target !== 'number') {
        m.skillObserve[skillId] = {
          count: 0,
          target: rollUniqueObserveTarget(skillId, min, max)
        };
      }
      const obs = m.skillObserve[skillId];
      obs.count = (Number(obs.count) || 0) + 1;

      if (obs.count >= obs.target) {
        learnSkillForActor(m, skillId, 0);
        results.push({ type: 'learned', member: m, count: obs.count });
      } else if (obs.count === 1) {
        results.push({ type: 'started', member: m, count: 1 });
      }
    });
    return results;
  }

  function getObserveStageInfo(obs) {
    const count = Number(obs?.count) || 0;
    const target = Math.max(1, Number(obs?.target) || 40);
    const ratio = clamp(count / target, 0, 0.98);
    if (ratio >= 0.8) return { label: t('obsStage4'), color: '#fbbf24', ratio };
    if (ratio >= 0.5) return { label: t('obsStage3'), color: '#4ade80', ratio };
    if (ratio >= 0.25) return { label: t('obsStage2'), color: '#38bdf8', ratio };
    return { label: t('obsStage1'), color: '#94a3b8', ratio };
  }

  function getMasteryBadgeColor(lv) {
    if (lv >= 10) return '#fbbf24';
    if (lv >= 7) return '#c084fc';
    if (lv >= 5) return '#4ade80';
    if (lv >= 3) return '#38bdf8';
    return '#94a3b8';
  }

  function injectV16Styles() {
    if (document.getElementById('rpg-v16-styles')) return;
    const style = document.createElement('style');
    style.id = 'rpg-v16-styles';
    style.textContent = `
      #battle-subcmds.show { flex-direction:column; align-items:stretch; }
      .subcmd-toolbar { display:flex; flex-wrap:wrap; gap:4px; align-items:center; justify-content:space-between; margin-bottom:6px; padding-bottom:5px; border-bottom:1px solid rgba(148,163,184,0.22); width:100%; }
      .subcmd-tabs { display:flex; flex-wrap:wrap; gap:4px; align-items:center; }
      .subcmd-tab { background:#0f172a; color:#cbd5e1; border:1px solid #334155; border-radius:6px; padding:3px 8px; font-size:11px; cursor:pointer; font-weight:700; }
      .subcmd-tab.active { background:#1e3a5f; color:#fbbf24; border-color:#fbbf24; }
      .subcmd-sort { background:#1e293b; color:#7dd3fc; border:1px solid #475569; border-radius:6px; padding:3px 7px; font-size:10.5px; cursor:pointer; }
      .subcmd-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px; max-height:148px; overflow-y:auto; width:100%; padding-right:2px; }
      @media (max-width:520px) { .subcmd-grid { grid-template-columns:1fr; } }
      .skill-cmd-btn { display:flex; flex-direction:column; gap:2px; text-align:left; background:#0f172a; color:#f8fafc; border:1px solid #334155; border-radius:7px; padding:6px 8px; cursor:pointer; transition:border-color .15s, background .15s; }
      .skill-cmd-btn:hover:not(:disabled) { border-color:#fbbf24; background:#1e293b; }
      .skill-cmd-btn:disabled { opacity:0.48; cursor:not-allowed; }
      .skill-cmd-top { display:flex; justify-content:space-between; align-items:center; gap:4px; font-size:12px; font-weight:700; }
      .skill-cmd-meta { display:flex; justify-content:space-between; align-items:center; gap:4px; font-size:10.5px; color:#94a3b8; }
      .skill-tag { font-size:9.5px; padding:1px 4px; border-radius:4px; background:rgba(56,189,248,0.16); color:#7dd3fc; font-weight:700; white-space:nowrap; }
      .skill-lv-badge { font-size:10px; font-weight:700; }
      .status-subtabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; }
      .status-subtab { flex:1; min-width:90px; background:#0f172a; color:#cbd5e1; border:1px solid #334155; border-radius:7px; padding:6px 8px; font-size:12px; font-weight:700; cursor:pointer; text-align:center; }
      .status-subtab.active { background:#1e293b; color:#fbbf24; border-color:#fbbf24; box-shadow:0 0 8px rgba(251,191,36,0.2); }
      .scroll-list-box { max-height:245px; overflow-y:auto; padding-right:3px; display:flex; flex-direction:column; gap:6px; }
      .mastery-card { background:#070d1c; border:1px solid #334155; border-radius:7px; padding:7px 9px; font-size:12px; }
      .mastery-bar-track { height:5px; background:#1e293b; border-radius:999px; overflow:hidden; margin-top:4px; }
      .mastery-bar-fill { height:100%; border-radius:999px; transition:width .2s; }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 10. 上半身立ち絵（バストアップ）＆ ダイアログシステム
  // =========================================================================
  async function renderPortraitIntoSlot(slotEl, portraitRef, expression = 'normal', fallbackAppearance = null) {
    slotEl.innerHTML = '';
    slotEl.classList.remove('pixel-art');

    const dict = state.game?.assets?.portraits || {};
    let def = null;
    if (typeof portraitRef === 'string') {
      def = dict[portraitRef] || (isAbsoluteUrl(portraitRef) ? { url: portraitRef } : null);
    } else if (portraitRef && typeof portraitRef === 'object') {
      def = portraitRef;
    }

    if (def) {
      if (def.pixelArt) slotEl.classList.add('pixel-art');

      if (Array.isArray(def.layers) && def.layers.length > 0) {
        const imgs = await Promise.all(def.layers.map(l => loadImage(resolveAssetUrl(l))));
        const valid = imgs.filter(Boolean);
        if (valid.length > 0) {
          const cv = document.createElement('canvas');
          cv.width = valid[0].width;
          cv.height = valid[0].height;
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = !def.pixelArt;
          valid.forEach(im => g.drawImage(im, 0, 0, cv.width, cv.height));
          slotEl.appendChild(cv);
          return true;
        }
      }

      const rawUrl = typeof def === 'string' ? def : def.url;
      if (rawUrl) {
        const img = await loadImage(resolveAssetUrl(rawUrl));
        if (img) {
          const cols = Number(def.cols) || 1;
          const rows = Number(def.rows) || 1;
          let col = 0, row = 0;
          if (def.expressions && def.expressions[expression]) {
            [col, row] = def.expressions[expression];
          }
          const cw = Math.floor(img.width / cols);
          const ch = Math.floor(img.height / rows);
          const cv = document.createElement('canvas');
          cv.width = cw;
          cv.height = ch;
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = !def.pixelArt;
          g.drawImage(img, col * cw, row * ch, cw, ch, 0, 0, cw, ch);
          slotEl.appendChild(cv);
          return true;
        }
      }
    }

    if (state.game?.meta?.portraitFallbackToSprite && fallbackAppearance) {
      const spr = getPaperDollFrontFrame(fallbackAppearance);
      if (spr) {
        slotEl.classList.add('pixel-art');
        const cv = document.createElement('canvas');
        cv.width = 64;
        cv.height = 64;
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.imageSmoothingEnabled = true; g.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, 64, 64);
        slotEl.appendChild(cv);
        return true;
      }
    }
    return false;
  }

  async function showDialogStep(opts = {}) {
    const layer = document.getElementById('dialog-layer');
    const portWrap = document.getElementById('dialog-portraits');
    const leftEl = document.getElementById('portrait-left');
    const rightEl = document.getElementById('portrait-right');
    const speakerEl = document.getElementById('dialog-speaker');
    const textEl = document.getElementById('dialog-text');
    const choicesEl = document.getElementById('dialog-choices');
    const hintEl = document.getElementById('dialog-hint');

    const side = opts.portraitSide === 'right' ? 'right' : 'left';
    const keepOpposite = opts.keepOpposite !== false;
    const targetEl = side === 'right' ? rightEl : leftEl;
    const otherEl = side === 'right' ? leftEl : rightEl;

    if (!keepOpposite) {
      otherEl.classList.remove('visible', 'active', 'dimmed', 'flip-x');
      otherEl.innerHTML = '';
    } else if (otherEl.classList.contains('visible')) {
      otherEl.classList.remove('active');
      otherEl.classList.add('dimmed');
    }

    if (opts.portrait === null) {
      targetEl.classList.remove('visible', 'active', 'dimmed', 'flip-x');
      targetEl.innerHTML = '';
    } else if (opts.portrait || opts.fallbackAppearance) {
      const ok = await renderPortraitIntoSlot(targetEl, opts.portrait, opts.expression || 'normal', opts.fallbackAppearance);
      if (ok) {
        targetEl.classList.add('visible', 'active');
        targetEl.classList.remove('dimmed');
        targetEl.classList.toggle('flip-x', !!opts.flipX);
      } else {
        targetEl.classList.remove('visible', 'active', 'dimmed', 'flip-x');
      }
    }

    const anyVisible = leftEl.classList.contains('visible') || rightEl.classList.contains('visible');
    portWrap.classList.toggle('empty', !anyVisible);

    const choices = Array.isArray(opts.choices) ? opts.choices : [];
    const [locSpeaker, locBody, ...locChoiceLabels] = await Promise.all([
      locTextAsync(opts.speaker || '', ''),
      locTextAsync(opts.text || '', ''),
      ...choices.map((ch, idx) => locTextAsync(ch.label, t('choiceFallback', { n: idx + 1 })))
    ]);

    speakerEl.textContent = interpolateRaw(locSpeaker);
    textEl.textContent = interpolateRaw(locBody);
    choicesEl.innerHTML = '';
    hintEl.textContent = t('dialogHint');

    state.dialog.active = true;
    state.dialog.choices = choices;
    layer.classList.add('show');

    return new Promise(resolve => {
      if (choices.length > 0) {
        hintEl.style.display = 'none';
        choices.forEach((ch, idx) => {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';
          btn.textContent = interpolateRaw(locChoiceLabels[idx] || t('choiceFallback', { n: idx + 1 }));
          btn.onclick = (e) => {
            e.stopPropagation();
            state.dialog.choices = [];
            resolve(idx);
          };
          choicesEl.appendChild(btn);
        });
      } else {
        hintEl.style.display = 'block';
        state.dialog.resolveWait = () => {
          state.dialog.resolveWait = null;
          resolve(0);
        };
      }
    });
  }

  function advanceDialog() {
    if (state.dialog.active && state.dialog.resolveWait && state.dialog.choices.length === 0) {
      state.dialog.resolveWait();
    }
  }

  function closeDialogLayer() {
    state.dialog.active = false;
    state.dialog.choices = [];
    state.dialog.resolveWait = null;
    document.getElementById('dialog-layer').classList.remove('show');
    ['portrait-left', 'portrait-right'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.innerHTML = '';
        el.classList.remove('visible', 'active', 'dimmed', 'flip-x', 'pixel-art');
      }
    });
  }

  // =========================================================================
  // 11. イベント実行エンジン
  // =========================================================================
  async function runEvents(eventsList, context = {}) {
    if (!Array.isArray(eventsList) || eventsList.length === 0) return;
    const isTopLevel = !state.eventRunning;
    if (isTopLevel) state.eventRunning = true;

    try {
      for (const ev of eventsList) {
        if (!ev || !ev.type) continue;
        if (ev.when && !evaluateCondition(ev.when)) continue;

        if (ev.type === 'dialog') {
          await showDialogStep({
            speaker: ev.speaker !== undefined ? ev.speaker : (context.speaker || ''),
            text: ev.text || '',
            portrait: ev.portrait !== undefined ? ev.portrait : context.portrait,
            expression: ev.expression || context.expression || 'normal',
            portraitSide: ev.portraitSide || context.portraitSide || 'left',
            flipX: ev.flipX,
            keepOpposite: ev.keepOpposite !== undefined ? ev.keepOpposite : false,
            fallbackAppearance: context.appearance || null
          });
        } else if (ev.type === 'choice') {
          const opts = Array.isArray(ev.options) ? ev.options : [];
          if (opts.length > 0) {
            const pickedIdx = await showDialogStep({
              speaker: ev.speaker !== undefined ? ev.speaker : (context.speaker || ''),
              text: ev.text || document.getElementById('dialog-text').textContent || t('choicePromptDefault'),
              portrait: ev.portrait !== undefined ? ev.portrait : context.portrait,
              expression: ev.expression || context.expression || 'normal',
              portraitSide: ev.portraitSide || context.portraitSide || 'left',
              keepOpposite: true,
              fallbackAppearance: context.appearance || null,
              choices: opts
            });
            const picked = opts[pickedIdx];
            if (picked && Array.isArray(picked.events)) await runEvents(picked.events, context);
          }
        } else if (ev.type === 'setFlag') {
          state.player.flags[ev.flag] = ev.value !== undefined ? Boolean(ev.value) : true;
          updateHud();
        } else if (ev.type === 'setVar') {
          state.player.vars[ev.var] = ev.value;
          updateHud();
        } else if (ev.type === 'incVar') {
          const cur = Number(state.player.vars[ev.var] || 0);
          state.player.vars[ev.var] = cur + (Number(ev.amount) || 1);
          updateHud();
        } else if (ev.type === 'if' || ev.type === 'ifFlag') {
          const cond = ev.when || ev.condition || { flag: ev.flag, equals: ev.equals };
          if (evaluateCondition(cond)) await runEvents(ev.then || ev.events || [], context);
          else if (ev.else) await runEvents(ev.else, context);
        } else if (ev.type === 'healAll') {
          healPartyAll();
          showToast(t('evHealedAll'));
        } else if (ev.type === 'damageParty') {
          const amt = Number(ev.amount) || 10;
          state.player.party.forEach(m => { m.hp = Math.max(1, m.hp - amt); });
          if (ev.se) audio.playSe(ev.se);
          updateHud();
        } else if (ev.type === 'giveGold') {
          const amt = Number(ev.amount) || 0;
          state.player.gold = Math.max(0, state.player.gold + amt);
          updateHud();
          showToast(t('evGotGold', { amt }));
        } else if (ev.type === 'giveItem') {
          const qty = Number(ev.qty) || 1;
          addItem(ev.itemId, qty);
          const itemDef = state.game?.databases?.items?.[ev.itemId];
          showToast(t('evGotItem', { name: itemDef ? locText(itemDef.name, ev.itemId) : ev.itemId, qty }));
        } else if (ev.type === 'takeItem') {
          removeItem(ev.itemId, Number(ev.qty) || 1);
        } else if (ev.type === 'inn') {
          const cost = Number(ev.cost) || 30;
          const idx = await showDialogStep({
            speaker: ev.speaker || context.speaker || t('evInnSpeaker'),
            text: ev.text || t('evInnDefault', { cost }),
            portrait: context.portrait,
            choices: [{ label: t('evInnStay', { cost }) }, { label: t('evCancel') }]
          });
          if (idx === 0) {
            if (state.player.gold < cost) showToast(t('evNotEnoughGold'));
            else { state.player.gold -= cost; healPartyAll(); showToast(t('evInnRested')); }
          }
        } else if (ev.type === 'shop') {
          const itemsDb = state.game?.databases?.items || {};
          const shopList = Array.isArray(ev.items) ? ev.items : [];
          const choices = shopList.map(id => {
            const it = itemsDb[id];
            const price = it ? (it.price || 50) : 50;
            return { label: `${it ? locText(it.name, id) : id} (${price}G)`, id, price };
          });
          choices.push({ label: t('evCancel'), id: null });
          const idx = await showDialogStep({
            speaker: ev.speaker || context.speaker || t('evShopSpeaker'),
            text: ev.text || t('evShopDefault'),
            portrait: context.portrait,
            choices
          });
          const chosen = choices[idx];
          if (chosen && chosen.id) {
            if (state.player.gold < chosen.price) showToast(t('evNotEnoughGold'));
            else {
              state.player.gold -= chosen.price;
              addItem(chosen.id, 1);
              updateHud();
              showToast(t('evShopBought', { name: locText(itemsDb[chosen.id]?.name, chosen.id) }));
            }
          }
        } else if (ev.type === 'recruit') {
          const tpl = ev.actor || state.game?.databases?.actors?.[ev.actorId];
          if (tpl) recruitActor(deepClone(tpl));
        } else if (ev.type === 'battle') {
          closeDialogLayer();
          const result = await startBattleAsync({
            enemyIds: ev.enemies || ['slime'],
            canEscape: ev.canEscape !== false
          });
          if (result === 'win' && Array.isArray(ev.onWin)) await runEvents(ev.onWin, context);
          else if (result === 'lose' && Array.isArray(ev.onLose)) await runEvents(ev.onLose, context);
        } else if (ev.type === 'warp') {
          const mid = ev.targetMapId || state.currentMapId;
          const tx = ev.targetX !== undefined ? ev.targetX : (ev.x ?? 1);
          const ty = ev.targetY !== undefined ? ev.targetY : (ev.y ?? 1);
          if (ev.healAll) healPartyAll();
          if (ev.se) audio.playSe(ev.se);
          closeDialogLayer();
          enterMap(mid, tx, ty, ev.targetDir || ev.dir || 'down');
        } else if (ev.type === 'playBgm') {
          audio.playBgm(ev.bgm, true);
        } else if (ev.type === 'playSe') {
          audio.playSe(ev.se);
        } else if (ev.type === 'learnSkill') {
          const skDef = state.game?.databases?.skills?.[ev.skillId];
          const targetActor = ev.actorId
            ? [...state.player.party, ...state.player.roster].find(m => m.id === ev.actorId)
            : getHero();
          if (targetActor && skDef && learnSkillForActor(targetActor, ev.skillId, ev.initialUses || 0)) {
            audio.playSe('se_magic');
            showToast(t('evLearnedSkill', { actor: locText(targetActor.name), skill: locText(skDef.name) }));
          }
        } else if (ev.type === 'toast') {
          showToast(interpolateText(ev.text || ''));
        }
      }
    } finally {
      if (isTopLevel) {
        closeDialogLayer();
        state.eventRunning = false;
      }
    }
  }

  function recruitActor(actorTpl) {
    const id = actorTpl.id || `ally_${Date.now()}`;
    if (state.player.party.some(m => m.id === id) || state.player.roster.some(m => m.id === id)) {
      showToast(t('evAlreadyAlly', { name: locText(actorTpl.name) }));
      return;
    }
    const base = actorTpl.stats || {};
    const member = {
      ...actorTpl,
      id,
      hp: base.hp ?? 80,
      maxHp: base.maxHp ?? base.hp ?? 80,
      mp: base.mp ?? 20,
      maxMp: base.maxMp ?? base.mp ?? 20,
      equipment: actorTpl.equipment || {},
      skills: actorTpl.skills || [],
      skillMastery: deepClone(actorTpl.skillMastery || {}),
      skillObserve: deepClone(actorTpl.skillObserve || {}),
      statuses: []
    };
    if (state.player.party.length < 4) {
      state.player.party.push(member);
      showToast(t('evJoinedParty', { name: locText(member.name) }));
    } else {
      state.player.roster.push(member);
      showToast(t('evJoinedRoster', { name: locText(member.name) }));
    }
    updateHud();
  }

  // =========================================================================
  // 12. マップ遷移・当たり判定・移動
  // =========================================================================
  function enterMap(mapId, x, y, dir = 'down') {
    const mapRec = state.mapRegistry[mapId];
    if (!mapRec) { showToast(t('evMapNotFound', { id: mapId })); return; }

    state.currentMapId = mapId;
    state.mapStack = [...mapRec.ancestors, mapId];

    const sx = clamp(x ?? mapRec.spawnFromParent?.x ?? 1, 0, Math.max(0, mapRec.width - 1));
    const sy = clamp(y ?? mapRec.spawnFromParent?.y ?? 1, 0, Math.max(0, mapRec.height - 1));

    state.player.x = sx; state.player.y = sy;
    state.player.rx = sx; state.player.ry = sy;
    state.player.fromX = sx; state.player.fromY = sy;
    state.player.dir = dir || mapRec.spawnFromParent?.dir || 'down';
    state.player.moving = false;
    state.player.moveProg = 0;
    state.player.safeSteps = 3;
    state.player.transitionLockTicks = 10;
    state.player.ignoreRepeatMoveKeys = true;
    MOVE_KEY_CODES.forEach(k => { state.keys[k] = false; });

    state.npcsRuntime = (mapRec.npcs || []).map((def, idx) => ({
      def,
      x: def.x, y: def.y,
      homeX: def.x, homeY: def.y,
      rx: def.x, ry: def.y,
      fromX: def.x, fromY: def.y,
      dir: def.dir || 'down',
      wander: !!def.wander,
      wanderRadius: Math.max(1, Math.floor(Number(def.wanderRadius) || 3)),
      idleWalk: def.idleWalk !== false,
      animPhase: (idx * 17) % 56,
      moving: false, moveProg: 0, stepCount: 0,
      waitTick: 25 + Math.floor(Math.random() * 55)
    }));

    audio.syncSceneBgm();
    updateHud();

    const enterEvents = (mapRec.tileEvents || []).filter(te =>
      te.trigger === 'onEnterMap' &&
      !(te.once && state.player.doneTileEvents[te.id]) &&
      evaluateCondition(te.when || te.condition)
    );
    if (enterEvents.length > 0) {
      const te = enterEvents[0];
      if (te.once && te.id) state.player.doneTileEvents[te.id] = true;
      runEvents(te.events || []);
    }
  }

  function getTileDef(mapRec, x, y) {
    if (!mapRec || y < 0 || x < 0 || y >= mapRec.height || x >= mapRec.width) return null;
    const row = mapRec.grid[y];
    if (!row) return null;
    const ch = typeof row === 'string' ? row[x] : row[x];
    return mapRec.tileLegend ? mapRec.tileLegend[ch] : null;
  }

  function canPass(mapRec, x, y, isNpc = false) {
    if (!mapRec || x < 0 || y < 0 || x >= mapRec.width || y >= mapRec.height) return false;
    const tdef = getTileDef(mapRec, x, y);
    if (tdef && tdef.passable === false) return false;

    const objs = (mapRec.objects || []).filter(o =>
      o.x === x && o.y === y && evaluateCondition(o.when || o.condition)
    );
    if (objs.some(o => o.passable === false)) return false;

    for (const npc of state.npcsRuntime) {
      const nst = resolveNpcState(npc.def);
      if (!nst.visible) continue;
      if (npc.x === x && npc.y === y) return false;
      if (isNpc && npc.moving && npc.fromX === x && npc.fromY === y) return false;
    }

    if (isNpc) {
      if (state.player.x === x && state.player.y === y) return false;
      if (state.player.moving && state.player.fromX === x && state.player.fromY === y) return false;
      if (mapRec.spawnFromParent && mapRec.spawnFromParent.x === x && mapRec.spawnFromParent.y === y) return false;
      if ((mapRec.exitTiles || []).some(e => e.x === x && e.y === y)) return false;
      if ((mapRec.childrenEntries || []).some(c => c.x === x && c.y === y)) return false;
      if ((mapRec.warps || []).some(w => w.x === x && w.y === y)) return false;
      if ((mapRec.waypoints || []).some(w => w.x === x && w.y === y)) return false;
    }
    return true;
  }

  function tryStartMove(dir) {
    if (state.player.transitionLockTicks > 0 || state.player.moving || state.eventRunning || state.dialog.active || state.battle.active || state.ui.activeModal) return;
    const mapRec = getCurrentMap();
    if (!mapRec) return;

    state.player.dir = dir;
    const dx = dir === 'left' ? -1 : (dir === 'right' ? 1 : 0);
    const dy = dir === 'up' ? -1 : (dir === 'down' ? 1 : 0);
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;

    if (!canPass(mapRec, nx, ny, false)) return;

    state.player.fromX = state.player.x; state.player.fromY = state.player.y;
    state.player.x = nx; state.player.y = ny;
    state.player.moving = true; state.player.moveProg = 0; state.player.stepCount++;
  }

  function onStepComplete() {
    const mapRec = getCurrentMap();
    if (!mapRec) return;
    const px = state.player.x, py = state.player.y;
    updateHud();

    if (mapRec.parentId && Array.isArray(mapRec.exitTiles)) {
      if (mapRec.exitTiles.some(e => e.x === px && e.y === py)) {
        const ret = mapRec.returnToParent || { x: 1, y: 1, dir: 'down' };
        const parentName = locText(state.mapRegistry[mapRec.parentId]?.name, mapRec.parentId);
        enterMap(mapRec.parentId, ret.x, ret.y, ret.dir || 'down');
        showToast(t('evLeftToMap', { name: parentName }));
        return;
      }
    }

    const childEntry = (mapRec.childrenEntries || []).find(c => c.x === px && c.y === py);
    if (childEntry) {
      const childMap = state.mapRegistry[childEntry.targetMapId];
      if (childMap) {
        const sp = childMap.spawnFromParent || { x: 1, y: 1, dir: 'up' };
        enterMap(childMap.id, sp.x, sp.y, sp.dir || 'up');
        showToast(t('evEnteredMap', { name: locText(childMap.name || childEntry.label, childMap.id) }));
        return;
      }
    }

    const warp = (mapRec.warps || []).find(w => w.x === px && w.y === py);
    if (warp) {
      if (evaluateCondition(warp.when || warp.condition)) {
        if (warp.se) audio.playSe(warp.se);
        const destName = locText(state.mapRegistry[warp.targetMapId]?.name, warp.targetMapId);
        enterMap(warp.targetMapId, warp.targetX, warp.targetY, warp.targetDir || 'down');
        showToast(t('evWarpedTo', { name: destName }));
        return;
      } else if (warp.failMessage) {
        showToast(interpolateText(warp.failMessage));
      }
    }

    const wp = (mapRec.waypoints || []).find(w => w.x === px && w.y === py);
    if (wp && !state.player.unlockedWaypoints[wp.id]) {
      state.player.unlockedWaypoints[wp.id] = true;
      audio.playSe('se_magic');
      showToast(wp.unlockMessage ? interpolateText(wp.unlockMessage) : t('evWaypointUnlocked', { name: locText(wp.name) }));
    }

    const stepEvent = (mapRec.tileEvents || []).find(te =>
      te.x === px && te.y === py &&
      (te.trigger || 'onStep') === 'onStep' &&
      !(te.once && state.player.doneTileEvents[te.id]) &&
      evaluateCondition(te.when || te.condition)
    );
    if (stepEvent) {
      if (stepEvent.once && stepEvent.id) state.player.doneTileEvents[stepEvent.id] = true;
      runEvents(stepEvent.events || []);
      return;
    }

    if (mapRec.encounters && mapRec.encounters.rate > 0 && Array.isArray(mapRec.encounters.groups) && mapRec.encounters.groups.length > 0) {
      if (state.player.safeSteps > 0) state.player.safeSteps--;
      else if (Math.random() < mapRec.encounters.rate) {
        const picked = pickWeightedGroup(mapRec.encounters.groups);
        if (picked && picked.enemies) startBattleAsync({ enemyIds: picked.enemies, canEscape: true });
      }
    }
  }

  function pickWeightedGroup(groups) {
    const total = groups.reduce((s, g) => s + (Number(g.weight) || 1), 0);
    let r = Math.random() * total;
    for (const g of groups) { r -= (Number(g.weight) || 1); if (r <= 0) return g; }
    return groups[0];
  }

  function interact() {
    if (state.battle.active || state.ui.activeModal) return;
    if (state.dialog.active) { advanceDialog(); return; }
    if (state.eventRunning) return;

    const mapRec = getCurrentMap();
    if (!mapRec) return;

    const dir = state.player.dir;
    const dx = dir === 'left' ? -1 : (dir === 'right' ? 1 : 0);
    const dy = dir === 'up' ? -1 : (dir === 'down' ? 1 : 0);
    const tx = state.player.x + dx;
    const ty = state.player.y + dy;

    const npc = state.npcsRuntime.find(n => {
      const nst = resolveNpcState(n.def);
      return nst.visible && n.x === tx && n.y === ty;
    });
    if (npc) {
      if (npc.moving) {
        npc.moving = false;
        npc.moveProg = 0;
        npc.rx = npc.x;
        npc.ry = npc.y;
        npc.fromX = npc.x;
        npc.fromY = npc.y;
      }
      if (state.player.x < npc.x) npc.dir = 'left';
      else if (state.player.x > npc.x) npc.dir = 'right';
      else if (state.player.y < npc.y) npc.dir = 'up';
      else if (state.player.y > npc.y) npc.dir = 'down';

      const nst = resolveNpcState(npc.def);
      runEvents(nst.events, {
        speaker: npc.def.name,
        portrait: nst.portrait,
        expression: nst.expression,
        appearance: nst.appearance
      });
      return;
    }

    const chest = (mapRec.objects || []).find(o =>
      o.type === 'chest' && o.x === tx && o.y === ty && evaluateCondition(o.when || o.condition)
    );
    if (chest) {
      const cid = chest.id || `${mapRec.id}_chest_${chest.x}_${chest.y}`;
      if (state.player.openedChests[cid]) { showToast(t('chestEmpty')); return; }
      state.player.openedChests[cid] = true;
      audio.playSe('se_skill');
      const rew = chest.reward || {};
      const lines = [];
      if (rew.gold) { state.player.gold += rew.gold; lines.push(`${rew.gold} G`); }
      (rew.items || []).forEach(it => {
        addItem(it.id, it.qty || 1);
        const itemDef = state.game?.databases?.items?.[it.id];
        lines.push(`${itemDef ? locText(itemDef.name, it.id) : it.id} ×${it.qty || 1}`);
      });
      updateHud();
      runEvents([{ type: 'dialog', speaker: t('chestSpeaker'), portrait: null, text: t('chestGot', { items: lines.join(t('chestJoiner')) || t('chestSomething') }) }]);
      return;
    }

    const insp = (mapRec.tileEvents || []).find(te =>
      te.x === tx && te.y === ty && te.trigger === 'onInspect' &&
      !(te.once && state.player.doneTileEvents[te.id]) &&
      evaluateCondition(te.when || te.condition)
    );
    if (insp) {
      if (insp.once && insp.id) state.player.doneTileEvents[insp.id] = true;
      runEvents(insp.events || []);
      return;
    }

    const wp = (mapRec.waypoints || []).find(w =>
      (w.x === tx && w.y === ty) || (w.x === state.player.x && w.y === state.player.y)
    );
    if (wp) {
      state.player.unlockedWaypoints[wp.id] = true;
      openModal('modal-warp');
      return;
    }

    showToast(t('noAction'));
  }

  function updateMovementAndNpcs() {
    state.animTick++;
    if (state.player.transitionLockTicks > 0) state.player.transitionLockTicks--;

    if (state.player.moving) {
      state.player.moveProg += 0.2;
      const p = Math.min(1, state.player.moveProg);
      state.player.rx = state.player.fromX + (state.player.x - state.player.fromX) * p;
      state.player.ry = state.player.fromY + (state.player.y - state.player.fromY) * p;
      if (p >= 1) { state.player.moving = false; state.player.moveProg = 0; onStepComplete(); }
    } else if (!state.eventRunning && !state.dialog.active && !state.battle.active && !state.ui.activeModal) {
      if (state.keys['ArrowUp'] || state.keys['KeyW']) tryStartMove('up');
      else if (state.keys['ArrowDown'] || state.keys['KeyS']) tryStartMove('down');
      else if (state.keys['ArrowLeft'] || state.keys['KeyA']) tryStartMove('left');
      else if (state.keys['ArrowRight'] || state.keys['KeyD']) tryStartMove('right');
    }

    const mapRec = getCurrentMap();
    if (!mapRec) return;

    for (const npc of state.npcsRuntime) {
      const nst = resolveNpcState(npc.def);
      if (!nst.visible || !npc.wander || state.eventRunning || state.dialog.active || state.battle.active || state.ui.activeModal) continue;
      if (npc.moving) {
        npc.moveProg += 0.06;
        const p = Math.min(1, npc.moveProg);
        npc.rx = npc.fromX + (npc.x - npc.fromX) * p;
        npc.ry = npc.fromY + (npc.y - npc.fromY) * p;
        if (p >= 1) {
          npc.moving = false;
          npc.moveProg = 0;
          npc.waitTick = 35 + Math.floor(Math.random() * 65);
        }
      } else {
        npc.waitTick--;
        if (npc.waitTick <= 0) {
          const dirs = ['up', 'down', 'left', 'right'];
          for (let i = dirs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
          }
          const rad = npc.wanderRadius || 3;
          let moved = false;
          for (const d of dirs) {
            const dx = d === 'left' ? -1 : (d === 'right' ? 1 : 0);
            const dy = d === 'up' ? -1 : (d === 'down' ? 1 : 0);
            const nx = npc.x + dx, ny = npc.y + dy;
            if (Math.abs(nx - npc.homeX) <= rad && Math.abs(ny - npc.homeY) <= rad && canPass(mapRec, nx, ny, true)) {
              npc.dir = d; npc.fromX = npc.x; npc.fromY = npc.y;
              npc.x = nx; npc.y = ny; npc.moving = true; npc.moveProg = 0; npc.stepCount++;
              moved = true;
              break;
            }
          }
          if (!moved) {
            npc.dir = dirs[0];
            npc.waitTick = 35 + Math.floor(Math.random() * 45);
          }
        }
      }
    }
  }

  // =========================================================================
  // 13. マップ＆ペーパードール描画
  // =========================================================================
  function getTilesetCellCanvas(tilesetId, col, row, isOverlay = false) {
    const ts = assets.tilesets[tilesetId];
    if (!ts || !ts.img) return null;
    const key = `${tilesetId}|${col}|${row}|${isOverlay ? 1 : 0}`;
    if (assets.tileCellCache[key]) return assets.tileCellCache[key];

    const iw = ts.img.naturalWidth || ts.img.width;
    const ih = ts.img.naturalHeight || ts.img.height;
    const cols = ts.cols || 4;
    // 解像度に依らず cols×rows グリッドから1セルを正確に自動計算（192x96でも1408x704でも一致）
    const rows = ts.rows || Math.max(1, Math.round(ih / (iw / cols)));
    const cw = iw / cols;
    const ch = ih / rows;

    const c = document.createElement('canvas');
    c.width = TILE_PX;
    c.height = TILE_PX;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = cw > TILE_PX * 1.5;
    if (g.imageSmoothingEnabled) g.imageSmoothingQuality = 'high';
    g.drawImage(ts.img, col * cw, row * ch, cw, ch, 0, 0, TILE_PX, TILE_PX);
    if (isOverlay) stripOuterWhiteBgIfOpaque(c);
    assets.tileCellCache[key] = c;
    return c;
  }

  function drawTileFromSheet(ctx, tilesetId, tileCoord, sx, sy, isOverlay = false) {
    if (!Array.isArray(tileCoord)) return false;
    const [col, row] = tileCoord;
    const cell = getTilesetCellCanvas(tilesetId, col, row, isOverlay);
    if (cell) {
      ctx.drawImage(cell, sx, sy, TILE_PX, TILE_PX);
      return true;
    }
    return false;
  }

  function drawPaperDollAt(ctx, px, py, appearance, equipment, dir, moving, stepCount, moveProg, opts = null) {
    const sheet = getPaperDollSheet(appearance, equipment);
    const rowMap = { down: 0, left: 1, right: 2, up: 3 };
    const row = rowMap[dir] ?? 0;
    let col = 0;
    if (moving) {
      const sub = moveProg < 0.55 ? 0 : 1;
      col = ((stepCount % 2) * 2 + sub) % 4;
    } else if (opts && opts.idleWalk) {
      col = Math.floor((state.animTick + (opts.animPhase || 0)) / 14) % 4;
    }
    if (sheet) {
      const cellW = sheet.width / 4;
      const cellH = sheet.height / 4;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sheet, col * cellW, row * cellH, cellW, cellH, px - 8, py - 14, 64, 64);
      ctx.restore();
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px + 12, py + 14, 24, 26);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(px + 24, py + 12, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderGame() {
    const canvas = document.getElementById('gameCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#070b16';
    ctx.fillRect(0, 0, W, H);

    const mapRec = getCurrentMap();
    if (!mapRec) return;

    const mapW = mapRec.width * TILE_PX;
    const mapH = mapRec.height * TILE_PX;
    const camX = mapW <= W ? (mapW - W) / 2 : clamp(state.player.rx * TILE_PX + TILE_PX / 2 - W / 2, 0, mapW - W);
    const camY = mapH <= H ? (mapH - H) / 2 : clamp(state.player.ry * TILE_PX + TILE_PX / 2 - H / 2, 0, mapH - H);
    const tsId = mapRec.tileset;

    for (let y = 0; y < mapRec.height; y++) {
      for (let x = 0; x < mapRec.width; x++) {
        const sx = Math.round(x * TILE_PX - camX);
        const sy = Math.round(y * TILE_PX - camY);
        if (sx + TILE_PX < 0 || sy + TILE_PX < 0 || sx > W || sy > H) continue;
        const tdef = getTileDef(mapRec, x, y);
        if (!tdef || !drawTileFromSheet(ctx, tsId, tdef.tile, sx, sy)) {
          ctx.fillStyle = tdef && tdef.passable === false ? '#334155' : '#2d6a4f';
          ctx.fillRect(sx, sy, TILE_PX, TILE_PX);
        }
      }
    }

    (mapRec.childrenEntries || []).forEach(entry => {
      const sx = Math.round(entry.x * TILE_PX - camX);
      const sy = Math.round(entry.y * TILE_PX - camY);
      if (!drawTileFromSheet(ctx, tsId, entry.tile, sx, sy, true)) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(sx + 8, sy + 8, TILE_PX - 16, TILE_PX - 16);
      }
      if (entry.label) {
        const lbl = locText(entry.label);
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        const tw = Math.max(TILE_PX + 24, Math.ceil(ctx.measureText(lbl).width) + 12);
        ctx.fillStyle = 'rgba(2,6,23,0.78)';
        ctx.fillRect(Math.round(sx + TILE_PX / 2 - tw / 2), sy - 16, tw, 15);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(lbl, sx + TILE_PX / 2, sy - 5);
      }
    });

    const pulse = 0.65 + 0.35 * Math.sin(state.animTick * 0.12);
    (mapRec.waypoints || []).forEach(wp => {
      const sx = Math.round(wp.x * TILE_PX - camX);
      const sy = Math.round(wp.y * TILE_PX - camY);
      ctx.save(); ctx.globalAlpha = pulse;
      if (!drawTileFromSheet(ctx, tsId, wp.tile, sx, sy, true)) {
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(sx + 24, sy + 24, 14, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    (mapRec.warps || []).forEach(w => {
      const sx = Math.round(w.x * TILE_PX - camX);
      const sy = Math.round(w.y * TILE_PX - camY);
      const unlocked = evaluateCondition(w.when || w.condition);
      ctx.save(); ctx.globalAlpha = unlocked ? pulse : 0.32;
      if (!drawTileFromSheet(ctx, tsId, w.tile, sx, sy, true)) {
        ctx.fillStyle = unlocked ? '#a855f7' : '#64748b'; ctx.beginPath(); ctx.arc(sx + 24, sy + 24, 15, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    (mapRec.objects || []).forEach(obj => {
      if (!evaluateCondition(obj.when || obj.condition)) return;
      const sx = Math.round(obj.x * TILE_PX - camX);
      const sy = Math.round(obj.y * TILE_PX - camY);
      const cid = obj.id || `${mapRec.id}_chest_${obj.x}_${obj.y}`;
      const isOpened = obj.type === 'chest' && state.player.openedChests[cid];
      ctx.save();
      if (isOpened) ctx.globalAlpha = 0.4;
      if (!drawTileFromSheet(ctx, tsId, obj.tile, sx, sy, true)) {
        ctx.fillStyle = obj.type === 'chest' ? '#fbbf24' : '#78350f';
        ctx.fillRect(sx + 6, sy + 6, TILE_PX - 12, TILE_PX - 12);
      }
      ctx.restore();
    });

    (mapRec.tileEvents || []).forEach(te => {
      if (te.once && state.player.doneTileEvents[te.id]) return;
      if (!evaluateCondition(te.when || te.condition)) return;
      if (te.x === undefined || te.y === undefined) return;
      const sx = Math.round(te.x * TILE_PX - camX);
      const sy = Math.round(te.y * TILE_PX - camY);
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx + 24, sy + 24, 12 + Math.sin(state.animTick * 0.15) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    });

    const drawList = [];
    for (const npc of state.npcsRuntime) {
      const nst = resolveNpcState(npc.def);
      if (!nst.visible) continue;
      drawList.push({
        y: npc.ry,
        draw: () => {
          const sx = Math.round(npc.rx * TILE_PX - camX);
          const sy = Math.round(npc.ry * TILE_PX - camY);
          drawPaperDollAt(ctx, sx, sy, nst.appearance, null, npc.dir, npc.moving, npc.stepCount, npc.moveProg, { idleWalk: npc.idleWalk, animPhase: npc.animPhase });
        }
      });
    }

    const hero = getHero();
    if (hero) {
      drawList.push({
        y: state.player.ry,
        draw: () => {
          const sx = Math.round(state.player.rx * TILE_PX - camX);
          const sy = Math.round(state.player.ry * TILE_PX - camY);
          drawPaperDollAt(ctx, sx, sy, hero.appearance, hero.equipment, state.player.dir, state.player.moving, state.player.stepCount, state.player.moveProg);
        }
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach(item => item.draw());
  }

  // =========================================================================
  // 14. バトルシステム
  // =========================================================================
  async function resolveEnemySpriteCanvas(enDef) {
    if (enDef.renderType === 'paperdoll') {
      const eff = buildEffectiveAppearance(enDef.appearance || {}, enDef.equipment || {});
      const urls = Object.values(eff).map(resolvePaperdollLayerUrl).filter(Boolean);
      await Promise.all(urls.map(loadImage));
      return getPaperDollFrontFrame(enDef.appearance || {}, enDef.equipment || {});
    }
    if (enDef.sprite?.url) {
      const img = await loadImage(resolveAssetUrl(enDef.sprite.url));
      if (!img) return null;
      if (enDef.sprite.cols && enDef.sprite.rows) {
        const cw = Math.floor(img.width / enDef.sprite.cols);
        const ch = Math.floor(img.height / enDef.sprite.rows);
        const c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(img, (enDef.sprite.col || 0) * cw, (enDef.sprite.row || 0) * ch, cw, ch, 0, 0, cw, ch);
        return c;
      }
      return img;
    }
    return null;
  }

  function startBattleAsync(opts = {}) {
    return new Promise(async resolve => {
      const enemiesDb = state.game?.databases?.enemies || {};
      const ids = Array.isArray(opts.enemyIds) && opts.enemyIds.length ? opts.enemyIds : Object.keys(enemiesDb).slice(0, 1);
      const enemies = [];

      for (const id of ids) {
        const tpl = enemiesDb[id];
        if (!tpl) continue;
        const st = tpl.stats || {};
        enemies.push({
          id, name: tpl.name || id,
          renderType: tpl.renderType || 'sprite',
          battleScale: tpl.battleScale || (tpl.renderType === 'paperdoll' ? 1.65 : 1.0),
          hp: Number(st.hp) || 40, maxHp: Number(st.hp) || 40,
          atk: Number(st.atk) || 12, def: Number(st.def) || 4, matk: Number(st.matk) || 10,
          skills: tpl.skills || [],
          rewardGold: Number(tpl.rewardGold) || 20, rewardSp: Number(tpl.rewardSp) || 2,
          scoutable: tpl.scoutable !== false,
          onDefeat: tpl.onDefeat || [],
          statuses: [], spriteCanvas: null, template: tpl
        });
      }
      if (enemies.length === 0) { resolve('win'); return; }

      state.battle.active = true;
      state.battle.canEscape = opts.canEscape !== false;
      state.battle.enemies = enemies;
      state.battle.targetIdx = 0;
      state.battle.actorIdx = 0;
      state.battle.defendingIds = {};
      state.battle.busy = false;
      state.battle.resolveBattle = resolve;
      state.ui.activeModal = 'modal-battle';

      const curMap = getCurrentMap();
      const cv = document.getElementById('battleStageCanvas');
      if (!state.battle.renderer && global.BattleRenderer) {
        state.battle.renderer = new global.BattleRenderer(cv);
        state.battle.renderer.configure({
          resolveUrl: resolveAssetUrl,
          effects: state.game?.assets?.effects || {}
        });
      }

      state.battle.renderer?.start({
        biome: curMap?.battleBiome || 'grass',
        battleBgUrl: curMap?.battleBg || null,
        enemies
      });

      enemies.forEach((en, idx) => {
        resolveEnemySpriteCanvas(en.template).then(spr => {
          en.spriteCanvas = spr;
          state.battle.renderer?.setEnemySprite(idx, spr);
        });
      });

      document.getElementById('battle-log').innerHTML = '';
      document.getElementById('battle-subcmds').classList.remove('show');
      addBattleLog(t('battleAppear', { names: enemies.map(e => locText(e.name)).join(t('battleJoiner')) }));
      renderBattleBars();
      updateBattleCmdButtons();
      setBattleCmdsDisabled(false);
      document.getElementById('modal-battle').classList.add('show');
      audio.syncSceneBgm();
    });
  }

  function addBattleLog(msg) {
    const el = document.getElementById('battle-log');
    if (!el) return;
    const div = document.createElement('div');
    div.textContent = msg;
    el.appendChild(div);
    el.scrollTop = el.scrollHeight;
  }

  function setBattleCmdsDisabled(disabled) {
    document.querySelectorAll('.battle-cmds .cmd-btn').forEach(b => { b.disabled = disabled; });
  }

  function formatStatusBadges(statuses) {
    if (!Array.isArray(statuses) || statuses.length === 0) return '';
    const db = state.game?.databases?.statuses || {};
    const html = statuses.map(st => {
      const def = db[st.id] || { name: st.id, icon: '!', color: '#7e22ce' };
      return `<span class="status-badge" style="background:${def.color || '#7e22ce'}">${def.icon || ''}${locText(def.name)}${st.turns}</span>`;
    }).join('');
    return `<span class="status-tags">${html}</span>`;
  }

  function applyStatusToUnit(unit, statusId, duration) {
    const db = state.game?.databases?.statuses || {};
    const def = db[statusId];
    if (!def) return false;
    if (!Array.isArray(unit.statuses)) unit.statuses = [];
    const existing = unit.statuses.find(s => s.id === statusId);
    const turns = duration || def.defaultDuration || 3;
    if (existing) existing.turns = Math.max(existing.turns, turns);
    else unit.statuses.push({ id: statusId, turns });
    return true;
  }

  function tickUnitStatuses(unit, targetType, idx) {
    if (!Array.isArray(unit.statuses) || unit.statuses.length === 0) return { skipTurn: false };
    const db = state.game?.databases?.statuses || {};
    let skipTurn = false;
    for (let i = unit.statuses.length - 1; i >= 0; i--) {
      const st = unit.statuses[i];
      const def = db[st.id];
      if (!def) { unit.statuses.splice(i, 1); continue; }
      const stName = locText(def.name, st.id);
      const uName = locText(unit.name);
      if (def.turnDamagePercent && unit.hp > 0) {
        const dmg = Math.max(1, Math.floor((unit.maxHp || 50) * def.turnDamagePercent));
        unit.hp = Math.max(0, unit.hp - dmg);
        addBattleLog(t('battleStatusDmg', { unit: uName, status: stName, dmg }));
        state.battle.renderer?.playStatusEffect(targetType, idx, def, `${def.icon || ''}-${dmg}`);
      }
      if (def.skipTurnChance && Math.random() < def.skipTurnChance) {
        skipTurn = true;
        addBattleLog(t('battleStatusSkip', { unit: uName, status: stName }));
        state.battle.renderer?.playStatusEffect(targetType, idx, def, `${def.icon || ''}${stName}`);
      }
      st.turns--;
      if (st.turns <= 0) { unit.statuses.splice(i, 1); addBattleLog(t('battleStatusCured', { unit: uName, status: stName })); }
    }
    return { skipTurn };
  }

  function ensureValidTarget() {
    const en = state.battle.enemies[state.battle.targetIdx];
    if (!en || en.hp <= 0) {
      const idx = state.battle.enemies.findIndex(e => e.hp > 0);
      state.battle.targetIdx = idx >= 0 ? idx : 0;
    }
    state.battle.renderer?.setSelectedTarget(state.battle.targetIdx);
  }

  function renderBattleBars() {
    ensureValidTarget();
    const eBar = document.getElementById('battle-enemies-bar');
    eBar.innerHTML = '';
    state.battle.enemies.forEach((en, idx) => {
      const pill = document.createElement('div');
      pill.className = `enemy-pill ${idx === state.battle.targetIdx ? 'selected' : ''} ${en.hp <= 0 ? 'dead' : ''}`;
      pill.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;"><span><strong>${locText(en.name)}</strong>${formatStatusBadges(en.statuses)}</span><span>${Math.max(0, en.hp)}/${en.maxHp}</span></div>`;
      pill.onclick = () => {
        if (en.hp <= 0) return;
        state.battle.targetIdx = idx;
        state.battle.renderer?.setSelectedTarget(idx);
        renderBattleBars();
      };
      eBar.appendChild(pill);
    });

    const pBar = document.getElementById('battle-party-bar');
    pBar.innerHTML = '';
    state.player.party.forEach((m, idx) => {
      const st = computeActorStats(m);
      const isCur = idx === state.battle.actorIdx && !state.battle.busy && m.hp > 0;
      const div = document.createElement('div');
      div.className = `party-pill ${isCur ? 'active-actor' : ''} ${m.hp <= 0 ? 'dead' : ''}`;
      div.innerHTML = `<strong>${isCur ? '▶ ' : ''}${locText(m.name)}</strong>${formatStatusBadges(m.statuses)} HP ${Math.max(0, m.hp)}/${st.maxHp} <span style="color:#38bdf8;">MP ${m.mp}/${st.maxMp}</span>`;
      pBar.appendChild(div);
    });
  }

  function updateBattleCmdButtons() {
    const actor = state.player.party[state.battle.actorIdx] || state.player.party[0];
    if (!actor) return;
    document.getElementById('battle-title').textContent = t('battleCmdTitle', { name: locText(actor.name) });
    document.getElementById('cmd-run').style.display = state.battle.canEscape ? '' : 'none';
  }

  function advanceBattleTurn() {
    if (!state.battle.active) return;
    if (state.battle.enemies.every(e => e.hp <= 0)) { handleBattleVictory(); return; }

    let nextIdx = state.battle.actorIdx + 1;
    while (nextIdx < state.player.party.length && state.player.party[nextIdx].hp <= 0) nextIdx++;

    if (nextIdx < state.player.party.length) {
      state.battle.actorIdx = nextIdx;
      const actor = state.player.party[nextIdx];
      const tickRes = tickUnitStatuses(actor, 'party', nextIdx);
      renderBattleBars(); updateHud();
      if (actor.hp <= 0 || tickRes.skipTurn) { state.battle.turnTimer = setTimeout(advanceBattleTurn, 500); return; }
      state.battle.busy = false;
      updateBattleCmdButtons();
      setBattleCmdsDisabled(false);
    } else {
      state.battle.turnTimer = setTimeout(runEnemiesTurn, 420);
    }
  }

  function performBattleAction(action, paramId = null) {
    if (!state.battle.active || state.battle.busy) return;
    ensureValidTarget();
    const actor = state.player.party[state.battle.actorIdx] || state.player.party[0];
    const target = state.battle.enemies[state.battle.targetIdx];
    if (!actor || !target) return;

    document.getElementById('battle-subcmds').classList.remove('show');
    const aStats = computeActorStats(actor);
    let waitMs = 420;

    const actorName = locText(actor.name);
    const targetName = locText(target.name);

    if (action === 'attack') {
      state.battle.busy = true; setBattleCmdsDisabled(true);
      audio.playSe('se_attack');
      const tDef = Number(target.def) || 0;
      const dmg = Math.max(3, (Number(aStats.atk) || 10) - Math.floor(tDef * 0.5) + Math.floor(Math.random() * 5));
      target.hp = Math.max(0, target.hp - dmg);
      addBattleLog(t('battleAttack', { actor: actorName, target: targetName, dmg }));
      state.battle.renderer?.playAttack(state.battle.targetIdx, dmg);
    } else if (action === 'skill') {
      const sk = state.game?.databases?.skills?.[paramId];
      if (!sk) return;
      const skName = locText(sk.name, paramId);
      const mpCost = Number(sk.mpCost) || 0;
      if (actor.mp < mpCost) { addBattleLog(t('battleNotEnoughMp', { actor: actorName })); return; }
      state.battle.busy = true; setBattleCmdsDisabled(true);
      actor.mp -= mpCost;
      if (sk.se) audio.playSe(sk.se);

      const masteryBefore = getSkillMasteryInfo(actor, paramId);
      const scaleBonus = (sk.scaling?.matk ? aStats.matk * sk.scaling.matk : 0) + (sk.scaling?.atk ? aStats.atk * sk.scaling.atk : 0);
      const isHeal = sk.effectType === 'heal';
      const isAoe = sk.target === 'enemyAll';

      if (isHeal) {
        const rawHeal = (Number(sk.power) || 25) + scaleBonus;
        const healAmt = Math.max(3, Math.floor(rawHeal * masteryBefore.mult));
        state.player.party.forEach(m => {
          if (m.hp > 0) {
            const ms = computeActorStats(m);
            m.hp = Math.min(ms.maxHp, m.hp + healAmt);
            if (Array.isArray(sk.cureStatuses) && m.statuses) {
              m.statuses = m.statuses.filter(s => !sk.cureStatuses.includes(s.id));
            }
          }
        });
        addBattleLog(t('battleHealCast', { actor: actorName, skill: skName, lv: masteryBefore.lv, amt: healAmt }));
        waitMs = state.battle.renderer?.playSkillEffect({ skill: sk, value: healAmt, isHeal: true, isAoe: false, magicLv: masteryBefore.magicLv }) || 700;
      } else {
        const tDef = Number(target.def) || 0;
        const rawPow = (Number(sk.power) || 18) + scaleBonus;
        const dmg = Math.max(2, Math.floor(rawPow * masteryBefore.mult - tDef * 0.3));
        const hitList = isAoe ? state.battle.enemies.filter(e => e.hp > 0) : [target];
        hitList.forEach(en => {
          en.hp = Math.max(0, en.hp - dmg);
          if (sk.applyStatus && Math.random() < (sk.applyStatus.chance ?? 1)) {
            if (applyStatusToUnit(en, sk.applyStatus.id, sk.applyStatus.duration)) {
              const sDef = state.game?.databases?.statuses?.[sk.applyStatus.id];
              addBattleLog(t('battleStatusApplied', { target: locText(en.name), status: sDef ? locText(sDef.name, sk.applyStatus.id) : sk.applyStatus.id }));
            }
          }
        });
        addBattleLog(t('battleSkillHit', { actor: actorName, skill: skName, lv: masteryBefore.lv, target: isAoe ? t('battleEnemiesAll') : targetName, dmg }));
        waitMs = state.battle.renderer?.playSkillEffect({ skill: sk, targetIdx: state.battle.targetIdx, value: dmg, isHeal: false, isAoe, magicLv: masteryBefore.magicLv }) || 700;
      }

      // 習熟度カウントアップ ＆ 成長判定
      const minCasterLv = getObserveMinCasterLv(sk);
      const growth = recordSkillUse(actor, paramId);
      if (growth.leveledUp) {
        const teachUnlockNote = (growth.after.lv === minCasterLv && sk.learnableByWatch !== false)
          ? t('battleTeachUnlocked')
          : '';
        addBattleLog(t('battleMasteryUp', { actor: actorName, skill: skName, lv: growth.after.lv, pct: growth.after.percent, note: teachUnlockNote }));
      }

      // 仲間からの見取り習得（術者が習熟Lv.5以上で発動した技を、他メンバーが個別のランダム回数30〜50回見ると習得）
      const obsEvents = processAllyObservation(actor, paramId, sk, masteryBefore.lv);
      obsEvents.forEach(oev => {
        const mName = locText(oev.member.name);
        if (oev.type === 'learned') {
          audio.playSe('se_skill');
          addBattleLog(t('battleObserveLearned', { member: mName, caster: actorName, skill: skName }));
          showToast(t('battleObserveLearnedToast', { member: mName, skill: skName }));
        } else if (oev.type === 'started') {
          addBattleLog(t('battleObserveStarted', { member: mName, skill: skName }));
        }
      });
    } else if (action === 'defend') {
      state.battle.busy = true; setBattleCmdsDisabled(true);
      state.battle.defendingIds[actor.id] = true;
      addBattleLog(t('battleDefend', { actor: actorName }));
    } else if (action === 'item') {
      const it = state.game?.databases?.items?.[paramId];
      if (!it || !removeItem(paramId, 1)) return;
      state.battle.busy = true; setBattleCmdsDisabled(true);
      audio.playSe('se_magic');
      if (it.healHp) {
        actor.hp = Math.min(aStats.maxHp, actor.hp + it.healHp);
        addBattleLog(t('battleItemHeal', { actor: actorName, item: locText(it.name, paramId), amt: it.healHp }));
        state.battle.renderer?.playSkillEffect({ skill: { effectGif: 'fx_heal' }, value: it.healHp, isHeal: true });
      }
      if (Array.isArray(it.cureStatuses) && actor.statuses) {
        actor.statuses = actor.statuses.filter(s => !it.cureStatuses.includes(s.id));
        addBattleLog(t('battleItemCure', { actor: actorName }));
      }
    } else if (action === 'scout') {
      if (!target.scoutable) { addBattleLog(t('battleCannotScout', { target: targetName })); return; }
      state.battle.busy = true; setBattleCmdsDisabled(true);
      const rate = clamp(0.28 + (1 - target.hp / Math.max(1, target.maxHp)) * 0.58, 0.25, 0.85);
      const ok = Math.random() < rate;
      state.battle.renderer?.playScoutResult(state.battle.targetIdx, ok);
      if (ok) {
        addBattleLog(t('battleScoutOk', { target: targetName }));
        recruitActor({
          id: `fam_${target.id}_${Date.now()}`,
          name: target.name,
          isMonster: true,
          stats: { hp: target.maxHp, maxHp: target.maxHp, mp: 20, maxMp: 20, atk: target.atk, def: target.def, matk: target.matk },
          skills: target.skills || []
        });
        target.hp = 0;
      } else addBattleLog(t('battleScoutFail', { target: targetName }));
    } else if (action === 'run') {
      if (!state.battle.canEscape) { addBattleLog(t('battleCannotRun')); return; }
      if (Math.random() < 0.75) { addBattleLog(t('battleRunOk')); setTimeout(() => endBattle('escape'), 420); return; }
      state.battle.busy = true; setBattleCmdsDisabled(true);
      addBattleLog(t('battleRunFail'));
    }

    renderBattleBars(); updateHud();
    if (state.battle.enemies.every(e => e.hp <= 0)) {
      state.battle.turnTimer = setTimeout(handleBattleVictory, Math.max(420, waitMs));
      return;
    }
    state.battle.turnTimer = setTimeout(advanceBattleTurn, waitMs);
  }

  function runEnemiesTurn() {
    if (!state.battle.active) return;
    const skillsDb = state.game?.databases?.skills || {};
    const statusesDb = state.game?.databases?.statuses || {};

    state.battle.enemies.forEach((en, idx) => {
      if (en.hp <= 0 || state.player.party.every(m => m.hp <= 0)) return;
      const tickRes = tickUnitStatuses(en, 'enemy', idx);
      if (en.hp <= 0 || tickRes.skipTurn) return;

      const aliveParty = state.player.party.filter(m => m.hp > 0);
      if (aliveParty.length === 0) return;
      const target = aliveParty[Math.floor(Math.random() * aliveParty.length)];
      const tStats = computeActorStats(target);
      const isHero = target === state.player.party[0];

      let usedSkill = null;
      if (en.skills && en.skills.length > 0 && Math.random() < 0.35) {
        usedSkill = skillsDb[en.skills[Math.floor(Math.random() * en.skills.length)]];
      }

      const enName = locText(en.name);
      const tName = locText(target.name);
      if (usedSkill) {
        audio.playSe(usedSkill.se || 'se_skill');
        let dmg = Math.max(2, Math.floor((usedSkill.power || 10) + en.atk * 0.4 - tStats.def * 0.4));
        if (state.battle.defendingIds[target.id]) dmg = Math.max(1, Math.floor(dmg * 0.45));
        target.hp = Math.max(0, target.hp - dmg);
        state.battle.renderer?.playEnemyAttack(idx, dmg, isHero);
        addBattleLog(t('battleEnemySkill', { enemy: enName, skill: locText(usedSkill.name), target: tName, dmg }));
        if (usedSkill.applyStatus && Math.random() < (usedSkill.applyStatus.chance ?? 1)) {
          if (applyStatusToUnit(target, usedSkill.applyStatus.id, usedSkill.applyStatus.duration)) {
            const sDef = statusesDb[usedSkill.applyStatus.id];
            const sName = sDef ? locText(sDef.name, usedSkill.applyStatus.id) : usedSkill.applyStatus.id;
            addBattleLog(t('battleStatusApplied', { target: tName, status: sName }));
            state.battle.renderer?.playStatusEffect('party', 0, sDef, `${sDef?.icon || ''}${sName}`);
          }
        }
      } else {
        audio.playSe('se_attack');
        let dmg = Math.max(2, en.atk - Math.floor(tStats.def * 0.55) + Math.floor(Math.random() * 4));
        if (state.battle.defendingIds[target.id]) dmg = Math.max(1, Math.floor(dmg * 0.45));
        target.hp = Math.max(0, target.hp - dmg);
        state.battle.renderer?.playEnemyAttack(idx, dmg, isHero);
        addBattleLog(t('battleEnemyAttack', { enemy: enName, target: tName, dmg }));
      }
    });

    renderBattleBars(); updateHud();
    if (state.battle.enemies.every(e => e.hp <= 0)) {
      state.battle.turnTimer = setTimeout(handleBattleVictory, 500);
      return;
    }

    if (state.player.party.every(m => m.hp <= 0)) {
      addBattleLog(t('battleDefeat'));
      setTimeout(() => {
        healPartyAll();
        const startId = state.game?.player?.startMapId || Object.keys(state.mapRegistry)[0];
        const sp = state.game?.player?.startPos || { x: 1, y: 1 };
        enterMap(startId, sp.x, sp.y, 'down');
        endBattle('lose');
      }, 950);
      return;
    }

    state.battle.defendingIds = {};
    const firstAlive = state.player.party.findIndex(m => m.hp > 0);
    state.battle.actorIdx = firstAlive >= 0 ? firstAlive : 0;
    const firstActor = state.player.party[state.battle.actorIdx];
    const firstTick = tickUnitStatuses(firstActor, 'party', state.battle.actorIdx);
    renderBattleBars(); updateHud();
    if (firstActor.hp <= 0 || firstTick.skipTurn) { state.battle.turnTimer = setTimeout(advanceBattleTurn, 500); return; }
    state.battle.busy = false;
    updateBattleCmdButtons();
    setBattleCmdsDisabled(false);
  }

  function handleBattleVictory() {
    let totalGold = 0, totalSp = 0;
    state.battle.enemies.forEach(en => {
      totalGold += en.rewardGold || 0;
      totalSp += en.rewardSp || 0;
      (en.onDefeat || []).forEach(act => {
        if (act.type === 'incVar') state.player.vars[act.var] = Number(state.player.vars[act.var] || 0) + (Number(act.amount) || 1);
        else if (act.type === 'setFlag') state.player.flags[act.flag] = Boolean(act.value ?? true);
      });
    });

    state.player.gold += totalGold;
    state.player.sp += totalSp;
    state.battle.renderer?.playVictory();
    addBattleLog(t('battleVictory', { gold: totalGold, sp: totalSp }));
    updateHud();
    setTimeout(() => endBattle('win'), 850);
  }

  function endBattle(outcome) {
    if (state.battle.turnTimer) { clearTimeout(state.battle.turnTimer); state.battle.turnTimer = null; }
    const sDb = state.game?.databases?.statuses || {};
    state.player.party.forEach(m => {
      if (Array.isArray(m.statuses)) m.statuses = m.statuses.filter(s => sDb[s.id]?.persistAfterBattle);
    });

    state.battle.active = false;
    state.battle.busy = false;
    state.battle.renderer?.stop();
    document.getElementById('modal-battle').classList.remove('show');
    state.ui.activeModal = null;
    state.player.safeSteps = 3;
    audio.syncSceneBgm();

    const cb = state.battle.resolveBattle;
    state.battle.resolveBattle = null;
    if (cb) cb(outcome);
  }

  // =========================================================================
  // 15. HUD ＆ 各モーダルUI（冒険者パスポート含む）
  // =========================================================================
  function updateHud() {
    const mapRec = getCurrentMap();
    const hero = getHero();
    if (mapRec) {
      document.getElementById('hud-loc').textContent = locText(mapRec.name, mapRec.id);
      document.getElementById('hud-pos').textContent = `(${state.player.x}, ${state.player.y})`;
    }
    if (hero) {
      const st = computeActorStats(hero);
      document.getElementById('txt-hp').textContent = `${hero.hp}/${st.maxHp}`;
      document.getElementById('txt-mp').textContent = `${hero.mp}/${st.maxMp}`;
      document.getElementById('bar-hp').style.width = `${clamp((hero.hp / Math.max(1, st.maxHp)) * 100, 0, 100)}%`;
      document.getElementById('bar-mp').style.width = `${clamp((hero.mp / Math.max(1, st.maxMp)) * 100, 0, 100)}%`;
    }
    document.getElementById('txt-money').textContent = `${state.player.gold} G`;
    document.getElementById('txt-sp').textContent = `SP:${state.player.sp}`;

    const objEl = document.getElementById('txt-objective');
    if (state.player.flags.quest_slime_done) {
      objEl.textContent = state.player.flags.boss_defeated ? t('hudDefaultComplete') : t('hudDefaultBossHint');
    } else if (state.player.flags.quest_slime_accepted) {
      objEl.textContent = t('hudDefaultSlimeQuest', { n: state.player.vars.slime_kills || 0 });
    } else {
      objEl.textContent = locText(state.game?.meta?.title, '');
    }

    const companions = state.player.party.slice(1);
    document.getElementById('txt-party-mini').textContent = companions.length
      ? t('hudCompanions', { names: companions.map(m => locText(m.name)).join(t('battleJoiner')) })
      : '';
  }

  function openModal(id) {
    closeAllModals();
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('show');
    state.ui.activeModal = id;
    if (id === 'modal-status') renderStatusModal();
    if (id === 'modal-items') renderItemsModal();
    if (id === 'modal-party') renderPartyModal();
    if (id === 'modal-warp') renderWarpModal();
    if (id === 'modal-profile') renderProfileModal();
    if (id === 'modal-debug') renderDebugModal();
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach(el => {
      if (el.id !== 'modal-battle') el.classList.remove('show');
    });
    if (!state.battle.active) state.ui.activeModal = null;
  }

  function renderProfileModal() {
    const errEl = document.getElementById('profile-error');
    if (errEl) { errEl.classList.remove('show'); errEl.textContent = ''; }

    const wrap = document.getElementById('profile-summary');
    if (!wrap) return;
    wrap.innerHTML = '';

    const hero = getHero();
    if (!hero) {
      wrap.textContent = t('profileNoData');
      return;
    }
    const st = computeActorStats(hero);
    const cv = document.createElement('canvas');
    cv.className = 'equip-preview-canvas';
    cv.width = 64; cv.height = 64;
    const spr = getPaperDollFrontFrame(hero.appearance, hero.equipment);
    if (spr) {
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, 64, 64);
    }
    wrap.appendChild(cv);

    const itemsDb = state.game?.databases?.items || {};
    const eqNames = Object.values(hero.equipment || {}).filter(Boolean).map(id => locText(itemsDb[id]?.name, id));
    const info = document.createElement('div');
    info.style.cssText = 'flex:1;line-height:1.55;';
    info.innerHTML = `
      <div><strong style="color:#fbbf24;font-size:14px;">${locText(hero.name)}</strong> ${t('profileCounts', { p: state.player.party.length, r: state.player.roster.length })}</div>
      <div>${t('profileStatsLine', { hp: hero.hp, maxHp: st.maxHp, mp: hero.mp, maxMp: st.maxMp, atk: st.atk, def: st.def, matk: st.matk })}</div>
      <div>${t('profileMoneyLine', { gold: state.player.gold, sp: state.player.sp, inv: state.player.inventory.length })}</div>
      <div style="color:#94a3b8;">${t('profileEquipLine', { list: eqNames.length ? eqNames.join(' / ') : t('noneLabel') })}</div>
    `;
    wrap.appendChild(info);
  }

  function getAllControllableMembers() {
    return [
      ...state.player.party.map((m, idx) => ({ member: m, isRoster: false, idx })),
      ...state.player.roster.map((m, idx) => ({ member: m, isRoster: true, idx }))
    ];
  }

  function getSelectedMember(includeRoster = true) {
    const list = includeRoster
      ? getAllControllableMembers().map(x => x.member)
      : state.player.party;
    if (list.length === 0) return null;
    const found = list.find(m => m.id === state.ui.selectedActorId);
    if (found) return found;
    state.ui.selectedActorId = list[0].id;
    return list[0];
  }

  function buildMemberTabs(onSelect, includeRoster = true, labelPrefix = '') {
    const entries = includeRoster
      ? getAllControllableMembers()
      : state.player.party.map((m, idx) => ({ member: m, isRoster: false, idx }));
    if (entries.length <= 1 && !labelPrefix) return null;

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;padding:6px 8px;background:#070d1c;border:1px solid #334155;border-radius:8px;';
    if (labelPrefix) {
      const lbl = document.createElement('span');
      lbl.style.cssText = 'font-size:11px;color:#94a3b8;font-weight:700;margin-right:2px;';
      lbl.textContent = labelPrefix;
      bar.appendChild(lbl);
    }

    const activeActor = getSelectedMember(includeRoster);
    entries.forEach(({ member, isRoster }) => {
      const isActive = activeActor && member.id === activeActor.id;
      const btn = document.createElement('button');
      btn.className = isActive ? 'action-btn primary' : 'action-btn';
      btn.style.cssText = isActive
        ? 'padding:5px 10px;font-size:12px;background:#1e293b;box-shadow:0 0 8px rgba(251,191,36,0.28);'
        : 'padding:5px 10px;font-size:12px;opacity:0.85;';
      btn.textContent = isRoster ? `${locText(member.name)} ${t('tagStandby')}` : locText(member.name);
      btn.onclick = () => {
        state.ui.selectedActorId = member.id;
        onSelect(member);
      };
      bar.appendChild(btn);
    });
    return bar;
  }

  function renderStatusModal() {
    const actor = getSelectedMember(true);
    if (!actor) return;
    if (!actor.stats) actor.stats = {};
    if (!actor.equipment) actor.equipment = {};
    ensureActorSkillMeta(actor);

    const st = computeActorStats(actor);
    const itemsDb = state.game?.databases?.items || {};
    const skillsDb = state.game?.databases?.skills || {};
    const wrap = document.getElementById('status-content');
    wrap.innerHTML = '';

    const tabs = buildMemberTabs(() => renderStatusModal(), true, t('memberSwitchLabel'));
    if (tabs) wrap.appendChild(tabs);

    const prevWrap = document.createElement('div');
    prevWrap.className = 'equip-preview-wrap';
    const cv = document.createElement('canvas');
    cv.className = 'equip-preview-canvas';
    cv.width = 64; cv.height = 64;
    const spr = getPaperDollFrontFrame(actor.appearance, actor.equipment);
    if (spr) {
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, 64, 64);
    }
    prevWrap.appendChild(cv);

    const isLeader = state.player.party[0]?.id === actor.id;
    const isRoster = state.player.roster.some(m => m.id === actor.id);
    const roleTag = isLeader
      ? ` <span style="color:#fbbf24;font-size:11px;">${t('tagLeader')}</span>`
      : (isRoster ? ` <span style="color:#94a3b8;font-size:11px;">${t('tagStandby')}</span>` : ` <span style="color:#38bdf8;font-size:11px;">${t('tagAlly')}</span>`);

    const statsGrid = document.createElement('div');
    statsGrid.className = 'equip-stats-grid';
    statsGrid.innerHTML = `
      <div><strong>${locText(actor.name)}</strong>${roleTag}</div>
      <div>HP: ${actor.hp}/${st.maxHp}</div>
      <div>MP: ${actor.mp}/${st.maxMp}</div>
      <div>${t('statAtk')}: <strong>${st.atk}</strong></div>
      <div>${t('statDef')}: <strong>${st.def}</strong></div>
      <div>${t('statMatk')}: <strong>${st.matk}</strong></div>
      <div>${t('statSpd')}: <strong>${st.spd}</strong></div>
      <div>${t('statSharedSp')}: <strong style="color:#fbbf24;">${state.player.sp}</strong></div>
    `;
    prevWrap.appendChild(statsGrid);
    wrap.appendChild(prevWrap);

    const skillCount = actor.skills.filter(id => skillsDb[id]).length;
    const obsEntries = Object.entries(actor.skillObserve || {}).filter(([id, o]) => !actor.skills.includes(id) && skillsDb[id] && (o?.count || 0) > 0);
    const curTab = state.ui.statusTab || 'equip';

    const subTabBar = document.createElement('div');
    subTabBar.className = 'status-subtabs';
    [
      { id: 'equip',   label: t('tabEquip') },
      { id: 'skills',  label: t('tabSkills', { n: skillCount }) },
      { id: 'observe', label: t('tabObserve', { n: obsEntries.length }) }
    ].forEach(tb => {
      const b = document.createElement('button');
      b.className = `status-subtab ${curTab === tb.id ? 'active' : ''}`;
      b.textContent = tb.label;
      b.onclick = () => { state.ui.statusTab = tb.id; renderStatusModal(); };
      subTabBar.appendChild(b);
    });
    wrap.appendChild(subTabBar);

    if (curTab === 'equip') {
      const slotLabels = {
        weapon: t('slotWeapon'),
        armor: t('slotArmor'),
        head: t('slotHead'),
        shield: t('slotShield'),
        legs: t('slotLegs'),
        back: t('slotBack')
      };
      const alwaysShowSlots = new Set(['weapon', 'armor', 'head', 'shield']);
      Object.entries(slotLabels).forEach(([slot, label]) => {
        const curId = actor.equipment?.[slot] || '';
        const owned = state.player.inventory.filter(inv => itemsDb[inv.id]?.type === slot && inv.qty > 0);
        if (!alwaysShowSlots.has(slot) && !curId && owned.length === 0) return;

        const row = document.createElement('div');
        row.className = 'equip-slot-row';
        row.innerHTML = `<span><strong>${label}</strong></span>`;

        const sel = document.createElement('select');
        sel.className = 'equip-select';
        sel.innerHTML = `<option value="">${t('noneParen')}</option>`;
        if (curId && itemsDb[curId]) {
          const opt = document.createElement('option');
          opt.value = curId;
          opt.textContent = `${locText(itemsDb[curId].name, curId)} ${t('tagEquipped')}`;
          opt.selected = true;
          sel.appendChild(opt);
        }
        owned.forEach(inv => {
          if (inv.id === curId) return;
          const opt = document.createElement('option');
          opt.value = inv.id;
          opt.textContent = `${locText(itemsDb[inv.id].name, inv.id)} (×${inv.qty})`;
          sel.appendChild(opt);
        });
        sel.onchange = () => {
          equipItem(actor, slot, sel.value || null);
          renderStatusModal();
        };
        row.appendChild(sel);
        wrap.appendChild(row);
      });

      const spRow = document.createElement('div');
      spRow.className = 'dbg-row';
      spRow.style.marginTop = '8px';
      const addSpBtn = (label, applyFn) => {
        const b = document.createElement('button');
        b.className = 'action-btn primary';
        b.textContent = label;
        b.onclick = () => {
          if (state.player.sp < 5) { showToast(t('notEnoughSp')); return; }
          state.player.sp -= 5;
          applyFn();
          updateHud();
          renderStatusModal();
        };
        spRow.appendChild(b);
      };
      addSpBtn(t('spBtnHp'), () => {
        actor.stats.maxHp = (actor.stats.maxHp || actor.maxHp || 100) + 15;
        actor.maxHp = (actor.maxHp || 100) + 15;
        actor.hp = (actor.hp || 0) + 15;
      });
      addSpBtn(t('spBtnAtk'), () => {
        actor.stats.atk = (actor.stats.atk || 10) + 3;
      });
      addSpBtn(t('spBtnDef'), () => {
        actor.stats.def = (actor.stats.def || 5) + 2;
      });
      addSpBtn(t('spBtnMatk'), () => {
        actor.stats.matk = (actor.stats.matk || 10) + 3;
      });
      wrap.appendChild(spRow);
    } else if (curTab === 'skills') {
      const validIds = actor.skills.filter(id => skillsDb[id]);
      if (validIds.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12px;color:#94a3b8;padding:12px;background:#070d1c;border:1px solid #334155;border-radius:7px;line-height:1.6;';
        empty.textContent = t('noSkillsDesc');
        wrap.appendChild(empty);
        return;
      }

      const toolbar = document.createElement('div');
      toolbar.className = 'subcmd-toolbar';
      const catWrap = document.createElement('div');
      catWrap.className = 'subcmd-tabs';
      const catDefs = [
        { id: 'all',    label: `${t('catAll')}(${validIds.length})` },
        { id: 'attack', label: t('catAttackMagic') },
        { id: 'heal',   label: t('catHeal') },
        { id: 'skill',  label: t('catSkill') }
      ];
      let curCat = state.ui.statusSkillCat || 'all';
      if (curCat !== 'all' && !validIds.some(id => classifySkillCategory(skillsDb[id]) === curCat)) {
        curCat = 'all';
        state.ui.statusSkillCat = 'all';
      }
      catDefs.forEach(cd => {
        const cnt = cd.id === 'all' ? validIds.length : validIds.filter(id => classifySkillCategory(skillsDb[id]) === cd.id).length;
        if (cd.id !== 'all' && cnt === 0) return;
        const b = document.createElement('button');
        b.className = `subcmd-tab ${curCat === cd.id ? 'active' : ''}`;
        b.textContent = cd.id === 'all' ? cd.label : `${cd.label}(${cnt})`;
        b.onclick = () => { state.ui.statusSkillCat = cd.id; renderStatusModal(); };
        catWrap.appendChild(b);
      });
      toolbar.appendChild(catWrap);

      const sortBtn = document.createElement('button');
      sortBtn.className = 'subcmd-sort';
      sortBtn.textContent = state.ui.statusSkillSort === 'mastery' ? t('sortMastery') : t('sortOrder');
      sortBtn.onclick = () => {
        state.ui.statusSkillSort = state.ui.statusSkillSort === 'mastery' ? 'order' : 'mastery';
        renderStatusModal();
      };
      toolbar.appendChild(sortBtn);
      wrap.appendChild(toolbar);

      let list = validIds.filter(id => curCat === 'all' || classifySkillCategory(skillsDb[id]) === curCat);
      if (state.ui.statusSkillSort === 'mastery') {
        list = [...list].sort((a, b) => getSkillMasteryInfo(actor, b).uses - getSkillMasteryInfo(actor, a).uses);
      }

      const box = document.createElement('div');
      box.className = 'scroll-list-box';
      list.forEach(skId => {
        const sk = skillsDb[skId];
        const info = getSkillMasteryInfo(actor, skId);
        const col = getMasteryBadgeColor(info.lv);
        const card = document.createElement('div');
        card.className = 'mastery-card';
        const nextTxt = info.isMax
          ? t('masteryMax')
          : t('masteryProgress', { uses: info.uses, next: info.nextUses, rem: info.remaining });
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span><strong>${locText(sk.name, skId)}</strong> <span class="skill-tag">${getSkillTargetShort(sk)}</span> <span style="color:#38bdf8;font-size:11px;">MP${sk.mpCost || 0}</span></span>
            <span style="color:${col};font-weight:700;font-size:11.5px;">${t('masteryPower', { lv: info.lv, star: info.isMax ? '★' : '', pct: info.percent })}</span>
          </div>
          <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${info.title} · ${nextTxt}</div>
          <div class="mastery-bar-track"><div class="mastery-bar-fill" style="width:${Math.round(info.progress * 100)}%;background:${col};"></div></div>
        `;
        box.appendChild(card);
      });
      wrap.appendChild(box);
    } else if (curTab === 'observe') {
      const note = document.createElement('div');
      note.style.cssText = 'font-size:11px;color:#94a3b8;margin-bottom:8px;padding:6px 8px;background:rgba(15,23,42,0.7);border-radius:6px;line-height:1.5;';
      const { min: obsMin, max: obsMax } = getObserveRange(null);
      const reqLv = getObserveMinCasterLv(null);
      note.textContent = t('observeNote', { lv: reqLv, min: obsMin, max: obsMax });
      wrap.appendChild(note);

      if (obsEntries.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12px;color:#94a3b8;padding:10px;background:#070d1c;border:1px solid #334155;border-radius:7px;';
        empty.textContent = t('observeEmpty');
        wrap.appendChild(empty);
      } else {
        const box = document.createElement('div');
        box.className = 'scroll-list-box';
        obsEntries
          .sort((a, b) => (b[1].count || 0) - (a[1].count || 0))
          .forEach(([skId, obs]) => {
            const sk = skillsDb[skId];
            const stg = getObserveStageInfo(obs);
            const card = document.createElement('div');
            card.className = 'mastery-card';
            card.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span><strong>${locText(sk.name, skId)}</strong> <span class="skill-tag">${getSkillTargetShort(sk)}</span></span>
                <span style="color:${stg.color};font-weight:700;font-size:11px;">${stg.label}</span>
              </div>
              <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${t('observeCountLine', { count: obs.count })}</div>
              <div class="mastery-bar-track"><div class="mastery-bar-fill" style="width:${Math.round(stg.ratio * 100)}%;background:${stg.color};"></div></div>
            `;
            box.appendChild(card);
          });
        wrap.appendChild(box);
      }
    }
  }

  function renderItemsModal() {
    const wrap = document.getElementById('items-content');
    const itemsDb = state.game?.databases?.items || {};
    const skillsDb = state.game?.databases?.skills || {};
    wrap.innerHTML = '';

    const target = getSelectedMember(false) || getHero();
    if (target) ensureActorSkillMeta(target);
    const tabs = buildMemberTabs(() => renderItemsModal(), false, t('targetMemberLabel'));
    if (tabs) wrap.appendChild(tabs);

    if (target) {
      const tst = computeActorStats(target);
      const info = document.createElement('div');
      info.style.cssText = 'font-size:11.5px;color:#cbd5e1;margin-bottom:8px;padding:4px 8px;background:rgba(15,23,42,0.7);border-radius:5px;';
      info.innerHTML = t('itemsSelected', { name: locText(target.name), hp: target.hp, maxHp: tst.maxHp, mp: target.mp, maxMp: tst.maxMp, atk: tst.atk, def: tst.def });
      wrap.appendChild(info);
    }

    if (state.player.inventory.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:12px;color:#94a3b8;';
      empty.textContent = t('itemsEmpty');
      wrap.appendChild(empty);
      return;
    }

    const equipTypes = new Set(['weapon', 'armor', 'head', 'shield', 'legs', 'back']);
    const getItemCat = (def) => {
      if (isBookItem(def)) return 'book';
      if (def.type === 'consumable') return 'consumable';
      if (equipTypes.has(def.type)) return 'equip';
      return 'other';
    };

    let curCat = state.ui.itemsTab || 'all';
    if (curCat !== 'all' && !state.player.inventory.some(inv => {
      const d = itemsDb[inv.id];
      return d && inv.qty > 0 && getItemCat(d) === curCat;
    })) {
      curCat = 'all';
      state.ui.itemsTab = 'all';
    }
    const catBar = document.createElement('div');
    catBar.className = 'subcmd-toolbar';
    const catTabs = document.createElement('div');
    catTabs.className = 'subcmd-tabs';
    [
      { id: 'all',        label: t('catAll') },
      { id: 'consumable', label: t('itemCatConsumable') },
      { id: 'book',       label: t('itemCatBook') },
      { id: 'equip',      label: t('itemCatEquip') }
    ].forEach(cd => {
      const cnt = state.player.inventory.filter(inv => {
        const d = itemsDb[inv.id];
        return d && inv.qty > 0 && (cd.id === 'all' || getItemCat(d) === cd.id);
      }).length;
      if (cd.id !== 'all' && cnt === 0) return;
      const b = document.createElement('button');
      b.className = `subcmd-tab ${curCat === cd.id ? 'active' : ''}`;
      b.textContent = `${cd.label}(${cnt})`;
      b.onclick = () => { state.ui.itemsTab = cd.id; renderItemsModal(); };
      catTabs.appendChild(b);
    });
    catBar.appendChild(catTabs);
    wrap.appendChild(catBar);

    const listBox = document.createElement('div');
    listBox.className = 'scroll-list-box';
    const filtered = state.player.inventory.filter(inv => {
      const d = itemsDb[inv.id];
      return d && inv.qty > 0 && (curCat === 'all' || getItemCat(d) === curCat);
    });

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:12px;color:#94a3b8;padding:8px;';
      empty.textContent = t('itemsCatEmpty');
      listBox.appendChild(empty);
      wrap.appendChild(listBox);
      return;
    }

    filtered.forEach(inv => {
      const def = itemsDb[inv.id];
      if (!def) return;
      const row = document.createElement('div');
      row.className = 'list-item';

      const itemName = locText(def.name, inv.id);
      const bookFlag = isBookItem(def);
      const taughtSk = bookFlag && def.teachesSkill ? skillsDb[def.teachesSkill] : null;
      const taughtName = taughtSk ? locText(taughtSk.name, def.teachesSkill) : '';
      const subText = bookFlag && taughtSk
        ? `<div style="font-size:10.5px;color:#7dd3fc;">${t('bookSubText', { skill: taughtName, mp: taughtSk.mpCost || 0, once: def.consumeOnRead === false ? '' : t('bookOneTime') })}</div>`
        : `<span style="color:#94a3b8;font-size:11px;"> (${def.type})</span>`;

      row.innerHTML = `<div style="min-width:0;"><strong>${itemName}</strong> ×${inv.qty}${subText}</div>`;
      const acts = document.createElement('div');
      acts.className = 'list-item-actions';

      if (bookFlag && def.teachesSkill) {
        const alreadyKnown = Boolean(target && target.skills.includes(def.teachesSkill));
        const readBtn = document.createElement('button');
        readBtn.className = alreadyKnown ? 'close-btn' : 'action-btn primary';
        readBtn.style.padding = '4px 10px';
        readBtn.textContent = alreadyKnown ? t('btnLearned') : t('btnRead');
        readBtn.disabled = alreadyKnown || !taughtSk;
        readBtn.onclick = () => {
          if (!target || !taughtSk) return;
          if (target.skills.includes(def.teachesSkill)) {
            showToast(t('alreadyKnowsSkill', { actor: locText(target.name), skill: taughtName }));
            return;
          }
          if (def.consumeOnRead !== false && !removeItem(inv.id, 1)) return;
          learnSkillForActor(target, def.teachesSkill, 0);
          audio.playSe('se_magic');
          showToast(t('evLearnedSkill', { actor: locText(target.name), skill: taughtName }));
          updateHud();
          renderItemsModal();
        };
        acts.appendChild(readBtn);
      } else if (def.type === 'consumable') {
        const useBtn = document.createElement('button');
        useBtn.className = 'choice-btn'; useBtn.style.padding = '4px 10px'; useBtn.textContent = t('btnUse');
        useBtn.onclick = () => {
          if (!target || !removeItem(inv.id, 1)) return;
          const st = computeActorStats(target);
          if (def.healHp) target.hp = Math.min(st.maxHp, target.hp + def.healHp);
          if (Array.isArray(def.cureStatuses) && target.statuses) {
            target.statuses = target.statuses.filter(s => !def.cureStatuses.includes(s.id));
          }
          audio.playSe('se_magic');
          showToast(t('usedItemToast', { actor: locText(target.name), item: itemName }));
          updateHud(); renderItemsModal();
        };
        acts.appendChild(useBtn);
      } else if (equipTypes.has(def.type)) {
        const eqBtn = document.createElement('button');
        eqBtn.className = 'action-btn primary'; eqBtn.style.padding = '4px 10px'; eqBtn.textContent = t('btnEquip');
        eqBtn.onclick = () => {
          if (!target) return;
          equipItem(target, def.type, inv.id);
          showToast(t('equippedItemToast', { actor: locText(target.name), item: itemName }));
          renderItemsModal();
        };
        acts.appendChild(eqBtn);
      }
      row.appendChild(acts);
      listBox.appendChild(row);
    });
    wrap.appendChild(listBox);
  }

  function renderPartyModal() {
    const wrap = document.getElementById('party-content');
    wrap.innerHTML = '';

    const createMemberRow = (m, idx, isRoster) => {
      const st = computeActorStats(m);
      const row = document.createElement('div');
      row.className = 'list-item';

      const left = document.createElement('div');
      left.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;';

      const cv = document.createElement('canvas');
      cv.width = 40; cv.height = 40;
      cv.style.cssText = 'width:40px;height:40px;border-radius:6px;border:1px solid #475569;background:#070d1c;flex-shrink:0;';
      const spr = getPaperDollFrontFrame(m.appearance, m.equipment);
      if (spr) {
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = true;
        g.drawImage(spr, 0, 0, spr.width, spr.height, 0, 0, 40, 40);
      }
      left.appendChild(cv);

      const mName = locText(m.name);
      const txt = document.createElement('div');
      txt.innerHTML = `<strong>${mName}</strong> ${(!isRoster && idx === 0) ? `<span style="color:#fbbf24;font-size:11px;">${t('tagLeader')}</span>` : ''}<div style="font-size:11px;color:#94a3b8;">${t('profileStatsLine', { hp: m.hp, maxHp: st.maxHp, mp: m.mp, maxMp: st.maxMp, atk: st.atk, def: st.def, matk: st.matk })}</div>`;
      left.appendChild(txt);
      row.appendChild(left);

      const acts = document.createElement('div');
      acts.className = 'list-item-actions';

      const eqBtn = document.createElement('button');
      eqBtn.className = 'action-btn primary';
      eqBtn.style.padding = '4px 9px';
      eqBtn.textContent = t('partyEquipBtn');
      eqBtn.onclick = () => {
        state.ui.selectedActorId = m.id;
        openModal('modal-status');
      };
      acts.appendChild(eqBtn);

      if (!isRoster && idx > 0) {
        const leadBtn = document.createElement('button');
        leadBtn.className = 'choice-btn';
        leadBtn.style.padding = '4px 9px';
        leadBtn.textContent = t('partyLeadBtn');
        leadBtn.onclick = () => {
          const picked = state.player.party.splice(idx, 1)[0];
          state.player.party.unshift(picked);
          state.ui.selectedActorId = picked.id;
          updateHud(); renderPartyModal();
          showToast(t('partyLeadToast', { name: locText(picked.name) }));
        };
        acts.appendChild(leadBtn);

        const waitBtn = document.createElement('button');
        waitBtn.className = 'close-btn';
        waitBtn.textContent = t('partyWaitBtn');
        waitBtn.onclick = () => {
          state.player.party.splice(idx, 1);
          state.player.roster.push(m);
          updateHud(); renderPartyModal();
        };
        acts.appendChild(waitBtn);
      } else if (isRoster) {
        const joinBtn = document.createElement('button');
        joinBtn.className = 'choice-btn';
        joinBtn.style.padding = '4px 10px';
        joinBtn.textContent = t('partyJoinBtn');
        joinBtn.onclick = () => {
          if (state.player.party.length >= 4) { showToast(t('partyMaxToast')); return; }
          state.player.roster.splice(idx, 1);
          state.player.party.push(m);
          updateHud(); renderPartyModal();
        };
        acts.appendChild(joinBtn);
      }

      row.appendChild(acts);
      return row;
    };

    state.player.party.forEach((m, idx) => wrap.appendChild(createMemberRow(m, idx, false)));

    if (state.player.roster.length > 0) {
      const h = document.createElement('div');
      h.style.cssText = 'font-size:12px;color:#7dd3fc;margin:8px 0 4px;';
      h.textContent = t('partyStandbyHeader');
      wrap.appendChild(h);
      state.player.roster.forEach((m, idx) => wrap.appendChild(createMemberRow(m, idx, true)));
    }
  }

  function renderWarpModal() {
    const wrap = document.getElementById('warp-list');
    wrap.innerHTML = '';
    const unlocked = Object.values(state.waypointRegistry).filter(wp => state.player.unlockedWaypoints[wp.id]);
    if (unlocked.length === 0) {
      wrap.innerHTML = `<div style="font-size:12px;color:#94a3b8;">${t('warpEmpty')}</div>`;
      return;
    }
    unlocked.forEach(wp => {
      const wpName = locText(wp.name, wp.id);
      const mapName = locText(wp.mapName, wp.mapId);
      const row = document.createElement('div');
      row.className = 'list-item';
      row.innerHTML = `<span><strong>${wpName}</strong> <span style="color:#94a3b8;">(${mapName})</span></span>`;
      const btn = document.createElement('button');
      btn.className = 'choice-btn'; btn.style.padding = '4px 12px'; btn.textContent = t('warpGoBtn');
      btn.onclick = () => {
        closeAllModals();
        audio.playSe('se_magic');
        enterMap(wp.mapId, wp.x, wp.y, 'down');
        showToast(t('evWarpedTo', { name: wpName }));
      };
      row.appendChild(btn);
      wrap.appendChild(row);
    });
  }

  function renderDebugModal() {
    const mapRec = getCurrentMap();
    document.getElementById('debug-info').textContent = t('debugInfo', {
      map: mapRec ? mapRec.id : '-',
      x: state.player.x,
      y: state.player.y,
      stack: state.mapStack.join(' > '),
      vars: JSON.stringify(state.player.vars)
    });

    const panel = document.getElementById('debug-flags-panel');
    panel.innerHTML = `<h4>${t('debugFlagsHeader')}</h4>`;
    const row = document.createElement('div');
    row.className = 'dbg-row';
    const flagKeys = Object.keys(state.player.flags);
    if (flagKeys.length === 0) {
      row.innerHTML = `<span style="color:#94a3b8;">${t('debugNoFlags')}</span>`;
    } else {
      flagKeys.forEach(k => {
        const b = document.createElement('button');
        b.className = `flag-pill ${state.player.flags[k] ? 'on' : ''}`;
        b.textContent = `${k}: ${state.player.flags[k] ? 'ON' : 'OFF'}`;
        b.onclick = () => { state.player.flags[k] = !state.player.flags[k]; updateHud(); renderDebugModal(); };
        row.appendChild(b);
      });
    }
    panel.appendChild(row);
  }

  // =========================================================================
  // 16. ゲーム読込（キャラ引継ぎ対応）・セーブ／ロード
  // =========================================================================
  async function loadGameFromObject(rawObj, sourceBaseUrl = '', loadOpts = {}) {
    const errEl = document.getElementById('launcher-error');
    if (errEl) { errEl.classList.remove('show'); errEl.textContent = ''; }

    try {
      if (!rawObj || typeof rawObj !== 'object' || !rawObj.worldTree) {
        throw new Error(t('errMissingWorldTree'));
      }

      // 「現在のキャラを引き継いで新ゲーム開始」が有効なら事前にプロフィールをパッケージ化
      let carriedProfile = null;
      if (loadOpts.carryProfile && state.game && state.player.party.length > 0) {
        carriedProfile = buildPortableProfile();
      }

      state.rawGameJson = deepClone(rawObj);
      state.gameBaseUrl = sourceBaseUrl || window.location.href;

      const resolved = await resolveRefs(deepClone(rawObj), state.gameBaseUrl);
      state.game = resolved;
      const rawAssetBase = resolved.meta?.assetBaseUrl || './assets/';
      state.assetBaseUrl = joinUrl(state.gameBaseUrl, rawAssetBase);

      syncTitleTexts();

      const pCfg = resolved.player || {};
      const actorsDb = resolved.databases?.actors || {};
      const heroTpl = actorsDb[pCfg.actorId] || Object.values(actorsDb)[0] || {
        id: 'hero', name: { ja: '主人公', en: 'Hero' },
        stats: { hp: 100, maxHp: 100, mp: 30, maxMp: 30, atk: 12, def: 6, matk: 12 },
        equipment: {}, skills: []
      };
      const hero = {
        ...deepClone(heroTpl),
        hp: heroTpl.stats?.hp ?? 100,
        maxHp: heroTpl.stats?.maxHp ?? heroTpl.stats?.hp ?? 100,
        mp: heroTpl.stats?.mp ?? 30,
        maxMp: heroTpl.stats?.maxMp ?? heroTpl.stats?.mp ?? 30,
        skills: deepClone(heroTpl.skills || []),
        skillMastery: deepClone(heroTpl.skillMastery || {}),
        skillObserve: deepClone(heroTpl.skillObserve || {}),
        statuses: []
      };

      state.player.party = [hero];
      state.ui.selectedActorId = hero.id;
      state.player.roster = [];
      state.player.gold = Number(pCfg.initialGold) || 0;
      state.player.sp = Number(pCfg.initialSp) || 0;
      state.player.inventory = deepClone(pCfg.initialInventory || []);
      state.player.flags = deepClone(pCfg.initialFlags || {});
      state.player.vars = deepClone(pCfg.initialVars || {});
      state.player.openedChests = {};
      state.player.doneTileEvents = {};
      state.player.unlockedWaypoints = {};

      compileWorldTree(resolved.worldTree);
      preloadGameAssets(resolved);

      // 引き継ぎプロフィールがあれば新ゲームへ適用
      let carriedNote = '';
      if (carriedProfile) {
        try {
          importPortableProfile(carriedProfile, { importHero: true, importParty: true, importItems: true, importGold: true });
          carriedNote = t('carriedOk');
        } catch (carryErr) {
          carriedNote = t('carriedSkip', { msg: carryErr.message });
        }
      }

      const startMapId = pCfg.startMapId && state.mapRegistry[pCfg.startMapId]
        ? pCfg.startMapId
        : resolved.worldTree.id;
      const sp = pCfg.startPos || { x: 1, y: 1 };
      enterMap(startMapId, sp.x, sp.y, 'down');

      closeAllModals();
      showToast(t('gameLoadedToast', { title: locText(resolved.meta?.title, 'RPG'), note: carriedNote }));
      autoTranslator.pretranslateGameData();
    } catch (err) {
      console.error('[LoadGame Error]', err);
      if (errEl) {
        errEl.textContent = t('errJsonLoad', { msg: err.message });
        errEl.classList.add('show');
      }
      showToast(t('errJsonLoadToast'));
    }
  }

  async function loadDefaultStory(loadOpts = {}) {
    try {
      const url = new URL('./data/default_story.json', window.location.href).href;
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      await loadGameFromObject(json, window.location.href, loadOpts);
    } catch (_) {
      await loadGameFromObject(DEFAULT_STORY_FALLBACK, window.location.href, loadOpts);
    }
  }

  function getSaveKey() {
    const title = getBaseText(state.game?.meta?.title) || 'default';
    return SAVE_PREFIX + title;
  }

  function saveGame() {
    try {
      const payload = {
        currentMapId: state.currentMapId,
        player: {
          x: state.player.x, y: state.player.y, dir: state.player.dir,
          gold: state.player.gold, sp: state.player.sp,
          party: state.player.party, roster: state.player.roster,
          inventory: state.player.inventory,
          flags: state.player.flags, vars: state.player.vars,
          openedChests: state.player.openedChests,
          doneTileEvents: state.player.doneTileEvents,
          unlockedWaypoints: state.player.unlockedWaypoints
        }
      };
      localStorage.setItem(getSaveKey(), JSON.stringify(payload));
      showToast(t('saved'));
    } catch (e) {
      showToast(t('saveFailed'));
    }
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(getSaveKey());
      if (!raw) { showToast(t('noSave')); return; }
      const data = JSON.parse(raw);
      Object.assign(state.player, data.player);
      enterMap(data.currentMapId, state.player.x, state.player.y, state.player.dir);
      closeAllModals();
      showToast(t('loaded'));
    } catch (e) {
      showToast(t('loadFailed'));
    }
  }

  function setLanguage(lang, notify = false) {
    state.lang = (lang === 'en') ? 'en' : 'ja';
    try { localStorage.setItem(LANG_STORAGE_KEY, state.lang); } catch (_) {}
    applyLanguage();
    if (notify) showToast(t(state.lang === 'en' ? 'langSwitchedEn' : 'langSwitchedJa'));
    if (state.game && state.lang !== getSourceLang()) {
      autoTranslator.pretranslateGameData();
    }
  }

  function applyLanguage() {
    document.documentElement.lang = state.lang;
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('btn-lang', t('langBtn'));
    setTxt('btn-sound', audio.enabled ? t('soundOn') : t('soundOff'));
    setTxt('btn-launcher', t('launcherBtn'));
    setTxt('btn-profile', t('profileBtn'));
    setTxt('btn-debug', t('debugBtn'));
    setTxt('btn-dpad', t('dpadBtn'));
    setTxt('btn-warp', t('warpBtn'));
    setTxt('btn-interact', t('interactBtn'));
    setTxt('btn-menu', t('menuBtn'));
    setTxt('cmd-attack', t('cmdAttack'));
    setTxt('cmd-magic', t('cmdMagic'));
    setTxt('cmd-defend', t('cmdDefend'));
    setTxt('cmd-item', t('cmdItem'));
    setTxt('cmd-scout', t('cmdScout'));
    setTxt('cmd-run', t('cmdRun'));
    setTxt('dialog-hint', t('dialogHint'));
    translateStaticDom();
    syncTitleTexts();
    updateHud();
    if (state.battle.active) {
      renderBattleBars();
      updateBattleCmdButtons();
      const sub = document.getElementById('battle-subcmds');
      if (sub && sub.classList.contains('show')) sub.classList.remove('show');
    }
    refreshActiveModal();
  }

  // =========================================================================
  // 17. イベントバインド・ランチャー・冒険者パスポート操作・メインループ
  // =========================================================================
  function bindEvents() {
    const unlockAudio = () => audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    window.addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (MOVE_KEY_CODES.includes(e.code)) {
        if (e.repeat && state.player.ignoreRepeatMoveKeys) return;
        state.player.ignoreRepeatMoveKeys = false;
      }
      state.keys[e.code] = true;

      if (e.code === 'Enter' || e.code === 'Space') {
        if (!state.battle.active && !state.ui.activeModal) { e.preventDefault(); interact(); }
      } else if (e.code === 'KeyM') {
        if (!state.battle.active && !state.dialog.active) {
          state.ui.activeModal === 'modal-menu' ? closeAllModals() : openModal('modal-menu');
        }
      } else if (e.code === 'KeyT') {
        if (!state.battle.active && !state.dialog.active) {
          state.ui.activeModal === 'modal-warp' ? closeAllModals() : openModal('modal-warp');
        }
      } else if (e.code === 'KeyP') {
        if (!state.battle.active && !state.dialog.active) {
          state.ui.activeModal === 'modal-profile' ? closeAllModals() : openModal('modal-profile');
        }
      } else if (e.code === 'KeyD') {
        if (!state.battle.active && !state.dialog.active) {
          state.ui.activeModal === 'modal-debug' ? closeAllModals() : openModal('modal-debug');
        }
      } else if (e.code === 'Escape') {
        if (state.ui.activeModal && state.ui.activeModal !== 'modal-battle') closeAllModals();
      }
    });
    window.addEventListener('keyup', e => {
      state.keys[e.code] = false;
      if (MOVE_KEY_CODES.includes(e.code)) state.player.ignoreRepeatMoveKeys = false;
    });

    document.getElementById('dialog-box').onclick = advanceDialog;
    document.getElementById('btn-launcher').onclick = () => openModal('modal-launcher');
    document.getElementById('btn-side-launcher').onclick = () => openModal('modal-launcher');
    document.getElementById('btn-profile').onclick = () => openModal('modal-profile');
    document.getElementById('btn-side-profile').onclick = () => openModal('modal-profile');
    document.getElementById('btn-lang').onclick = () => setLanguage(state.lang === 'ja' ? 'en' : 'ja', true);
    document.getElementById('btn-sound').onclick = () => audio.toggle();
    document.getElementById('btn-debug').onclick = () => openModal('modal-debug');
    document.getElementById('btn-dpad').onclick = () => document.getElementById('dpad').classList.toggle('show');
    document.getElementById('btn-warp').onclick = () => openModal('modal-warp');
    document.getElementById('btn-interact').onclick = interact;
    document.getElementById('btn-menu').onclick = () => openModal('modal-menu');

    document.getElementById('open-status').onclick = () => openModal('modal-status');
    document.getElementById('open-items').onclick = () => openModal('modal-items');
    document.getElementById('open-party').onclick = () => openModal('modal-party');
    document.getElementById('open-warp').onclick = () => openModal('modal-warp');
    document.getElementById('open-profile').onclick = () => openModal('modal-profile');
    document.getElementById('btn-save').onclick = saveGame;
    document.getElementById('btn-load').onclick = loadGame;

    document.querySelectorAll('[data-close]').forEach(btn => { btn.onclick = closeAllModals; });

    document.querySelectorAll('.dpad-btn').forEach(btn => {
      const dir = btn.dataset.dir;
      const start = (e) => { e.preventDefault(); tryStartMove(dir); };
      btn.addEventListener('mousedown', start);
      btn.addEventListener('touchstart', start, { passive: false });
    });

    // --- ランチャー操作 ---
    const isCarryChecked = () => Boolean(document.getElementById('chk-carry-profile')?.checked);

    document.getElementById('btn-load-default').onclick = () => loadDefaultStory({ carryProfile: isCarryChecked() });
    document.getElementById('btn-open-json-file').onclick = () => document.getElementById('input-json-file').click();
    document.getElementById('btn-copy-ai-prompt').onclick = () => {
      navigator.clipboard?.writeText(AI_PROMPT_TEMPLATE)
        .then(() => showToast(t('promptCopied')))
        .catch(() => {
          document.getElementById('json-paste-area').value = AI_PROMPT_TEMPLATE;
          showToast(t('promptShown'));
        });
    };

    const handleJsonFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          loadGameFromObject(parsed, window.location.href, { carryProfile: isCarryChecked() });
        } catch (err) {
          const errEl = document.getElementById('launcher-error');
          errEl.textContent = t('errJsonSyntax', { msg: err.message });
          errEl.classList.add('show');
        }
      };
      reader.readAsText(file);
    };

    document.getElementById('input-json-file').onchange = (e) => {
      handleJsonFile(e.target.files?.[0]);
      e.target.value = '';
    };

    const dropZone = document.getElementById('drop-zone');
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', e => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      handleJsonFile(e.dataTransfer?.files?.[0]);
    });

    document.getElementById('btn-run-pasted-json').onclick = () => {
      const text = document.getElementById('json-paste-area').value.trim();
      if (!text) return;
      try {
        const parsed = JSON.parse(text);
        loadGameFromObject(parsed, window.location.href, { carryProfile: isCarryChecked() });
      } catch (err) {
        const errEl = document.getElementById('launcher-error');
        errEl.textContent = t('errJsonSyntax', { msg: err.message });
        errEl.classList.add('show');
      }
    };

    document.getElementById('btn-load-url').onclick = async () => {
      const url = document.getElementById('json-url-input').value.trim();
      if (!url) return;
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const parsed = await res.json();
        await loadGameFromObject(parsed, url, { carryProfile: isCarryChecked() });
      } catch (err) {
        const errEl = document.getElementById('launcher-error');
        errEl.textContent = t('errUrlLoad', { msg: err.message });
        errEl.classList.add('show');
      }
    };

    // --- 冒険者パスポート（プロフィール エクスポート／インポート） ---
    document.getElementById('btn-profile-download').onclick = () => {
      const prof = buildPortableProfile();
      const text = JSON.stringify(prof, null, 2);
      const blob = new Blob([text], { type: 'application/json' });
      const u = URL.createObjectURL(blob);
      const heroName = (getBaseText(getHero()?.name) || 'adventurer').replace(/[^\w\u3040-\u30ff\u4e00-\u9fff-]/g, '_');
      const a = document.createElement('a');
      a.href = u;
      a.download = `profile_${heroName}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
      showToast(t('profileExported'));
    };

    document.getElementById('btn-profile-copy').onclick = () => {
      const text = JSON.stringify(buildPortableProfile(), null, 2);
      navigator.clipboard?.writeText(text)
        .then(() => showToast(t('profileCopied')))
        .catch(() => {
          document.getElementById('profile-json-area').value = text;
          showToast(t('profileShown'));
        });
    };

    document.getElementById('btn-profile-preview').onclick = () => {
      document.getElementById('profile-json-area').value = JSON.stringify(buildPortableProfile(), null, 2);
      showToast(t('profilePreviewShown'));
    };

    const getProfileImportOpts = () => ({
      importHero:  Boolean(document.getElementById('imp-opt-hero')?.checked),
      importParty: Boolean(document.getElementById('imp-opt-party')?.checked),
      importItems: Boolean(document.getElementById('imp-opt-items')?.checked),
      importGold:  Boolean(document.getElementById('imp-opt-gold')?.checked)
    });

    const applyProfileText = (text) => {
      const errEl = document.getElementById('profile-error');
      errEl.classList.remove('show'); errEl.textContent = '';
      try {
        const parsed = JSON.parse(text);
        importPortableProfile(parsed, getProfileImportOpts());
        renderProfileModal();
        showToast(t('profileImported'));
      } catch (err) {
        errEl.textContent = t('errImportPrefix', { msg: err.message });
        errEl.classList.add('show');
      }
    };

    const handleProfileFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        document.getElementById('profile-json-area').value = reader.result;
        applyProfileText(reader.result);
      };
      reader.readAsText(file);
    };

    document.getElementById('btn-profile-file').onclick = () => document.getElementById('input-profile-file').click();
    document.getElementById('input-profile-file').onchange = (e) => {
      handleProfileFile(e.target.files?.[0]);
      e.target.value = '';
    };

    const profDrop = document.getElementById('profile-drop-zone');
    profDrop.addEventListener('dragover', e => { e.preventDefault(); profDrop.classList.add('dragover'); });
    profDrop.addEventListener('dragleave', () => profDrop.classList.remove('dragover'));
    profDrop.addEventListener('drop', e => {
      e.preventDefault();
      profDrop.classList.remove('dragover');
      handleProfileFile(e.dataTransfer?.files?.[0]);
    });

    document.getElementById('btn-profile-apply').onclick = () => {
      const text = document.getElementById('profile-json-area').value.trim();
      if (!text) return;
      applyProfileText(text);
    };

    // --- デバッグ操作 ---
    document.getElementById('dbg-test-battle').onclick = () => {
      closeAllModals();
      const ids = Object.keys(state.game?.databases?.enemies || {});
      startBattleAsync({ enemyIds: ids.slice(0, 2), canEscape: true });
    };
    document.getElementById('dbg-heal-all').onclick = () => { healPartyAll(); showToast(t('debugHealedAll')); };
    document.getElementById('dbg-add-gold').onclick = () => { state.player.gold += 500; updateHud(); showToast('+500 G'); };
    document.getElementById('dbg-export-json').onclick = () => {
      if (!state.rawGameJson) return;
      const blob = new Blob([JSON.stringify(state.rawGameJson, null, 2)], { type: 'application/json' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u; a.download = 'exported_story.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    };

    // --- バトルコマンド ---
    document.getElementById('cmd-attack').onclick = () => performBattleAction('attack');
    document.getElementById('cmd-defend').onclick = () => performBattleAction('defend');
    document.getElementById('cmd-scout').onclick = () => performBattleAction('scout');
    document.getElementById('cmd-run').onclick = () => performBattleAction('run');

    const renderBattleMagicSubcmds = () => {
      const actor = state.player.party[state.battle.actorIdx] || state.player.party[0];
      const sub = document.getElementById('battle-subcmds');
      if (!actor || !sub) return;
      ensureActorSkillMeta(actor);
      sub.innerHTML = '';
      sub.dataset.kind = 'magic';

      const skillsDb = state.game?.databases?.skills || {};
      const validIds = actor.skills.filter(id => skillsDb[id]);
      if (validIds.length === 0) {
        sub.classList.remove('show');
        addBattleLog(t('battleNoSkills', { actor: locText(actor.name) }));
        return;
      }

      const catDefs = [
        { id: 'all',    label: t('catAll') },
        { id: 'attack', label: t('catAttackShort') },
        { id: 'heal',   label: t('catHeal') },
        { id: 'skill',  label: t('catSkill') }
      ];
      const nonEmptyCats = catDefs.filter(cd =>
        cd.id !== 'all' && validIds.some(id => classifySkillCategory(skillsDb[id]) === cd.id)
      );
      if (state.ui.battleSkillCat !== 'all' && !nonEmptyCats.some(c => c.id === state.ui.battleSkillCat)) {
        state.ui.battleSkillCat = 'all';
      }

      const toolbar = document.createElement('div');
      toolbar.className = 'subcmd-toolbar';
      const tabWrap = document.createElement('div');
      tabWrap.className = 'subcmd-tabs';

      if (nonEmptyCats.length > 1) {
        [catDefs[0], ...nonEmptyCats].forEach(cd => {
          const cnt = cd.id === 'all' ? validIds.length : validIds.filter(id => classifySkillCategory(skillsDb[id]) === cd.id).length;
          const b = document.createElement('button');
          b.className = `subcmd-tab ${state.ui.battleSkillCat === cd.id ? 'active' : ''}`;
          b.textContent = `${cd.label}(${cnt})`;
          b.onclick = () => { state.ui.battleSkillCat = cd.id; renderBattleMagicSubcmds(); };
          tabWrap.appendChild(b);
        });
      } else {
        const lbl = document.createElement('span');
        lbl.style.cssText = 'font-size:11px;color:#94a3b8;font-weight:700;';
        lbl.textContent = t('battleSkillCount', { n: validIds.length });
        tabWrap.appendChild(lbl);
      }
      toolbar.appendChild(tabWrap);

      if (validIds.length > 1) {
        const sortBtn = document.createElement('button');
        sortBtn.className = 'subcmd-sort';
        sortBtn.textContent = state.ui.battleSkillSort === 'mastery' ? t('sortMastery') : t('sortOrder');
        sortBtn.onclick = () => {
          state.ui.battleSkillSort = state.ui.battleSkillSort === 'mastery' ? 'order' : 'mastery';
          renderBattleMagicSubcmds();
        };
        toolbar.appendChild(sortBtn);
      }
      sub.appendChild(toolbar);

      let list = validIds.filter(id => state.ui.battleSkillCat === 'all' || classifySkillCategory(skillsDb[id]) === state.ui.battleSkillCat);
      if (state.ui.battleSkillSort === 'mastery') {
        list = [...list].sort((a, b) => getSkillMasteryInfo(actor, b).uses - getSkillMasteryInfo(actor, a).uses);
      }

      const grid = document.createElement('div');
      grid.className = 'subcmd-grid';
      list.forEach(skId => {
        const sk = skillsDb[skId];
        const info = getSkillMasteryInfo(actor, skId);
        const mpCost = Number(sk.mpCost) || 0;
        const canAfford = actor.mp >= mpCost;
        const lvColor = getMasteryBadgeColor(info.lv);

        const b = document.createElement('button');
        b.className = 'skill-cmd-btn';
        b.disabled = !canAfford;
        b.title = t('skillBtnTitle', {
          lv: info.lv,
          pct: info.percent,
          extra: info.isMax ? t('skillBtnTitleMax') : t('skillBtnTitleNext', { rem: info.remaining })
        });
        b.innerHTML = `
          <div class="skill-cmd-top">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${locText(sk.name, skId)}</span>
            <span class="skill-tag">${getSkillTargetShort(sk)}</span>
          </div>
          <div class="skill-cmd-meta">
            <span class="skill-lv-badge" style="color:${lvColor};">Lv.${info.lv}${info.isMax ? '★' : ''} (${info.percent}%)</span>
            <span style="color:${canAfford ? '#38bdf8' : '#f87171'};font-weight:700;">MP${mpCost}</span>
          </div>
        `;
        b.onclick = () => performBattleAction('skill', skId);
        grid.appendChild(b);
      });
      sub.appendChild(grid);
      sub.classList.add('show');
    };

    document.getElementById('cmd-magic').onclick = () => {
      const sub = document.getElementById('battle-subcmds');
      if (sub.classList.contains('show') && sub.dataset.kind === 'magic') { sub.classList.remove('show'); return; }
      renderBattleMagicSubcmds();
    };

    document.getElementById('cmd-item').onclick = () => {
      const sub = document.getElementById('battle-subcmds');
      if (sub.classList.contains('show') && sub.dataset.kind === 'item') { sub.classList.remove('show'); return; }
      sub.innerHTML = ''; sub.dataset.kind = 'item';
      const itemsDb = state.game?.databases?.items || {};
      const consumables = state.player.inventory.filter(inv => {
        const it = itemsDb[inv.id];
        return it && it.type === 'consumable' && !isBookItem(it) && inv.qty > 0;
      });
      if (consumables.length === 0) { addBattleLog(t('battleNoItems')); return; }

      const grid = document.createElement('div');
      grid.className = 'subcmd-grid';
      consumables.forEach(inv => {
        const it = itemsDb[inv.id];
        const b = document.createElement('button');
        b.className = 'skill-cmd-btn';
        b.innerHTML = `
          <div class="skill-cmd-top"><span>${locText(it.name, inv.id)}</span><span class="skill-tag">×${inv.qty}</span></div>
          <div class="skill-cmd-meta"><span>${it.healHp ? `HP+${it.healHp}` : ''}${it.cureStatuses ? t('battleItemStatusCure') : ''}</span></div>
        `;
        b.onclick = () => performBattleAction('item', inv.id);
        grid.appendChild(b);
      });
      sub.appendChild(grid);
      sub.classList.add('show');
    };

    document.getElementById('battleStageCanvas').onclick = (e) => {
      if (!state.battle.active || state.battle.enemies.length <= 1) return;
      const rect = e.target.getBoundingClientRect();
      const idx = clamp(Math.floor(((e.clientX - rect.left) / rect.width) * state.battle.enemies.length), 0, state.battle.enemies.length - 1);
      if (state.battle.enemies[idx]?.hp > 0) {
        state.battle.targetIdx = idx;
        state.battle.renderer?.setSelectedTarget(idx);
        renderBattleBars();
      }
    };
  }

  function resizeCanvas() {
    const container = document.getElementById('gameContainer');
    const canvas = document.getElementById('gameCanvas');
    if (!container || !canvas) return;
    canvas.width = container.clientWidth || 640;
    canvas.height = container.clientHeight || 420;
  }

  function mainLoop() {
    updateMovementAndNpcs();
    renderGame();
    requestAnimationFrame(mainLoop);
  }

  const DEFAULT_STORY_FALLBACK = {"engineVersion": "1.5.0", "meta": {"title": "草原のスライム討伐依頼（サンプルRPG）", "subtitle": "Open JSON RPG Engine デフォルトストーリー", "author": "RPGEngine Sample", "assetBaseUrl": "./assets/", "portraitFallbackToSprite": true, "allowProfileImport": true}, "assets": {"tilesets": {"overworld": {"url": "tiles/overworld_48.png", "tileSize": 48, "cols": 4}, "town": {"url": "tiles/town_48.png", "tileSize": 48, "cols": 4}}, "paperdoll": {"body_human_m": "paperdoll/body_human_m.png", "body_human_f": "paperdoll/body_human_f.png", "armor_traveler": "paperdoll/armor_traveler.png", "armor_knight": "paperdoll/armor_knight.png", "head_helm": "paperdoll/head_helm.png", "weapon_sword": "paperdoll/weapon_sword.png"}, "portraits": {"guild_master_sheet": {"url": "portraits/guild_master_sheet.png", "cols": 2, "rows": 1, "pixelArt": false, "expressions": {"normal": [0, 0], "smile": [1, 0]}}, "hero_bust": {"url": "portraits/hero_bust.png", "pixelArt": false}, "guard_bust": {"url": "portraits/guard_bust.png", "pixelArt": false}}, "effects": {"fx_fire": {"url": "effects/fx_fire.gif", "durationMs": 720, "sizePx": 116, "blend": "normal"}, "fx_heal": {"url": "effects/fx_heal.gif", "durationMs": 720, "sizePx": 116, "blend": "normal"}}, "audio": {"bgm_town": "audio/bgm_town.wav", "bgm_field": "audio/bgm_field.wav", "bgm_battle": "audio/bgm_battle.wav", "se_attack": "audio/se_attack.wav", "se_magic": "audio/se_magic.wav", "se_skill": "audio/se_skill.wav"}}, "databases": {"statuses": {"poison": {"name": "毒", "icon": "☠", "color": "#a855f7", "turnDamagePercent": 0.12, "defaultDuration": 3}, "paralysis": {"name": "麻痺", "icon": "⚡", "color": "#eab308", "skipTurnChance": 0.5, "defaultDuration": 2}}, "items": {"wood_sword": {"name": "見習いの剣", "type": "weapon", "price": 50, "stats": {"atk": 10}, "layerSprite": "weapon_sword"}, "traveler_clothes": {"name": "旅人の服", "type": "armor", "price": 50, "stats": {"def": 5}, "layerSprite": "armor_traveler"}, "iron_mail": {"name": "鉄の鎧", "type": "armor", "price": 180, "stats": {"def": 14}, "layerSprite": "armor_knight"}, "iron_helm": {"name": "鉄の兜", "type": "head", "price": 120, "stats": {"def": 6}, "layerSprite": "head_helm"}, "potion": {"name": "ポーション", "type": "consumable", "price": 30, "healHp": 45}, "antidote": {"name": "どくけし草", "type": "consumable", "price": 20, "cureStatuses": ["poison"]}}, "skills": {"fire": {"name": "ファイア", "category": "magic", "mpCost": 6, "target": "enemySingle", "effectType": "damage", "power": 24, "scaling": {"matk": 1.0}, "effectGif": "fx_fire", "magicCircle": {"colorMain": "#f97316", "colorSub": "#fde047"}, "se": "se_magic"}, "heal": {"name": "ヒール", "category": "magic", "mpCost": 7, "target": "allyAll", "effectType": "heal", "power": 40, "scaling": {"matk": 0.8}, "cureStatuses": ["poison"], "effectGif": "fx_heal", "magicCircle": {"colorMain": "#4ade80", "colorSub": "#fef08a"}, "se": "se_magic"}, "venom_bite": {"name": "どくの牙", "category": "skill", "mpCost": 4, "target": "enemySingle", "effectType": "damage", "power": 12, "applyStatus": {"id": "poison", "chance": 0.6, "duration": 3}, "se": "se_skill"}}, "enemies": {"slime": {"name": "スライム", "renderType": "sprite", "sprite": {"url": "monsters/slime.png"}, "stats": {"hp": 32, "atk": 10, "def": 3, "spd": 8}, "rewardGold": 25, "rewardSp": 3, "scoutable": true, "onDefeat": [{"type": "incVar", "var": "slime_kills", "amount": 1}]}, "goblin": {"name": "ゴブリン", "renderType": "sprite", "sprite": {"url": "monsters/goblin.png"}, "stats": {"hp": 48, "atk": 14, "def": 5, "spd": 10}, "skills": ["venom_bite"], "rewardGold": 45, "rewardSp": 5, "scoutable": true}, "bandit_knight": {"name": "はぐれ騎士", "renderType": "paperdoll", "appearance": {"body": "body_human_m", "armor": "armor_knight", "head": "head_helm", "weapon": "weapon_sword"}, "battleScale": 1.7, "stats": {"hp": 85, "atk": 19, "def": 10, "spd": 11}, "rewardGold": 120, "rewardSp": 10, "scoutable": false}}, "actors": {"hero": {"id": "hero", "name": "見習い冒険者", "portrait": "hero_bust", "appearance": {"body": "body_human_m"}, "stats": {"hp": 100, "maxHp": 100, "mp": 40, "maxMp": 40, "atk": 12, "def": 6, "matk": 14, "mdef": 8, "spd": 10}, "equipment": {"weapon": "wood_sword", "armor": "traveler_clothes", "head": null}, "skills": ["fire", "heal"]}}}, "player": {"actorId": "hero", "startMapId": "town_guild_hall", "startPos": {"x": 6, "y": 8}, "initialGold": 120, "initialSp": 10, "initialInventory": [{"id": "potion", "qty": 3}, {"id": "antidote", "qty": 2}], "initialFlags": {"quest_slime_accepted": false, "quest_slime_done": false, "boss_defeated": false}, "initialVars": {"slime_kills": 0}}, "worldTree": {"id": "field_start", "name": "はじまりの草原", "bgm": "bgm_field", "battleBiome": "grass", "tileset": "overworld", "tileLegend": {".": {"tile": [0, 0], "passable": true, "biome": "grass"}, "~": {"tile": [1, 0], "passable": false, "biome": "sea"}, "^": {"tile": [2, 0], "passable": false, "biome": "mountain"}, "T": {"tile": [3, 0], "passable": true, "biome": "forest"}, "=": {"tile": [0, 1], "passable": true, "biome": "grass"}}, "grid": ["~~~~~~~~~~~~~~~", "~^^TTT...TTT^^~", "~^T...===...T^~", "~T....===....T~", "~.....===.....~", "~..=========..~", "~.....===.....~", "~T....===....T~", "~^T.........T^~", "~^^TTT...TTT^^~", "~~~~~~~~~~~~~~~"], "encounters": {"rate": 0.22, "groups": [{"enemies": ["slime"], "weight": 55}, {"enemies": ["slime", "slime"], "weight": 25}, {"enemies": ["goblin"], "weight": 20}]}, "waypoints": [{"id": "wp_field_center", "name": "はじまりの草原・中央道", "x": 7, "y": 5, "tile": [3, 1], "unlockedByDefault": true}], "tileEvents": [{"id": "north_boss_ambush", "x": 7, "y": 2, "trigger": "onStep", "once": true, "when": {"flags": {"quest_slime_done": true, "boss_defeated": false}}, "events": [{"type": "dialog", "speaker": "はぐれ騎士", "portrait": "guard_bust", "portraitSide": "right", "text": "ほう、ギルドの依頼をこなした新人か。その鉄の鎧、俺が試してやろう！"}, {"type": "battle", "enemies": ["bandit_knight"], "canEscape": false, "onWin": [{"type": "setFlag", "flag": "boss_defeated", "value": true}, {"type": "giveGold", "amount": 300}, {"type": "giveItem", "itemId": "iron_helm", "qty": 1}, {"type": "dialog", "speaker": "はぐれ騎士", "portrait": "guard_bust", "portraitSide": "right", "text": "見事だ…！この『鉄の兜』を受け取れ。お前ならどの世界でも生き抜ける！"}]}]}], "children": [{"entryOnParent": {"x": 7, "y": 7, "tile": [1, 1], "label": "始まりの街"}, "returnToParent": {"x": 7, "y": 7, "dir": "down"}, "map": {"id": "town_guild_hall", "name": "始まりの街・ギルド前", "bgm": "bgm_town", "tileset": "town", "spawnFromParent": {"x": 6, "y": 9, "dir": "up"}, "exitTiles": [{"x": 6, "y": 10}, {"x": 7, "y": 10}], "tileLegend": {"#": {"tile": [1, 0], "passable": false}, ".": {"tile": [0, 0], "passable": true}, "_": {"tile": [2, 0], "passable": true}, ",": {"tile": [3, 0], "passable": true}, "E": {"tile": [0, 1], "passable": true}}, "grid": ["#############", "#,,_______,,#", "#,,_______,,#", "#,,_______,,#", "#,,___.___,,#", "#...........#", "#...........#", "#...........#", "#...........#", "#,,,,,.,,,,,#", "######EE#####"], "objects": [{"id": "starter_chest", "type": "chest", "x": 10, "y": 6, "tile": [1, 1], "passable": false, "reward": {"gold": 80, "items": [{"id": "potion", "qty": 2}]}}, {"id": "north_gate_fence", "type": "prop", "x": 6, "y": 1, "tile": [2, 1], "passable": false, "when": {"flags": {"quest_slime_done": false}}}], "waypoints": [{"id": "wp_town", "name": "始まりの街・転送陣", "x": 2, "y": 7, "tile": [3, 1], "unlockedByDefault": true}], "warps": [{"id": "warp_field_shortcut", "x": 10, "y": 8, "tile": [3, 1], "targetMapId": "field_start", "targetX": 7, "targetY": 5, "targetDir": "up", "se": "se_magic", "when": {"flags": {"quest_slime_accepted": true}}, "failMessage": "転送陣は封印されている。（ギルド長から依頼を受けると起動する）"}], "npcs": [{"id": "npc_guild_master", "name": "ギルド長アラン", "x": 6, "y": 3, "dir": "down", "defaultState": {"appearance": {"body": "body_human_m", "armor": "armor_traveler"}, "portrait": "guild_master_sheet", "expression": "normal"}, "states": [{"when": {"flags": {"quest_slime_done": true}}, "appearance": {"body": "body_human_m", "armor": "armor_knight", "head": "head_helm"}, "expression": "smile", "events": [{"type": "dialog", "expression": "smile", "text": "見事スライム討伐を達成したな！俺も敬意を表して正装（鉄の鎧と兜）に着替えたぞ！"}, {"type": "dialog", "expression": "smile", "text": "草原の北（座標7,2）にはぐれ騎士が現れたという噂がある。腕試しに行ってみるといい！"}, {"type": "healAll"}]}, {"when": {"flags": {"quest_slime_accepted": true}, "varsGte": {"slime_kills": 2}}, "expression": "smile", "events": [{"type": "dialog", "expression": "smile", "text": "おお！スライムを {{vars.slime_kills}} 体討伐してきたな！約束の報酬だ！"}, {"type": "giveGold", "amount": 200}, {"type": "giveItem", "itemId": "iron_mail", "qty": 1}, {"type": "setFlag", "flag": "quest_slime_done", "value": true}, {"type": "playSe", "se": "se_skill"}, {"type": "dialog", "expression": "smile", "text": "『鉄の鎧』を贈ろう！メニューの「装備」から着替えると見た目も変わるぞ！"}]}, {"when": {"flags": {"quest_slime_accepted": true}}, "events": [{"type": "dialog", "expression": "normal", "text": "南の出口か、右下の青い転送陣から草原へ出て、スライムを2体倒してきてくれ！（現在 {{vars.slime_kills}} / 2）"}, {"type": "healAll"}]}, {"when": {}, "events": [{"type": "dialog", "expression": "normal", "text": "ようこそ冒険者ギルドへ！まずは腕試しに、外の草原でスライムを2体討伐してきてくれないか？"}, {"type": "choice", "options": [{"label": "魔物討伐の依頼を受ける", "events": [{"type": "setFlag", "flag": "quest_slime_accepted", "value": true}, {"type": "setVar", "var": "slime_kills", "value": 0}, {"type": "playSe", "se": "se_skill"}, {"type": "dialog", "expression": "smile", "text": "頼んだぞ！右下の転送陣も起動した。傷ついたら戻ってくれば回復してやるぞ。"}]}, {"label": "少し考えてみる", "events": [{"type": "dialog", "expression": "normal", "text": "準備ができたらまた話しかけてくれ。"}]}]}]}]}, {"id": "npc_gate_guard", "name": "門番の騎士", "x": 8, "y": 5, "dir": "left", "defaultState": {"appearance": {"body": "body_human_m", "armor": "armor_knight", "head": "head_helm", "weapon": "weapon_sword"}, "portrait": "guard_bust"}, "states": [{"when": {"flags": {"quest_slime_done": true}}, "events": [{"type": "dialog", "portraitSide": "right", "text": "依頼達成おめでとう！北の柵も開放されたぞ。好きなだけ冒険を楽しんでくれ！"}]}, {"when": {"flags": {"quest_slime_accepted": true}}, "events": [{"type": "dialog", "portraitSide": "right", "text": "討伐依頼を受けたんだな！スライムは草原を歩けばすぐに出るぞ。"}]}, {"when": {}, "events": [{"type": "dialog", "portraitSide": "right", "text": "まずは北のカウンターにいるギルド長アランに話しかけて依頼を受けてみな！"}]}]}]}}]}};

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('DOMContentLoaded', async () => {
    injectV16Styles();
    resizeCanvas();
    initAdSlots();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const paramLang = (params.get('lang') || '').toLowerCase();
    let savedLang = '';
    try { savedLang = localStorage.getItem(LANG_STORAGE_KEY) || ''; } catch (_) {}
    if (paramLang === 'en' || paramLang === 'ja') state.lang = paramLang;
    else if (savedLang === 'en' || savedLang === 'ja') state.lang = savedLang;
    applyLanguage();

    const gameUrl = params.get('game');
    if (gameUrl) {
      try {
        const res = await fetch(gameUrl, { mode: 'cors' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        await loadGameFromObject(json, gameUrl);
      } catch (_) {
        await loadDefaultStory();
      }
    } else {
      await loadDefaultStory();
    }

    mainLoop();
  });

  global.OpenJsonRpgEngine = {
    state,
    setLanguage,
    locText,
    locTextAsync,
    autoTranslator,
    loadGameFromObject,
    buildPortableProfile,
    importPortableProfile,
    enterMap,
    runEvents,
    startBattleAsync
  };
})(window);
