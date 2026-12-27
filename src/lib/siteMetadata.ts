import type { Metadata } from 'next';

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

export interface PagePreview {
  /** Under the site's address, with both slashes: /outsell/drake/ */
  path: string;
  /** The whole browser title, and the headline of the link's preview. */
  title: string;
  description: string;
  /** A 1200 x 630 picture in public/, without a leading slash. */
  image: string;
  imageAlt: string;
}

/** A page's own title, address and link preview. Without these a page previews as the front page. */
export function pageMetadata({ path, title, description, image, imageAlt }: PagePreview): Metadata {
  const { pageUrl } = previewUrls(process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_BASE_PATH);
  const url = `${trimSlashes(pageUrl)}${path}`;
  const images = [{ url: `${pageUrl}${image}`, width: PREVIEW_IMAGE.width, height: PREVIEW_IMAGE.height, alt: imageAlt }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: 'First Week', url, title, description, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
