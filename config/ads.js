'use strict';

// =========================================================================
// Open JSON RPG Engine - アフィリエイト・広告枠設定 (config/ads.js)
// 各スロットに Google AdSense / Amazonアソシエイト / A8.net 等のHTMLを設定可能
// =========================================================================
window.RPG_ENGINE_ADS = {
  // true にすると空スロットに「PR / アフィリエイト配置枠」のガイドを表示します
  showPlaceholder: true,

  slots: {
    // PC右サイドバー上段 (推奨: 300x250 レクタングル)
    sideTop: {
      enabled: true,
      label: 'PR / アフィリエイト枠 A (300×250)',
      html: ''
    },
    // PC右サイドバー下段 (推奨: 300x250 レクタングル)
    sideBottom: {
      enabled: true,
      label: 'PR / アフィリエイト枠 B (300×250)',
      html: ''
    },
    // PC下部フッター (推奨: 728x90 横長バナー)
    footerBanner: {
      enabled: true,
      label: 'PR / アフィリエイト枠 C (728×90 バナー)',
      html: ''
    },
    // スマホ下部固定 (推奨: 320x50 モバイルバナー)
    mobileBottom: {
      enabled: true,
      label: 'PR / モバイル枠 (320×50)',
      html: ''
    }
  }
};
