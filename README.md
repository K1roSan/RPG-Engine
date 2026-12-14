# ⚔️ Open JSON RPG Engine (v1.7.3)

**[English](#english) | [日本語](#japanese)**

---

<a id="english"></a>
# English

**Open JSON RPG Engine** is a browser-based, zero-server, JSON-driven 2D RPG platform designed so anyone can create and share playable RPGs with AI assistance.

### Live Demo & Tools
* **Play Game (`index.html`):** [https://k1rosan.github.io/RPG-Engine/](https://k1rosan.github.io/RPG-Engine/)
* **Sample Story (Four Races & Demon Castle):** [Play Sample](https://k1rosan.github.io/RPG-Engine/?game=https://raw.githubusercontent.com/K1roSan/json_test/main/four_races_castle_story.json&lang=en)
* **Asset Spec Converter (`converter.html`):** [Open Converter](https://k1rosan.github.io/RPG-Engine/converter.html)
* **Default Assets & JSON Downloads (`downloads.html`):** [Open Downloads](https://k1rosan.github.io/RPG-Engine/downloads.html)

### Key Features
* **External JSON & `$ref` Loader:** Load custom RPGs via URL (`?game=...`), drag-and-drop, or paste.
* **Infinite Nested World Tree:** Seamlessly connect Overworld → Towns → Building Interiors → Multi-floor Dungeons.
* **Paperdoll Layering:** 4-direction walking characters with real-time equipment sprite overlays.
* **Layered Props & Semi-Transparent Lighting:** Separate bushes, tables, and wall lanterns from ground tiles, with flickering radial light glows and interior/dungeon ambient darkness.
* **Magic Tomes, Mastery & Observe Learning:** Learn skills from one-time Magic Tomes or by watching Lv.5+ allies in battle (30–50 random uses). Skills grow from Lv.1 (35%) up to Lv.10★ (210% at 300 uses).
* **Full Bilingual UI (EN / JA) + Auto-Translate Fallback:** Toggle language anytime (`🌐 EN / 日本語`), synced across the game, converter, and downloads pages.
* **Adventurer Passport (`👤 Transfer Party`):** Export your trained party, equipment, and skill mastery as portable JSON and carry them into another story!

### Documentation
* **[AI_PROMPT_GUIDE.md](./AI_PROMPT_GUIDE.md)** — Step-by-step guide & copy-paste prompts for ChatGPT / Claude / Gemini and image AIs.
* **[SPEC.md](./SPEC.md)** — Complete technical specification (JSON schema, asset sizes, lighting, mastery, i18n).

---
---

<a id="japanese"></a>
# 日本語

**Open JSON RPG Engine** は、サーバー不要・ブラウザだけで動作する外部JSON読み込み型の2D RPGプラットフォームです。AIを使って誰でも簡単にオリジナルRPGや素材を作り、URLひとつで共有して遊べます。

### 公開ページ ＆ ツール
* **ゲーム本体（`index.html`）:** [https://k1rosan.github.io/RPG-Engine/](https://k1rosan.github.io/RPG-Engine/)
* **外部連携サンプル（四種族の同盟と悪魔城）:** [サンプルを遊ぶ](https://k1rosan.github.io/RPG-Engine/?game=https://raw.githubusercontent.com/K1roSan/json_test/main/four_races_castle_story.json)
* **素材規格コンバーター（`converter.html`）:** [コンバーターを開く](https://k1rosan.github.io/RPG-Engine/converter.html)
* **デフォルト素材ダウンロード（`downloads.html`）:** [ダウンロードページを開く](https://k1rosan.github.io/RPG-Engine/downloads.html)

### 主な機能
* **外部JSON ＆ `$ref` 読み込み:** URL指定（`?game=...`）、ドラッグ＆ドロップ、貼り付けで即プレイ可能。
* **無限ネスト・ワールドツリー:** 大陸 → 街 → 建物内部 → 複数階ダンジョンを自由に階層化。
* **ペーパードール重ね着:** 装備変更がフィールド・バトル・ステータス画面の4方向歩行キャラに即反映。
* **レイヤー分離オブジェクト ＆ 半透明ライティング:** 植え込み・机・壁掛けランタンを地面から分離し、ゆらめく半透明の光と室内・ダンジョンの環境暗転を表現。
* **魔導書・習熟度・見取り習得:** 魔導書（1回限り消費）や、習熟Lv.5以上の仲間の技を30〜50回（ランダム）見続けて習得。使い込むほど Lv.1（35%）〜 Lv.10★（300回・210%）へ成長。
* **日英完全対応 ＆ ブラウザ内蔵AI翻訳フォールバック:** 右上の **🌐 EN / 日本語** ボタンでゲーム・コンバーター・ダウンロード画面を一括切替。
* **冒険者パスポート（👤 キャラ引継ぎ）:** 育てたパーティ・装備・習熟度を別ストーリーJSONへそのまま持ち運び可能。

### ドキュメント
* **[AI_PROMPT_GUIDE.md](./AI_PROMPT_GUIDE.md)** — どのAIでも簡単にRPGと素材を作るコツ＆コピペ用プロンプト集。
* **[SPEC.md](./SPEC.md)** — エンジン完全技術仕様書（JSONスキーマ・素材規格・ライティング・多言語化）。