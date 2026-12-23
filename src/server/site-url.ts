import 'server-only';
import { env } from '@/server/env';

/** The public address of the site, without a trailing slash. Canonical links and the sitemap use it. */
export const siteUrl = () => env(['NEXT_PUBLIC_APP_URL']).NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
