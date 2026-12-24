// Checks the static build's page head before it is published: the link
// preview picture and page address must be full addresses on the live site,
// the tab icon must sit under the base path, and the files they point to
// must exist in the build. Usage: node scripts/check-static-head.mjs out https://host/base /base
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [outDir = 'out', siteUrl = '', basePath = ''] = process.argv.slice(2);
const site = siteUrl.replace(/\/+$/, '');
const base = basePath.replace(/\/+$/, '');
let html = readFileSync(join(outDir, 'index.html'), 'utf8');
const problems = [];

function metaContent(attr, name) {
  const tags = html.match(/<meta\b[^>]*>/g) ?? [];
  const tag = tags.find((candidate) => candidate.includes(`${attr}="${name}"`));
  return tag?.match(/content="([^"]*)"/)?.[1] ?? null;
}

function expect(label, actual, wanted) {
  if (actual !== wanted) problems.push(`${label}: expected ${wanted}, found ${actual ?? 'nothing'}`);
}

expect('og:image', metaContent('property', 'og:image'), `${site}/og/outsell.png`);
expect('og:image:width', metaContent('property', 'og:image:width'), '1200');
expect('og:image:height', metaContent('property', 'og:image:height'), '630');
expect('og:url', metaContent('property', 'og:url'), `${site}/`);
expect('twitter:card', metaContent('name', 'twitter:card'), 'summary_large_image');
expect('twitter:image', metaContent('name', 'twitter:image'), `${site}/og/outsell.png`);

const iconLinks = (html.match(/<link\b[^>]*rel="icon"[^>]*>/g) ?? []).map((tag) => tag.match(/href="([^"]*)"/)?.[1]);
if (!iconLinks.some((href) => href?.split('?')[0] === `${base}/icon.svg`)) {
  problems.push(`tab icon: expected a link to ${base}/icon.svg, found ${iconLinks.join(', ') || 'none'}`);
}
for (const href of iconLinks) {
  if (href && href.startsWith('/') && base && !href.startsWith(`${base}/`)) problems.push(`tab icon outside the base path: ${href}`);
}

for (const file of ['og-image.png', 'og/outsell.png', 'icon.svg', 'privacy/index.html', 'terms/index.html']) {
  if (!existsSync(join(outDir, file))) problems.push(`missing file in the build: ${file}`);
}

// Every page previews as itself, with a picture that is in the build.
const artists = readdirSync(join(outDir, 'outsell'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
if (artists.length < 12) problems.push(`artist pages: expected at least 12, found ${artists.length}`);
for (const [page, picture] of [['album', 'og-image.png'], ['artist', 'og-image.png'], ...artists.map((id) => [`outsell/${id}`, `og/${id}.png`])]) {
  html = readFileSync(join(outDir, page, 'index.html'), 'utf8');
  expect(`${page} og:url`, metaContent('property', 'og:url'), `${site}/${page}/`);
  expect(`${page} og:image`, metaContent('property', 'og:image'), `${site}/${picture}`);
  if (!existsSync(join(outDir, picture))) problems.push(`missing file in the build: ${picture}`);
}

if (problems.length) {
  console.error(`Static page head check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Static page head check passed: preview image, page address, tab icon, privacy and terms pages.');
