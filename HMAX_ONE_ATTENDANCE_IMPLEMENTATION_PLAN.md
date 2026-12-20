# H-MAX ONE Coaching Attendance — implementation plan

**Status:** Implemented in the feature branch; local tests, TypeScript and Astro build pass. Wix collection read/write integration has not been exercised with staff accounts, and the feature has not been deployed.
**Scope:** Add a secure daily attendance register to the existing fee-billing app. No attendance item records have been created.

## Planned data model

One native Wix CMS collection named `HmaxAttendance` is now present with ADMIN-only read/insert/update/remove permissions. All app route operations use server-side staff permission checks before elevated Wix Data calls.

| Field | Type | Purpose |
| --- | --- | --- |
| `attendanceKey` | TEXT | Deterministic key from student ID and date, checked by the application before a write |
| `studentCode` | TEXT | Link to the existing H-MAX student master record |
| `studentName` | TEXT | Snapshot for stable register/report display |
| `className` | TEXT | Snapshot of the student's class on the attendance date |
| `batchName` | TEXT | Snapshot of the student's batch on the attendance date |
| `attendanceDate` | DATE | Coaching attendance date in Asia/Kolkata business context |
| `status` | TEXT | `PRESENT`, `ABSENT`, `LATE` or `EXCUSED` |
| `markedBy` | TEXT | Authorized Wix member ID that recorded the mark |
| `markedAt` | DATETIME | Audit timestamp for the last mark operation |

The first vertical slice will support owner/admin/manager/teacher access as appropriate, with attendance read/write permissions checked server-side. Accountant access will not include attendance. Each student/date has one daily status; changing it creates an audit event. No free-form notes or customer documents are stored.

## Safe rollout and rollback

1. Before the teacher assignment field, a fresh on-demand CMS backup was confirmed READY (Dec 20, 2026, 2:45 PM IST; `f0fc3578-61f0-434a-a959-f53dcaf081c4`). Three on-demand backups are now present, Wix's documented maximum; check the list before requesting another.
2. Add the collection, then verify the collection ID, fields and ADMIN-only permissions through a read-only schema check.
3. Deploy only to the existing feature branch/local preview first. Do not publish the Wix app.
4. Run route-level checks against a non-production/test context if available. Do not seed attendance into the live CMS as a test.
5. If code validation fails, revert the code and leave the empty collection in place. Do not delete the collection or restore a CMS backup as an automatic rollback; either action could affect data and needs explicit owner approval.

## Implemented vertical slice

- Added `/attendance` with date, batch and student filters, status editing, roster search, and a bulk mark-shown-present action.
- Added GET/POST `/api/attendance`, with server-side staff permissions, same-origin JSON checks, active-student validation, a 500-row request bound, and audit entries in `HmaxAuditLogs`.
- Save retries reuse the same request key so interrupted operations can resume. Attendance items are upserted by deterministic key; conflicting duplicate rows are rejected for manual reconciliation.
- Admin can manage attendance, managers can view it, and teachers can view/mark only students in server-stored `assignedBatches`. Staff creation requires one to twenty active batch names and the API checks every posted student against the assignment. No attendance records or student data were created as tests.
- Read-only Wix index check found only system indexes. A unique index on `attendanceKey` is not configured, so simultaneous first-time writes could still race. Creating a Wix index would change live CMS schema; leave this for an approved live change. Current duplicate handling is application-level only.
- Local verification: 23 Node tests passed, `tsc --noEmit` passed, and `astro build` passed using the existing local Wix environment. The latest `wix preview` upload was blocked by sandbox network EACCES to `manage.wix.com`; no preview was created for this iteration. No release or production deployment ran.
- The additive staff schema field was read back successfully with `ADMIN` collection permissions unchanged. Live teacher/student authentication and attendance item writes remain unverified; no records were seeded.
- Added a private month summary endpoint and responsive report screen using the existing attendance collection. It groups counts by batch and status, does not return student identifiers, and reuses server-side teacher batch authorization.
- Added an owner/admin control to update active teacher batch assignments. The server validates the full assignment against current active student batches and audits changes; removing every batch stops teacher attendance access.

## Backup checkpoint completed

The H-MAX Fee Billing System Wix Dashboard confirmed and created a manual backup at **Dec 20, 2026 11:50 AM**. The page showed one preceding automatic backup, and the new manual backup was listed successfully. No restore was run.

Wix states that manual CMS backups capture collection content, fields, structure, settings and named views; restoring selected collections overrides changes made after that backup. Manual backup capacity is three, and an additional backup replaces the oldest. See [Wix CMS collection backups](https://support.wix.com/en/article/cms-formerly-content-manager-backing-up-your-collections).
