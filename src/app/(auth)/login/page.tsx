import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  // the form reads ?next= and ?reset=, which are request data, so it sits behind a boundary
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
