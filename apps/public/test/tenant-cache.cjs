const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject).listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('the built portal isolates cached branding and uncached course lists', async (t) => {
  process.env.NODE_ENV = 'production';
  const calls = [];
  const backend = http.createServer((req, res) => {
    const slug = req.headers['x-tenant-slug'];
    const url = new URL(req.url, 'http://localhost');
    const config = url.pathname.endsWith('/tenant-config');
    calls.push({ config, slug, key: url.searchParams.get('slug') });
    const data = config
      ? { id: slug, slug, name: 'School-' + slug, themeConfig: {} }
      : [{ id: slug, name: 'Course-' + slug, fees: 50 }];
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ data }));
  });
  process.env.NEXT_PUBLIC_API_URL = await listen(backend);
  t.after(() => backend.close());
  const next = require('next');
  const app = next({ dev: false, hostname: '127.0.0.1' });
  await app.prepare();
  const portal = http.createServer(app.getRequestHandler());
  const url = await listen(portal);
  t.after(async () => {
    portal.close();
    await app.close();
  });
  const a = 'a-' + randomUUID();
  const b = 'b-' + randomUUID();
  for (const [slug, other] of [[a, b], [b, a], [a, b]]) {
    const response = await fetch(url, { headers: { 'x-tenant-slug': slug } });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes('School-' + slug));
    assert.ok(html.includes('Course-' + slug));
    assert.ok(!html.includes(other));
  }
  assert.ok(calls.filter((c) => c.config).every((c) => c.key === c.slug));
  assert.equal(calls.filter((c) => c.config && c.slug === a).length, 1);
  assert.equal(calls.filter((c) => !c.config && c.slug === a).length, 2);
});
