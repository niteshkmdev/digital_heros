/**
 * Shared by the integration tests: a browser stand-in that keeps cookies and sends the Origin header
 * Better Auth checks, so tests talk to the dev server the way a real page would.
 */
export const BASE = process.env.TEST_BASE_URL ?? 'http://localhost:3000';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

/** A browser stand-in: keeps cookies, sends the Origin header Better Auth checks. */
export class Client {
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
