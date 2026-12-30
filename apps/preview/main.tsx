import { createRoot } from 'react-dom/client';
import { createElement, Component, useState } from 'react';
import { Providers } from '@/app/providers';
import { base, path, router, url } from './next/navigation';
import { enterStudio, init } from './api';
import '@/app/globals.css';
import './preview.css';

const modules = import.meta.glob('../web/src/app/**/{layout,page,not-found}.tsx');
const pages = Object.keys(modules)
  .filter((p) => p.endsWith('/page.tsx') && !p.includes('[[...'))
  .map((file) => {
    const route = file
      .split('/app/')[1]
      .replace(/(^|\/)\([^)]*\)\//g, '$1')
      .replace(/\/?page.tsx$/, '');
    const pattern = new RegExp('^/' + route.replace(/\[(\w+)\]/g, '(?<$1>[^/]+)') + '$');
    return { file, pattern, route };
  })
  .sort((a, b) => Number(a.route.includes('[')) - Number(b.route.includes('[')));
const root = createRoot(document.getElementById('root')!);
const load = (part) => modules['../web/src/app/' + part + '.tsx']();
let revision = 0;
async function renderPage(module, props) {
  const Component = module.default;
  return Component.constructor.name === 'AsyncFunction'
    ? await Component(props)
    : createElement(Component, props);
}
function Switch({ admin, login }) {
  const [open, show] = useState(false);
  return (
    <aside data-no-transition="" className="preview-controls">
      {open && (
        <div className="preview-note">
          <strong>Explore Zemi</strong>
          <p>
            These people and seminars are fictional. Changes stay in this browser. Use sample
            contact details. Emails are logged locally and live video uses a recording.
          </p>
          <a href={url('/live')}>Watch the demo</a>
          <button
            onClick={() => {
              if (confirm('Restore all sample data and discard your preview changes?')) {
                localStorage.setItem('zemi-preview-reset', crypto.randomUUID());
                location.assign(url('/'));
              }
            }}
          >
            Restore sample data
          </button>
        </div>
      )}
      <div className="preview-switch">
        <button aria-expanded={open} onClick={() => show(!open)} aria-label="About this preview">
          <img alt="" src={url('/brand/favicon.svg')} />
          Preview
        </button>
        <a
          href={url(admin && !login ? '/' : '/admin')}
          onClick={() => {
            if (login) enterStudio();
          }}
        >
          {admin && !login ? 'Public site' : 'Admin'} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </aside>
  );
}
function fail(e) {
  console.error(e);
  const boot = document.getElementById('boot');
  if (boot) boot.remove();
  root.render(
    <div className="preview-error">
      <h1>We couldn’t open the seminar.</h1>
      <p>{e.message}</p>
      <button onClick={() => location.reload()}>Try again</button> · <a href={url('/')}>Home</a>
    </div>,
  );
}
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e) {
    fail(e);
  }
  render() {
    return !this.state.failed && this.props.children;
  }
}
async function navigate() {
  const run = ++revision;
  const current = path(),
    admin = current.startsWith('/admin'),
    login = current === '/admin/login';
  const fullscreen = /^\/(bumpers|admin\/(stage|scan))(\/|$)/.test(current);
  if (current === '/admin/site') return router.replace('/admin/site/general');
  if (current === '/admin/scan') return router.replace('/admin/events');
  if (current === '/q') return router.replace('/discussion');
  if (current.startsWith('/t/')) return router.replace(current.replace('/t/', '/tickets/'));
  if (current === '/live') {
    const { getEvents, getNextEvent } = await import('@/lib/api/server');
    const next =
      (await getEvents({ when: 'live', pageSize: 1 })).items[0] ?? (await getNextEvent());
    return router.replace(next ? '/events/' + next.slug : '/events');
  }
  const match = pages.find((p) => p.pattern.test(current));
  const params = match?.pattern.exec(current)?.groups ?? {};
  for (const key in params) params[key] = decodeURIComponent(params[key]);
  const props = {
    params: Promise.resolve(params),
    searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(location.search))),
  };
  const page = match
    ? await modules[match.file]()
    : await load(admin ? 'admin/not-found' : '(public)/not-found');
  const directory = match?.file.slice(0, -8) ?? '../web/src/app/(public)';
  const layouts = Object.keys(modules)
    .filter(
      (f) =>
        f.endsWith('/layout.tsx') &&
        !f.endsWith('/app/layout.tsx') &&
        (directory + '/').startsWith(f.slice(0, -10)),
    )
    .sort((a, b) => b.length - a.length);
  let children;
  try {
    children = await renderPage(page, props);
    for (const layout of layouts)
      children = await renderPage(await modules[layout](), { ...props, children });
  } catch (e) {
    if (run !== revision) return;
    if (e.to) return router.replace(e.to);
    if (!e.missing) throw e;
    children = await renderPage(
      await load(admin ? 'admin/not-found' : '(public)/not-found'),
      props,
    );
    if (!admin) children = await renderPage(await load('(public)/layout'), { children });
  }
  if (run !== revision) return;
  document.title = [
    typeof page.metadata?.title === 'string' ? page.metadata.title : null,
    admin ? 'Zemi Studio' : 'Zemi · The Friday seminar',
  ]
    .filter(Boolean)
    .join(' · ');
  document.documentElement.toggleAttribute('data-zemi-public', !admin && !fullscreen);
  document.getElementById('boot')?.remove();
  root.render(
    <Boundary>
      <Providers>{children}</Providers>
      {login && (
        <div className="preview-login">
          Use the demo passphrase <b>preview</b>
        </div>
      )}
      {!fullscreen && <Switch key={current} admin={admin} login={login} />}
    </Boundary>,
  );
  window.scrollTo(0, 0);
  if (location.hash)
    requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
}
async function download(link, href) {
  const res = await fetch(href);
  if (!res.ok) {
    alert((await res.json()).error.message);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  if (href.includes('/email-preview/') || href.includes('attendance-sheet.pdf')) {
    window.open(a.href, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(a.href), 120000);
    return;
  }
  a.download =
    link.download ||
    res.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ||
    href.split('/').pop().split('?')[0];
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a[href]');
  if (!link || e.defaultPrevented || e.button !== 0) return;
  const to = new URL(link.href);
  if (to.origin !== location.origin) return;
  if (to.pathname.includes('/api/v1/')) {
    e.preventDefault();
    void download(link, link.href);
    return;
  }
  if (
    link.hasAttribute('download') ||
    /\.\w{2,5}$/.test(to.pathname) ||
    link.getAttribute('href').startsWith('#')
  )
    return;
  const href = url(to.pathname) + to.search + to.hash;
  if (link.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) {
    link.href = href;
    return;
  }
  e.preventDefault();
  if (link.dataset.replace) router.replace(href);
  else router.push(href);
});
const update = () => navigate().catch(fail);
addEventListener('popstate', update);
addEventListener('preview:change', update);
init().then(update).catch(fail);
