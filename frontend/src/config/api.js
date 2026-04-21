/**
 * Base URL opcional del API. Si está vacía, las rutas `/api` siguen siendo relativas
 * (Vite proxy en dev). Con valor absoluto, todas las peticiones van al backend (CORS).
 * @see https://vitejs.dev/guide/env-and-mode.html
 */
const raw =
  typeof import.meta.env.VITE_API_BASE_URL === 'string'
    ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/$/, '')
    : '';

export function apiUrl(path) {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${raw}${p}`;
}

function shouldRewrite(url) {
  return (
    typeof url === 'string' &&
    (url.startsWith('/api') || url.startsWith('/uploads'))
  );
}

/* Una sola vez: las rutas relativas al API respetan VITE_API_BASE_URL sin tocar cada fetch(). */
if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (shouldRewrite(input)) {
      return originalFetch(apiUrl(input), init);
    }
    return originalFetch(input, init);
  };
}
