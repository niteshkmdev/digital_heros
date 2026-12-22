import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, IBM_Plex_Sans, Jost } from 'next/font/google';
import '@/styles/globals.css';

// Fonts are downloaded at build time and served from our own domain.
const jost = Jost({ subsets: ['latin', 'latin-ext'], variable: '--font-jost', display: 'swap' });
const plex = IBM_Plex_Sans({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600'], variable: '--font-plex', display: 'swap' });
// only used inside race-number artwork, so it is not preloaded on every page
const barlow = Barlow_Condensed({ subsets: ['latin'], weight: '800', variable: '--font-barlow', display: 'swap', preload: false });

export const metadata: Metadata = {
  title: { default: 'PressHouse', template: '%s | PressHouse' },
  description: 'Labels, race numbers, MTB boards, stamps, trophies and laser-cut work, priced live and printed after you approve a proof.',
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
