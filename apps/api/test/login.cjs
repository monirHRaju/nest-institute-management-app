const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');

module.exports = async function loginTests(t, app, prisma, [a, b], [staff, other, admin]) {
  const email = staff.email;
  const passwords = [randomUUID(), randomUUID(), randomUUID()];
  const accounts = [staff, other, admin];
  for (const [index, account] of accounts.entries()) {
    await prisma.user.update({
      where: { id: account.id },
      data: { email, passwordHash: await bcrypt.hash(passwords[index], 4) },
    });
  }
  t.after(async () => {
    for (const account of accounts) {
      await prisma.user.update({
        where: { id: account.id },
        data: { email: account.email, passwordHash: account.passwordHash },
      });
    }
  });

  async function login(index, tenantSlug, expected, headers = {}) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers,
      payload: { email, password: passwords[index], tenantSlug },
    });
    assert.equal(response.statusCode, expected);
    if (expected !== 200) {
      assert.equal(response.headers['set-cookie'], undefined);
      assert.equal(response.json().data, undefined);
      return;
    }
    const { user, accessToken } = response.json().data;
    assert.equal(user.id, accounts[index].id);
    assert.equal(user.tenantId, accounts[index].tenantId);
    const profile = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: 'Bearer ' + accessToken },
    });
    assert.equal(profile.statusCode, 200);
    assert.equal(profile.json().data.id, user.id);
    const cookie = response.cookies.find((item) => item.name === 'refresh_token' && item.value);
    assert.equal(cookie.httpOnly, true);
    return cookie.value;
  }

  await t.test('refresh rotation and logout', async (ctx) => {
    await require('./sessions.cjs')(ctx, app, prisma, {
      email,
      password: passwords[0],
      tenantSlug: a.slug,
    });
  });
  await t.test('shared email resolves only in the selected institution', async () => {
    await login(0, ' ' + a.slug.toUpperCase() + ' ', 200);
    await login(1, b.slug, 200);
    await login(0, undefined, 200, { 'x-tenant-slug': a.slug });
    await login(1, undefined, 200, { host: b.slug + '.example.test' });
    await login(0, b.slug, 401);
    await login(1, a.slug, 401);
  });
  await t.test('only an unscoped platform account can sign in without a code', async () => {
    await login(2, undefined, 200);
    await login(0, undefined, 401);
    await login(1, undefined, 401);
    await login(2, a.slug, 401);
    await login(2, 'missing-' + randomUUID(), 401);
    await login(2, '', 401);
  });
  await t.test('conflicting selectors never issue a session', async () => {
    const where = { userId: staff.id };
    const count = await prisma.session.count({ where });
    await login(0, a.slug, 401, { 'x-tenant-slug': b.slug });
    await login(0, a.slug, 401, { host: b.slug + '.example.test' });
    await login(0, undefined, 401, { host: b.slug + '.example.test', 'x-tenant-slug': a.slug });
    assert.equal(await prisma.session.count({ where }), count);
  });
  await t.test('ambiguous platform accounts fail closed', async () => {
    const duplicate = await prisma.user.create({
      data: { ...admin, id: randomUUID(), email, passwordHash: await bcrypt.hash(passwords[2], 4) },
    });
    try {
      await login(2, undefined, 401);
    } finally {
      await prisma.user.delete({ where: { id: duplicate.id } });
    }
  });
  await t.test('an existing session cannot move to a different institution', async () => {
    const token = await login(0, a.slug, 200);
    const where = { id: staff.id };
    await prisma.user.update({
      where,
      data: { tenantId: b.id, email: randomUUID() + '@example.test' },
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        cookies: { refresh_token: token },
      });
      assert.equal(response.statusCode, 401);
      assert.equal(response.headers['set-cookie'], undefined);
    } finally {
      await prisma.user.update({ where, data: { tenantId: a.id, email } });
    }
  });
  await t.test('suspension prevents both login and refresh', async () => {
    const token = await login(0, a.slug, 200);
    await prisma.tenant.update({ where: { id: a.id }, data: { status: 'SUSPENDED' } });
    try {
      await login(0, a.slug, 401);
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        cookies: { refresh_token: token },
      });
      assert.equal(response.statusCode, 401);
      assert.equal(response.headers['set-cookie'], undefined);
      await login(1, b.slug, 200);
    } finally {
      await prisma.tenant.update({ where: { id: a.id }, data: { status: 'ACTIVE' } });
    }
  });
};
