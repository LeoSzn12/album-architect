// Packs the bidding war into one HTML file, so a draft can be tried without
// publishing the site. Usage: node scripts/bid-preview/build.mjs <file.html>
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const target = path.resolve(process.argv[2] ?? 'out/bid-preview/index.html');
const result = await build({
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': path.resolve('src') } },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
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
<meta name="claude:search" content="A playable phone game: pick an artist, bid against the computer or friends for songs with a small budget, fill five album slots, then see whose album sells more, track by track. Dark stage, bright bid buttons, home-made record sleeves. An auction draft or fantasy album game.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${css}</style></head><body><div id="root"></div><script>${code}</script></body></html>`,
);
console.log(`${target}: ${Math.round(fs.statSync(target).size / 1024)} KB`);
