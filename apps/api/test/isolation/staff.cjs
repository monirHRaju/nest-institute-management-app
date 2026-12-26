const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  assert.equal((await api('staff/' + a.staff.id)).id, a.staff.id);
  await api('staff/' + b.staff.id, 404);
  await api('staff/' + b.staff.id + '/deactivate', 404, {}, 'PATCH');
  assert.equal((await db.user.findUnique({ where: { id: b.userId } })).isActive, true);
};
