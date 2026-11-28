import { startPage } from '../account/boot';

// Offline support is a production bonus only: registration waits for the page to finish loading, never blocks boot and
// never touches the microphone. In development nothing is registered, so a stale worker cannot shadow the dev server.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // A failed registration just means no offline copy; the app works exactly as before.
    });
  });

await startPage('piece', () => import('../piece/main'));
