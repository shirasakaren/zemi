import { sha256 as hash } from '@noble/hashes/sha2.js';
import { Buffer } from 'buffer';
const encode = (bytes) =>
  bytes.toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
// These are identifiers inside a public sandbox. There are no credentials or remote privileges.
export const randomUUID = () => crypto.randomUUID();
export function randomBytes(n) {
  const bytes = Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
  const stringify = bytes.toString.bind(bytes);
  bytes.toString = (fmt) => (fmt === 'base64url' ? encode(bytes) : stringify(fmt));
  return bytes;
}
export const randomToken = (n = 32) => randomBytes(n).toString('base64url');
export const randomFromAlphabet = (a, n) =>
  [...randomBytes(n)].map((b) => a[b % a.length]).join('');
export const randomBase62 = (n) =>
  randomFromAlphabet('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', n);
export const sha256 = (v) => Buffer.from(hash(Buffer.from(v))).toString('hex');
export const createHash = () => ({
  update(v) {
    return { digest: (format) => Buffer.from(hash(Buffer.from(v))).toString(format) };
  },
});
export const timingSafeEqualStr = (a, b) => a === b;
export class CryptoService {
  encrypt(v) {
    return v;
  }
  decrypt(v) {
    return v;
  }
  sign(_, obj) {
    return encode(Buffer.from(JSON.stringify(obj)));
  }
  verify(_, token) {
    return JSON.parse(Buffer.from(token, 'base64').toString());
  }
}
