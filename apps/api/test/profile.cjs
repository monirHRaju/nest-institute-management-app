const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { Test } = require('@nestjs/testing');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { JwtService } = require('@nestjs/jwt');

const url = process.env.TEST_DATABASE_URL;
test('withTenant always retains the trusted scope', () => {
  const { withTenant } = require('@repo/db');
  assert.deepEqual(withTenant('a', { tenantId: 'b', id: 'row' }), { tenantId: 'a', id: 'row' });
});

test(
  'Fastify authentication, tenant isolation and payments',
  {
    skip: url ? false : 'Set TEST_DATABASE_URL to run the PostgreSQL smoke test',
  },
  async (t) => {
    const db = new URL(url);
    assert.equal(db.protocol, 'postgresql:');
    assert.equal(db.hostname, '127.0.0.1');
    assert.equal(db.pathname, '/institute_test');
    assert.equal(db.search, '');
    process.env.DATABASE_URL = process.env.DIRECT_URL = url;
    const secret = randomUUID();
    process.env.JWT_ACCESS_SECRET = secret;
    const { AppModule } = require('../dist/app.module');
    const { PrismaService } = require('../dist/prisma/prisma.service');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication(new FastifyAdapter());
    await app.register(require('@fastify/cookie'));
    t.after(() => app.close());
    app.setGlobalPrefix('api/v1');
    await app.init();
    const prisma = app.get(PrismaService);
    const jwt = app.get(JwtService);
    const path = '/api/v1/auth/me';
    assert.equal((await app.inject({ method: 'GET', url: path })).statusCode, 401);

    const run = randomUUID();
    const tenants = ['a', 'b'].map((name) => ({
      id: randomUUID(),
      name,
      slug: name + '-' + run,
      status: 'ACTIVE',
    }));
    const users = [...tenants, null].map((tenant, index) => ({
      id: randomUUID(),
      tenantId: tenant?.id ?? null,
      email: run + '-' + index + '@example.test',
      firstName: 'Test',
      lastName: String(index),
      passwordHash: 'disabled',
      role: tenant ? 'STAFF' : 'SUPER_ADMIN',
    }));
    const students = tenants.map(({ id }) => ({
      id: randomUUID(),
      tenantId: id,
      userId: randomUUID(),
      address: 'original',
    }));
    const studentUsers = students.map(({ userId, tenantId }) => ({
      ...users[0],
      id: userId,
      email: userId + '@example.test',
      tenantId,
      role: 'STUDENT',
    }));
    await prisma.$transaction([
      prisma.tenant.createMany({ data: tenants }),
      prisma.user.createMany({ data: [...users, ...studentUsers] }),
      prisma.student.createMany({ data: students }),
    ]);
    const [a, b] = tenants;
    const [staff, other, admin] = users;
    const studentPath = (index) => '/api/v1/students/' + students[index].id;
    const slug = (tenant) => ({ 'x-tenant-slug': tenant.slug });
    async function request(user, url, expected, headers = {}, payload) {
      if (user) {
        const { id, email, tenantId, role } = user;
        const token = jwt.sign({ sub: id, tenantId, email, role }, { secret, expiresIn: '1m' });
        headers = { ...headers, authorization: 'Bearer ' + token };
      }
      const response = await app.inject({
        method: payload ? 'PATCH' : 'GET',
        url,
        headers,
        payload,
      });
      assert.equal(response.statusCode, expected, url + ': ' + response.body);
      return response.json();
    }
    try {
      await t.test('institution and platform sign-in', async (ctx) => {
        await require('./login.cjs')(ctx, app, prisma, tenants, users);
      });
      for (const user of users) {
        const { id, tenantId, role } = user;
        const { data } = await request(user, path, 200);
        assert.equal(data.id, id);
        assert.equal(data.tenantId, tenantId);
        assert.equal(data.role, role);
        assert.equal(data.passwordHash, undefined);
      }
      await t.test('same-tenant access works with or without a slug', async () => {
        assert.equal((await request(staff, studentPath(0), 200)).id, students[0].id);
        await request(other, studentPath(1), 200, slug(b));
        await request(staff, studentPath(0), 200, { host: a.slug + '.example.test' });
      });
      await t.test(
        'foreign identifiers and conflicting selectors cannot read or update',
        async () => {
          await request(staff, studentPath(1), 404);
          await request(staff, studentPath(1), 404, {}, { address: 'changed' });
          for (const headers of [
            slug(b),
            { host: b.slug + '.example.test' },
            { ...slug(a), host: b.slug + '.example.test' },
          ]) {
            await request(staff, studentPath(1), 403, headers);
            await request(staff, studentPath(1), 403, headers, { address: 'changed' });
          }
          assert.equal((await request(other, studentPath(1), 200)).address, 'original');
        },
      );
      await t.test('platform and tenant roles have distinct access', async () => {
        await request(admin, '/api/v1/tenants/stats', 200);
        await request(staff, '/api/v1/tenants/stats', 403);
        await request(admin, studentPath(0), 403, slug(a));
        await request({ ...staff, tenantId: null }, studentPath(0), 403, slug(a));
        await request({ ...staff, tenantId: b.id }, studentPath(1), 403);
        await request({ ...staff, role: 'TENANT_ADMIN' }, studentPath(0), 403);
      });
      await t.test(
        'public lookup uses the requested institution and rejects missing scope',
        async () => {
          const config = '/api/v1/public/tenant-config';
          await request(null, config, 404);
          assert.equal((await request(null, config, 200, slug(b))).data.id, b.id);
          assert.equal(
            (await request(null, config, 200, { host: a.slug + '.example.test' })).data.id,
            a.id,
          );
        },
      );
      await t.test('SSLCommerz settlement', async (ctx) => {
        const token = jwt.sign(
          { sub: staff.id, email: staff.email, role: staff.role, tenantId: a.id },
          { secret, expiresIn: '1m' },
        );
        await require('./payments.cjs')(ctx, app, prisma, students[0], token);
      });
      await t.test('module isolation', async (ctx) => {
        await require('./isolation/index.cjs')(ctx, app, prisma, jwt, secret, tenants, students, users);
      });
      await t.test('suspension blocks both public and protected requests', async () => {
        await prisma.tenant.update({ where: { id: a.id }, data: { status: 'SUSPENDED' } });
        await request(staff, studentPath(0), 403);
        await request(null, '/api/v1/public/tenant-config', 403, slug(a));
        await request(other, studentPath(1), 200);
      });
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
      await prisma.tenant.deleteMany({ where: { id: { in: tenants.map((tenant) => tenant.id) } } });
    }
  },
);
