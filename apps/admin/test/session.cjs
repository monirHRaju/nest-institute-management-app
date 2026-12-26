const assert = require('node:assert/strict');
const { test } = require('node:test');
const axios = require('axios');
const { apiClient, logout } = require('../dist/test/api.js');

const unauthorized = (config) => {
  throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, { status: 401 });
};

test('admin refresh and logout', async (t) => {
  global.document = { cookie: 'access_token=old' };
  const redirects = [];
  global.window = { location: { replace: (path) => redirects.push(path) } };
  let refreshes = 0;
  const refresh = t.mock.method(axios, 'post', async (url, body, options) => {
    assert.ok(url.endsWith('/auth/refresh'));
    assert.equal(options.withCredentials, true);
    refreshes++;
    await new Promise((resolve) => setImmediate(resolve));
    return { data: { data: { accessToken: 'new' } } };
  });
  apiClient.defaults.adapter = async (config) => {
    if (config.headers.Authorization !== 'Bearer new') unauthorized(config);
    return { status: 200, data: config.url, config };
  };
  const results = await Promise.all([apiClient.get('/a'), apiClient.get('/b')]);
  assert.deepEqual(
    results.map((r) => r.data),
    ['/a', '/b'],
  );
  assert.equal(refreshes, 1);

  apiClient.defaults.adapter = async (config) => unauthorized(config);
  const rejected = await Promise.allSettled([apiClient.get('/a'), apiClient.get('/b')]);
  assert.ok(rejected.every((r) => r.status === 'rejected'));
  assert.equal(refreshes, 2);
  for (const path of ['/auth/login', '/auth/refresh', '/auth/logout']) {
    await assert.rejects(apiClient.post(path));
  }
  assert.equal(refreshes, 2);
  await assert.rejects(logout());
  assert.ok(document.cookie.includes('access_token=new'));

  refresh.mock.mockImplementationOnce(async () => unauthorized({}));
  await Promise.allSettled([apiClient.get('/a'), apiClient.get('/b')]);
  assert.deepEqual(redirects, ['/login']);
  assert.match(document.cookie, /max-age=0/);

  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  let started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  refresh.mock.mockImplementationOnce(async () => {
    started();
    await waiting;
    return { data: { data: { accessToken: 'late' } } };
  });
  const request = assert.rejects(apiClient.get('/a'));
  await ready;
  let loggedOut = false;
  apiClient.defaults.adapter = async (config) => {
    assert.equal(config.url, '/auth/logout');
    loggedOut = true;
    return { status: 200, data: {}, config };
  };
  const done = logout();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(loggedOut, false);
  release();
  await Promise.all([request, done]);
  assert.ok(loggedOut);
  assert.match(document.cookie, /max-age=0/);
});
