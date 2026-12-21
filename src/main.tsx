import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
if (typeof (document as any).startViewTransition === 'function') document.documentElement.classList.add('vt');
import { registerSW } from 'virtual:pwa-register';
import './theme.css';
import './app.css';
import './skein.css';
import App from './App';
import { seedIfNeeded } from './db';

registerSW({ immediate: true });
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

seedIfNeeded().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
