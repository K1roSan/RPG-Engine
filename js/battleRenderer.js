'use strict';

// =========================================================================
// Open JSON RPG Engine - 汎用バトル演出・描画エンジン (js/battleRenderer.js)
// ・JSON定義ベースの外部GIFエフェクト（Blobプリロードによる遅延ゼロ再生）
// ・カスタム背景画像 ＆ バイオーム別プロシージャル背景＋遠近地面投影
// ・通常モンスター画像 ＆ ペーパードール着せ替え敵（renderType: "paperdoll"）両対応
// ・魔方陣・属性パーティクル・状態異常ポップアップ・画面シェイク＆フラッシュ
// =========================================================================
(function (global) {
  const BIOME_THEMES = {
    grass:     { skyTop: '#0f2557', skyMid: '#2563eb', skyBot: '#93c5fd', sun: '#fef08a', mtFar: '#475569', mtNear: '#1e4620', hill: '#166534', gndTop: '#4d7c0f', gndBot: '#14532d', fog: 'rgba(186,230,253,0.48)', mote: '#fef9c3' },
    flowers:   { skyTop: '#1d4ed8', skyMid: '#60a5fa', skyBot: '#dbeafe', sun: '#fef08a', mtFar: '#64748b', mtNear: '#15803d', hill: '#22c55e', gndTop: '#65a30d', gndBot: '#166534', fog: 'rgba(219,234,254,0.52)', mote: '#fbcfe8' },
    forest:    { skyTop: '#022c22', skyMid: '#065f46', skyBot: '#34d399', sun: '#a7f3d0', mtFar: '#064e3b', mtNear: '#022c22', hill: '#052e16', gndTop: '#15803d', gndBot: '#052e16', fog: 'rgba(52,211,153,0.34)', mote: '#bbf7d0' },
    desert:    { skyTop: '#7c2d12', skyMid: '#d97706', skyBot: '#fde68a', sun: '#fffbeb', mtFar: '#9a3412', mtNear: '#b45309', hill: '#d97706', gndTop: '#f59e0b', gndBot: '#92400e', fog: 'rgba(253,230,138,0.46)', mote: '#fef3c7' },
    wasteland: { skyTop: '#1c1917', skyMid: '#57534e', skyBot: '#a8a29e', sun: '#fdba74', mtFar: '#44403c', mtNear: '#292524', hill: '#57534e', gndTop: '#78716c', gndBot: '#292524', fog: 'rgba(168,162,158,0.42)', mote: '#d6d3d1' },
    mountain:  { skyTop: '#0f172a', skyMid: '#334155', skyBot: '#94a3b8', sun: '#e2e8f0', mtFar: '#334155', mtNear: '#1e293b', hill: '#475569', gndTop: '#64748b', gndBot: '#1e293b', fog: 'rgba(203,213,225,0.42)', mote: '#e2e8f0' },
    snow:      { skyTop: '#1e293b', skyMid: '#64748b', skyBot: '#e2e8f0', sun: '#ffffff', mtFar: '#94a3b8', mtNear: '#64748b', hill: '#cbd5e1', gndTop: '#f1f5f9', gndBot: '#94a3b8', fog: 'rgba(241,245,249,0.58)', mote: '#ffffff' },
    volcano:   { skyTop: '#1c0404', skyMid: '#7f1d1d', skyBot: '#ef4444', sun: '#fb923c', mtFar: '#450a0a', mtNear: '#290606', hill: '#1c1917', gndTop: '#44403c', gndBot: '#0c0a09', fog: 'rgba(239,68,68,0.36)', mote: '#fb923c' },
    dungeon:   { skyTop: '#020617', skyMid: '#0f172a', skyBot: '#1e293b', sun: '#f97316', mtFar: '#0f172a', mtNear: '#1e293b', hill: '#0f172a', gndTop: '#334155', gndBot: '#0f172a', fog: 'rgba(15,23,42,0.65)', mote: '#fdba74' },
    town:      { skyTop: '#1e293b', skyMid: '#3b82f6', skyBot: '#bae6fd', sun: '#fef08a', mtFar: '#475569', mtNear: '#334155', hill: '#64748b', gndTop: '#94a3b8', gndBot: '#475569', fog: 'rgba(226,232,240,0.45)', mote: '#fef08a' }
  };

  class BattleRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.ready = !!this.ctx;
      this.active = false;
      this.rafId = null;

      this.clock = 0;
      this.biome = 'grass';
      this.customBgImg = null;
      this.bgCache = {};
      this.groundTex = null;
      this.enemies = [];
      this.selectedTarget = 0;

      // 演出用状態
      this.shakeTime = 0;
      this.shakePower = 0;
      this.flashAlpha = 0;
      this.flashColor = '#ffffff';
      this.particles = [];
      this.popups = [];
      this.magicCircles = [];
      this.spellBursts = [];
      this.pendingTimers = [];

      // 外部JSONから登録されるエフェクト辞書 & Blobキャッシュ
      this.effectDefs = {};
      this.gifBlobs = {};
      this.resolveUrl = (u) => u;

      // 透明GIF重ね掛け用オーバーレイ層
      this.gifLayer = null;
      if (canvas && canvas.parentElement) {
        let layer = canvas.parentElement.querySelector('.battle-gif-layer');
        if (!layer) {
          layer = document.createElement('div');
          layer.className = 'battle-gif-layer';
          layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:20;';
          canvas.parentElement.appendChild(layer);
        }
        this.gifLayer = layer;
      }
    }

    /**
     * JSONの assets.effects 辞書とURL解決関数を登録し、全GIFを事前プリロードする
     */
    configure(opts = {}) {
      if (typeof opts.resolveUrl === 'function') {
        this.resolveUrl = opts.resolveUrl;
      }
      if (opts.effects && typeof opts.effects === 'object') {
        this.effectDefs = { ...opts.effects };
        this.gifBlobs = {};
        this.preloadEffects(this.effectDefs);
      }
    }

    preloadEffects(effectsMap) {
      Object.entries(effectsMap).forEach(([key, def]) => {
        const rawUrl = typeof def === 'string' ? def : def?.url;
        if (!rawUrl) return;
        const url = this.resolveUrl(rawUrl);
        fetch(url, { mode: 'cors' })
          .then(res => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.arrayBuffer();
          })
          .then(buf => {
            const head = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
            // GIFマジックナンバー ('G','I','F') を検証
            if (head.length >= 3 && head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46) {
              this.gifBlobs[key] = new Blob([buf], { type: 'image/gif' });
            } else if (buf.byteLength > 32) {
              // PNG/WebP等の静止・アニメ画像にも柔軟対応
              this.gifBlobs[key] = new Blob([buf]);
            }
          })
          .catch(() => {
            // プリロード失敗時は実行時にURL直接ロードへフォールバック
          });
      });
    }

    getEffectStatus() {
      const out = {};
      Object.keys(this.effectDefs).forEach(k => {
        out[k] = !!this.gifBlobs[k];
      });
      return out;
    }

    /**
     * バトル描画を開始
     * opts: { biome, battleBgUrl, groundTex, enemies: [{ name, hp, maxHp, spriteCanvas, renderType, battleScale, statuses }] }
     */
    start(opts = {}) {
      this.active = true;
      this.biome = opts.biome || 'grass';
      this.groundTex = opts.groundTex || null;
      this.customBgImg = null;

      if (opts.battleBgUrl) {
        this.loadCustomBg(this.resolveUrl(opts.battleBgUrl));
      }

      const list = Array.isArray(opts.enemies) ? opts.enemies : [];
      this.enemies = list.map(e => ({
        ref: e,
        canvas: e.spriteCanvas || e.canvas || null,
        renderType: e.renderType || 'sprite',
        battleScale: Number(e.battleScale) || (e.renderType === 'paperdoll' ? 1.55 : 1.0),
        hp: e.hp,
        maxHp: e.maxHp || e.hp,
        flash: 0,
        offY: 0,
        scale: 1,
        alpha: 1,
        fadedBurst: false
      }));

      this.selectedTarget = 0;
      this.shakeTime = 0;
      this.shakePower = 0;
      this.flashAlpha = 0;
      this.particles = [];
      this.popups = [];
      this.magicCircles = [];
      this.spellBursts = [];
      this.clearFxTimersAndGifs();

      if (!this.rafId) this.loop();
    }

    loadCustomBg(url) {
      if (this.bgCache[url]) {
        this.customBgImg = this.bgCache[url];
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.bgCache[url] = img;
        if (this.active) this.customBgImg = img;
      };
      img.src = url;
    }

    stop() {
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.particles = [];
      this.popups = [];
      this.magicCircles = [];
      this.spellBursts = [];
      this.clearFxTimersAndGifs();
    }

    clearFxTimersAndGifs() {
      this.pendingTimers.forEach(id => clearTimeout(id));
      this.pendingTimers = [];
      if (this.gifLayer) this.gifLayer.innerHTML = '';
    }

    setSelectedTarget(idx) {
      this.selectedTarget = idx;
    }

    /**
     * 敵スプライトが遅延読込完了した際に差し替える
     */
    setEnemySprite(idx, canvasOrImg) {
      if (this.enemies[idx]) {
        this.enemies[idx].canvas = canvasOrImg;
      }
    }

    getEnemyScreenX(idx, total, w) {
      if (total <= 1) return w * 0.5;
      if (total === 2) return idx === 0 ? w * 0.34 : w * 0.66;
      if (total === 3) return [w * 0.24, w * 0.5, w * 0.76][idx] || w * 0.5;
      const step = (w * 0.72) / Math.max(1, total - 1);
      return w * 0.14 + step * idx;
    }

    spawnParticles(x, y, colors, count = 16, speed = 3.2) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.9) * speed;
        const life = 18 + Math.floor(Math.random() * 18);
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,
          size: 3 + Math.random() * 3.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          life,
          maxLife: life
        });
      }
    }

    spawnPopup(x, y, text, color, style = 'normal') {
      this.popups.push({
        x, y, text, color, style,
        vy: style === 'heroHit' ? -1.1 : -1.35,
        life: 46,
        maxLife: 46
      });
    }

    spawnMagicCircle(x, y, palette, tier, durationFrames) {
      this.magicCircles.push({
        x, y,
        colorMain: palette.main,
        colorSub: palette.sub,
        tier,
        maxRadius: 28 + tier * 10,
        life: durationFrames,
        maxLife: durationFrames
      });
    }

    spawnSpellBurst(x, y, kind, palette, tier) {
      this.spellBursts.push({
        x, y, kind,
        colorMain: palette.main,
        colorSub: palette.sub,
        tier,
        life: 24 + tier * 6,
        maxLife: 24 + tier * 6
      });
    }

    /**
     * 登録済みエフェクトID または URL指定で透明GIFをステージ上へ重ね再生
     */
    spawnGifOverlay(effectIdOrDef, canvasX, canvasY, overrideSizePx = null, overrideDurationMs = null) {
      if (!this.gifLayer || !effectIdOrDef) return;
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;

      let key = null;
      let def = null;
      if (typeof effectIdOrDef === 'string') {
        key = effectIdOrDef;
        def = this.effectDefs[key] || { url: key };
      } else if (typeof effectIdOrDef === 'object') {
        def = effectIdOrDef;
        key = def.id || null;
      }
      if (!def) return;

      const rawUrl = typeof def === 'string' ? def : def.url;
      const sizePx = overrideSizePx || def.sizePx || 116;
      const durationMs = overrideDurationMs || def.durationMs || 720;
      const blendMode = def.blend || 'normal';

      const img = document.createElement('img');
      img.alt = '';
      img.style.cssText = [
        'position:absolute',
        `left:${(canvasX / w) * 100}%`,
        `top:${(canvasY / h) * 100}%`,
        `width:${sizePx}px`,
        `height:${sizePx}px`,
        'transform:translate(-50%, -50%)',
        'pointer-events:none',
        `mix-blend-mode:${blendMode}`,
        'opacity:0.98'
      ].join(';');

      let objectUrl = null;
      if (key && this.gifBlobs[key]) {
        // Blobから新規ObjectURLを生成し、通信待ちゼロ＆常に1フレーム目から再生
        objectUrl = URL.createObjectURL(this.gifBlobs[key]);
        img.src = objectUrl;
      } else if (rawUrl) {
        const resolved = this.resolveUrl(rawUrl);
        const sep = resolved.includes('?') ? '&' : '?';
        img.src = `${resolved}${sep}t=${Date.now()}_${Math.floor(Math.random() * 9999)}`;
        img.onerror = () => img.remove();
      } else {
        return;
      }

      this.gifLayer.appendChild(img);

      let removed = false;
      const cleanup = () => {
        if (removed) return;
        removed = true;
        img.remove();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };

      this.pendingTimers.push(setTimeout(cleanup, Math.max(250, durationMs)));
    }

    // -----------------------------------------------------------------------
    // 各種アクション演出 API
    // -----------------------------------------------------------------------
    playAttack(targetIdx, dmg) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      const ex = this.getEnemyScreenX(targetIdx, this.enemies.length, w);
      const en = this.enemies[targetIdx];
      if (en) {
        en.flash = 16;
        en.offY = -10;
        en.scale = 0.9;
      }
      this.shakeTime = 10;
      this.shakePower = 5;
      this.spawnParticles(ex, h * 0.54, ['#fde047', '#ffffff', '#f97316'], 18, 3.6);
      this.spawnPopup(ex, h * 0.28, `-${dmg}`, '#fde047', 'enemyHit');
    }

    /**
     * JSON定義のスキル／魔法演出を汎用再生し、演出待ち時間(ms)を返す
     */
    playSkillEffect(opts = {}) {
      const {
        skill = {},
        targetIdx = 0,
        value = 0,
        isHeal = false,
        isAoe = false,
        magicLv = 1
      } = opts;

      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      const tier = magicLv >= 6 ? 3 : (magicLv >= 3 ? 2 : 1);
      const layers = tier;
      const castDelay = skill.magicCircle ? 260 : 80;
      const layerInterval = 175;
      const fxDef = skill.effectGif ? this.effectDefs[skill.effectGif] : null;
      const baseGifDur = (fxDef && fxDef.durationMs) ? fxDef.durationMs : 600;
      const totalDuration = castDelay + (layers - 1) * layerInterval + baseGifDur;

      const mainCol = skill.magicCircle?.colorMain || (isHeal ? '#4ade80' : '#f97316');
      const subCol  = skill.magicCircle?.colorSub  || (isHeal ? '#fef08a' : '#fde047');
      const palette = {
        main: mainCol,
        sub: subCol,
        txt: isHeal ? '#4ade80' : subCol,
        cols: [mainCol, subCol, '#ffffff']
      };

      const targets = [];
      if (isHeal) {
        targets.push({ x: w * 0.5, y: h * 0.78, idx: -1 });
      } else if (isAoe) {
        this.enemies.forEach((en, idx) => {
          const curHp = en.ref ? en.ref.hp : en.hp;
          if (curHp <= 0 && en.alpha <= 0.05) return;
          targets.push({ x: this.getEnemyScreenX(idx, this.enemies.length, w), y: h * 0.54, idx });
        });
        if (!targets.length) targets.push({ x: w * 0.5, y: h * 0.54, idx: 0 });
      } else {
        targets.push({ x: this.getEnemyScreenX(targetIdx, this.enemies.length, w), y: h * 0.54, idx: targetIdx });
      }

      // 1. 魔方陣展開
      if (skill.magicCircle) {
        const circleFrames = Math.ceil((totalDuration / 1000) * 60);
        targets.forEach(pt => {
          this.spawnMagicCircle(pt.x, pt.y + (isHeal ? 6 : 24), palette, tier, circleFrames);
          this.spawnParticles(pt.x, pt.y + 10, palette.cols, 8 + tier * 4, 2.2);
        });
      }

      // 2. GIF + 属性バースト（熟練度に応じて多重化）
      const burstKind = isHeal ? 'heal' : (skill.element === 'ice' ? 'ice' : 'fire');
      for (let step = 0; step < layers; step++) {
        const delay = castDelay + step * layerInterval;
        const tid = setTimeout(() => {
          if (!this.active) return;
          const baseSize = (fxDef && fxDef.sizePx) ? fxDef.sizePx : 108;
          const scalePx = baseSize + (tier - 1) * 16 + step * 12;
          const jitter = step === 0 ? 0 : (step % 2 === 1 ? -14 : 14);

          if (!isHeal) {
            this.shakeTime = 7 + tier * 3;
            this.shakePower = 3 + tier * 1.5;
          }
          if (tier >= 2 || step === layers - 1) {
            this.flashColor = palette.sub;
            this.flashAlpha = 0.14 + tier * 0.06;
          }

          targets.forEach(pt => {
            const fxX = pt.x + jitter;
            const fxY = pt.y + (step === 0 ? 0 : -6);
            if (skill.effectGif) {
              this.spawnGifOverlay(skill.effectGif, fxX, fxY, scalePx, baseGifDur);
            }
            this.spawnSpellBurst(fxX, fxY, burstKind, palette, tier);
            this.spawnParticles(fxX, fxY, palette.cols, 12 + tier * 6, 3.0 + tier * 0.5);

            if (step === 0 && value > 0) {
              if (isHeal) {
                this.spawnPopup(w * 0.5, h * 0.68, `+${value}`, '#4ade80', 'heal');
              } else {
                const en = this.enemies[pt.idx];
                if (en) { en.flash = 16; en.offY = -9; }
                this.spawnPopup(pt.x, h * 0.28, `-${value}`, palette.txt, 'enemyHit');
              }
            }
          });
        }, delay);
        this.pendingTimers.push(tid);
      }

      return Math.min(1800, Math.max(420, totalDuration));
    }

    playEnemyAttack(attackerIdx, dmg, isHero = true) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      const en = this.enemies[attackerIdx];
      if (en) {
        en.scale = 1.2;
        en.offY = 10;
      }
      this.shakeTime = isHero ? 14 : 10;
      this.shakePower = isHero ? 7 : 5;
      if (isHero) {
        this.flashColor = '#dc2626';
        this.flashAlpha = 0.24;
        this.spawnParticles(w * 0.5, h * 0.84, ['#ef4444', '#991b1b', '#fca5a5'], 18, 3.5);
        this.spawnPopup(w * 0.5, h * 0.74, `-${dmg}`, '#ff4d4d', 'heroHit');
      } else {
        const offX = w * (0.38 + Math.random() * 0.24);
        this.spawnParticles(offX, h * 0.82, ['#fb923c', '#f97316', '#fed7aa'], 14, 3.0);
        this.spawnPopup(offX, h * 0.76, `-${dmg}`, '#fb923c', 'allyHit');
      }
    }

    /**
     * 状態異常の付与・ターン経過ダメージ・行動不能ポップアップ演出
     */
    playStatusEffect(targetType, idx, statusDef, labelText) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      const col = statusDef?.color || '#c084fc';
      if (targetType === 'enemy') {
        const ex = this.getEnemyScreenX(idx, this.enemies.length, w);
        const en = this.enemies[idx];
        if (en) en.flash = 10;
        this.spawnParticles(ex, h * 0.52, [col, '#ffffff'], 12, 2.5);
        this.spawnPopup(ex, h * 0.24, labelText, col, 'status');
      } else {
        const px = w * 0.5;
        this.spawnParticles(px, h * 0.82, [col, '#ffffff'], 12, 2.5);
        this.spawnPopup(px, h * 0.66, labelText, col, 'status');
      }
    }

    playScoutResult(targetIdx, success, label = null) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      const ex = this.getEnemyScreenX(targetIdx, this.enemies.length, w);
      if (success) {
        this.spawnParticles(ex, h * 0.5, ['#f472b6', '#fbcfe8', '#fde047'], 28, 3.8);
        this.spawnPopup(ex, h * 0.26, label || '契約成功！', '#f472b6', 'normal');
      } else {
        this.spawnParticles(ex, h * 0.5, ['#94a3b8', '#cbd5e1'], 12, 2.2);
        this.spawnPopup(ex, h * 0.26, label || '警戒された…', '#cbd5e1', 'normal');
      }
    }

    playVictory() {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      this.spawnParticles(w * 0.5, h * 0.52, ['#fbbf24', '#fef08a', '#38bdf8'], 32, 4.0);
    }

    // -----------------------------------------------------------------------
    // 背景・敵・演出描画ループ
    // -----------------------------------------------------------------------
    drawBackdrop(g, w, h) {
      if (this.customBgImg) {
        const scale = Math.max(w / this.customBgImg.width, h / this.customBgImg.height);
        const dw = this.customBgImg.width * scale;
        const dh = this.customBgImg.height * scale;
        g.drawImage(this.customBgImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
        const vig = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.68);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(2,6,23,0.45)');
        g.fillStyle = vig;
        g.fillRect(0, 0, w, h);
        return;
      }

      const horizon = Math.floor(h * 0.52);
      const th = BIOME_THEMES[this.biome] || BIOME_THEMES.grass;

      // 1. 空グラデーション
      const skyGrad = g.createLinearGradient(0, 0, 0, horizon);
      skyGrad.addColorStop(0, th.skyTop);
      skyGrad.addColorStop(0.58, th.skyMid);
      skyGrad.addColorStop(1, th.skyBot);
      g.fillStyle = skyGrad;
      g.fillRect(0, 0, w, horizon);

      if (this.biome === 'dungeon') {
        g.fillStyle = '#0b1120';
        for (let y = 0; y < horizon; y += 14) g.fillRect(0, y, w, 1);
        const archCount = 5;
        const archW = w / archCount;
        for (let i = 0; i < archCount; i++) {
          const ax = i * archW;
          g.fillStyle = '#020617';
          g.beginPath();
          g.arc(ax + archW * 0.5, horizon * 0.55, archW * 0.28, Math.PI, 0);
          g.lineTo(ax + archW * 0.78, horizon);
          g.lineTo(ax + archW * 0.22, horizon);
          g.closePath();
          g.fill();

          g.fillStyle = '#1e293b';
          g.fillRect(ax + 4, 0, 18, horizon);
          g.fillStyle = '#334155';
          g.fillRect(ax + 6, 0, 5, horizon);

          const tx = ax + 13;
          const ty = horizon * 0.46;
          const fl = Math.sin(this.clock * 7 + i * 2.1) * 2;
          const glow = g.createRadialGradient(tx, ty, 2, tx, ty, 32 + fl);
          glow.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
          glow.addColorStop(0.5, 'rgba(234, 88, 12, 0.18)');
          glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
          g.fillStyle = glow;
          g.beginPath();
          g.arc(tx, ty, 32 + fl, 0, Math.PI * 2);
          g.fill();

          g.fillStyle = '#f97316';
          g.beginPath();
          g.arc(tx, ty, 3.6 + fl * 0.25, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // 太陽／月の光輪
        const sunX = w * 0.76, sunY = horizon * 0.34;
        const sunHalo = g.createRadialGradient(sunX, sunY, 4, sunX, sunY, 54);
        sunHalo.addColorStop(0, th.sun);
        sunHalo.addColorStop(0.3, 'rgba(255,255,255,0.28)');
        sunHalo.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = sunHalo;
        g.beginPath();
        g.arc(sunX, sunY, 54, 0, Math.PI * 2);
        g.fill();

        // 雲
        g.fillStyle = this.biome === 'volcano' ? 'rgba(127, 29, 29, 0.45)' : 'rgba(255, 255, 255, 0.22)';
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 175 + this.clock * (3 + i * 0.6)) % (w + 140)) - 70;
          const cy = 14 + (i % 2) * 16;
          g.beginPath();
          g.ellipse(cx, cy, 38 + (i % 3) * 10, 8, 0, 0, Math.PI * 2);
          g.ellipse(cx + 20, cy - 4, 24, 7, 0, 0, Math.PI * 2);
          g.fill();
        }

        // 遠景の山脈
        g.fillStyle = th.mtFar;
        g.beginPath();
        g.moveTo(0, horizon);
        for (let x = 0; x <= w + 28; x += 28) {
          const peak = 24 + Math.sin(x * 0.018 + 0.6) * 15 + Math.cos(x * 0.052) * 9;
          g.lineTo(x, horizon - peak);
        }
        g.lineTo(w, horizon);
        g.closePath();
        g.fill();

        // 中景の丘・木立
        g.fillStyle = th.mtNear;
        g.beginPath();
        g.moveTo(0, horizon);
        for (let x = 0; x <= w + 18; x += 18) {
          const ridge = 12 + Math.cos(x * 0.045) * 6;
          g.lineTo(x, horizon - ridge);
        }
        g.lineTo(w, horizon);
        g.closePath();
        g.fill();
      }

      // 2. 地面ベース
      const gndGrad = g.createLinearGradient(0, horizon, 0, h);
      gndGrad.addColorStop(0, th.gndTop);
      gndGrad.addColorStop(1, th.gndBot);
      g.fillStyle = gndGrad;
      g.fillRect(0, horizon, w, h - horizon);

      // 3. タイルテクスチャの遠近パース投影
      if (this.groundTex) {
        g.save();
        const gndH = h - horizon;
        const strips = 12;
        for (let s = 0; s < strips; s++) {
          const t0 = s / strips;
          const t1 = (s + 1) / strips;
          const sy = horizon + Math.floor(t0 * t0 * gndH);
          const syNext = horizon + Math.ceil(t1 * t1 * gndH);
          const sh = Math.max(1, syNext - sy);
          const depth = 0.35 + t1 * 1.45;
          const tileW = Math.max(18, Math.floor(42 * depth));
          const offsetX = -Math.floor(((w * 0.5) % tileW));
          g.globalAlpha = 0.24 + t1 * 0.34;
          for (let x = offsetX; x < w + tileW; x += tileW) {
            g.drawImage(this.groundTex, x, sy, tileW + 1, sh + 1);
          }
        }
        g.restore();
      } else {
        g.save();
        g.strokeStyle = 'rgba(255,255,255,0.08)';
        for (let i = 1; i <= 5; i++) {
          const y = horizon + Math.pow(i / 5, 1.8) * (h - horizon);
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(w, y);
          g.stroke();
        }
        g.restore();
      }

      // 4. 地平線の霧ブレンド & 空気中の光粒
      const fogGrad = g.createLinearGradient(0, horizon - 14, 0, horizon + 20);
      fogGrad.addColorStop(0, 'rgba(0,0,0,0)');
      fogGrad.addColorStop(0.45, th.fog);
      fogGrad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fogGrad;
      g.fillRect(0, horizon - 14, w, 34);

      g.save();
      g.fillStyle = th.mote;
      for (let i = 0; i < 12; i++) {
        const mx = (i * 53 + Math.sin(this.clock * 0.8 + i) * 24 + w) % w;
        const speedY = this.biome === 'volcano' ? -14 : (this.biome === 'snow' ? 16 : -5);
        const my = ((i * 29 + this.clock * speedY) % h + h) % h;
        g.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(this.clock * 1.5 + i));
        g.fillRect(mx, my, 2, 2);
      }
      g.restore();

      // 5. 四隅ビネット
      const vig = g.createRadialGradient(w * 0.5, h * 0.52, w * 0.28, w * 0.5, h * 0.52, w * 0.65);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,6,23,0.48)');
      g.fillStyle = vig;
      g.fillRect(0, 0, w, h);
    }

    loop() {
      if (!this.active || !this.ready) return;
      const g = this.ctx;
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 164;
      this.clock += 0.04;

      g.save();
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, w, h);

      if (this.shakeTime > 0) {
        this.shakeTime--;
        g.translate((Math.random() - 0.5) * this.shakePower * 2, (Math.random() - 0.5) * this.shakePower * 2);
      }

      this.drawBackdrop(g, w, h);

      // 魔方陣レイヤー
      for (let i = this.magicCircles.length - 1; i >= 0; i--) {
        const mc = this.magicCircles[i];
        mc.life--;
        const prog = 1 - mc.life / mc.maxLife;
        const expand = Math.min(1, prog * 5.2);
        const fade = mc.life < 16 ? mc.life / 16 : 1;
        const pulse = 0.78 + 0.22 * Math.sin(this.clock * 4 + i);
        const r = mc.maxRadius * expand;

        g.save();
        g.translate(mc.x, mc.y);
        g.scale(1, 0.44);

        const grd = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.2);
        grd.addColorStop(0, mc.colorSub);
        grd.addColorStop(0.55, mc.colorMain);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.globalAlpha = 0.34 * fade * pulse;
        g.beginPath();
        g.arc(0, 0, r * 1.2, 0, Math.PI * 2);
        g.fill();

        g.globalAlpha = 0.92 * fade * pulse;
        g.strokeStyle = mc.colorMain;
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();

        g.strokeStyle = mc.colorSub;
        g.lineWidth = 1.6;
        for (let k = 0; k < 2; k++) {
          g.beginPath();
          for (let p = 0; p < 3; p++) {
            const ang = (p * Math.PI * 2) / 3 - Math.PI / 2 + k * Math.PI;
            const px = Math.cos(ang) * r * 0.86;
            const py = Math.sin(ang) * r * 0.86;
            if (p === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
        }

        if (mc.tier >= 2) {
          g.strokeStyle = mc.colorMain;
          g.lineWidth = 1.8;
          g.setLineDash([5, 4]);
          g.beginPath();
          g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
        if (mc.tier >= 3) {
          g.strokeStyle = mc.colorSub;
          g.lineWidth = 2;
          g.setLineDash([7, 5]);
          g.beginPath();
          g.arc(0, 0, r * 1.24, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }

        g.restore();
        if (mc.life <= 0) this.magicCircles.splice(i, 1);
      }

      // 敵スプライト描画（通常モンスター ＆ ペーパードール着せ替え敵両対応）
      const total = this.enemies.length;
      const baseSize = total >= 3 ? 78 : (total === 2 ? 90 : 102);

      this.enemies.forEach((en, idx) => {
        const curHp = en.ref ? en.ref.hp : en.hp;
        if (curHp <= 0) {
          if (!en.fadedBurst) {
            en.fadedBurst = true;
            const ex0 = this.getEnemyScreenX(idx, total, w);
            this.spawnParticles(ex0, h * 0.56, ['#e2e8f0', '#94a3b8', '#fde047'], 16, 2.4);
          }
          en.alpha = Math.max(0, en.alpha - 0.045);
          en.offY += 0.35;
          if (en.alpha <= 0.01) return;
        } else {
          en.offY *= 0.8;
          en.scale += (1.0 - en.scale) * 0.16;
        }
        if (en.flash > 0) en.flash--;

        const eBob = curHp > 0 ? Math.sin(this.clock * 2.2 + idx * 1.4) * 3 : 0;
        const ex = this.getEnemyScreenX(idx, total, w);
        const ey = h * 0.56 + en.offY - eBob;
        const scaleMult = en.renderType === 'paperdoll' ? Math.min(1.8, en.battleScale * 0.72) : en.battleScale;
        const eSize = baseSize * scaleMult * en.scale * (curHp <= 0 ? (0.85 + en.alpha * 0.15) : 1.0);

        g.save();
        g.globalAlpha = en.alpha;

        // 足元影
        g.fillStyle = 'rgba(2, 6, 23, 0.52)';
        g.beginPath();
        g.ellipse(ex, h * 0.62 + baseSize * 0.34, Math.min(54, eSize * 0.36), 8, 0, 0, Math.PI * 2);
        g.fill();

        // 複数敵のターゲットカーソル
        if (curHp > 0 && idx === this.selectedTarget && total > 1) {
          const curY = ey - eSize * 0.54 - 6 + Math.sin(this.clock * 5) * 2.5;
          g.fillStyle = '#fbbf24';
          g.beginPath();
          g.moveTo(ex, curY + 7);
          g.lineTo(ex - 6, curY);
          g.lineTo(ex + 6, curY);
          g.closePath();
          g.fill();
        }

        const spr = en.canvas || en.ref?.spriteCanvas || null;
        if (en.flash === 0 || (en.flash % 4) < 2) {
          if (spr) {
            g.drawImage(spr, ex - eSize / 2, ey - eSize / 2, eSize, eSize);
          } else {
            g.fillStyle = '#38bdf8';
            g.beginPath();
            g.arc(ex, ey, 28, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.restore();
      });

      // 属性エフェクトバースト
      for (let i = this.spellBursts.length - 1; i >= 0; i--) {
        const sb = this.spellBursts[i];
        sb.life--;
        const t = 1 - sb.life / sb.maxLife;
        const alpha = Math.sin(t * Math.PI);
        g.save();
        g.globalAlpha = Math.max(0, alpha * 0.85);
        g.globalCompositeOperation = 'lighter';

        if (sb.kind === 'heal') {
          const colW = 24 + sb.tier * 12;
          const grd = g.createLinearGradient(sb.x, sb.y + 30, sb.x, sb.y - 65);
          grd.addColorStop(0, sb.colorMain);
          grd.addColorStop(0.5, sb.colorSub);
          grd.addColorStop(1, 'rgba(74,222,128,0)');
          g.fillStyle = grd;
          g.fillRect(sb.x - colW / 2, sb.y - 65, colW, 95);
        } else if (sb.kind === 'ice') {
          const len = (20 + sb.tier * 10) * (0.4 + t * 0.8);
          g.strokeStyle = sb.colorSub;
          g.lineWidth = 2 + sb.tier * 0.6;
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3 + t * 1.2;
            g.beginPath();
            g.moveTo(sb.x, sb.y);
            g.lineTo(sb.x + Math.cos(ang) * len, sb.y + Math.sin(ang) * len);
            g.stroke();
          }
        } else {
          const rad = (18 + sb.tier * 10) * (0.5 + t * 0.9);
          const grd = g.createRadialGradient(sb.x, sb.y, 2, sb.x, sb.y, rad);
          grd.addColorStop(0, '#ffffff');
          grd.addColorStop(0.4, sb.colorSub);
          grd.addColorStop(0.8, sb.colorMain);
          grd.addColorStop(1, 'rgba(239,68,68,0)');
          g.fillStyle = grd;
          g.beginPath();
          g.arc(sb.x, sb.y - t * 14, rad, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        if (sb.life <= 0) this.spellBursts.splice(i, 1);
      }

      // パーティクル
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.14;
        pt.life--;
        g.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        g.fillStyle = pt.color;
        g.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      g.globalAlpha = 1;

      // ダメージ・回復・状態異常ポップアップ
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y += pop.vy;
        pop.vy *= 0.94;
        pop.life--;
        g.save();
        g.globalAlpha = Math.min(1, pop.life / 14);
        g.textAlign = 'center';

        if (pop.style === 'heroHit') {
          const jitterX = pop.life > 34 ? (Math.random() - 0.5) * 4 : 0;
          g.font = 'italic 900 24px Georgia, "Times New Roman", serif';
          g.shadowColor = 'rgba(220, 38, 38, 0.85)';
          g.shadowBlur = 10;
          g.strokeStyle = '#2b0505';
          g.lineWidth = 5;
          g.strokeText(pop.text, pop.x + jitterX, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x + jitterX, pop.y);
        } else if (pop.style === 'allyHit') {
          g.font = 'italic 800 19px "Trebuchet MS", sans-serif';
          g.strokeStyle = '#1c0f05';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        } else if (pop.style === 'heal') {
          g.font = '700 20px Georgia, serif';
          g.shadowColor = 'rgba(74, 222, 128, 0.8)';
          g.shadowBlur = 8;
          g.strokeStyle = '#052e16';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        } else if (pop.style === 'status') {
          g.font = '800 15px sans-serif';
          g.strokeStyle = '#020617';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        } else {
          g.font = '900 18px sans-serif';
          g.strokeStyle = '#020617';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        }
        g.restore();
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
      g.globalAlpha = 1;

      if (this.flashAlpha > 0.01) {
        g.fillStyle = this.flashColor;
        g.globalAlpha = this.flashAlpha;
        g.fillRect(0, 0, w, h);
        this.flashAlpha *= 0.86;
        g.globalAlpha = 1;
      }

      g.restore();
      this.rafId = requestAnimationFrame(() => this.loop());
    }
  }

  global.BattleRenderer = BattleRenderer;
})(window);
