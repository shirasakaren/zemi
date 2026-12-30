import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, cpSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, basename } from 'node:path';
import { portraits } from './roster';
import * as schema from '../api/src/db/schema';
import { SPEAKERS } from '../api/src/seed/data/speakers';
import { TEAM } from '../api/src/seed/data/site';
import { Rng } from '../api/src/seed/lib/rng';
import { planEvents } from '../api/src/seed/plan';
import {
  seedVenues,
  seedSpeakers,
  seedPublications,
  seedEvents,
  linkPublications,
  seedDocumentation,
  seedStreams,
  type MediaIds,
} from '../api/src/seed/content';
import { seedAdmins, seedAudit, seedFaqTeamInbox, seedSiteSettings } from '../api/src/seed/extras';
import { seedRegistrations } from '../api/src/seed/people';
import { seedDiscussions } from '../api/src/seed/discussions';
import { seedBumpers } from '../api/src/seed/bumpers';
import { BumpersDataService } from '../api/src/modules/bumpers/data.service';
import { SiteService } from '../api/src/modules/site/site.service';
import { EventsLoader } from '../api/src/modules/events/events.loader';
import { AssetRefsService } from '../api/src/common/asset-refs';
import { backfillCitationKeys } from '../api/src/modules/publications/citation-keys';

const pg = new PGlite();
const db = drizzle(pg, { schema });
for (const name of readdirSync('../api/drizzle')
  .filter((n) => n.endsWith('.sql'))
  .sort())
  await pg.exec(readFileSync('../api/drizzle/' + name, 'utf8'));
const root = '../api/seed/assets/';
const { sections } = JSON.parse(readFileSync(root + 'manifest.json', 'utf8'));
const media: MediaIds = {
  speakerAvatars: [],
  authorAvatars: new Map(),
  teamAvatars: new Map(),
  covers: new Map(),
  pubCovers: new Map(),
  pdfs: new Map(),
  docs: [],
  clips: [],
  recording: null,
};
const purpose = {
  speakers: 'speaker-avatar',
  authors: 'author-avatar',
  covers: 'event-cover',
  pubCovers: 'publication-cover',
  docs: 'documentation',
  pdfs: 'publication-pdf',
  videos: 'documentation',
  recordings: 'recording',
};
cpSync('../web/public', 'public', { recursive: true });
cpSync(root, 'public/media', { recursive: true });
mkdirSync('public/live', { recursive: true });
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  root + 'videos/recording-01.mp4',
  '-c',
  'copy',
  '-hls_time',
  '6',
  '-hls_playlist_type',
  'vod',
  'public/live/index.m3u8',
]);
cpSync('portraits', 'public/media/portraits', { recursive: true });
cpSync('../../scripts/brand/fonts', 'public/fonts', { recursive: true });
const require = createRequire(resolve('../web/package.json'));
const reader = createRequire(require.resolve('barcode-detector')).resolve(
  'zxing-wasm/reader/zxing_reader.wasm',
);
cpSync(reader, 'public/zxing_reader.wasm');
for (const [i, path] of portraits.entries()) {
  sections[i < 12 ? 'speakers' : 'authors'].items.push({
    path,
    width: 128,
    height: 128,
    bytes: statSync(path).size,
    mime: 'image/jpeg',
    credit: 'randomuser.me',
  });
}
for (const group of Object.keys(purpose)) {
  for (const item of sections[group].items) {
    const { path, width, height, mime, bytes, durationSec, credit } = item;
    const kind = mime.startsWith('image')
      ? 'image'
      : mime.startsWith('video')
        ? 'video'
        : 'document';
    const team = TEAM.find((m) => m.portrait === path);
    const speaker = group === 'speakers' ? SPEAKERS[media.speakerAvatars.length] : null;
    const [{ id }] = await db
      .insert(schema.assets)
      .values({
        kind,
        purpose: team ? 'team-avatar' : purpose[group],
        originalFilename: basename(path),
        originalKey: path,
        mime,
        sizeBytes: bytes,
        width,
        height,
        durationSec,
        credit,
        status: 'ready',
        createdBy: 'superadmin',
        alt: speaker?.fullName ?? team?.name ?? item.alt ?? item.title ?? item.style,
        variants:
          kind === 'video'
            ? { mp4: path, poster: 'docs/doc-01.jpg' }
            : kind === 'image'
              ? { webp: { [width]: path } }
              : {},
      })
      .returning({ id: schema.assets.id });
    switch (group) {
      case 'speakers':
        media.speakerAvatars.push(id);
        break;
      case 'authors':
        media.authorAvatars.set(path, id);
        media.teamAvatars.set(path, id);
        break;
      case 'docs':
        media.docs.push({ id, scene: item.scene });
        break;
      case 'videos':
        media.clips.push(id);
        break;
      case 'recordings':
        media.recording = { id, durationSec };
        break;
      default:
        media[group].set(item.id, id);
    }
  }
}
const rng = new Rng(20240906);
const now = new Date(Math.max(Date.now(), Date.parse('2026-12-30T06:00Z')));
const ctx = {
  db,
  rng,
  now,
  media,
  log: console.log,
  safeEmails: true,
  lifecycleSent: true,
  crypto: { encrypt: (v: string) => v },
  createdBy: { superadmin: 'superadmin', programChair: null, contentManager: null },
};
const passes = {
  prepare: (s: string) => ({ passphraseHash: s, passphraseLookup: s }),
  assertAvailable: () => {},
};
const plan = planEvents(rng.fork('plan'), now, sections.covers.items, SPEAKERS);
for (const event of plan) {
  if (event.upcomingIndex !== null) {
    const topic = event.title.replace(/^Revisited: /, '');
    event.title =
      [
        'Thesis clinic • Writing a methods section',
        'Learning from the microbial world',
        'How robots read a room',
        'When conversation becomes data',
        'The carbon cost of computation',
        topic,
        topic,
        topic,
      ][event.upcomingIndex] ?? topic;
  }
  if (event.upcomingIndex === 0) event.mode = 'hybrid';
}
const venues = await seedVenues(ctx);
const first = await seedAdmins(ctx, passes, [], false);
ctx.createdBy.programChair = first.find((a) => a.role === 'program-chair').id;
ctx.createdBy.contentManager = first.find((a) => a.role === 'content-manager').id;
const speakers = await seedSpeakers(ctx, plan);
const papers = await seedPublications(ctx, speakers);
await backfillCitationKeys(db);
const events = await seedEvents(ctx, plan, venues, speakers);
if (events.length < 100 || speakers.size < 50) throw Error('Insufficient preview data');
console.log({ events: events.length, speakers: speakers.size, papers: papers.length });
await linkPublications(ctx, events, papers);
await seedDocumentation(ctx, events);
await seedStreams(ctx, events);
console.log(await seedRegistrations(ctx, events), await seedDiscussions(ctx, events));
await seedSiteSettings(ctx, events, venues);
console.log(await seedFaqTeamInbox(ctx));
const admins = await seedAdmins(ctx, passes, events, false);
await seedAudit(ctx, events, admins, {
  speaker: 'Arjun Mehta',
  publication: 'Traffic forecasting',
});
const config = {
  mediaUrl: (key: string) => '/media/' + key,
  env: { PUBLIC_WEB_URL: 'https://zemi.creations.ren', PUBLIC_API_URL: '' },
};
const refs = new AssetRefsService(db, config);
const loader = new EventsLoader(db, refs, config);
const site = new SiteService(db, refs, null, null);
console.log(await seedBumpers(ctx, events, new BumpersDataService(db, refs, config, loader, site)));
await pg.exec(`insert into email_logs ("to",template,subject,status,event_id,registration_id,created_at)
 select r.email,'registration-confirmed','Your seat at Zemi #'||e.number,'logged',r.event_id,r.id,r.created_at
 from registrations r join events e on e.id=r.event_id where e.number>=(select max(number)-20 from events) and r.status='registered';`);
const paths = [];
for (const [table, rootPath] of [
  ['events', 'events'],
  ['speakers', 'speakers'],
  ['publications', 'publications'],
  ['discussion_threads', 'discussion'],
  ['bumper_shows', 'bumpers'],
]) {
  const field = ['discussion', 'bumpers'].includes(rootPath) ? 'id' : 'slug';
  for (const row of (await pg.query('select id,' + field + ' as path from ' + table)).rows) {
    if (rootPath !== 'bumpers') paths.push(rootPath + '/' + row.path);
    paths.push('admin/' + rootPath + '/' + row.id);
  }
}
writeFileSync('routes.json', JSON.stringify(paths));
await pg.exec('CHECKPOINT');
const snapshot = await pg.dumpDataDir('gzip');
writeFileSync('public/friday.tar.gz', new Uint8Array(await snapshot.arrayBuffer()));
await pg.close();
