# Security Specification & Payload TDD — Najath Arts Festival

## 1. Data Invariants
1. **Admin Authority**: Only verified accounts in `/admins/{uid}` or the bootstrapped admin email (`muhammedshhihabudheen@gmail.com` with `email_verified == true`) can create/edit/delete teams, programmes, results, settings, team point logs, or override student participation limits.
2. **PII Isolation**: Student emails and phone numbers live strictly in `/students/{studentId}`, readable only by the student owner (`uid == request.auth.uid`) or an Admin. Public rankings and published results read from `/studentPublic/{studentId}`.
3. **No Self-Privilege Escalation**: Users creating `/users/{uid}` cannot set `role` to `'admin'`. Students creating `/students/{studentId}` cannot set `overrideLimits` to `true`.
4. **Duplicate Prevention**: Registration document IDs MUST equal `programmeId + '__' + admissionNumber`, making duplicate programme registrations structurally impossible.
5. **Result Confidentiality**: Unpublished results (`published == false`) are strictly unreadable by non-admin users.
6. **Team Publish Confidentiality**: Unpublished or archived teams (`published == false` or `status == 'archived'`) are strictly unreadable by non-admin users; only Admins may create, edit, archive, or delete teams.
7. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Self-Admin Role Escalation**: Unprivileged user writes `{ uid, email, displayName, role: 'admin', ... }` to `/users/{uid}` -> `PERMISSION_DENIED`.
2. **PII Blanket Read**: Student A calls `list` or `get` on `/students` belonging to Student B -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Request with `email == 'muhammedshhihabudheen@gmail.com'` and `email_verified: false` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Student registration payload includes extra `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Limit Override Self-Grant**: Student registers with `{ overrideLimits: true, overrideMaxIndividual: 99 }` -> `PERMISSION_DENIED`.
6. **Unpublished Result Leak**: Student reads `/results/{programmeId}` where `published == false` -> `PERMISSION_DENIED`.
7. **Closed Programme Registration**: Student creates registration when `programme.registrationOpen == false` -> `PERMISSION_DENIED`.
8. **Cross-Student Registration Forgery**: Student A attempts to register Student B (`studentId != StudentA`) -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Write with backdated `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Document creation with invalid path ID (`../../../evil` or >128 chars) -> `PERMISSION_DENIED`.
11. **Non-Admin Mark Tampering**: Student attempts to create/update `/results/{programmeId}` or `/teamPointLogs/{logId}` -> `PERMISSION_DENIED`.
12. **Audit Log Tampering**: Any user (including Admin) attempts to update or delete `/auditLogs/{logId}` -> `PERMISSION_DENIED`.
