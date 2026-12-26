const assert = require('node:assert/strict');

module.exports = async ({ a, b, api, db }) => {
  await api('exams/' + b.exam.id, 404);
  assert.equal((await api('exams/' + a.exam.id)).id, a.exam.id);
  await api('exams', 400, {
    batchId: a.batch.id,
    courseId: b.course.id,
    date: '2026-01-11',
    totalMarks: 100,
    passMarks: 40,
    name: 'Foreign',
  });
  await api(
    'exams/' + a.exam.id + '/results',
    400,
    { results: [{ studentId: b.student.id, marksObtained: 95 }] },
    'PUT',
  );
  await api(
    'exams/' + a.exam.id + '/results',
    200,
    { results: [{ studentId: a.student.id, marksObtained: 86 }] },
    'PUT',
  );
  assert.equal(await db.examResult.count({ where: { examId: a.exam.id } }), 1);
};
