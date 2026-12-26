const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const misplaced = await db.examResult.create({
    data: { tenantId: a.tenantId, examId: b.exam.id, studentId: a.student.id, marksObtained: 95 },
  });
  try {
    const lookup = await api(
      'public/results/lookup',
      201,
      { identifier: a.student.studentCode, phone: '1234' },
      'POST',
      a.slug,
    );
    assert.ok(!JSON.stringify(lookup).includes(b.exam.id));
  } finally {
    await db.examResult.delete({ where: { id: misplaced.id } });
  }
  for (const [x, y] of [
    [a, b],
    [b, a],
    [a, b],
  ]) {
    const config = await api('public/tenant-config', 200, undefined, 'GET', x.slug);
    assert.equal(config.data.id, x.tenantId);
    const courses = await api('public/courses', 200, undefined, 'GET', x.slug);
    assert.ok(courses.data.some((c) => c.id === x.course.id));
    assert.ok(!JSON.stringify(courses).includes(y.course.id));
    const payload = { identifier: x.student.studentCode, phone: '1234' };
    const results = await api('public/results/lookup', 201, payload, 'POST', x.slug);
    assert.ok(JSON.stringify(results).includes(x.exam.id));
    assert.ok(!JSON.stringify(results).includes(y.exam.id));
    await api('public/results/lookup', 404, payload, 'POST', y.slug);
    await api('public/verify/student/' + x.student.studentCode, 200, undefined, 'GET', x.slug);
    await api('public/verify/student/' + x.student.studentCode, 404, undefined, 'GET', y.slug);
  }
};
