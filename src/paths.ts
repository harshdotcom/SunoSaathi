// The app can be served from a sub-path (e.g. GitHub Pages at /SunoSaathi/). BASE_URL comes from Vite's `base`.
const base: string = (import.meta as any).env.BASE_URL || '/';
/** Prefix an app route with the deployment base: href('/staff') -> '/SunoSaathi/staff'. */
export const href = (route: string) => base.replace(/\/$/, '') + route;
/** Current route without the base: '/', '/staff' or '/join/<sid>'. */
export function route(): string {
  const path = location.pathname;
  const root = base.replace(/\/$/, '');
  if (!root) return path;
  if (path === root) return '/';
  return path.startsWith(root + '/') ? path.slice(root.length) : path;
}
