import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, IBM_Plex_Sans, Jost } from 'next/font/google';
import { SHARE_IMAGE, SITE_DESCRIPTION, SITE_NAME } from '@/lib/seo/meta';
import { siteUrl } from '@/server/site-url';
import '@/styles/globals.css';

// Fonts are downloaded at build time and served from our own domain.
const jost = Jost({ subsets: ['latin', 'latin-ext'], variable: '--font-jost', display: 'swap' });
const plex = IBM_Plex_Sans({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600'], variable: '--font-plex', display: 'swap' });
// only used inside race-number artwork, so it is not preloaded on every page
const barlow = Barlow_Condensed({ subsets: ['latin'], weight: '800', variable: '--font-barlow', display: 'swap', preload: false });

export const metadata: Metadata = {
  // makes canonical and share-image paths absolute
  metadataBase: new URL(siteUrl()),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: 'website', siteName: SITE_NAME, locale: 'en_IN', description: SITE_DESCRIPTION, images: [SHARE_IMAGE] },
  twitter: { card: 'summary_large_image', images: [SHARE_IMAGE] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#f3f4f6',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${jost.variable} ${plex.variable} ${barlow.variable}`}>
      <body>{children}</body>
    </html>
  );
}
