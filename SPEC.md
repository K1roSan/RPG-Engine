# Open JSON RPG Engine 規格仕様書 (SPEC v1.5.0)

本ドキュメントは、**Open JSON RPG Engine** で扱う画像・音声素材の厳格な規格、およびゲームデータJSON／冒険者パスポートJSONの完全リファレンスです。

---

## 1. アセット厳格規格（Asset Standard）

すべての素材は透過PNG・透過GIF・WAV/MP3/OGGで用意します。相対パスは `meta.assetBaseUrl` を基準に解決され、`https://` で始まる絶対URLもそのまま利用できます。

### 1.1 人型キャラクター「ペーパードール（重ね着）」規格
* **ファイル形式:** 透過PNG（RGBA、背景完全透明 `#00000000`、JPG不可）
* **シート寸法:** **`256 × 256 px` 固定**（`64 × 64 px` セル × 横4列 × 縦4行）
  * **行（Row）:** `0: 下(正面)` / `1: 左` / `2: 右` / `3: 上(背面)`
  * **列（Col）:** `0: 立ち` / `1: 左足前` / `2: 立ち` / `3: 右足前`
* **セル内アンカー基準（`64 × 64 px`）:**
  * 左右中心軸: `X = 32`
  * 足元接地ライン: `Y = 60`（下余白 4px）
  * 首・肩ライン: `Y = 30`（鎧・服の上端基準）
  * 頭頂ライン: `Y = 12`（兜・帽子・獣耳用の上余白 12px）
* **方向別レイヤー合成順（Z-Index）:**
  * 正面・横（Row 0〜2）: `back → body → face → hair → legs → armor → head → shield → weapon`
  * 背面（Row 3）: `weapon → shield → body → face → hair → legs → armor → back → head`

### 1.2 上半身（バストアップ）立ち絵規格
* **ファイル形式:** 透過PNG推奨（ダイアログ上辺に腰・胸下を接地表示）
* **推奨サイズ:** `320 × 400 px`（縦横比 4:5）
* **表情シート:** 横 `cols` × 縦 `rows` の等分割シートに対応（例：2表情なら `640 × 400 px`, `cols: 2, rows: 1`）
* **レイヤー合成立ち絵:** `layers: ["url1.png", "url2.png", ...]` による重ね合わせにも対応
* **補間設定:** `pixelArt: true` でドット絵クッキリ表示、`false` で滑らか補間

### 1.3 その他アセット規格一覧

| カテゴリ | 形式 | 規格・推奨サイズ | 備考 |
| :--- | :--- | :--- | :--- |
| **地形タイル** | 透過PNG | **1タイル `48 × 48 px` 固定**、余白ゼロのグリッド | `assets.tilesets.<id>` に `tileSize: 48, cols` を定義 |
| **モンスター（非着せ替え）** | 透過PNG | 任意正方形（推奨 `128×128`〜`512×512`） | 単体URL、または `cols/rows/col/row` でシート切出し |
| **魔法・スキルエフェクト** | 透過GIF | 正方形（推奨 `128×128`〜`256×256`） | Blobプリロードで遅延ゼロ再生。`durationMs`, `sizePx`, `blend` 指定可 |
| **バトル背景** | JPG / PNG | `800 × 240 px` 推奨 | マップの `battleBg` で指定。未指定時は `battleBiome` 自動背景 |
| **BGM / SE** | WAV / MP3 / OGG | BGMはループ対応、SEは短尺 | `assets.audio` にID登録して参照 |

---

## 2. ゲームデータJSONスキーマ（v1.5.0）

### 2.1 ルート構造 ＆ `$ref` 外部参照
JSON内の任意のオブジェクトで `{ "$ref": "./path/to/file.json" }` を使うと、エンジンが再帰的に外部JSONを取得・展開します。同じオブジェクト内に他のキーを書くと、外部ファイルの内容を上書きできます（例：外部NPCの配置座標だけ上書き）。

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
    "profileImportRules": { "keepGold": true, "maxStatCap": 999 }
  },
  "assets": { "tilesets": {}, "paperdoll": {}, "portraits": {}, "effects": {}, "audio": {} },
  "databases": { "statuses": {}, "items": {}, "skills": {}, "enemies": {}, "actors": {} },
  "player": {
    "actorId": "hero",
    "startMapId": "town_guild_hall",
    "startPos": { "x": 6, "y": 8 },
    "initialGold": 120,
    "initialSp": 10,
    "initialInventory": [{ "id": "potion", "qty": 3 }],
    "initialFlags": {},
    "initialVars": {}
  },
  "worldTree": { "...": "ルートマップ（無限ネスト）" }
}
```

### 2.2 無限ネスト・マップノード仕様（`worldTree`）
各マップノードは `children` 配列の中に好きなだけ子マップを入れ子にできます。

| キー | 型 | 説明 |
| :--- | :--- | :--- |
| `id` | string | **必須。** 全マップ中で一意のID |
| `name` | string | HUDや移動通知に表示するマップ名 |
| `bgm` | string | `assets.audio` のID（またはURL） |
| `battleBiome` | string | `grass` / `forest` / `desert` / `volcano` / `snow` / `dungeon` / `town` 等 |
| `battleBg` | string | 任意のバトル背景画像URL（任意） |
| `tileset` | string | `assets.tilesets` のID |
| `tileLegend` | object | 文字1字 → `{ "tile": [col, row], "passable": true/false, "biome": "..." }` |
| `grid` | string[] | マップ地形文字列の配列 |
| `spawnFromParent` | object | 親マップから入った時の出現座標 `{ "x", "y", "dir" }` |
| `exitTiles` | array | 踏むと親マップへ戻る座標配列 `[{ "x", "y" }]` |
| `objects` | array | 宝箱 (`type: "chest"`) や障害物 (`type: "prop"`)。`when` でフラグ出現制御可 |
| `npcs` | array | NPC定義配列。`states` によりフラグ・変数でセリフ/表情/見た目が変化 |
| `tileEvents` | array | イベント床（`trigger`: `"onStep"` / `"onInspect"` / `"onEnterMap"`, `once`, `when`, `events`） |
| `warps` | array | 直接ワープ床（`x, y, targetMapId, targetX, targetY, targetDir, se, when, failMessage`） |
| `waypoints` | array | 転送ポイント拠点（`id, name, x, y, tile, unlockedByDefault, unlockMessage`） |
| `encounters` | object | `{ "rate": 0.15, "groups": [{ "enemies": ["slime"], "weight": 60 }] }` |
| `children` | array | 子マップ接続配列：`{ "entryOnParent": {"x","y","tile","label"}, "returnToParent": {"x","y","dir"}, "map": {...} }` |

---

## 3. 条件判定（`when`）＆ テンプレート展開

NPCの `states`、オブジェクト、ワープ床、イベント床、各イベントコマンドで共通の `when` 条件を使用できます。

```json
"when": {
  "flags": { "quest_accepted": true, "boss_defeated": false },
  "varsGte": { "slime_kills": 2 },
  "varsLte": { "alert_level": 5 },
  "varsEq": { "rank": 1 },
  "hasItem": ["ancient_key"]
}
```
* **テキスト変数展開:** `dialog` や `toast` のテキスト内で `{{vars.変数名}}`, `{{flags.フラグ名}}`, `{{gold}}`, `{{sp}}`, `{{player.name}}` が実行時に置換されます。

---

## 4. イベントコマンド一覧（`events`）

| `type` | 主なパラメータ | 動作 |
| :--- | :--- | :--- |
| `dialog` | `speaker`, `text`, `portrait`, `expression`, `portraitSide` (`"left"\|"right"`), `flipX`, `keepOpposite` | 上半身立ち絵付き会話表示 |
| `choice` | `text`, `options: [{ "label", "events": [...] }]` | 選択肢を表示し、選んだ分岐を実行 |
| `setFlag` | `flag`, `value` (true/false) | フラグを設定 |
| `setVar` / `incVar` | `var`, `value` / `amount` | 変数を設定・加算 |
| `if` | `when`, `then: [...]`, `else: [...]` | 条件分岐を実行 |
| `healAll` | なし | パーティ全員のHP/MP・状態異常を全回復 |
| `damageParty` | `amount`, `se` | パーティ全員にダメージ（毒沼・罠床など） |
| `giveGold` | `amount` | 所持金を増減 |
| `giveItem` / `takeItem` | `itemId`, `qty` | アイテム付与・消費 |
| `shop` | `speaker`, `text`, `items: ["itemId", ...]` | ショップ選択肢を表示 |
| `inn` | `speaker`, `text`, `cost` | 宿屋（宿泊＆全回復） |
| `recruit` | `actorId` または `actor: {...}` | 仲間をパーティ（最大4人、超過時は待機）へ加入 |
| `battle` | `enemies: ["id", ...]`, `canEscape`, `onWin: [...]`, `onLose: [...]` | イベント戦闘・ボス戦を実行 |
| `warp` | `targetMapId`, `targetX`, `targetY`, `targetDir`, `se`, `healAll` | 任意マップ・座標へ強制転送 |
| `playBgm` / `playSe` | `bgm` / `se` | BGM切替・効果音再生 |
| `toast` | `text` | 画面上部へトースト通知を表示 |

---

## 5. データベース仕様（装備・スキル・状態異常・敵）

* **アイテム・装備 (`databases.items`):**
  * `type`: `"consumable" | "weapon" | "armor" | "head" | "legs" | "shield" | "back" | "key"`
  * 装備品は `stats: { atk, def, matk, mdef, spd, maxHp, maxMp }` と `layerSprite`（ペーパードールIDまたはURL）を指定。
  * 消費アイテムは `healHp`, `cureStatuses: ["poison"]` を指定。
* **スキル・魔法 (`databases.skills`):**
  * `target`: `"enemySingle" | "enemyAll" | "allyAll"`
  * `effectType`: `"damage" | "heal"`
  * `mpCost`, `power`, `scaling: { atk, matk }`, `effectGif`, `magicCircle: { colorMain, colorSub }`, `se`, `applyStatus: { id, chance, duration }`, `cureStatuses`
* **状態異常 (`databases.statuses`):**
  * `name`, `icon`, `color`, `turnDamagePercent` (毎ターン最大HP割合ダメージ), `skipTurnChance` (行動不能確率 `0.0〜1.0`), `statMod: { atk, def, matk }`, `defaultDuration`, `persistAfterBattle`
* **敵 (`databases.enemies`):**
  * `renderType`: `"sprite"`（通常モンスター画像）または `"paperdoll"`（着せ替え人型敵）
  * `onDefeat`: 撃破時に実行される `incVar` / `setFlag` 配列（討伐クエスト集計用）

---

## 6. 冒険者パスポート規格（`open_json_rpg_profile_v1`）

別ゲーム間でのキャラクター・仲間・装備引継ぎ用JSONフォーマットです。

```json
{
  "schema": "open_json_rpg_profile_v1",
  "engineVersion": "1.5.0",
  "originTitle": "元のゲームタイトル",
  "profile": {
    "gold": 450,
    "sp": 25,
    "party": [ /* 主人公＋同行仲間最大3名 */ ],
    "roster": [ /* 待機メンバー */ ],
    "inventory": [{ "id": "iron_mail", "qty": 1 }]
  },
  "embeddedDefs": {
    "items": { /* 所持・装備中アイテムの定義を自動同梱 */ },
    "skills": { /* 習得スキルの定義を自動同梱 */ },
    "statuses": { /* 関連状態異常定義を自動同梱 */ },
    "assets": {
      "paperdoll": { /* 絶対URL解決済みペーパードール画像 */ },
      "portraits": { /* 絶対URL解決済み立ち絵 */ },
      "effects": { /* 絶対URL解決済み魔法GIF */ },
      "audio": { /* 絶対URL解決済みSE */ }
    }
  }
}
```
* **安全マージ規則:** 移行先ゲームにすでに同IDの定義がある場合は移行先を優先し、存在しないIDのみ `embeddedDefs` から補完します。ストーリー進行フラグ（`flags` / `vars`）やマップ座標は持ち込まれないため、新シナリオを壊しません。
