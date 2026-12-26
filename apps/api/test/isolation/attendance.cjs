const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const mark = (x) => ({ studentId: x.student.id, status: 'PRESENT' });
  const payload = { batchId: a.batch.id, date: '2026-01-13', records: [mark(a), mark(b)] };
  await api('attendance/batch', 400, payload);
  assert.equal(await db.attendanceRecord.count({ where: { batchId: a.batch.id } }), 0);
  await api('attendance/batch', 201, { ...payload, records: [mark(a)] });
  await api('attendance/student/' + b.student.id, 404);
  assert.equal(
    await db.attendanceRecord.count({ where: { tenantId: a.tenantId, studentId: a.student.id } }),
    1,
  );
};
