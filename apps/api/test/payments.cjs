const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

module.exports = async function payments(t, app, prisma, student, token) {
  const invoice = await prisma.feeInvoice.create({
    data: {
      invoiceNo: randomUUID(),
      tenantId: student.tenantId,
      studentId: student.id,
      amount: '123.45',
      paidAmount: '23.40',
      dueDate: new Date(),
      status: 'PARTIALLY_PAID',
    },
  });
  const where = { id: invoice.id };
  const headers = { authorization: 'Bearer ' + token };
  const createLink = () =>
    app.inject({
      method: 'POST',
      url: '/api/v1/fees/invoices/' + invoice.id + '/pay-link',
      headers,
    });
  const callback = (payload) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/fees/sslcommerz/ipn',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams(payload).toString(),
    });
  const env = {
    NODE_ENV: 'test',
    SSLCOMMERZ_STORE_ID: 'fixture',
    SSLCOMMERZ_STORE_PASSWORD: 'test-only',
    SSLCOMMERZ_IS_LIVE: 'false',
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const origin = 'https://sandbox.sslcommerz.com';
  let provider;
  let init;
  let unavailable = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, origin);
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    if (unavailable) throw new Error('timeout');
    if (options.method === 'POST') {
      init = Object.fromEntries(options.body);
      return Response.json({ status: 'SUCCESS', GatewayPageURL: origin + '/checkout' });
    }
    assert.equal(url.pathname, '/validator/api/validationserverAPI.php');
    assert.equal(url.searchParams.get('val_id'), provider.val_id);
    assert.equal(url.searchParams.get('store_id'), 'fixture');
    return Response.json(provider);
  });

  await t.test('production rejects sandbox checkout before contacting the provider', async () => {
    process.env.NODE_ENV = 'production';
    try {
      assert.equal((await createLink()).statusCode, 503);
      assert.equal(init, undefined);
    } finally {
      process.env.NODE_ENV = 'test';
    }
  });
  unavailable = true;
  assert.equal((await createLink()).statusCode, 503);
  unavailable = false;
  const link = await createLink();
  assert.equal(link.statusCode, 201, link.body);
  const { tranId } = link.json();
  assert.equal(init.tran_id, tranId);
  assert.equal(init.total_amount, '100.05');
  const notice = {
    status: 'VALID',
    tran_id: tranId,
    val_id: randomUUID(),
    currency: 'BDT',
    amount: '100.05',
    value_a: student.tenantId,
    value_b: invoice.id,
  };
  const valid = { ...notice, status: 'VALIDATED', risk_level: '0' };
  provider = valid;
  await t.test(
    'forged input, provider mismatch and timeout leave the balance unchanged',
    async () => {
      for (const change of [
        { tran_id: 'a'.repeat(30) },
        { val_id: '' },
        { amount: '100.04' },
        { value_a: 'other' },
        { value_b: 'other' },
        { currency: 'USD' },
        { status: 'FAILED' },
      ]) {
        assert.equal((await callback({ ...notice, ...change })).statusCode, 400);
      }
      for (const change of [
        { status: 'INVALID_TRANSACTION' },
        { risk_level: '1' },
        { amount: '100.06' },
        { currency: 'USD' },
        { tran_id: 'b'.repeat(30) },
        { value_b: 'other' },
      ]) {
        provider = { ...valid, ...change };
        assert.equal((await callback(notice)).statusCode, 400);
      }
      provider = valid;
      unavailable = true;
      assert.equal((await callback(notice)).statusCode, 503);
      unavailable = false;
      const manual = await app.inject({
        method: 'POST',
        url: '/api/v1/fees/payments',
        headers,
        payload: { invoiceId: invoice.id, amount: 100.05, method: 'SSLCOMMERZ' },
      });
      assert.equal(manual.statusCode, 400);
      assert.equal(await prisma.payment.count({ where: { invoiceId: invoice.id } }), 0);
      assert.equal((await prisma.feeInvoice.findUnique({ where })).paidAmount.toFixed(2), '23.40');
    },
  );
  await t.test('changed balance rolls back the claim', async () => {
    await prisma.feeInvoice.update({ where, data: { amount: '124.45' } });
    assert.equal((await callback(notice)).statusCode, 409);
    const row = await prisma.paymentCheckout.findUnique({ where: { tranId } });
    assert.equal(row.completedAt, null);
    await prisma.feeInvoice.update({ where, data: { amount: '123.45' } });
  });
  await t.test('concurrent confirmations and retries issue one receipt', async () => {
    const results = await Promise.all([callback(notice), callback(notice)]);
    results.push(await callback(notice));
    for (const response of results) {
      assert.equal(response.statusCode, 200, response.body);
      assert.deepEqual(response.json(), { processed: true });
    }
    const payments = await prisma.payment.findMany({ where: { invoiceId: invoice.id } });
    assert.equal(payments.length, 1);
    assert.equal(payments[0].tranId, tranId);
    assert.equal(payments[0].amount.toFixed(2), '100.05');
    const paid = await prisma.feeInvoice.findUnique({ where });
    assert.equal(paid.status, 'PAID');
    assert.equal(paid.paidAmount.toFixed(2), '123.45');
  });
};
