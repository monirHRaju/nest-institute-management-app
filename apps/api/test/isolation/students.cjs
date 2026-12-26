const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  await api('students/' + a.student.id, 200, { batchId: a.batch.id }, 'PATCH');
  await api('students/' + a.student.id, 404, { batchId: b.batch.id }, 'PATCH');
  assert.equal((await api('students/' + a.student.id)).batchId, a.batch.id);
  await api('students/' + b.student.id, 404);
};
