const assert = require('node:assert/strict');

module.exports = async function sessionTests(t, app, prisma, credentials) {
  const auth = '/api/v1/auth';
  const legacy = auth + '/refresh';
  const cookieName = 'refresh_token';
  const post = (route, token) =>
    app.inject({
      method: 'POST',
      url: auth + '/' + route,
      cookies: token ? { [cookieName]: token } : {},
      payload: route === 'login' ? credentials : {},
    });
  const current = (res) => res.cookies.find((c) => c.name === cookieName && c.path === auth);
  async function signIn() {
    const response = await post('login');
    assert.equal(response.statusCode, 200);
    const cookie = current(response);
    assert.ok(cookie?.httpOnly);
    assert.equal(cookie.sameSite.toLowerCase(), 'strict');
    return cookie.value;
  }
  const lookup = (refreshToken) => prisma.session.findUniqueOrThrow({ where: { refreshToken } });

  await t.test('cookie paths cover logout and refresh and retire the legacy cookie', async () => {
    const jar = new Map([[legacy, 'legacy-cookie']]);
    function apply(response) {
      for (const cookie of response.cookies.filter((c) => c.name === cookieName)) {
        if (cookie.value) jar.set(cookie.path, cookie.value);
        else jar.delete(cookie.path);
      }
    }
    function cookieFor(path) {
      return [...jar].find(([scope]) => path === scope || path.startsWith(scope + '/'))?.[1];
    }
    const login = await post('login');
    apply(login);
    assert.equal(jar.has(legacy), false);
    assert.equal(cookieFor('/api/v1/students'), undefined);
    const first = cookieFor(legacy);
    assert.ok(first);
    const refreshed = await post('refresh', first);
    assert.equal(refreshed.statusCode, 200);
    apply(refreshed);
    const replacement = cookieFor(auth + '/logout');
    assert.ok(replacement && replacement !== first);
    assert.equal((await post('refresh', first)).statusCode, 401);
    const logout = await post('logout', replacement);
    assert.equal(logout.statusCode, 200);
    apply(logout);
    assert.equal(jar.size, 0);
    assert.equal((await lookup(replacement)).isRevoked, true);
    assert.equal((await post('refresh', replacement)).statusCode, 401);
    assert.equal((await post('logout')).statusCode, 200);
  });

  await t.test('concurrent refreshes create exactly one active replacement', async () => {
    const token = await signIn();
    const { familyId } = await lookup(token);
    const results = await Promise.all([post('refresh', token), post('refresh', token)]);
    assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 401]);
    assert.equal(results.find((r) => r.statusCode === 401).headers['set-cookie'], undefined);
    assert.equal(await prisma.session.count({ where: { familyId } }), 2);
    assert.equal(await prisma.session.count({ where: { familyId, isRevoked: false } }), 1);
    assert.equal((await lookup(token)).isRevoked, true);
  });

  await t.test('replacement failure rolls back the original token claim', async (ctx) => {
    const { AuthService } = require('../dist/auth/auth.service');
    const authService = app.get(AuthService);
    const token = await signIn();
    const store = ctx.mock.method(authService, 'storeRefreshToken');
    store.mock.mockImplementationOnce(async () => {
      throw new Error('simulated replacement failure');
    });
    await assert.rejects(authService.refreshToken(token), /simulated replacement failure/);
    assert.equal((await lookup(token)).isRevoked, false);
    assert.equal((await post('refresh', token)).statusCode, 200);
  });

  await t.test('logout racing rotation ends only that sign-in', async () => {
    const token = await signIn();
    const other = await signIn();
    const { familyId } = await lookup(token);
    const [refresh, logout] = await Promise.all([post('refresh', token), post('logout', token)]);
    assert.ok([200, 401].includes(refresh.statusCode));
    assert.equal(logout.statusCode, 200);
    assert.equal(await prisma.session.count({ where: { familyId, isRevoked: false } }), 0);
    assert.equal((await post('refresh', other)).statusCode, 200);
  });

  await t.test('legacy and expired sessions cannot rotate', async () => {
    for (const data of [{ familyId: null }, { expiresAt: new Date(0) }]) {
      const refreshToken = await signIn();
      await prisma.session.update({ where: { refreshToken }, data });
      assert.equal((await post('refresh', refreshToken)).statusCode, 401);
    }
  });
};
