import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetForm } from './ResetForm';

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false } };

export default function ResetPasswordPage() {
  // reads ?token= (request data), so it sits behind a boundary
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
