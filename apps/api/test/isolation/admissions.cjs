const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const payload = { name: 'Test Applicant', phone: '01700001234', courseId: b.course.id };
  await api('public/admission', 404, payload, 'POST', a.slug);
  const application = (await api('public/admission', 201, payload, 'POST', b.slug)).data;
  await api('admissions/' + application.id + '/reject', 404, {});
  assert.ok(!JSON.stringify(await api('admissions')).includes(application.id));
  const local = (
    await api('public/admission', 201, { ...payload, courseId: a.course.id }, 'POST', a.slug)
  ).data;
  await api('admissions/' + local.id + '/approve', 404, { batchId: b.batch.id });
  assert.equal(
    (await db.admissionApplication.findUnique({ where: { id: local.id } })).status,
    'PENDING',
  );
  const approved = await api('admissions/' + local.id + '/approve', 201, { batchId: a.batch.id });
  assert.equal(approved.data.student.tenantId, a.tenantId);
  assert.equal(approved.data.student.user.passwordHash, undefined);
};
