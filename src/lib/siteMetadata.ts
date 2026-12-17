/**
 * Addresses that link previews (Open Graph, X cards) and the browser tab icon
 * need. Previews must use full addresses, and on GitHub Pages every file sits
 * under the /album-architect path, so both are worked out here in one place.
 */
export interface PreviewUrls {
  /** The game's own page, ending in a slash, or "/" when no site address is set. */
  pageUrl: string;
  /** The 1200 x 630 preview picture. */
  imageUrl: string;
  /** The tab icon, with the base path in front. */
  iconUrl: string;
}

export const PREVIEW_IMAGE = { file: 'og-image.png', width: 1200, height: 630, alt: 'First Week: draft an album from real songs, drop it, and see how it sells.' } as const;

function trimSlashes(value: string): string {
  return value.replace(/\/+$/, '');
}

export function previewUrls(siteUrl: string | null | undefined, basePath: string | null | undefined): PreviewUrls {
  const base = trimSlashes((basePath ?? '').trim());
  const site = trimSlashes((siteUrl ?? '').trim());
  if (site && /^https?:\/\//.test(site)) {
    return {
      pageUrl: `${site}/`,
      imageUrl: `${site}/${PREVIEW_IMAGE.file}`,
      iconUrl: `${base}/icon.svg`,
    };
  }
  return { pageUrl: `${base}/`, imageUrl: `${base}/${PREVIEW_IMAGE.file}`, iconUrl: `${base}/icon.svg` };
}
