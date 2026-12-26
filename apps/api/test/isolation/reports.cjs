const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  // Simulate a historic record with a valid foreign key but incorrect tenant.
  const misplaced = await db.attendanceRecord.create({
    data: {
      tenantId: b.tenantId,
      batchId: b.batch.id,
      studentId: a.student.id,
      date: new Date('2026-01-14'),
      status: 'ABSENT',
    },
  });
  try {
    const report = await api('reports/attendance');
    assert.equal(report.students.find((s) => s.studentId === a.student.id).absentClasses, 0);
  } finally {
    await db.attendanceRecord.delete({ where: { id: misplaced.id } });
  }
  for (const report of ['academic', 'attendance', 'enrollment', 'payroll?year=2026']) {
    const data = await api('reports/' + report);
    assert.ok(data.csv.includes(a.name), report);
    assert.ok(!JSON.stringify(data).includes(b.name), report);
  }
  assert.equal((await api('reports/academic?batchId=' + b.batch.id)).examCount, 0);
  assert.equal((await api('reports/attendance?batchId=' + b.batch.id)).totalStudents, 0);
  const before = await api('reports/sms');
  await db.smsLog.create({ data: { tenantId: b.tenantId, message: b.name, phone: '01700001234' } });
  assert.deepEqual(await api('reports/sms'), before);
  await db.smsLog.create({ data: { tenantId: a.tenantId, message: a.name, phone: '01700001234' } });
  assert.equal((await api('reports/sms')).totalLogs, before.totalLogs + 1);
};
