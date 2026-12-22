/**
 * Auth integration test (section 04). Runs against the real stack:
 *   npm run db:up && npm run db:seed && npm run dev   (in another terminal)
 *   npm run test:int
 * Talks HTTP to the dev server like a browser would, and reads the emails from Mailpit.
 * Every account it creates is removed at the end.
 */
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

if (existsSync('.env')) process.loadEnvFile('.env');
const BASE = process.env.TEST_BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.TEST_MAILPIT_URL ?? 'http://localhost:8025';
const run = Date.now().toString(36);
const memberEmail = `member-${run}@presshouse.test`;
const staffEmail = `staff-${run}@presshouse.test`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** A browser stand-in: keeps cookies, sends the Origin header Better Auth checks. */
class Client {
  cookies = new Map<string, string>();
  async request(path: string, init: { method?: string; body?: unknown } = {}) {
    const res = await fetch(BASE + path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      redirect: 'manual',
      headers: {
        origin: BASE,
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';');
      const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
      const expired = attrs.some((a) => /max-age=0/i.test(a)) || value === '';
      if (expired) this.cookies.delete(name.trim());
      else this.cookies.set(name.trim(), value);
    }
    const text = await res.text();
    // loosely typed on purpose: this reads whatever shape each endpoint answers with
    let json: Json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json, text, location: res.headers.get('location') };
  }
  post = (path: string, body: unknown = {}) => this.request(path, { body });
  signIn = (email: string, password: string) => this.post('/api/v1/auth/sign-in/email', { email, password });
  session = async () => (await this.request('/api/v1/auth/get-session')).json;
}

/** Waits for an email to this address with this subject and returns the first link in it. */
async function linkFromEmail(to: string, subjectPart: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    const hit = list.messages?.find((m: { Subject: string; ID: string }) => m.Subject.includes(subjectPart));
    if (hit) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json();
      const url = /(https?:\/\/[^\s]+)/.exec(msg.Text)?.[1];
      if (url) return url;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No "${subjectPart}" email reached ${to}`);
}

const path = (url: string) => {
  const u = new URL(url);
  return u.pathname + u.search;
};

const owner = new Client();
const member = new Client();
const staff = new Client();
const ids: Record<string, string> = {};

beforeAll(async () => {
  const up = await fetch(`${BASE}/api/v1/auth/ok`).catch(() => null);
  if (!up?.ok) throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  const res = await owner.signIn(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!);
  if (res.status !== 200) throw new Error('Seed owner cannot sign in. Run npm run db:seed.');
  ids.owner = res.json.user.id;
});

afterAll(async () => {
  for (const key of ['member', 'staff']) if (ids[key]) await owner.post('/api/v1/auth/admin/remove-user', { userId: ids[key] });
});

describe('customer sign-up, verification and reset', () => {
  it('signs up as a member and is signed in straight away', async () => {
    const res = await member.post('/api/v1/auth/sign-up/email', { name: 'Test Member', email: memberEmail, password: 'first-password-1' });
    expect(res.status).toBe(200);
    const s = await member.session();
    ids.member = s.user.id;
    expect(s.user.role).toBe('member');
    expect(s.user.isOwner).toBe(false);
    expect(s.user.emailVerified).toBe(false);
  });

  it('cannot choose its own role or ownership at sign-up', async () => {
    const sneaky = new Client();
    const res = await sneaky.post('/api/v1/auth/sign-up/email', {
      name: 'Sneaky',
      email: `sneaky-${run}@presshouse.test`,
      password: 'first-password-1',
      role: 'admin',
      isOwner: true,
    });
    if (res.status === 200) {
      const s = await sneaky.session();
      expect(s.user.role).toBe('member');
      expect(s.user.isOwner).toBe(false);
      await owner.post('/api/v1/auth/admin/remove-user', { userId: s.user.id });
    } else {
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
  });

  it('verifies the email through the emailed link', async () => {
    const link = await linkFromEmail(memberEmail, 'Confirm your email');
    const res = await member.request(path(link));
    expect(res.status).toBe(302);
    expect((await member.session()).user.emailVerified).toBe(true);
  });

  it('gets the staff page refused and every admin API refused', async () => {
    // the page streams, so the status is already 200; what matters is that the 403 view is
    // shown and none of the console page's own content reaches the browser
    const page = await member.request('/admin');
    expect(page.text).toContain('NEXT_HTTP_ERROR_FALLBACK;403');
    expect(page.text).not.toContain('Jobs, products');
    expect((await member.post('/api/v1/admin/users/invite', { email: 'x@presshouse.test', name: 'X' })).status).toBe(403);
    expect((await member.request('/api/v1/auth/admin/list-users')).status).toBe(403);
    expect((await member.post('/api/v1/admin/owner/transfer', { userId: ids.member })).status).toBe(403);
  });

  it('gets 401 from admin APIs without a session', async () => {
    expect((await new Client().post('/api/v1/admin/users/invite', { email: 'x@presshouse.test', name: 'X' })).status).toBe(401);
  });

  it('resets a forgotten password; old sessions end and the old password stops working', async () => {
    const other = new Client(); // the "forgot" request comes from a signed-out browser
    expect((await other.post('/api/v1/auth/request-password-reset', { email: memberEmail, redirectTo: '/reset-password' })).status).toBe(200);
    const link = await linkFromEmail(memberEmail, 'Reset your');
    const hop = await other.request(path(link));
    expect(hop.status).toBe(302);
    const token = new URL(hop.location!, BASE).searchParams.get('token');
    expect(token).toBeTruthy();
    expect((await other.post('/api/v1/auth/reset-password', { newPassword: 'second-password-2', token })).status).toBe(200);
    expect(await member.session()).toBeNull();
    expect((await new Client().signIn(memberEmail, 'first-password-1')).status).toBe(401);
    expect((await member.signIn(memberEmail, 'second-password-2')).status).toBe(200);
    // a reset link works once
    expect((await other.post('/api/v1/auth/reset-password', { newPassword: 'third-password-3', token })).status).toBe(400);
  });
});

describe('staff invite and owner protection', () => {
  it('invites an admin who sets a password from the email', async () => {
    const res = await owner.post('/api/v1/admin/users/invite', { email: staffEmail, name: 'Test Staff', role: 'admin' });
    expect(res.status).toBe(201);
    ids.staff = res.json.data.id;
    const link = await linkFromEmail(staffEmail, 'invited');
    const token = new URL(link).searchParams.get('token');
    expect((await staff.post('/api/v1/auth/reset-password', { newPassword: 'staff-password-1', token })).status).toBe(200);
    const signIn = await staff.signIn(staffEmail, 'staff-password-1');
    expect(signIn.status).toBe(200);
    expect(signIn.json.user.role).toBe('admin');
    const page = await staff.request('/admin');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Jobs, products');
    expect(page.text).not.toContain('NEXT_HTTP_ERROR_FALLBACK;403');
  });

  it('refuses inviting an email that already has an account', async () => {
    expect((await owner.post('/api/v1/admin/users/invite', { email: memberEmail, name: 'Again' })).status).toBe(400);
  });

  it('lets no other admin touch the owner', async () => {
    for (const [endpoint, body] of [
      ['set-role', { userId: ids.owner, role: 'member' }],
      ['ban-user', { userId: ids.owner }],
      ['remove-user', { userId: ids.owner }],
      ['set-user-password', { userId: ids.owner, newPassword: 'hijack-password-1' }],
      ['revoke-user-sessions', { userId: ids.owner }],
    ] as const) {
      const res = await staff.post(`/api/v1/auth/admin/${endpoint}`, body);
      expect(res.status, endpoint).toBe(403);
    }
  });

  it('stops anyone locking themselves out, the owner included', async () => {
    expect((await staff.post('/api/v1/auth/admin/set-role', { userId: ids.staff, role: 'member' })).status).toBe(403);
    expect((await owner.post('/api/v1/auth/admin/set-role', { userId: ids.owner, role: 'member' })).status).toBe(403);
    expect((await owner.post('/api/v1/auth/admin/ban-user', { userId: ids.owner })).status).toBe(403);
  });

  it('turns impersonation off and keeps protected fields out of update-user', async () => {
    expect((await owner.post('/api/v1/auth/admin/impersonate-user', { userId: ids.member })).status).toBe(403);
    expect((await staff.post('/api/v1/auth/admin/update-user', { userId: ids.staff, data: { isOwner: true } })).status).toBe(403);
    expect((await owner.post('/api/v1/auth/admin/update-user', { userId: ids.member, data: { role: 'admin' } })).status).toBe(403);
    expect((await owner.post('/api/v1/auth/admin/update-user', { userId: ids.member, data: { name: 'Renamed Member' } })).status).toBe(200);
  });

  it('bans a member: sessions end and sign-in is refused until unbanned', async () => {
    expect((await staff.post('/api/v1/auth/admin/ban-user', { userId: ids.member, banReason: 'test' })).status).toBe(200);
    expect(await member.session()).toBeNull();
    const refused = await member.signIn(memberEmail, 'second-password-2');
    expect(refused.status).toBe(403);
    expect(refused.json.code).toBe('BANNED_USER');
    expect((await staff.post('/api/v1/auth/admin/unban-user', { userId: ids.member })).status).toBe(200);
    expect((await member.signIn(memberEmail, 'second-password-2')).status).toBe(200);
  });

  it('transfers ownership only from the owner, only to an admin, and back again', async () => {
    expect((await staff.post('/api/v1/admin/owner/transfer', { userId: ids.staff })).status).toBe(403);
    expect((await owner.post('/api/v1/admin/owner/transfer', { userId: ids.member })).json.error.code).toBe('not_admin');
    const res = await owner.post('/api/v1/admin/owner/transfer', { userId: ids.staff });
    expect(res.status).toBe(200);
    expect((await staff.session()).user.isOwner).toBe(true);
    expect((await owner.session()).user.isOwner).toBe(false);
    // the new owner is now protected from the old one
    expect((await owner.post('/api/v1/auth/admin/ban-user', { userId: ids.staff })).status).toBe(403);
    expect((await staff.post('/api/v1/admin/owner/transfer', { userId: ids.owner })).status).toBe(200);
    expect((await owner.session()).user.isOwner).toBe(true);
  });
});
