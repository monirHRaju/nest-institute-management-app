-- Read-only deployment check. Investigate every returned relationship before rollout.
-- A session mismatch can also indicate a user reassignment. Never move data automatically.
SELECT * FROM (
  SELECT 'Session.user' AS relation, count(*) AS mismatches
  FROM "sessions" child JOIN "users" parent ON child."userId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Course.category' AS relation, count(*) AS mismatches
  FROM "courses" child JOIN "categories" parent ON child."categoryId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Batch.instructor' AS relation, count(*) AS mismatches
  FROM "batches" child JOIN "users" parent ON child."instructorId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Batch.course' AS relation, count(*) AS mismatches
  FROM "batches" child JOIN "courses" parent ON child."courseId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'AdmissionApplication.course' AS relation, count(*) AS mismatches
  FROM "admission_applications" child JOIN "courses" parent ON child."courseId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Student.user' AS relation, count(*) AS mismatches
  FROM "students" child JOIN "users" parent ON child."userId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Student.batch' AS relation, count(*) AS mismatches
  FROM "students" child JOIN "batches" parent ON child."batchId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'AttendanceRecord.student' AS relation, count(*) AS mismatches
  FROM "attendance_records" child JOIN "students" parent ON child."studentId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'AttendanceRecord.batch' AS relation, count(*) AS mismatches
  FROM "attendance_records" child JOIN "batches" parent ON child."batchId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'AttendanceRecord.markedBy' AS relation, count(*) AS mismatches
  FROM "attendance_records" child JOIN "users" parent ON child."markedById" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'FeeStructure.course' AS relation, count(*) AS mismatches
  FROM "fee_structures" child JOIN "courses" parent ON child."courseId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Discount.student' AS relation, count(*) AS mismatches
  FROM "discounts" child JOIN "students" parent ON child."studentId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Discount.approvedBy' AS relation, count(*) AS mismatches
  FROM "discounts" child JOIN "users" parent ON child."approvedById" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'StudentFeeAssignment.student' AS relation, count(*) AS mismatches
  FROM "student_fee_assignments" child JOIN "students" parent ON child."studentId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'StudentFeeAssignment.structure' AS relation, count(*) AS mismatches
  FROM "student_fee_assignments" child JOIN "fee_structures" parent ON child."structureId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'StudentFeeAssignment.discount' AS relation, count(*) AS mismatches
  FROM "student_fee_assignments" child JOIN "discounts" parent ON child."discountId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'FeeInvoice.student' AS relation, count(*) AS mismatches
  FROM "fee_invoices" child JOIN "students" parent ON child."studentId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'FeeInvoice.assignment' AS relation, count(*) AS mismatches
  FROM "fee_invoices" child JOIN "student_fee_assignments" parent ON child."assignmentId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'PaymentCheckout.invoice' AS relation, count(*) AS mismatches
  FROM "payment_checkouts" child JOIN "fee_invoices" parent ON child."invoiceId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Payment.invoice' AS relation, count(*) AS mismatches
  FROM "payments" child JOIN "fee_invoices" parent ON child."invoiceId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Payment.receivedBy' AS relation, count(*) AS mismatches
  FROM "payments" child JOIN "users" parent ON child."receivedById" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Expense.createdBy' AS relation, count(*) AS mismatches
  FROM "expenses" child JOIN "users" parent ON child."createdById" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'SmsReminderLog.invoice' AS relation, count(*) AS mismatches
  FROM "sms_reminder_logs" child JOIN "fee_invoices" parent ON child."invoiceId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'StaffProfile.user' AS relation, count(*) AS mismatches
  FROM "staff_profiles" child JOIN "users" parent ON child."userId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Payroll.staff' AS relation, count(*) AS mismatches
  FROM "payrolls" child JOIN "staff_profiles" parent ON child."staffId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Payroll.expense' AS relation, count(*) AS mismatches
  FROM "payrolls" child JOIN "expenses" parent ON child."expenseId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Exam.batch' AS relation, count(*) AS mismatches
  FROM "exams" child JOIN "batches" parent ON child."batchId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Exam.course' AS relation, count(*) AS mismatches
  FROM "exams" child JOIN "courses" parent ON child."courseId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'ExamResult.exam' AS relation, count(*) AS mismatches
  FROM "exam_results" child JOIN "exams" parent ON child."examId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'ExamResult.student' AS relation, count(*) AS mismatches
  FROM "exam_results" child JOIN "students" parent ON child."studentId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'ExamResult.enteredBy' AS relation, count(*) AS mismatches
  FROM "exam_results" child JOIN "users" parent ON child."enteredById" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
  UNION ALL
  SELECT 'Notification.user' AS relation, count(*) AS mismatches
  FROM "notifications" child JOIN "users" parent ON child."userId" = parent.id
  WHERE child."tenantId" IS DISTINCT FROM parent."tenantId"
) checks WHERE mismatches > 0 ORDER BY relation;
