const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { Test } = require('@nestjs/testing');
const { FastifyAdapter } = require('@nestjs/platform-fastify');
const { JwtService } = require('@nestjs/jwt');

const url = process.env.TEST_DATABASE_URL;
test(
  'GET /api/v1/auth/me enforces JWT authentication and returns the signed-in profile',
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
    await prisma.$transaction([
      prisma.tenant.createMany({ data: tenants }),
      prisma.user.createMany({ data: users }),
    ]);
    try {
      for (const { id, tenantId, email, role } of users) {
        const token = jwt.sign({ sub: id, tenantId, email, role }, { secret, expiresIn: '1m' });
        const response = await app.inject({
          method: 'GET',
          url: path,
          headers: { authorization: 'Bearer ' + token },
        });
        assert.equal(response.statusCode, 200, response.body);
        const { data } = response.json();
        assert.equal(data.id, id);
        assert.equal(data.tenantId, tenantId);
        assert.equal(data.role, role);
        assert.equal(data.passwordHash, undefined);
      }
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: users.map((user) => user.id) } } });
      await prisma.tenant.deleteMany({ where: { id: { in: tenants.map((tenant) => tenant.id) } } });
    }
  },
);
