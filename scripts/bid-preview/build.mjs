// Packs the bidding war into one HTML file, so a draft can be tried without
// publishing the site. Usage: node scripts/bid-preview/build.mjs <file.html> [clips]
// With "clips", songs look up their real 30-second clips, as the site does. That
// works when the file is opened in a browser, not inside a page that blocks it.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const target = path.resolve(process.argv[2] ?? 'out/bid-preview/index.html');
const clips = process.argv[3] === 'clips';
const result = await build({
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': path.resolve('src') } },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_STATIC_SITE': clips ? '"1"' : '""', 'process.env': '{}' },
  build: {
    write: false,
    cssCodeSplit: false,
    lib: { entry: path.resolve('scripts/bid-preview/entry.tsx'), formats: ['iife'], name: 'BiddingWar', cssFileName: 'style' },
  },
});
const files = (Array.isArray(result) ? result : [result]).flatMap((entry) => entry.output);
const code = files.filter((file) => file.type === 'chunk').map((file) => file.code).join('\n').replaceAll('</script', '<\\/script');
const css = files.filter((file) => file.fileName.endsWith('.css')).map((file) => String(file.source)).join('\n');
if (!code || !css) throw new Error('The preview came out empty.');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(
  target,
  `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>First Week bidding war</title>
<meta name="claude:search" content="A playable phone game: hear songs by one artist before their names show, grab them in a quick bidding war with a small budget, then watch your five songs chase the artist's real best first week. Dark stage, spinning record, one big bid button, home-made sleeves. A music draft or fantasy album game.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style></head><body><div id="root"></div><script>${code}</script></body></html>`,
);
console.log(`${target}: ${Math.round(fs.statSync(target).size / 1024)} KB`);
