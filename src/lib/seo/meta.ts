import type { Metadata } from 'next';

export const SITE_NAME = 'PressHouse';
export const SITE_TITLE = 'PressHouse | Labels, race numbers, stamps, trophies and more';
export const SITE_DESCRIPTION = 'Labels, race numbers, MTB boards, stamps, trophies and laser-cut work, priced live and printed after you approve a proof.';
/** src/app/opengraph-image.png: named here because a page's `openGraph` replaces the root one */
export const SHARE_IMAGE = { url: '/opengraph-image.png', width: 1200, height: 630, alt: SITE_TITLE };

/** For pages that belong to one person or are a step in a task: keep them out of search results. */
export const PRIVATE: Metadata['robots'] = { index: false, follow: false };

/**
 * Title, description, canonical address and share cards for a public page. Next.js replaces
 * `openGraph` and `twitter` as whole objects, so every page sets all their fields here.
 */
export function pageMeta({ title, description, path, image = SHARE_IMAGE }: PageMeta): Metadata {
  return {
    // the home page's title already names the site
    title: title === SITE_TITLE ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: SITE_NAME, locale: 'en_IN', title, description, url: path, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

type PageMeta = { title: string; description: string; path: string; image?: typeof SHARE_IMAGE };
