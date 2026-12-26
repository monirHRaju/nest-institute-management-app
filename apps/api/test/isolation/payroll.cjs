const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const misplaced = await db.payroll.create({
    data: {
      tenantId: a.tenantId,
      staffId: b.staff.id,
      year: 2026,
      month: 2,
      baseAmount: 100,
      netAmount: 100,
    },
  });
  try {
    await api('payroll/' + misplaced.id + '/payslip', 404);
    assert.ok(!(await api('payroll')).some((p) => p.id === misplaced.id));
  } finally {
    await db.payroll.delete({ where: { id: misplaced.id } });
  }
  await api('payroll/' + b.payroll.id + '/payslip', 404);
  await api('payroll/' + a.payroll.id + '/payslip');
  await api('payroll/' + b.payroll.id, 404, { bonus: 100 }, 'PATCH');
  const result = await api('payroll/bulk-approve', 201, { ids: [a.payroll.id, b.payroll.id] });
  assert.equal(result.approvedCount, 1);
  assert.equal((await db.payroll.findUnique({ where: { id: b.payroll.id } })).status, 'DRAFT');
};
