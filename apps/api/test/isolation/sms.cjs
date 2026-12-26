const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const make = (x) =>
    db.notification.create({
      data: { tenantId: x.tenantId, userId: x.admin.id, title: x.name, body: 'body' },
    });
  const local = await make(a),
    foreign = await make(b);
  const list = await api('sms/notifications');
  assert.ok(JSON.stringify(list).includes(local.id));
  assert.ok(!JSON.stringify(list).includes(foreign.id));
  for (const item of [local, foreign])
    await api('sms/notifications/' + item.id + '/read', 200, {}, 'PATCH');
  assert.equal((await db.notification.findUnique({ where: { id: local.id } })).isRead, true);
  assert.equal((await db.notification.findUnique({ where: { id: foreign.id } })).isRead, false);
  const writeLog = (x) =>
    db.smsLog.create({
      data: { tenantId: x.tenantId, message: x.name, phone: '01700001234' },
    });
  await writeLog(a);
  const other = await writeLog(b);
  await api('sms/logs/' + other.id + '/retry', 404, {});
  const logs = await api('sms/logs');
  assert.ok(JSON.stringify(logs).includes(a.name));
  assert.ok(!JSON.stringify(logs).includes(b.name));
};
