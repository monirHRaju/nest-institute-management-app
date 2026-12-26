const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Prisma } = require('@repo/db');

module.exports = async ({ a, b, api, db }) => {
  const sql = readFileSync(
    join(__dirname, '../../../../packages/db/prisma/audit-tenant-links.sql'),
    'utf8',
  );
  const check = () => db.$queryRaw(Prisma.raw(sql));
  const before = await check();
  const previous = before.find((row) => row.relation === 'Course.category')?.mismatches ?? 0n;
  const invalid = await db.course.create({
    data: { tenantId: a.tenantId, name: 'Legacy course', fees: 0, categoryId: b.category.id },
  });
  try {
    const rows = await check();
    assert.equal(rows.find((row) => row.relation === 'Course.category').mismatches, previous + 1n);
    await api('courses/' + invalid.id, 404);
    const catalog = await api('public/courses', 200, undefined, 'GET', a.slug);
    assert.ok(!catalog.data.some((course) => course.id === invalid.id));
  } finally {
    await db.course.delete({ where: { id: invalid.id } });
  }
  assert.deepEqual(await check(), before);
};
