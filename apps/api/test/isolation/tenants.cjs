const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  const branding = await api('tenants/me/branding');
  assert.equal(branding.id, a.tenantId);
  await api('tenants/' + b.tenantId, 403);
  await api(
    'tenants/me/branding',
    200,
    { name: 'Renamed institution', tenantId: b.tenantId },
    'PUT',
  );
  assert.equal((await api('tenants/me/branding')).name, 'Renamed institution');
  assert.equal((await db.tenant.findUnique({ where: { id: b.tenantId } })).name, 'b');
};
