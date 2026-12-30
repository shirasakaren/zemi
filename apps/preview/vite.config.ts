import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/postcss';
import ts from 'typescript';
import { resolve, posix } from 'node:path';
import { copyFileSync, existsSync, readdirSync } from 'node:fs';

const base = process.env.PAGES_BASE || '/zemi/';
const web = resolve('../web/src');
const preview = (name: string) => resolve(name).replaceAll('\\', '/');
const replacements = {
  'auth/index': 'common',
  'common/index': 'common',
  'auth/decorators': 'nest',
  'common/request': 'nest',
  'config/app-config': 'services',
  'config/paths': 'services',
  'db/client': 'database',
  'auth/passphrase.service': 'services',
  'common/crypto': 'tokens',
  'common/crypto.service': 'tokens',
  'common/ffmpeg': 'services',
  'common/tmp': 'services',
  'common/rate-limit.service': 'services',
  'modules/jobs/jobs.service': 'services',
  'modules/storage/storage.service': 'services',
  'modules/mail/mail.service': 'mail',
  'modules/stream/hls-proxy.service': 'services',
  'modules/registrations/attendance-sheet': 'sheet',
};
export default defineConfig({
  base,
  esbuild: { jsx: 'automatic' },
  worker: { format: 'es' },
  css: { postcss: { plugins: [tailwind({ base: web })] } },
  resolve: {
    dedupe: ['react', 'react-dom', 'drizzle-orm'],
    alias: [
      { find: /^@\//, replacement: web.replaceAll('\\', '/') + '/' },
      { find: 'nuqs/adapters/next/app', replacement: 'nuqs/adapters/react' },
      ...['navigation', 'image', 'link', 'headers', 'dynamic', 'script'].map((n) => ({
        find: 'next/' + n,
        replacement: preview('next/' + n + '.tsx'),
      })),
    ],
  },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  plugins: [
    {
      name: 'friday-preview',
      enforce: 'pre',
      resolveId(id, from) {
        if (!from?.includes('/api/src/')) return;
        if (id.startsWith('@nestjs/')) return preview('nest.ts');
        if (id === 'node:crypto') return preview('tokens.ts');
        if (id === 'sharp' || id === 'sanitize-html') return preview(id + '.ts');
        if (id.startsWith('node:')) return preview('services.ts');
        const key = posix
          .resolve(posix.dirname(from), id)
          .split('/api/src/')[1]
          ?.replace(/\.js$/, '');
        if (key && Object.hasOwn(replacements, key)) return preview(replacements[key] + '.ts');
      },
      transform(source, id) {
        if (id.includes('/web/src/') && /\.(tsx|ts)$/.test(id)) {
          if (id.endsWith('/styles/fonts.ts'))
            return "export const recursive={variable:'',className:''},atkinson={variable:'',className:''}";
          if (id.endsWith('/models-server.ts'))
            return (
              'export const availableModels=()=>' +
              JSON.stringify(
                readdirSync('../web/public/models')
                  .filter((s) => s.endsWith('.glb'))
                  .map((s) => s.slice(0, -4)),
              )
            );
          if (id.endsWith('/turnstile.tsx'))
            return "import {useEffect} from 'react'; export function Turnstile({onToken,resetKey}){useEffect(()=>onToken('preview'),[resetKey,onToken]);return null}";
          if (id.endsWith('/admin/upload.ts'))
            source =
              source.slice(0, source.indexOf('function xhrUpload(')) +
              'async function xhrUpload(url, body, signal, progress){const r=await fetch(url,{method:"POST",body,signal});const data=await r.json();if(!r.ok)throw apiErrorFromBody(r.status,data);return data} export {isAbortError}';
          return source
            .replace(
              /process\.env\.(NEXT_PUBLIC_SITE_URL|API_INTERNAL_URL|NEXT_PUBLIC_API_PUBLIC_URL)/g,
              '(new URL(import.meta.env.BASE_URL,location.href).href.slice(0,-1))',
            )
            .replace(/(['"\x60])\/(brand|models)\//g, '$1' + base + '$2/')
            .replaceAll("window.open('/',", 'window.open(import.meta.env.BASE_URL,')
            .replaceAll(
              'new URL(scannerPath(eventId), origin)',
              'new URL(import.meta.env.BASE_URL.slice(0,-1)+scannerPath(eventId), origin)',
            )
            .replaceAll(
              'new URL(path, window.location.origin)',
              'new URL(import.meta.env.BASE_URL.slice(0,-1)+path, window.location.origin)',
            )
            .replaceAll('/admin/scan/zxing-reader.wasm', base + 'zxing_reader.wasm')
            .replaceAll(
              'window.location.origin}/discussion',
              'window.location.origin}' + base + 'discussion',
            )
            .replaceAll(
              'window.location.assign(next)',
              'window.location.assign(import.meta.env.BASE_URL.slice(0,-1)+next)',
            )
            .replace(
              /window.location\.(assign|replace)\((['"\x60])\/admin/g,
              'window.location.$1($2' + base + 'admin',
            );
        }
        if (!id.includes('/api/src/') || !id.match(/\.tsx?$/)) return;
        // Preserve Nest constructor types, Zod argument pipes and route annotations.
        source = source
          .replaceAll('.unref()', '.unref?.()')
          .replace('returningRows[0]', 'returningRows.rows[0]')
          .replace("import ExcelJS from 'exceljs';", '')
          .replace(
            'const wb = new ExcelJS.Workbook()',
            "const {default:ExcelJS}=await import('exceljs');const wb = new ExcelJS.Workbook()",
          );
        return ts
          .transpileModule(source, {
            fileName: id,
            compilerOptions: {
              experimentalDecorators: true,
              emitDecoratorMetadata: true,
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
              jsx: ts.JsxEmit.ReactJSX,
            },
          })
          .outputText.replace(
            /__metadata\("design:paramtypes", \[.*?\]\),\s*__metadata\("design:returntype",/g,
            '__metadata("design:returntype",',
          );
      },
      closeBundle() {
        if (existsSync('dist/index.html')) copyFileSync('dist/index.html', 'dist/404.html');
      },
    },
  ],
  build: {
    rollupOptions: {
      onwarn(w, warn) {
        if (w.code !== 'MODULE_LEVEL_DIRECTIVE') warn(w);
      },
    },
    reportCompressedSize: false,
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
  },
});
