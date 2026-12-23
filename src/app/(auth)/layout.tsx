import type { Metadata } from 'next';
import { PRIVATE } from '@/lib/seo/meta';
import { Logo } from '@/components/Logo';
import styles from '@/styles/modules/pages/auth.module.css';

export const metadata: Metadata = { robots: PRIVATE };

/**
 * Sign in, create account and password reset (Design/login.html and friends):
 * the form on the left, a race number on a cutting mat on the right from 900px.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className={styles.auth}>
      <div className={styles.form}>
        <Logo />
        {children}
      </div>
      <div className={styles.art} aria-hidden="true">
        <div className={styles.bib}>
          <span className={styles.bibEvent}>City 10K · 2027</span>
          <span className={styles.bibNumber}>247</span>
          <span className={styles.bibName}>Ananya</span>
        </div>
      </div>
    </main>
  );
}
