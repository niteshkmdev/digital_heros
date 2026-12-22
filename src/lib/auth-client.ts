'use client';
import { adminClient, inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { ac, roles } from '@/lib/access';
import type { Auth } from '@/server/auth';

/** Browser side of Better Auth: sign-in, sign-up, reset, session hook, admin calls. */
export const authClient = createAuthClient({
  basePath: '/api/v1/auth',
  plugins: [inferAdditionalFields<Auth>(), adminClient({ ac, roles })],
});

export const { signIn, signUp, signOut, useSession } = authClient;
