SELECT q.id, q.status, q."doctorId", q."hospitalId", p."firstName", u.username AS doctor_username
FROM "QueueEntry" q
JOIN "Patient" p ON q."patientId" = p.id
LEFT JOIN "User" u ON q."doctorId" = u.id
ORDER BY q."createdAt" DESC
LIMIT 5;
