# Open JSON RPG Engine (v1.5.0)

**AIにストーリーJSONを書かせるだけで、誰でもブラウザで遊べるJSON完全駆動型 Web RPGエンジン**  
*A fully JSON-driven, zero-dependency HTML5 Web RPG engine designed so anyone can generate playable RPG adventures with AI.*

---

## 日本語ガイド (Japanese)

### 主な特徴
* **完全JSON駆動 ＆ `$ref` 外部ファイル参照**
  * マップ・NPC・セリフ・アイテム・装備・スキル・魔法・敵・BGM/SE・魔法GIFをすべて外部JSONで定義できます。
  * 1ファイル完結（AI生成向け）にも、`$ref` を使った大規模分割プロジェクトにも対応します。
* **無限ネスト対応・階層マップツリー (`worldTree.children`)**
  * フィールド → 街 → 民家 → 地下室 → 迷宮B1F → B2F… と、カッコの入れ子で何階層でも数珠つなぎに接続できます。
  * 階層スタックを自動復元するため、深い階層へ直接ワープしても出口から正しく親マップへ戻れます。
* **ペーパードール重ね着合成（64×64・4×4規格）＆ 着せ替え敵**
  * 肌着素体＋服・鎧・兜・武器・盾・マントを透過PNGで重ね着表示します。装備変更と同時にマップ上・バトル上の見た目が変化します。
  * 規格外のモンスターは単体スプライト、人型の敵は着せ替えペーパードールとして両方混在できます。
* **上半身（バストアップ）立ち絵 2スロット会話**
  * ダイアログボックス上端に接地する左右立ち絵・表情シート切替・掛け合い暗転演出に対応しています。
* **フラグ／変数連動のイベント進行 ＆ 転送ポイント**
  * フラグや討伐数（`{{vars.slime_kills}}` 等）に応じて、NPCのセリフ・表情・見た目やマップ上の柵・ワープ陣・イベント床（踏むとボス戦等）が動的に変化します。
* **冒険者パスポート（別ゲーム間キャラ引継ぎ機能）**
  * 育てた主人公・仲間・装備・スキル・見た目を独立したプロフィールJSON（`open_json_rpg_profile_v1`）としてエクスポートし、別のストーリーJSONへ持ち込めます。移行先ゲームに未定義の装備やスキル・画像URLも自動同梱・補完されます。
* **Web公開・収益化対応**
  * PC（右サイドバー300×250×2・下部728×90）およびスマホ（下部固定320×50）の専用アフィリエイト枠を `config/ads.js` で一元管理できます。

### フォルダ構成
```text
RPGEngine/
├── index.html              # エンジン本体・ランチャー・冒険者パスポートUI
├── css/engine.css          # レスポンシブUI・立ち絵・広告枠スタイル
├── config/ads.js           # アフィリエイトタグ一元管理設定
├── js/
│   ├── engineCore.js       # コアエンジン（マップ・イベント・合成・引継ぎ・バトル）
│   └── battleRenderer.js   # 汎用バトル描画・透過GIF・魔方陣エンジン
├── data/
│   ├── default_story.json  # デフォルトサンプル（草原のスライム討伐依頼）
│   └── sample_story_2.json # キャラ引継ぎ＆多階層ダンジョン検証用サンプル第2弾
├── assets/                 # 規格準拠のサンプル画像・音声（tiles/paperdoll/portraits/monsters/effects/audio）
├── SPEC.md                 # 厳格なアセット＆JSON仕様書
└── AI_PROMPT_GUIDE.md      # AIにストーリーJSONを書かせるプロンプト集
```

### クイックスタート（GitHub Pages 公開手順）
1. このフォルダ一式を新しいGitHubリポジトリにアップロード（Push）します。
2. リポジトリの **Settings → Pages** を開き、Source を `Deploy from a branch`、Branch を `main` / `/ (root)` にして保存します。
3. 発行された `https://<username>.github.io/<repo>/` にアクセスすると、デフォルトRPGがすぐ起動します。
4. 外部JSONをURLで直接シェアする場合は、`https://<username>.github.io/<repo>/?game=https://.../my_story.json` の形式でリンクを共有できます。

### ローカルでの動作テスト
`index.html` を直接開いても内蔵フォールバックで動作しますが、外部JSON（`data/*.json`）や `$ref` の読込テストを行う場合は簡易ローカルサーバー経由で開いてください。
```bash
python3 -m http.server 8000
# ブラウザで http://localhost:8000/ を開く
```

### アフィリエイト枠の設定方法
`config/ads.js` を開き、各スロット（`sideTop` / `sideBottom` / `footerBanner` / `mobileBottom`）の `html` にアフィリエイトタグや広告コードを貼り付けるだけで反映されます。枠を使わない場合は `enabled: false` に設定してください。

### 操作キー
| 操作 | キー / UI |
| :--- | :--- |
| 移動 | 矢印キー / `WASD` / 仮想十字キー |
| 会話・調べる・決定 | `Enter` / `Space` / クリック |
| メニュー | `M` |
| 転送ポイント（ファストトラベル） | `T` |
| 冒険者パスポート（キャラ引継ぎ） | `P` |
| デバッグ・フラグ切替 | `D` |
| 閉じる | `Esc` |

---

## English Guide

### Overview
**Open JSON RPG Engine** is a lightweight, dependency-free HTML5 Canvas RPG engine where every map, NPC, dialog, portrait, paper-doll outfit, item, skill, status ailment, enemy, GIF effect, and audio track is loaded dynamically from external JSON.

* **Infinite Nested World Tree (`worldTree.children`):** Link Overworld → Town → Building → Basement → Dungeon B1F → B2F endlessly with automatic parent-return stack recovery.
* **Paper-Doll Layered Characters (64×64, 4×4 PNG):** Equip weapons, armor, helmets, shields, and capes on top of base bodies for both heroes/NPCs and humanoid enemies.
* **Upper-Body Bust Portraits:** Left/right dialog slots with expression sprite sheets and active-speaker highlight.
* **Adventurer Passport (`open_json_rpg_profile_v1`):** Export your hero, party, equipment, skills, and custom visuals as portable JSON and bring them into completely different story JSON games—missing item/skill/asset definitions are auto-bundled.
* **AI-First Workflow:** Copy the built-in prompt template from the launcher or `AI_PROMPT_GUIDE.md`, describe your world to an AI, paste the JSON, and play immediately.
* **Direct Share URL:** Load remote games via `?game=https://raw.githubusercontent.com/.../story.json`.

### Documentation
* [SPEC.md](./SPEC.md) — Strict Asset Standards, JSON Schema v1.5, Event Commands, and Adventurer Passport specification.
* [AI_PROMPT_GUIDE.md](./AI_PROMPT_GUIDE.md) — Copy-paste prompt templates for generating playable RPG stories with AI.

### License & Attribution
Released under the **MIT License**. You are free to fork, host on GitHub Pages, customize affiliate slots, and build commercial or non-commercial RPGs.  
*Note: Core engine refactoring, sample assets, and documentation were co-authored with AI assistance.*
