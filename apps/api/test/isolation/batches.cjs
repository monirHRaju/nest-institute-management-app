const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const instructor = async (x) =>
    db.user.create({
      data: {
        tenantId: x.tenantId,
        role: 'INSTRUCTOR',
        firstName: 'Instructor',
        lastName: 'Test',
        email: 'teacher@example.test',
        passwordHash: 'disabled',
      },
    });
  const local = await instructor(a),
    foreign = await instructor(b);
  await api('batches', 404, { name: 'foreign', courseId: b.course.id });
  await api('batches/' + a.batch.id, 404, { instructorId: foreign.id }, 'PATCH');
  await api('batches/' + a.batch.id, 200, { instructorId: local.id }, 'PATCH');
  const batch = await api('batches/' + a.batch.id);
  assert.equal(batch.instructor.id, local.id);
  assert.equal(batch.instructor.passwordHash, undefined);
  await api('batches/' + b.batch.id, 404);
};
