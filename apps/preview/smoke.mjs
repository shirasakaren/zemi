import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e);
    console.error(e.message);
  });
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.warn(m.text().slice(0, 400));
  });
  const base = process.env.PREVIEW_URL || 'http://localhost:4173/zemi/';
  await page.goto(base + 'admin/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.preview-switch', { timeout: 60000 });
  const call = (path, body, method) =>
    page.evaluate(
      async ({ path, body, method }) => {
        const r = await fetch('/api/v1/' + path, {
          method: method ?? (body ? 'POST' : 'GET'),
          body: JSON.stringify(body),
        });
        if (!r.ok) throw Error(path + ' ' + (await r.text()).slice(0, 350));
        if (!r.headers.get('content-type')?.includes('application/json'))
          return (await r.blob()).size;
        return r.json();
      },
      { path, body, method },
    );
  const check = async (...args) => {
    try {
      const value = await call(...args);
      console.log(
        args[0],
        typeof value === 'number' ? value : (value?.total ?? value?.items?.length ?? 'ok'),
      );
      return value;
    } catch (e) {
      errors.push(e);
      console.error(e.message.slice(0, 370));
    }
  };
  const events = await check('admin/events');
  const speakers = await check('public/speakers');
  assert(events?.total >= 100 && speakers?.total >= 50);
  for (const path of [
    'public/site',
    'admin/overview',
    'admin/venues',
    'admin/publications',
    'admin/assets',
    'admin/audience',
    'admin/admins',
    'admin/audit',
    'admin/system',
    'admin/inbox',
    'admin/discussion',
    'admin/bumpers',
    'admin/site/team',
    'admin/system/email-preview',
    'admin/system/email-preview/admin-test',
  ])
    await check(path);
  const next = await check('public/events/next');
  const event = 'admin/events/' + next.id;
  for (const tab of [
    '',
    '/registrations',
    '/registrations/stats',
    '/registrations/export?format=csv',
    '/registrations/export?format=xlsx',
    '/attendance-sheet.pdf',
    '/attendance',
    '/emails',
    '/recordings',
    '/media',
    '/stream',
    '/stream/health',
  ])
    await check(event + tab);
  const result = await check('public/events/' + next.id + '/registrations', {
    fullName: 'Demo Visitor',
    email: 'demo@example.org',
    phone: '+6281234567890',
    attendanceMode: 'in-person',
  });
  if (result?.ticket) {
    const token = result.ticket.token;
    for (const file of ['qr.svg', 'qr.png', 'calendar.ics'])
      await check('public/tickets/' + token + '/' + file);
    const scan = await check(event + '/attendance/scan', { payload: token });
    assert.equal(scan?.outcome, 'checked-in');
  }
  await check('public/contact', {
    name: 'Demo',
    email: 'demo@example.org',
    message: 'Is the lecture hall accessible by lift?',
  });
  await check('public/discussion/identity', { name: 'Ana' });
  await check('public/discussion/threads');
  await check(event + '/stream/end', {});
  await check(event + '/stream/live', {});
  await check('public/events/' + next.slug);
  await check(event + '/stream/end', {});
  const draft = await check('admin/events', { title: 'Preview smoke test' });
  if (draft?.id) await check('admin/events/' + draft.id, { title: 'Edited seminar' }, 'PATCH');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.preview-switch', { timeout: 60000 });
  if (draft?.id) assert.equal((await check('admin/events/' + draft.id)).title, 'Edited seminar');
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
}
