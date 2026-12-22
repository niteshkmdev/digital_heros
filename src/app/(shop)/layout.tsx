import { SiteShell } from '@/components/site/SiteShell';

/** Everything in the shop and the public site shares the site header and footer (D97). */
export default function ShopLayout({ children }: LayoutProps<'/'>) {
  return <SiteShell>{children}</SiteShell>;
}
