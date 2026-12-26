const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  assert.equal((await api('courses/' + a.course.id)).categoryId, a.category.id);
  await api('courses/' + b.course.id, 404);
  await api('courses', 404, { name: 'foreign', fees: 10, categoryId: b.category.id });
  await api('courses/' + a.course.id, 404, { categoryId: b.category.id }, 'PATCH');
  assert.equal(
    (await db.course.findUnique({ where: { id: a.course.id } })).categoryId,
    a.category.id,
  );
};
