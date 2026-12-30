import { set, entries, del } from 'idb-keyval';
import { generation } from './database';
export const prefix = import.meta.env.BASE_URL.slice(0, -1);
export const siteUrl = location.origin + prefix;
const files = new Map();
const storageKey = generation + '/';
export async function loadFiles() {
  for (const [key, blob] of await entries())
    if (String(key).startsWith(storageKey))
      files.set(String(key).slice(storageKey.length), URL.createObjectURL(blob));
}
export async function saveFile(key, blob) {
  await set(storageKey + key, blob);
  files.set(key, URL.createObjectURL(blob));
}
export const mediaUrl = (key) => files.get(key) ?? siteUrl + '/media/' + key;
export class AppConfig {
  env = {
    PUBLIC_WEB_URL: siteUrl,
    PUBLIC_API_URL: siteUrl,
    RTMP_PUBLIC_URL: 'rtmp://preview.invalid/live',
    S3_BUCKET: 'IndexedDB',
    S3_ENDPOINT: 'Browser storage',
    MEDIA_API_URL: siteUrl + '/simulator',
    MAIL_FROM: 'Zemi <preview@example.org>',
  };
  isProduction = false;
  mediaUrl = mediaUrl;
}
export class StorageService {
  ping() {
    return true;
  }
  async putBuffer(k, b, { contentType }) {
    await saveFile(k, new Blob([b], { type: contentType }));
  }
  async delete(k) {
    await del(storageKey + k);
    files.delete(k);
  }
  async deleteKeys(keys) {
    await Promise.all(keys.map((k) => this.delete(k)));
    return keys.length;
  }
  async deletePrefix(p) {
    return this.deleteKeys([...files.keys()].filter((k) => k.startsWith(p)));
  }
}
export class RateLimitService {
  consume() {}
  hit() {
    return { allowed: true, remaining: 20 };
  }
}
export class JobsService {
  register() {}
  async schedule() {}
  async reschedule() {}
  async cancelByKey() {}
  async send() {}
  async stats() {
    return { ok: true, queued: 0, active: 0, failed: 0, queues: [] };
  }
}
export class PassphraseService {
  generate() {
    return 'preview-' + crypto.randomUUID().slice(0, 12);
  }
  async prepare(s) {
    return { passphraseHash: s, passphraseLookup: s };
  }
  async assertAvailable() {}
}
export class HlsProxyService {
  evict() {}
}
export const apiPath = (v) => v,
  readFileSync = () => '{"version":"Static preview"}';
export const TMP_ROOT = '',
  join = (...parts) => parts.join('/'),
  rm = async () => {};
export class FfmpegError extends Error {}
function unavailable() {
  throw Error('This preview plays a local recording. Video transcoding requires the media server.');
}
export const withTmpDir = unavailable,
  concatCopy = unavailable,
  poster = unavailable,
  posterTime = unavailable,
  probe = unavailable,
  storyboard = unavailable,
  trimCopy = unavailable,
  stat = unavailable;
