/* Verb Valley - main.js: boot. Loaded LAST. */
(function () {
  'use strict';
  function boot() {
    VV.UI.init(document.getElementById('ui'));
    VV.Game.init(document.getElementById('game'));
    VV.UI.showScreen('title');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
