// Checks the static build's page head before it is published: the link
// preview picture and page address must be full addresses on the live site,
// the tab icon must sit under the base path, and the files they point to
// must exist in the build. Usage: node scripts/check-static-head.mjs out https://host/base /base
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [outDir = 'out', siteUrl = '', basePath = ''] = process.argv.slice(2);
const site = siteUrl.replace(/\/+$/, '');
const base = basePath.replace(/\/+$/, '');
const html = readFileSync(join(outDir, 'index.html'), 'utf8');
const problems = [];

function metaContent(attr, name) {
  const tags = html.match(/<meta\b[^>]*>/g) ?? [];
  const tag = tags.find((candidate) => candidate.includes(`${attr}="${name}"`));
  return tag?.match(/content="([^"]*)"/)?.[1] ?? null;
}

function expect(label, actual, wanted) {
  if (actual !== wanted) problems.push(`${label}: expected ${wanted}, found ${actual ?? 'nothing'}`);
}

expect('og:image', metaContent('property', 'og:image'), `${site}/og-image.png`);
expect('og:image:width', metaContent('property', 'og:image:width'), '1200');
expect('og:image:height', metaContent('property', 'og:image:height'), '630');
expect('og:url', metaContent('property', 'og:url'), `${site}/`);
expect('twitter:card', metaContent('name', 'twitter:card'), 'summary_large_image');
expect('twitter:image', metaContent('name', 'twitter:image'), `${site}/og-image.png`);

const iconLinks = (html.match(/<link\b[^>]*rel="icon"[^>]*>/g) ?? []).map((tag) => tag.match(/href="([^"]*)"/)?.[1]);
if (!iconLinks.some((href) => href?.split('?')[0] === `${base}/icon.svg`)) {
  problems.push(`tab icon: expected a link to ${base}/icon.svg, found ${iconLinks.join(', ') || 'none'}`);
}
for (const href of iconLinks) {
  if (href && href.startsWith('/') && base && !href.startsWith(`${base}/`)) problems.push(`tab icon outside the base path: ${href}`);
}

for (const file of ['og-image.png', 'icon.svg', 'privacy/index.html', 'terms/index.html']) {
  if (!existsSync(join(outDir, file))) problems.push(`missing file in the build: ${file}`);
}

if (problems.length) {
  console.error(`Static page head check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Static page head check passed: preview image, page address, tab icon, privacy and terms pages.');
