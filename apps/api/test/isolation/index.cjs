const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readdirSync } = require('node:fs');

module.exports = async (t, app, db, jwt, secret, tenants, students, users) => {
  const { SmsService } = require('../../dist/sms/sms.service');
  t.mock.method(app.get(SmsService), 'dispatchEventSms', async () => {});
  async function fixture(i) {
    const { id: tenantId, slug } = tenants[i];
    const name = 'isolation-' + slug;
    const userId = users[i].id;
    const admin = await db.user.create({
      data: {
        tenantId,
        email: name + '@example.test',
        passwordHash: 'disabled',
        firstName: name,
        lastName: 'Admin',
        role: 'TENANT_ADMIN',
      },
    });
    const category = await db.category.create({ data: { tenantId, name } });
    const course = await db.course.create({
      data: { tenantId, name, fees: 100, categoryId: category.id },
    });
    const batch = await db.batch.create({ data: { tenantId, name, courseId: course.id } });
    const student = await db.student.update({
      where: { id: students[i].id },
      data: { batchId: batch.id, studentCode: name, guardianPhone: '01700001234' },
    });
    const staff = await db.staffProfile.create({
      data: { tenantId, userId, designation: name, baseSalary: 100 },
    });
    const payroll = await db.payroll.create({
      data: { tenantId, staffId: staff.id, month: 1, year: 2026, baseAmount: 100, netAmount: 100 },
    });
    const structure = await db.feeStructure.create({
      data: { tenantId, courseId: course.id, name, totalAmount: 100 },
    });
    const assignment = await db.studentFeeAssignment.create({
      data: { tenantId, studentId: student.id, structureId: structure.id, netPayable: 100 },
    });
    const exam = await db.exam.create({
      data: {
        tenantId,
        name,
        batchId: batch.id,
        courseId: course.id,
        date: new Date(),
        totalMarks: 100,
        passMarks: 40,
        status: 'PUBLISHED',
      },
    });
    await db.examResult.create({
      data: { tenantId, studentId: student.id, examId: exam.id, marksObtained: 85 },
    });
    return {
      tenantId,
      slug,
      name,
      userId,
      admin,
      category,
      course,
      batch,
      student,
      staff,
      payroll,
      structure,
      assignment,
      exam,
    };
  }
  t.after(async () => {
    await db.studentFeeAssignment.deleteMany({
      where: { tenantId: { in: tenants.map((x) => x.id) } },
    });
  });
  const [a, b] = await Promise.all([fixture(0), fixture(1)]);
  const token = jwt.sign(
    { sub: a.admin.id, tenantId: a.tenantId, email: a.admin.email, role: a.admin.role },
    { secret, expiresIn: '5m' },
  );
  async function api(path, status = 200, payload, method = payload ? 'POST' : 'GET', slug) {
    const headers = slug ? { 'x-tenant-slug': slug } : { authorization: 'Bearer ' + token };
    const response = await app.inject({ method, url: '/api/v1/' + path, headers, payload });
    assert.equal(
      response.statusCode,
      status,
      method + ' ' + path + ': ' + response.body.slice(0, 220),
    );
    return response.json();
  }
  for (const file of readdirSync(__dirname).sort()) {
    if (file.endsWith('.cjs') && file !== 'index.cjs')
      await t.test(file.slice(0, -4), () => require('./' + file)({ a, b, api, db }));
  }
};
