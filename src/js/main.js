import { createRelayUI } from './ui.js';
import { initInteractions } from './interactions.js';

document.addEventListener('DOMContentLoaded', () => {
  const ui = createRelayUI();
  ui.init();
  initInteractions(ui);
});
