# Open JSON RPG Engine — AI Prompt & Asset Creation Guide (v1.7.3)

**[English](#english) | [日本語](#japanese)**

---

<a id="english"></a>
# English Guide

This guide explains how to create custom RPG stories (JSON) and game assets (sprites, tilesets, portraits) using **any AI** (ChatGPT, Claude, Gemini, Midjourney, ImageFX, etc.) and convert them cleanly for **Open JSON RPG Engine**.

---

## Part 1: For Users — Workflow & Practical Tips

### 1. Recommended 4-Step Creation Flow
1. **Generate the Story JSON** using an LLM (ChatGPT / Claude / Gemini) with the **Story JSON Prompt** in Part 2.
2. **Generate Custom Images** (characters, equipment, tilesets, portraits, bosses) using an image-generation AI with the **Image Prompts** in Part 2.
3. **Convert & Align Images** using `converter.html` (auto-resize, transparent background, 4×4 alignment check, batch ZIP export).
4. **Host & Play**: Upload your JSON and `sozai/` images to GitHub (or load locally via **📂 Load JSON** in `index.html`).

### 2. Tips for Generating Clean Game Images
* **Paperdoll Base Bodies (`256×256`, 4×4 grid)**
  * Always generate base bodies wearing **plain underwear / tunic** so armor layers can be drawn cleanly on top.
  * Keep a consistent 4-row order: **Row 1 = Front (Down), Row 2 = Left, Row 3 = Right, Row 4 = Back (Up)**.
* **Paperdoll Equipment / Clothes (`256×256`, 4×4 grid)**
  * **Crucial:** The neck opening, face/head area, and hands (especially in side-view frames) must be **completely transparent (cut out)** so the base body's head, beard, and hands show through naturally.
  * Use the **Paperdoll Walk Animation Tester** in `converter.html` to layer your equipment over `body_human_m.png` and fine-tune X/Y offset and scale before saving.
* **4×4 Extended Town Tileset (`192×192`, 48×48 per tile)**
  * **Separate objects from ground!** Props like **round bushes, tables/desks, wall lanterns, chests, fences, and magic circles** should be drawn on a **pure white or transparent background**—never baked onto cobblestone or wood floors.
  * Baking shadows or floor textures onto props causes ugly seam lines when placed on grass, wood, or stone. Place them in the JSON `objects` array instead so they layer cleanly over any ground.
  * For **tables/desks**, specify *"empty tabletop, nothing on top"* and *"4 legs with soft shadow strictly inside the tile edges"*.
  * For **wall lanterns**, draw only the lantern sprite on a transparent background and let the engine render the **semi-transparent flickering glow** via `light: { radius, alpha, color, flicker }`.

### 3. How to Use `converter.html`
1. Open `converter.html` (supports **🌐 EN / 日本語** synced with the game).
2. Drag & drop your AI-generated image into the drop zone.
3. Select the matching **Target Preset**:
   * `Paperdoll (256×256)` — auto flood-fills white background per cell across all 16 frames.
   * `Extended Town & Buildings 4×4 (192×192)` — removes white background on Row 2 objects (Col 2–4) while protecting terrain, roofs, and walls.
   * `Custom` presets — automatically keep your original filename with `.png` extension.
4. Check the **Spec Grid Guides** (cyan cell borders, yellow foot/center anchors) and adjust **Threshold / Scale / X / Y** if needed.
5. Click **💾 Download Spec PNG** or **➕ Add to ZIP Batch** to export multiple files with the exact `assets/` folder tree.

### 4. Tips for Getting Error-Free JSON from Any AI
* Always instruct the AI to **output valid JSON only** (no markdown commentary or trailing commas).
* If an AI truncates a large JSON, ask it to split maps into separate files and connect them using `"$ref": "./map_dungeon.json"`.
* **Prevent Door/Exit Loops:** On `returnToParent`, set the exact same `(x, y)` as `entryOnParent` with `"dir": "down"`. The engine automatically locks repeat movement keys on map transitions.
* **Make Towns Feel Alive:** All NPCs automatically animate in place (`idleWalk: true`). Add `"wander": true, "wanderRadius": 3` to townsfolk without a fixed post (the engine prevents them from blocking doors, exits, or waypoints).
* **Multilingual Support:** Either write inline `{"ja": "...", "en": "..."}` or keep your story in one language and add a root `"i18n": { "en": { ... } }` dictionary. Even without a dictionary, Chrome's built-in AI Translator provides automatic fallback.

---

## Part 2: Copy-Paste Prompts for AI

### A. Story JSON Generation Prompt (for ChatGPT / Claude / Gemini)

```text
You are an RPG scenario writer and level designer for "Open JSON RPG Engine (v1.7.3)".
Output ONLY valid JSON with no explanations or comments.

[STRICT RULES]
1. Root keys: "engineVersion": "1.5.0", "meta", "assets", "databases", "player", "worldTree", and optional "i18n".
2. Infinite nested maps via worldTree.children (Overworld -> Town -> Building Interior / Dungeon).
   - Child entry: { "entryOnParent": {"x": 7, "y": 7, "tile": [1, 1], "label": "Town"}, "returnToParent": {"x": 7, "y": 7, "dir": "down"}, "map": { ... } }
   - Child maps must have "spawnFromParent" and "exitTiles".
3. Use "tileLegend" + "grid" (array of equal-length strings) for terrain and walls ("passable": true/false).
   - Use layered "objects" (transparent props like chests, bushes, tables, lanterns) instead of baking props into ground tiles.
   - For wall lanterns/torches, use "layer": "above" and "light": {"radius": 160, "alpha": 0.35, "color": "#ffb84d", "flicker": true}.
   - For interiors/dungeons, add "ambientDarkness": 0.24 (interiors) or 0.34 (dungeons).
4. NPCs:
   - Use "states" array with "when" conditions (flags, varsGte, varsLte, hasItem) to change dialog, portrait expression, or appearance.
   - Add "wander": true, "wanderRadius": 3 for roaming NPCs.
5. Event commands: dialog, choice, setFlag, setVar, incVar, if, healAll, giveGold, giveItem, takeItem, shop, inn, recruit, battle, warp, playBgm, playSe, learnSkill, toast.
   - Dynamic text variables: {{vars.name}}, {{gold}}, {{sp}}, {{player.name}}.
6. Magic Tomes & Skill Mastery:
   - Define tome items with "type": "book", "teachesSkill": "<skillId>", "consumeOnRead": true.
   - Skills start at Mastery Lv.1 (35% power) and grow up to Lv.10 (210% at 300 uses). Allies can learn Lv.5+ skills by watching in battle (30-50 random uses).
7. Multilingual:
   - Set "meta.defaultLang": "en" (or "ja") and optionally include "i18n": { "ja": { ... } } or inline {"en": "...", "ja": "..."}.

[MY RPG IDEA]
(Write your story, characters, races, towns, and boss here!)
```

### B. Paperdoll Base Body Sprite Prompt (4×4 Walking Sheet)

```text
2D RPG pixel-art character sprite sheet, 4x4 grid (4 columns x 4 rows), pure solid white background, strictly aligned evenly in each cell.
Row 1: facing front (down) walking 4 frames.
Row 2: facing left walking 4 frames.
Row 3: facing right walking 4 frames.
Row 4: facing back (up) walking 4 frames.
Character: [describe race, gender, hair, age, e.g., bearded middle-aged human guild master].
Wearing simple plain beige sleeveless undershirt and short pants, barefoot, so armor layers can be placed on top.
Consistent chibi RPG proportions, centered horizontally, feet aligned near the bottom of each cell, no grid lines, no text, no drop shadow.
```

### C. Paperdoll Equipment / Outfit Layer Prompt (4×4 Overlay)

```text
2D RPG pixel-art paperdoll outfit overlay sprite sheet, 4x4 grid matching a standard 4-direction RPG walking character (Row 1 down, Row 2 left, Row 3 right, Row 4 up), pure solid white background.
Item: [describe outfit/armor, e.g., navy blue guild master coat with gold trim and leather boots].
CRITICAL: Headless and handless armor-only overlay! Leave the head, neck opening, face, and hands completely empty white so the base character sprite shows through cleanly when layered on top.
Exact same silhouette and walking pose alignment per cell, no grid lines, no text.
```

### D. 4×4 Extended Town Tileset Prompt (`tile_town_ext.png`)

```text
2D top-down classic fantasy RPG pixel-art tileset, exact 4x4 grid (16 square tiles), crisp edges, no grid lines, no borders between tiles.
Row 1 (full-bleed seamless terrain):
[1,1] stone cobblestone road, [1,2] mossy stone brick wall, [1,3] warm wooden plank floor, [1,4] lush green grass.
Row 2:
[2,1] ornate red royal carpet (full-bleed), [2,2] wooden treasure chest on pure white background, [2,3] wooden picket fence on pure white background, [2,4] glowing cyan magic warp circle on pure white background.
Row 3 (building exteriors):
[3,1] red terracotta roof tiles, [3,2] blue slate roof tiles, [3,3] medieval timber-framed plaster wall, [3,4] timber-framed wall with warm glowing window.
Row 4:
[4,1] arched wooden door in plaster wall, [4,2] empty 4-legged wooden RPG table on pure white background (nothing on top, no floor texture), [4,3] round flowering green bush on pure white background (no floor texture), [4,4] iron wall lantern glowing warm amber on pure white background (no wall texture).
```

---
---

<a id="japanese"></a>
# 日本語ガイド

このガイドでは、**どのAI**（ChatGPT / Claude / Gemini / 画像生成AI など）を使っても、**Open JSON RPG Engine（v1.7.3）** 用のオリジナルRPG（ストーリーJSON）と画像素材を失敗なく作成するためのコツと、そのまま使えるプロンプトをまとめています。

---

## 第1部：ユーザー向け — 制作手順と実践のコツ

### 1. おすすめの4ステップ制作フロー
1. **ストーリーJSONを生成:** 第2部の「ストーリーJSON生成プロンプト」を使い、AIに物語とマップを出力させます。
2. **オリジナル画像を生成:** 必要なキャラ素体・装備・街タイル・立ち絵・ボス画像を画像生成AIで作ります。
3. **`converter.html` で規格変換:** リサイズ・白背景透過・重ね着ズレ確認を行い、PNGまたはZIPで保存します。
4. **配置してプレイ:** GitHubへアップロード（またはゲーム画面の **📂 JSON読込・切替** からローカル読込）してすぐに遊べます。

### 2. 画像生成できれいに仕上げるコツ
* **ペーパードール素体（`256×256`・4×4グリッド）**
  * 素体は必ず **シンプルな肌着（タンクトップ＋短パン・裸足）** で生成してください。服や鎧を上から重ねたとき、はみ出しを防げます。
  * 行の順番は固定です：**1段目＝正面（下）、2段目＝左向き、3段目＝右向き、4段目＝背面（上）**。
* **ペーパードール服・装備（`256×256`・4×4グリッド）**
  * **最重要ポイント:** 素体の上から重ねたときに顔・髭・首元・手先が隠れないよう、**首元の内側と手首（特に横向きの手の位置）を完全に透過でくり抜く**指示を入れてください。
  * `converter.html` の **「🚶 ペーパードール重ね着 ＆ 歩行アニメ検証」** で素体の上に仮着せし、X/Yズレや倍率をピクセル単位で合わせてから保存すると失敗しません。
* **4×4 拡張街タイル（`192×192`・1マス 48×48）**
  * **オブジェクトは地面と分離する（レイヤー分離）:** 丸い植え込み、机（テーブル）、壁掛けランタン、宝箱、柵、魔法陣などは、**地面（石畳や木の床）を描き込まず「白背景または透過背景」の単体オブジェクト**として生成してください。
  * 地面や影を焼き込んでしまうと、芝生や別の床に置いたときに四角い違和感の線が出てしまいます。JSONの `objects` 配列に置けば、どの床の上にも自然に重なります。
  * **机（テーブル）:** 「机の上には何も置かない」「4本脚で、影はタイルの外周に触れない内側だけ」と指定すると使い回しやすくなります。
  * **ランプ・ランタン:** 壁を描き込まずランプ本体だけを透過で用意し、光の広がりはエンジン側の半透明ライティング（`light`）に任せると、壁に自然に馴染んでゆらめきます。

### 3. `converter.html`（素材規格コンバーター）の使い方
1. `converter.html` を開きます（右上の **🌐 EN / 日本語** はゲーム本体と連動します）。
2. AI生成画像をドラッグ＆ドロップします。
3. **変換先プリセット** を選びます。
   * `ペーパードール (256×256)`：16マスそれぞれ個別に白背景を自動透過します。
   * `拡張街・建物 4×4 (192×192)`：2段目（Col 2〜4）のオブジェクトだけ透過し、地形や屋根・壁を保護します。
   * `カスタム` 系プリセット：元のファイル名を維持したまま `.png` で出力します。
4. **規格ガイド線**（青枠＝セル境界、黄線＝足元・中心アンカー）を見ながら、しきい値・倍率・X/Y補正を調整します。
5. **💾 規格PNGをダウンロード** または **➕ ZIPまとめ箱へ追加** で、`assets/` 階層付きのまま一括保存できます。

### 4. どのAIでもエラーの出ないJSONを出すコツ
* 必ず「**説明文なしで有効なJSONのみを出力**」と指定します。
* マップ数が多くてAIの出力が途中で切れる場合は、マップごとに別JSONへ分割し、親JSONから `"$ref": "./map_dungeon.json"` で外部参照させてください。
* **街・建物の出入りループ防止:** 子マップの `returnToParent` は、親マップの入口 `entryOnParent` と **同じ座標＋`"dir": "down"`** に設定します（エンジン側で遷移時のキー押しっぱなしも自動リセットされます）。
* **街を生き生きさせる:** 全NPCは標準で常時足踏みします（`idleWalk: true`）。持ち場のない町人には `"wander": true, "wanderRadius": 3` を付けると、出口や扉を塞がずに安全にランダム歩行します。
* **多言語対応:** テキストを `{"ja": "...", "en": "..."}` で書くか、ルートの `"i18n": { "en": { "日本語原文": "English" } }` に翻訳辞書を入れます。辞書が無い場合でもChrome等の内蔵AI翻訳が自動でフォールバックします。

---

## 第2部：AIへそのままコピペできるプロンプト集

### A. ストーリーJSON生成プロンプト（ChatGPT / Claude / Gemini 共通）

```text
あなたは「Open JSON RPG Engine (v1.7.3)」用のゲームデータJSONを作成するRPGシナリオライター兼レベルデザイナーです。
説明文やコメントは一切書かず、有効なJSONのみを出力してください。

【厳守ルール】
1. ルートキー: "engineVersion": "1.5.0", "meta", "assets", "databases", "player", "worldTree"（任意で "i18n"）。
2. worldTree.children で無限ネスト可能（大陸→街→建物内部／ダンジョン）。
   - 子マップ接続: { "entryOnParent": {"x": 7, "y": 7, "tile": [1, 1], "label": "街名"}, "returnToParent": {"x": 7, "y": 7, "dir": "down"}, "map": { ... } }
   - 子マップには "spawnFromParent" と "exitTiles" を必ず設定。
3. 地形と壁は "tileLegend" + "grid"（同じ文字数の文字列配列）で定義し、"passable": true/false を設定。
   - 植え込み・机・宝箱・ランタン等の装飾は地面に焼き込まず、"objects" 配列でレイヤー分離して配置する。
   - ランタンや松明は "layer": "above" と "light": {"radius": 160, "alpha": 0.35, "color": "#ffb84d", "flicker": true} を設定。
   - 室内は "ambientDarkness": 0.24、ダンジョンは 0.34 を設定すると雰囲気が良くなる。
4. NPC:
   - "states" 配列と "when" 条件（flags, varsGte, varsLte, hasItem）でセリフ・立ち絵表情・見た目を変化させる。
   - 持ち場のないNPCには "wander": true, "wanderRadius": 3 を付ける。
5. イベントコマンド: dialog, choice, setFlag, setVar, incVar, if, healAll, giveGold, giveItem, takeItem, shop, inn, recruit, battle, warp, playBgm, playSe, learnSkill, toast。
   - テキスト内で {{vars.変数名}}, {{gold}}, {{sp}}, {{player.name}} を展開可能。
6. 魔導書・習熟度・見取り習得:
   - 魔導書アイテムは "type": "book", "teachesSkill": "<スキルID>", "consumeOnRead": true で定義。
   - 技は習熟Lv.1（威力35%）から始まり、300回使用でLv.10（威力210%）に成長。術者Lv.5以上の技は仲間が30〜50回(ランダム)見ると見取り習得する。
7. 多言語対応:
   - "meta.defaultLang": "ja" とし、必要に応じてルートに "i18n": { "en": { "日本語": "English" } } を同梱する。

【作りたいRPGの内容】
（ここにストーリー、種族、街、仲間、ボスなどの要望を書いてください）
```

### B. ペーパードール素体（4×4歩行スプライト）生成プロンプト

```text
2D RPG用のドット絵キャラクター歩行スプライトシート、正確な4×4グリッド（横4コマ×縦4行）、純白の単色背景、枠線や文字なし。
1行目：正面（下向き）歩行4コマ
2行目：左向き歩行4コマ
3行目：右向き歩行4コマ
4行目：背面（上向き）歩行4コマ
キャラクター：【ここに種族・性別・髪型・年齢を記入。例：髭を蓄えた熟年の人間ギルド長】
服装は上から鎧や服を重ね着できるよう、シンプルなベージュの袖なし肌着と短パン、裸足にすること。
各マス中央に揃えて足元をマス下端に統一し、落ち影は描かないこと。
```

### C. ペーパードール服・装備（4×4重ね着レイヤー）生成プロンプト

```text
2D RPGペーパードール重ね着用の「服・装備パーツのみ」の4×4歩行スプライトシート（1行目下、2行目左、3行目右、4行目上）、純白の単色背景、枠線なし。
装備：【ここに服や鎧のデザインを記入。例：金刺繍の入った紺色のギルド長コートと革ブーツ】
【最重要】素体の上から重ねるため、頭・顔・首元の内側・両手首（横向き時の手先含む）は一切描かず純白でくり抜くこと。
全16コマのシルエットと歩行ポーズを素体と正確に一致させること。
```

### D. 4×4 拡張街タイルシート（`tile_town_ext.png`）生成プロンプト

```text
2D見下ろし型ファンタジーRPGのドット絵タイルシート、正確な4×4グリッド（全16タイル）、枠線・区切り線なし。
1段目（シームレス地形）：[1,1]石畳、[1,2]苔むした石壁、[1,3]木の板張り床、[1,4]芝生。
2段目：[2,1]赤い王宮絨毯（全面）、[2,2]木製宝箱（純白背景）、[2,3]木の柵（純白背景）、[2,4]光る水色の魔法陣（純白背景）。
3段目（建物外観）：[3,1]赤瓦の屋根、[3,2]青瓦の屋根、[3,3]木組みの漆喰壁、[3,4]暖かく光る窓付き漆喰壁。
4段目：[4,1]漆喰壁に付いた木の扉、[4,2]上に何も載っていない4本脚の木製テーブル（純白背景・床テクスチャなし）、[4,3]花の咲いた丸い植え込み（純白背景・床テクスチャなし）、[4,4]暖色に光る鉄製壁掛けランタン（純白背景・壁テクスチャなし）。
```