import { useMemo, useSyncExternalStore } from 'react';
export const base = import.meta.env.BASE_URL.slice(0, -1);
export const path = () => location.pathname.slice(base.length).replace(/\/$/, '') || '/';
export const url = (href) =>
  base && href.startsWith('/') && !href.startsWith('//') && !href.startsWith(base + '/')
    ? base + href
    : href;
const change = () => window.dispatchEvent(new Event('preview:change'));
function nav(href, replace = false) {
  const to = new URL(url(href), location.href);
  if (to.origin !== location.origin) return location.assign(to.href);
  history[replace ? 'replaceState' : 'pushState']({}, '', to);
  change();
}
export const router = {
  push: (href) => nav(href),
  replace: (href) => nav(href, true),
  refresh: change,
  back: () => history.back(),
  forward: () => history.forward(),
  prefetch: () => {},
};
export const useRouter = () => router;
const subscribe = (fn) => {
  const events = ['preview:change', 'popstate', 'preview:state'];
  events.forEach((e) => addEventListener(e, fn));
  return () => events.forEach((e) => removeEventListener(e, fn));
};
export const usePathname = () => useSyncExternalStore(subscribe, path);
export function useSearchParams() {
  const value = useSyncExternalStore(subscribe, () => location.search);
  return useMemo(() => new URLSearchParams(value), [value]);
}
export function redirect(to) {
  throw Object.assign(new Error('Redirect'), { to });
}
export const permanentRedirect = redirect;
export function notFound() {
  throw Object.assign(new Error('Not found'), { missing: true });
}
export const useServerInsertedHTML = () => {};
