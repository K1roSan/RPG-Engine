# AIストーリーJSON作成プロンプト集 (AI_PROMPT_GUIDE)

このガイドのプロンプトをコピーして **Gemini / ChatGPT / Claude** などのAIに貼り付け、末尾の「作りたいRPGのテーマ」を書き換えるだけで、**Open JSON RPG Engine** でそのまま遊べるストーリーJSONを自動生成できます。

---

## 使い方（3ステップ）
1. 下の「基本プロンプト」をコピーし、AIのチャット欄に貼り付けます。
2. `【あなたのストーリー要望】` の部分を好きな設定（例：宇宙海賊、学園ミステリー、魔王討伐、猫の国など）に書き換えて送信します。
3. AIが出力したJSONをコピーし、ゲーム画面右上の **「📂 JSON読込・切替」** に貼り付けて **「🚀 貼り付けたJSONでゲーム開始」** を押します。
   * 育てたキャラで遊びたい場合は、ランチャー上部の **「✨ 現在の主人公・仲間・装備を引き継いで別ゲームを開始する」** にチェックを入れてください！

---

## 基本プロンプト（日本語・そのままコピペ用）

```text
あなたは「Open JSON RPG Engine (v1.5.0)」用の完全なゲームデータJSONを生成するRPGデザイナーです。
前置きや解説は書かず、有効なJSONコードブロックのみを出力してください。

【厳守する技術仕様】
1. ルートキーは必ず次の6つにする:
   "engineVersion": "1.5.0", "meta", "assets", "databases", "player", "worldTree"
2. アセットはエンジン標準の相対パス構成をそのまま使用する:
   - meta.assetBaseUrl: "./assets/"
   - meta.portraitFallbackToSprite: true
   - meta.allowProfileImport: true
   - assets.tilesets:
     "overworld": {"url":"tiles/overworld_48.png","tileSize":48,"cols":4}
       (0,0)=草原, (1,0)=海, (2,0)=山, (3,0)=森, (0,1)=道, (1,1)=街アイコン, (2,1)=洞窟アイコン, (3,1)=転送クリスタル
     "town": {"url":"tiles/town_48.png","tileSize":48,"cols":4}
       (0,0)=石床, (1,0)=石壁, (2,0)=木床, (3,0)=芝生, (0,1)=出口絨毯, (1,1)=宝箱, (2,1)=柵, (3,1)=転送陣
   - assets.paperdoll:
     "body_human_m": "paperdoll/body_human_m.png",
     "body_human_f": "paperdoll/body_human_f.png",
     "armor_traveler": "paperdoll/armor_traveler.png",
     "armor_knight": "paperdoll/armor_knight.png",
     "head_helm": "paperdoll/head_helm.png",
     "weapon_sword": "paperdoll/weapon_sword.png"
   - assets.portraits:
     "guild_master_sheet": {"url":"portraits/guild_master_sheet.png","cols":2,"rows":1,"expressions":{"normal":[0,0],"smile":[1,0]}},
     "hero_bust": {"url":"portraits/hero_bust.png"},
     "guard_bust": {"url":"portraits/guard_bust.png"}
   - assets.effects:
     "fx_fire": {"url":"effects/fx_fire.gif","durationMs":720,"sizePx":116,"blend":"normal"},
     "fx_heal": {"url":"effects/fx_heal.gif","durationMs":720,"sizePx":116,"blend":"normal"}
   - assets.audio:
     "bgm_town":"audio/bgm_town.wav", "bgm_field":"audio/bgm_field.wav", "bgm_battle":"audio/bgm_battle.wav",
     "se_attack":"audio/se_attack.wav", "se_magic":"audio/se_magic.wav", "se_skill":"audio/se_skill.wav"
3. マップ構造 (worldTree):
   - フィールドをルートにし、children配列の中に街やダンジョン（さらにその中にB2Fや建物）を入れ子で3階層以上作ること。
   - 各子マップには entryOnParent, returnToParent, spawnFromParent, exitTiles を必ず矛盾なく設定し、プレイヤーが閉じ込められないよう通行可能タイル(passable: true)で道を繋ぐこと。
   - すべてのgrid行の長さは統一すること。
4. フラグとイベント進行:
   - NPCの states 配列を使い、クエスト受注前／進行中／達成後でセリフ・立ち絵表情・見た目が変化するようにする。
   - イベント床 (tileEvents, trigger:"onStep", once:true) で中ボスまたはラスボス戦を発生させること。
   - 転送ポイント (waypoints) を街とダンジョン入口付近に配置すること。
   - 仲間が1名以上加入するイベント (type:"recruit") と、ショップまたは宿屋を含めること。
5. バトルと状態異常:
   - 敵は通常モンスター(renderType:"sprite", url:"monsters/slime.png" または "monsters/goblin.png")と、着せ替え人型敵(renderType:"paperdoll")の両方を入れること。
   - 状態異常 (poison, paralysis) を使うスキルを含めること。

【あなたのストーリー要望】
・舞台・世界観：（例：古代遺跡が眠る辺境の村）
・目的：（例：村の地下に広がる2階層の迷宮を探索し、封印を解いた暗黒騎士を倒す）
・仲間の特徴：（例：回復魔法が得意な女性見習い魔導士）
・プレイ時間イメージ：5〜10分の短編RPG
```

---

## English Prompt Template

```text
You are an RPG designer creating a complete, valid JSON file for "Open JSON RPG Engine (v1.5.0)".
Output ONLY valid JSON with no extra explanation.

Requirements:
1. Root keys: "engineVersion":"1.5.0", "meta", "assets", "databases", "player", "worldTree".
2. Use the engine's standard asset paths under meta.assetBaseUrl "./assets/" (tiles/overworld_48.png, tiles/town_48.png, paperdoll/body_human_m.png, body_human_f.png, armor_traveler.png, armor_knight.png, head_helm.png, weapon_sword.png, portraits/hero_bust.png, guard_bust.png, guild_master_sheet.png, monsters/slime.png, goblin.png, effects/fx_fire.gif, fx_heal.gif, audio/bgm_town.wav, bgm_field.wav, bgm_battle.wav, se_attack.wav, se_magic.wav, se_skill.wav).
3. Build a 3-level nested worldTree (Overworld -> Village -> Underground Ruins B1F -> B2F) using children, with consistent entryOnParent, returnToParent, spawnFromParent, and exitTiles, ensuring every map grid has uniform row lengths and walkable paths.
4. Include NPC state progression via flags/vars (changing dialog, expression, and paperdoll appearance), at least one recruitable ally, one shop/inn, one waypoint, one warp pad, and one onStep boss tileEvent featuring a renderType:"paperdoll" enemy.

Story Request:
- Setting: [Describe your world here]
- Main Quest: [Describe the main goal here]
- Party Ally: [Describe a companion here]
```

---

## 生成されたJSONを微調整するコツ
* **「壁に埋まって動けない」とき:** `player.startPos` や `spawnFromParent` の `(x, y)` が、`grid` 上で `passable: true` の文字になっているか確認してください（座標は左上が `x:0, y:0` です）。
* **「カスタム画像を使いたい」とき:** GitHubリポジトリに透過PNGを置き、`assets.paperdoll` や `assets.portraits` に `https://raw.githubusercontent.com/<user>/<repo>/main/...` のURLを直接指定すれば反映されます。
* **「別の世界へキャラを引き継ぎたい」とき:** ストーリークリア後にヘッダの **「👤 キャラ引継ぎ」** からプロフィールJSONを保存しておくと、別のAIストーリーでも育てた主人公・仲間・装備のまま冒険できます。
