interface DevModeConfig {
  route?: string;
  apiBase?: string;
}

function devConfig(): DevModeConfig | undefined {
  return (window as any).__JSONLINK_DEV_MODE__;
}

/** True when the app is served by @jsonlink/vite-plugin inside a Vite dev server. */
export function isDevServerMode(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(devConfig() || window.location.pathname.startsWith('/__jsonlink'))
  );
}

/** Route the dev plugin serves the app from (e.g. /__jsonlink), or '' on the public site. */
export function getDevBase(): string {
  if (typeof window === 'undefined') return '';
  const route = devConfig()?.route;
  if (route) return route.replace(/\/+$/, '');
  return window.location.pathname.startsWith('/__jsonlink') ? '/__jsonlink' : '';
}

export function getDevLocalesApi(): string {
  return devConfig()?.apiBase || `${window.location.pathname.replace(/\/$/, '')}/api/locales`;
}
