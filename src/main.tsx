import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
import flagsFont from './assets/TwemojiCountryFlags.woff2?url';
import App from './App';
import './styles.css';
import './planner.css';
import './features.css';
import './tastings.css';
import './winter.css';
import './account.css';

// Windows не малює прапори-емодзі — підвантажуємо шрифт лише з прапорами (лише там, де треба)
polyfillCountryFlagEmojis('Twemoji Country Flags', flagsFont);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// встановлення як застосунок і робота без інтернету (лише у зібраній версії — у розробці кеш заважав би)
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => undefined));
  } else {
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
  }
}
