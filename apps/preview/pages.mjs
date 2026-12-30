import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs';

// Serve the demo's permanent routes with HTTP 200 on Pages. The same entry at
// 404.html also boots paths created entirely in the visitor's local database.
const routes = new Set(JSON.parse(readFileSync('routes.json', 'utf8')));
const app = '../web/src/app';
for (const file of readdirSync(app, { recursive: true })) {
  const path = file.replaceAll('\\', '/').replace(/\([^/]+\)\//g, '');
  if (path.endsWith('/page.tsx') && !path.includes('[')) routes.add(path.slice(0, -9));
}
for (const path of ['q', 'live']) routes.add(path);
let index = readFileSync('dist/index.html', 'utf8');
const custom = '.cache/custom';
if (existsSync(custom + '/index.html')) {
  for (const file of readdirSync(custom + '/assets')) {
    const src = custom + '/assets/' + file,
      dst = 'dist/assets/' + file;
    if (existsSync(dst) && !readFileSync(src).equals(readFileSync(dst)))
      throw Error('Build collision for ' + file);
    copyFileSync(src, dst);
  }
  const root = readFileSync(custom + '/index.html', 'utf8');
  const script = /<script type="module" crossorigin src="([^"]+)"><\/script>/;
  const style = /<link rel="stylesheet" crossorigin href="([^"]+)">/;
  const projectJS = index.match(script)[1],
    rootJS = root.match(script)[1];
  const projectCSS = index.match(style)[1],
    rootCSS = root.match(style)[1];
  index = index
    .replace(script, '')
    .replace(style, '')
    .replace(/<link rel="icon".*?>/, '')
    .replace(
      '<head>',
      `<head>
  <script>
    const projectHost = location.pathname.startsWith('/zemi/');
    const mount = projectHost ? '/zemi/' : '/';
    for(const [rel,href] of [['icon',mount+'brand/favicon.svg'],['stylesheet',projectHost?'${projectCSS}':'${rootCSS}'],['modulepreload',projectHost?'${projectJS}':'${rootJS}']]){
      const link=document.createElement('link');
      link.rel=rel;link.href=href;document.head.appendChild(link);
    }
  </script>
  <style>#home-hero-title{line-height:1.01}</style>`,
    )
    .replace('<img src="/zemi/brand/favicon.svg"', '<img id="boot-mark"')
    .replace(
      '</body>',
      `<script type="module">
  document.getElementById('boot-mark').src=mount+'brand/favicon.svg';
  import(projectHost?'${projectJS}':'${rootJS}').catch(()=>{
    document.querySelector('#boot span').textContent='Could not load Zemi. Check your connection and refresh.';
  });
  </script></body>`,
    );
  writeFileSync('dist/index.html', index);
  writeFileSync('dist/404.html', index);
}
for (const path of routes) {
  if (!/^[a-zA-Z0-9_/-]+$/.test(path)) throw Error('Unexpected path ' + path);
  mkdirSync('dist/' + path, { recursive: true });
  writeFileSync('dist/' + path + '/index.html', index);
}
writeFileSync('dist/.nojekyll', '');

console.log('Wrote ' + routes.size + ' static routes');
