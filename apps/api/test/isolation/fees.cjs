const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const invoice = {
    studentId: a.student.id,
    assignmentId: a.assignment.id,
    amount: 130,
    dueDate: '2030-01-01',
  };
  await api('fees/invoices', 404, { ...invoice, assignmentId: b.assignment.id });
  await api('fees/invoices', 404, { ...invoice, studentId: b.student.id });
  await api('fees/invoices', 201, invoice);
  await api('fees/structures/' + a.structure.id, 404, { courseId: b.course.id }, 'PATCH');
  await api('fees/discounts', 404, {
    title: 'test',
    type: 'PERCENTAGE',
    value: 5,
    studentId: b.student.id,
  });
  const foreign = await db.feeInvoice.create({
    data: {
      tenantId: b.tenantId,
      studentId: b.student.id,
      invoiceNo: 'foreign',
      amount: 100,
      dueDate: new Date(0),
    },
  });
  await api('fees/invoices/' + foreign.id, 404);
  await api('fees/invoices/' + foreign.id, 404, { title: 'changed' }, 'PATCH');
  const list = await api('fees/invoices');
  assert.ok(list.some((row) => row.assignmentId === a.assignment.id));
  assert.ok(!list.some((row) => row.id === foreign.id));
  assert.equal((await db.feeInvoice.findUnique({ where: { id: foreign.id } })).status, 'UNPAID');
  const wrongAssignment = await db.feeInvoice.create({
    data: {
      tenantId: a.tenantId,
      studentId: a.student.id,
      invoiceNo: 'linked',
      amount: 20,
      dueDate: new Date(),
      assignmentId: b.assignment.id,
    },
  });
  try {
    await api('fees/invoices/' + wrongAssignment.id, 404);
    assert.ok(!(await api('fees/invoices')).some((row) => row.id === wrongAssignment.id));
  } finally {
    await db.feeInvoice.delete({ where: { id: wrongAssignment.id } });
  }
};
