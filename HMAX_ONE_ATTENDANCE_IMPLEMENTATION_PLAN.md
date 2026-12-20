# H-MAX ONE Coaching Attendance — implementation plan

**Status:** Prepared; Wix CMS collection creation is blocked on owner-confirmed manual backup.
**Scope:** Add a secure daily attendance register to the existing fee-billing app. No attendance collection or live data has been created.

## Planned data model

Create one native Wix CMS collection named `HmaxAttendance` with ADMIN-only read/insert/update/remove permissions. All route operations will still use server-side staff permission checks before elevated Wix Data calls.

| Field | Type | Purpose |
| --- | --- | --- |
| `attendanceKey` | TEXT | Deterministic key from student ID and date to prevent ordinary retry duplicates |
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

1. Owner confirms a fresh CMS backup exists before a schema change. Wix's manual backup history and current count must be checked in the dashboard because the read-only site context does not expose them.
2. Add the collection, then verify the collection ID, fields and ADMIN-only permissions through a read-only schema check.
3. Deploy only to the existing feature branch/local preview first. Do not publish the Wix app.
4. Run route-level checks against a non-production/test context if available. Do not seed attendance into the live CMS as a test.
5. If code validation fails, revert the code and leave the empty collection in place. Do not delete the collection or restore a CMS backup as an automatic rollback; either action could affect data and needs explicit owner approval.

## Manual step required

In the H-MAX Fee Billing System site's Wix Dashboard, open **CMS → More Actions → Backups**. Check the latest backup and manual-backup count. Create a new manual backup if fewer than three manual backups exist, then report its timestamp to the AI Manager. If three already exist, do not create another until the owner decides whether replacing the oldest is acceptable. Do not perform a restore.

Wix states that manual CMS backups capture collection content, fields, structure, settings and named views; restoring selected collections overrides changes made after that backup. Manual backup capacity is three, and an additional backup replaces the oldest. See [Wix CMS collection backups](https://support.wix.com/en/article/cms-formerly-content-manager-backing-up-your-collections).
