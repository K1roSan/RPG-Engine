# Open JSON RPG Engine — Technical Specification (v1.7.3)

**[English](#english) | [日本語](#japanese)**

---

<a id="english"></a>
# English Specification

This document defines the exact JSON schema, asset standards, and runtime behavior for **Open JSON RPG Engine (v1.7.3)**. You can feed this document directly to any AI assistant as a reference.

## 1. Root JSON Structure
```json
{
  "engineVersion": "1.5.0",
  "meta": {
    "title": "Game Title",
    "subtitle": "Subtitle",
    "author": "Author",
    "assetBaseUrl": "./assets/",
    "portraitFallbackToSprite": true,
    "allowProfileImport": true,
    "observeLearnMin": 30,
    "observeLearnMax": 50,
    "observeLearnMinCasterLv": 5,
    "defaultLang": "en",
    "languages": ["en", "ja"],
    "translateApiUrl": ""
  },
  "assets": { "tilesets": {}, "paperdoll": {}, "portraits": {}, "effects": {}, "audio": {} },
  "databases": { "statuses": {}, "items": {}, "skills": {}, "enemies": {}, "actors": {} },
  "player": { ... },
  "worldTree": { ... },
  "i18n": { "ja": { "Source Text": "Translated Text" } }
}
```
* **`$ref` External Loading:** Any object may include `"$ref": "./subfile.json"` (resolved recursively up to depth 16).

## 2. Asset Standards
| Type | Standard Size | Grid / Format | Notes |
| :--- | :--- | :--- | :--- |
| **Paperdoll Body / Equip** | `256×256` (or `512×512`) | 4×4 (`64×64`/cell), Transparent PNG | Row 0: Down, Row 1: Left, Row 2: Right, Row 3: Up. Auto-strips opaque white outer bg. |
| **Tileset (Standard)** | `192×96` | 4×2 (`48×48`/tile) | Row 0: Terrain, Row 1: Exit/Overlay objects. |
| **Tileset (Extended Town)** | `192×192` | 4×4 (`48×48`/tile) | Set `"cols": 4, "rows": 4`. Transparent props (`[1,1],[2,1],[3,1],[1,3],[2,3],[3,3]`) are used in `objects`. |
| **Portraits** | `320×400` / `640×400` | 1×1 or `cols×rows` sheet | Supports `expressions: { "normal": [0,0], "smile": [1,0] }`. |
| **Monsters / Effects / Audio** | `128×128` / `256×256` | PNG / Animated GIF / WAV | Effects play over battle targets with optional magic circle. |

## 3. Databases (`databases`)
* **`items`**:
  * Types: `"weapon"`, `"armor"`, `"head"`, `"shield"`, `"legs"`, `"back"`, `"consumable"`, `"book"`.
  * Equipment: `"stats": { "atk", "def", "matk", "mdef", "spd", "maxHp", "maxMp" }`, `"layerSprite": "<paperdollKey>"`.
  * **Magic Tomes / Skill Books:** `"type": "book"`, `"teachesSkill": "<skillId>"`, `"consumeOnRead": true`.
* **`skills`**:
  * `"category"`: `"magic"` | `"skill"`, `"target"`: `"enemySingle"` | `"enemyAll"` | `"allyAll"` | `"allySingle"`.
  * `"effectType"`: `"damage"` | `"heal"`, `"power"`, `"scaling": { "atk", "matk" }`, `"mpCost"`, `"effectGif"`, `"se"`.
  * **Mastery System:** Lv.1 (0 uses, **35%**) → Lv.2 (6, 50%) → Lv.3 (15, 65%) → Lv.4 (28, 80%) → **Lv.5 (45, 100% — unlocks ally observation)** → Lv.6 (70, 118%) → Lv.7 (105, 138%) → Lv.8 (155, 160%) → Lv.9 (220, 182%) → **Lv.10★ (300 uses, 210%)**.
  * **Observe Learning:** When a caster uses a **Lv.5+** skill, surviving allies who don't know it increment their observation count and learn it at a unique random threshold (`30–50`). Set `"learnableByWatch": false` to exclude a skill.
* **`enemies`**: `"renderType": "sprite" | "paperdoll"`, `"stats": { "hp", "atk", "def", "matk", "spd" }`, `"skills"`, `"rewardGold"`, `"rewardSp"`, `"scoutable"`.

## 4. World Tree, Layered Objects, Lighting & NPCs
* **Rendering Layer Order (Back → Front):**
  1. Base `grid` tiles (`tileLegend`)
  2. Child entries (`childrenEntries`), `waypoints`, `warps`
  3. Ground/Mid `objects` (`layer` omitted or `"mid"`) — chests, bushes, tables, fences
  4. Characters (Player & NPCs, Y-sorted)
  5. Above-character `objects` (`"layer": "above"`) — wall lanterns, arches
  6. **Lighting Layer:** `ambientDarkness` (`0.0–0.85`) with carved light holes + additive semi-transparent radial glows from object `light`, map `lights`, tile `light`, waypoints, and warps.
* **Object Properties:**
  * `id`, `type` (`"chest"` | `"prop"`), `x`, `y`, `tile: [col, row]`, `passable: false`, optional `tileset`, `layer: "above"`, `offsetX`, `offsetY`, `alpha`, `when`.
  * `light`: `{ "radius": 160, "alpha": 0.36, "color": "#ffb84d", "flicker": true, "offsetX": 0, "offsetY": 0 }`.
* **NPC Properties:**
  * `idleWalk`: `true` by default (continuous 4-frame idle stepping with staggered phase).
  * `wander`: `true`, `wanderRadius`: `3` (safe roaming; avoids player, exits, doors, warps, waypoints, and spawn points).

## 5. Multilingual & Adventurer Passport
* **Language Resolution Order:** Inline object `val[lang]` → `game.i18n[lang][text]` → `localStorage` translation cache → Browser built-in Translator API (`Translator` / `ai.translator`) → `meta.translateApiUrl` → Source text.
* **URL Parameters:** `?game=<jsonUrl>&lang=en` (or `ja`).
* **Adventurer Passport (`open_json_rpg_profile_v1`):** Exports/imports party, roster, equipment, inventory, skill mastery, and embedded definitions/assets across different story JSONs.

---
---

<a id="japanese"></a>
# 日本語 技術仕様書 (v1.7.3)

このドキュメントは **Open JSON RPG Engine（v1.7.3）** のJSONスキーマ・素材規格・描画仕様を定義しています。AIにそのまま読み込ませて仕様書として参照させることも可能です。

## 1. ルートJSON構造
```json
{
  "engineVersion": "1.5.0",
  "meta": {
    "title": "ゲームタイトル",
    "subtitle": "サブタイトル",
    "author": "作者名",
    "assetBaseUrl": "./assets/",
    "portraitFallbackToSprite": true,
    "allowProfileImport": true,
    "observeLearnMin": 30,
    "observeLearnMax": 50,
    "observeLearnMinCasterLv": 5,
    "defaultLang": "ja",
    "languages": ["ja", "en"],
    "translateApiUrl": ""
  },
  "assets": { "tilesets": {}, "paperdoll": {}, "portraits": {}, "effects": {}, "audio": {} },
  "databases": { "statuses": {}, "items": {}, "skills": {}, "enemies": {}, "actors": {} },
  "player": { ... },
  "worldTree": { ... },
  "i18n": { "en": { "日本語原文": "English Text" } }
}
```
* **`$ref` 外部JSON読み込み:** 任意のオブジェクトに `"$ref": "./sub.json"` を記述でき、最大16階層まで再帰的に結合されます。

## 2. アセット規格
| 種別 | 推奨サイズ | グリッド / 形式 | 備考 |
| :--- | :--- | :--- | :--- |
| **ペーパードール素体・装備** | `256×256`（または `512×512`） | 4×4（1コマ `64×64`）透過PNG | 0行目:下 / 1行目:左 / 2行目:右 / 3行目:上。外周白背景は自動透過。 |
| **標準タイルシート** | `192×96` | 4×2（1マス `48×48`） | 1段目:地形 / 2段目:出口・重ねオブジェクト。 |
| **拡張街タイルシート** | `192×192` | 4×4（1マス `48×48`） | `"cols": 4, "rows": 4` を指定。透過オブジェクト（宝箱・柵・魔法陣・机・植え込み・ランタン）は `objects` で配置。 |
| **上半身立ち絵** | `320×400` / `640×400` | 1×1 または `cols×rows` | `expressions: { "normal": [0,0], "smile": [1,0] }` 対応。 |
| **モンスター・GIF・音声** | `128×128` / `256×256` | PNG / 透過GIF / WAV | 魔法GIFは対象上に再生（魔法陣演出付き）。 |

## 3. データベース（`databases`）
* **`items`**:
  * `type`: `"weapon"`, `"armor"`, `"head"`, `"shield"`, `"legs"`, `"back"`, `"consumable"`, `"book"`。
  * 装備は `stats`（`atk`, `def`, `matk`, `mdef`, `spd`, `maxHp`, `maxMp`）と `layerSprite` を設定。
  * **魔導書・指南書:** `"type": "book"`, `"teachesSkill": "<スキルID>"`, `"consumeOnRead": true`。
* **`skills`**:
  * `category`: `"magic"` | `"skill"`、`target`: `"enemySingle"` | `"enemyAll"` | `"allyAll"` | `"allySingle"`。
  * **習熟度テーブル:** Lv.1（0回・**35%**）→ Lv.2（6回・50%）→ Lv.3（15回・65%）→ Lv.4（28回・80%）→ **Lv.5（45回・100%／見取り指導解禁）** → Lv.6（70回・118%）→ Lv.7（105回・138%）→ Lv.8（155回・160%）→ Lv.9（220回・182%）→ **Lv.10★（300回・210%）**。
  * **見取り習得:** 習熟 **Lv.5以上** の術者が技を使うたび、未習得の生存メンバーが個別のランダム回数（30〜50回）で見取り習得。除外したい技は `"learnableByWatch": false`。
* **`enemies`**: `renderType`: `"sprite"` | `"paperdoll"`、`stats`、`skills`、`rewardGold`、`rewardSp`、`scoutable`。

## 4. ワールドツリー・レイヤー分離・ライティング・NPC
* **描画レイヤー順（奥 → 手前）:**
  1. 地面・壁タイル（`grid` + `tileLegend`）
  2. 子マップ入口（`childrenEntries`）・`waypoints`・`warps`
  3. 通常 `objects`（`layer` 未指定）— 宝箱・植え込み・机・柵など
  4. キャラクター（主人公・NPC、Y座標ソート）
  5. 上層 `objects`（`"layer": "above"`）— 壁掛けランタン・アーチなど
  6. **半透明ライティング層:** `ambientDarkness`（`0.0〜0.85`）の環境暗転＋光源くり抜き＋加算合成のゆらぎ光（オブジェクト `light`、マップ `lights`、窓タイル `light`、転送陣）。
* **オブジェクト設定:**
  * `id`, `type` (`"chest"` | `"prop"`), `x`, `y`, `tile: [col, row]`, `passable: false`, 任意で `tileset`, `layer: "above"`, `offsetX`, `offsetY`, `alpha`, `when`, `light`。
* **NPC設定:**
  * `idleWalk`: デフォルト `true`（位相ずらし付きの常時足踏みアニメーション）。
  * `wander`: `true`, `wanderRadius`: `3`（プレイヤー・出口・扉・ワープ・転送陣・スポーン地点を避けて安全にランダム歩行）。

## 5. 多言語化・冒険者パスポート
* **翻訳の解決順:** インライン `{ja, en}` → `game.i18n[lang]` → `localStorage` キャッシュ → ブラウザ内蔵AI翻訳（Translator API） → `meta.translateApiUrl` → 原文。
* **URLパラメータ:** `?game=<JSONのURL>&lang=en`（または `ja`）。
* **冒険者パスポート（`open_json_rpg_profile_v1`）:** パーティ・待機仲間・装備・所持品・習熟度・関連アセット定義を同梱して別のストーリーJSONへ引き継ぎ可能。