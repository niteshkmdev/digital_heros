import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { handler, created } from './handler';
import { forbidden } from './errors';

const post = (body: string) => new Request('http://test/api/v1/x', { method: 'POST', body, headers: { 'content-type': 'application/json' } });

describe('handler', () => {
  const echo = handler({ body: z.object({ qty: z.number().int().min(1) }) }, ({ body }) => ({ qty: body.qty }));

  it('wraps the result as { data } with a request id', async () => {
    const res = await echo(post('{"qty":250}'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { qty: 250 } });
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rejects a body that is not JSON', async () => {
    const res = await echo(post('qty=250'));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_json');
  });

  it('returns field errors when validation fails', async () => {
    const res = await echo(post('{"qty":0}'));
    expect(res.status).toBe(422);
    const { error } = await res.json();
    expect(error.code).toBe('validation_failed');
    expect(error.fields.qty).toHaveLength(1);
  });

  it('validates the query string', async () => {
    const list = handler({ query: z.object({ page: z.coerce.number().int().min(1) }) }, ({ query }) => query.page);
    expect((await list(new Request('http://test/?page=3'))).status).toBe(200);
    expect((await list(new Request('http://test/?page=x'))).status).toBe(422);
  });

  it('keeps the status of expected errors', async () => {
    const res = await handler({}, () => {
      throw forbidden();
    })(new Request('http://test/'));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
  });

  it('hides unexpected errors behind a reference', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await handler({}, () => {
      throw new Error('database password is hunter2');
    })(new Request('http://test/'));
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('hunter2');
    expect(text).toContain(res.headers.get('x-request-id'));
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it('lets a handler choose 201 and read route params', async () => {
    const make = handler({}, async ({ params }) => created({ id: params.id }));
    const res = await make(new Request('http://test/'), { params: Promise.resolve({ id: 'PH-2041' }) });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ data: { id: 'PH-2041' } });
  });
});
