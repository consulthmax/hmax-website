# H-MAX ONE Coaching Student Portal — implementation notes

**Status:** Student account linking and a private fee/attendance view are implemented locally. Code is not released to production. No student account was linked or student data written during development.

## Data and access design

- The existing ADMIN-only `HmaxStaffRoles` collection now has an optional TEXT field `studentCode`. Student logins use the existing role record; this avoids a duplicate student master or a second account-link collection.
- The student portal requires an active Wix member role of `student`, the stored `VIEW_OWN_RECORDS` permission, and a valid linked `studentCode` on that role record.
- The server resolves exactly one active `HmaxStudents` record by that code, then reads only fee ledger and attendance entries for the same code. It never accepts a student ID from the browser request.
- Collection read/write/remove/insert permissions remain `ADMIN`. Data queries use server-side elevated access after the caller and link are verified.
- The staff access screen requires an existing exact Student ID when granting student access. It rejects missing/inactive students and active duplicate student links. The operation is audited.
- Student results and digital materials are not exposed yet; the portal labels those modules as unavailable until their own permissions and storage workflows are implemented.

## Backup and rollback

- Before adding the field, an on-demand backup was created and verified `READY`: Dec 20, 2026 2:16 PM IST. One prior on-demand backup existed; no older backup was replaced.
- The field is optional and additive. If the app code is rolled back, leave the field in place; do not remove it after any account link has been entered. No links exist yet.
- No collection permissions or existing item values were changed.

## Verification

- Unit tests cover Student ID normalization, permission/link checks and safe fee-balance math.
- Live student-member authentication and data paths require a deliberately linked student account and are not exercised with real student records during development.
- Latest verification: 18 unit tests passed, TypeScript check passed, Astro build passed, and the Wix preview `/my-learning` route rendered successfully. An unauthenticated visit showed only the sign-in prompt. The authenticated student data path still needs a test account deliberately linked to a student; no live student records were used. No production release is part of this change.
