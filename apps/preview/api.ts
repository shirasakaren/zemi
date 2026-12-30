import { Buffer } from 'buffer';
import { eq } from 'drizzle-orm';
import { createAbility } from '@zemi/shared';
import { db, client, DB, PG, generation, flush } from './database';
import { resolve, provide, routes } from './nest';
import { siteUrl, loadFiles } from './services';
import { media } from './media';
import { assets, admins, streamSessions, eventStreams } from '../api/src/db/schema';
import {
  SUPERADMIN_PRINCIPAL,
  SUPERADMIN_POLICY,
  adminBlockReason,
  adminPrincipal,
} from '../api/src/auth/session.service';
import { notFound, unauthorized } from '../api/src/common/errors';
import { PeopleMailer } from '../api/src/modules/registrations/people-mail.service';
import { InboxService } from '../api/src/modules/site/inbox.service';
import { RealtimeService } from '../api/src/modules/realtime/realtime.service';
import { StreamService } from '../api/src/modules/stream/stream.service';
import { AudienceService } from '../api/src/modules/stream/audience.service';
import { MediaMtxClient } from '../api/src/modules/stream/mediamtx.client';
import { RecordingsService } from '../api/src/modules/stream/recordings.service';
import { ticketQrSvg } from '../api/src/modules/registrations/qr';
import { BumpersLiveService } from '../api/src/modules/bumpers/live.service';

const controllers = import.meta.glob(
  [
    '../api/src/modules/**/*.controller.ts',
    '!../api/src/modules/{assets,media-serve}/**',
    '!**/internal-media.controller.ts',
  ],
  { eager: true },
);
const nativeFetch = window.fetch.bind(window);
const cookiesKey = generation + '-identity';
const roleKey = generation + '-role';
const session = {
  id: crypto.randomUUID(),
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
};
const root = { principal: SUPERADMIN_PRINCIPAL, policy: SUPERADMIN_POLICY, session };
export function enterStudio() {
  sessionStorage.removeItem(roleKey);
}
async function identity() {
  const role = sessionStorage.getItem(roleKey);
  if (!role) return root;
  if (role === 'out') return null;
  const [user] = await db.select().from(admins).where(eq(admins.id, role));
  return user && !adminBlockReason(user)
    ? { principal: adminPrincipal(user), policy: user.policy, session }
    : null;
}
async function login(passphrase) {
  if (passphrase === 'preview') {
    enterStudio();
    return root;
  }
  const [user] = await db.select().from(admins).where(eq(admins.passphraseLookup, passphrase));
  if (!user || adminBlockReason(user))
    throw unauthorized('Use preview or an active demo passphrase.');
  sessionStorage.setItem(roleKey, user.id);
  return identity();
}

async function dispatch(url, method, body) {
  const path = url.pathname.split('/api/v1/')[1],
    query = Object.fromEntries(url.searchParams);
  if (path === 'auth/login') return login(body.passphrase);
  if (path === 'auth/logout') {
    sessionStorage.setItem(roleKey, 'out');
    return { ok: true };
  }
  const me = await identity();
  if (!me && (path.startsWith('admin/') || path === 'auth/me')) throw unauthorized();
  if (path === 'auth/me') return me;
  const { principal, policy } = me ?? root,
    ability = createAbility(principal, policy);
  const auth = { principal, policy, ability, session, sessionId: session.id };
  if (path.startsWith('admin/assets')) return media(path, method, query, body, principal);
  const route = routes.find((r) => r.method === method && r.pattern.test(path));
  if (!route) throw notFound('No preview route for ' + method + ' ' + path);
  const params = route.pattern.exec(path).groups ?? {};
  for (const k in params) params[k] = decodeURIComponent(params[k]);
  const headers = new Headers(),
    cookies = JSON.parse(localStorage.getItem(cookiesKey) || '{}');
  let content;
  const res = {
    status() {
      return res;
    },
    type(v) {
      headers.set('content-type', v);
      return res;
    },
    json(v) {
      res.type('application/json');
      content = JSON.stringify(v, serialize);
    },
    setHeader: (key, v) => headers.set(key, v),
    send: (value) => {
      content = value;
    },
    end: (value) => {
      content = value;
    },
    cookie(key, value) {
      cookies[key] = value;
      localStorage.setItem(cookiesKey, JSON.stringify(cookies));
    },
    clearCookie(key) {
      delete cookies[key];
      localStorage.setItem(cookiesKey, JSON.stringify(cookies));
    },
  };
  const req = {
    cookies,
    body,
    query,
    params,
    headers: { origin: siteUrl },
    get: (k) => (k === 'origin' ? location.origin : undefined),
  };
  const file = body.file
    ? {
        buffer: Buffer.from(await body.file.arrayBuffer()),
        mimetype: body.file.type,
        size: body.file.size,
      }
    : undefined;
  const ctx = {
    principal,
    ability,
    auth,
    params,
    body,
    query,
    req,
    res,
    file,
    ip: '127.0.0.1',
    ua: navigator.userAgent,
  };
  const handler = resolve(route.ctor);
  if (method === 'GET' && /^admin\/events\/[^/]+\/stream$/.test(path)) {
    const stream = resolve(StreamService);
    const row = await stream.ensure(params.id);
    if (!row.ingestOnline) await stream.onIngestOnline('live/' + row.streamKey);
  }
  const result = await handler[route.key](...route.args.map((fn) => fn(ctx)));
  if (content !== undefined) return new Response(content, { headers });
  return result;
}
function serialize(key, value) {
  if (key === 'hlsUrl' && value) return siteUrl + '/live/index.m3u8';
  if (
    key === 'chapters' &&
    Array.isArray(value) &&
    value.length === 1 &&
    value[0].startSec === 30
  ) {
    return [
      'Doors open',
      'The research question',
      'A closer look',
      'Discussion',
      'See you next Friday',
    ].map((title, i) => ({ title, startSec: i * 48 }));
  }
  if (key === 'qrSvgUrl' && value) {
    const token = value.split('/').at(-2);
    return (
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(ticketQrSvg(siteUrl + '/t/' + token, { size: 1024 }))
    );
  }
  return value;
}
function parseUrl(input) {
  return new URL(input instanceof Request ? input.url : input, location.href);
}
async function localFetch(input, init = {}) {
  const url = parseUrl(input);
  if (url.origin !== location.origin) return nativeFetch(input, init);
  if (url.pathname.endsWith('/simulator/v3/paths/list')) return Response.json({ items: [] });
  if (!url.pathname.includes('/api/v1/')) return nativeFetch(input, init);
  try {
    const body =
      init.body instanceof FormData
        ? Object.fromEntries(init.body)
        : init.body
          ? JSON.parse(init.body)
          : {};
    const result = await dispatch(url, init.method ?? 'GET', body);
    if (init.method && init.method !== 'GET' && !url.pathname.endsWith('/heartbeat')) await flush();
    if (result instanceof Response) return result;
    return new Response(JSON.stringify(result ?? null, serialize), {
      headers: { 'content-type': 'application/json' },
    });
  } catch (e) {
    if (!e.status || e.status === 500 || e.message?.includes('No preview route'))
      console.error(url.pathname, e, e.cause);
    return Response.json(e.response ?? { error: { code: 'preview', message: e.message } }, {
      status: e.status || 500,
    });
  }
}
class LocalEvents extends EventTarget {
  readyState = 0;
  constructor(url) {
    super();
    dispatch(parseUrl(url), 'SSE', {})
      .then((obs) => {
        if (this.readyState === 2) return;
        this.readyState = 1;
        this.onopen?.(new Event('open'));
        this.subscription = obs.subscribe(({ data, type }) => {
          const event = new MessageEvent(type || 'message', {
            data: JSON.stringify(data, serialize),
          });
          this.onmessage?.(event);
          this.dispatchEvent(event);
        });
      })
      .catch((e) => {
        console.warn(url, e);
        this.onerror?.(e);
      });
  }
  close() {
    this.readyState = 2;
    this.subscription?.unsubscribe();
  }
}
export async function init() {
  Object.assign(window, { Buffer, fetch: localFetch, EventSource: LocalEvents });
  await Promise.all([client.waitReady, loadFiles()]);
  provide(DB, db);
  provide(PG, () => client.query('select 1'));
  routes.sort((a, b) => a.path.split(':').length - b.path.split(':').length);
  console.info('Zemi preview', Object.keys(controllers).length, 'modules', routes.length, 'routes');
  resolve(PeopleMailer).onModuleInit();
  resolve(InboxService).onModuleInit();
  resolve(AudienceService).onModuleInit();
  void resolve(BumpersLiveService).onApplicationBootstrap();
  for (const row of await db.select().from(eventStreams).where(eq(eventStreams.state, 'live'))) {
    resolve(AudienceService).setLive(row.eventId, {
      sessionId: row.currentSessionId,
      sessionPeak: 0,
      eventPeak: row.peakViewers,
    });
  }
  const hub = resolve(RealtimeService),
    channel = new BroadcastChannel(generation);
  const publish = hub.publish.bind(hub);
  hub.publish = (...args) => {
    publish(...args);
    channel.postMessage(args);
  };
  channel.onmessage = ({ data }) => publish(...data);
  provide(MediaMtxClient, {
    getPath: async (name) => ({
      ok: true,
      path: {
        name,
        online: true,
        source: { type: 'rtmpConn', id: 'preview' },
        tracks: ['H264', 'AAC'],
        inboundBytes: Math.round(performance.now() * 420),
      },
    }),
    kickPublisher: async () => true,
  });
  resolve(RecordingsService).enqueueFinalize = async (id) => {
    const [recording] = await db
      .select()
      .from(assets)
      .where(eq(assets.purpose, 'recording'))
      .limit(1);
    const [row] = await db.select().from(streamSessions).where(eq(streamSessions.id, id));
    await db
      .update(streamSessions)
      .set({ recordingStatus: 'ready', recordingAssetId: row.recordingAssetId ?? recording.id })
      .where(eq(streamSessions.id, id));
  };
}
