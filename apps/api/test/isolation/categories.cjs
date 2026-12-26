const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  assert.equal((await api('categories/' + a.category.id)).id, a.category.id);
  await api('categories/' + b.category.id, 404);
  await api('categories/' + b.category.id, 404, { name: 'changed' }, 'PATCH');
  assert.equal((await db.category.findUnique({ where: { id: b.category.id } })).name, b.name);
};
