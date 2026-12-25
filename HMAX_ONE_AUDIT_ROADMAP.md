# H-MAX ONE repository audit and roadmap

**Audit date:** 2026-12-19  
**Workspace:** `C:\Users\user\Documents\GitHub\hmax-website`  
**Branch:** `codex/hmax-one-manager` (tracks `origin/codex/hmax-one-manager`)  
**Scope:** Repository, tracked app/configuration, branch history, local checks, and a read-only Wix site/CMS schema inventory. No collection items or production settings were changed.

## Current verified position

- GitHub remote `origin` is `https://github.com/consulthmax/hmax-website.git`. A fresh fetch of `codex/hmax-one-manager` succeeded; local and remote both point to `8b875a6` and are even. The local worktree was clean before this audit update.
- Local `main` is at `69a45d0`; the feature branch is 65 commits ahead and has no commits absent from the feature branch's ancestry. Do not merge this branch into `main` without review and owner approval.
- No Wix release, production deployment, paid service, or new CMS write was performed during this audit. Existing earlier additive schema work is documented below.
- The application builds locally and the current unit suite has 31 checks; authenticated live-user flows and current production records have not been used as test data.

## Full system status

| Area | Current state | Main remaining work |
| --- | --- | --- |
| Public website | Existing responsive one-page marketing site at repository root | Confirm ownership/deployment relationship to the Wix app; preserve current site behaviour |
| Coaching fees | Student register, monthly billing, payment receipts, student ledger, current dues display, fee policy and reconciliation exist locally | Validate end-to-end in a safe preview with a dedicated test account; design a controlled opening-balance process if current dues are not already in the ledger; improve pagination for long payment histories |
| Coaching attendance | Batch-scoped staff access, attendance and monthly summary exist; `HmaxAttendance` was added earlier | Verify signed-in teacher flow; a unique attendance-key index is not configured, and schema changes are waiting for a backup-retention path |
| Student portal | Own-record fee and attendance route exists; unauthenticated access is blocked | Authenticated own-account test is pending; study material and results panels are placeholders |
| Study material and weekly tests | Requirement is recorded only | Add uploads, class/batch access, weekly questions, submission and results in the existing portal after safe storage and backup design |
| Consultancy | Requirement only; no CRM/application routes found | Enquiry, follow-up, counselling, application and document/payment workflows |
| Internet Cafe | Requirement only; no service/job-ticket routes found | Service rates, orders, job status, collection and daily close |
| Shared management | Current owner dashboard is fee-oriented; staff roles exist | Business separation, staff attendance/payroll/tasks, expenses, cash/bank/UPI and consolidated reports |
| Instagram automation | No automation code or post records found in this repository | Locate the existing automation before planning its owner-only report integration; do not duplicate it |

## Security and delivery risks

- Financial and staff routes check member identity and server-side permissions; mutation routes use the shared same-origin JSON guard. Multi-collection payment writes are sequential and retry-aware, not transactionally atomic. Simultaneous duplicate requests still need uniqueness/locking support before race-safe claims are made.
- Student and guardian contact fields, payment notes/references and some request text are marked unencrypted in the Wix CMS schema inventory. No student/payment values were opened during this audit. Review this before adding document storage or changing retention.
- Three manual Wix CMS backup slots were already occupied. Do not add a collection, field or index until the owner selects a safe backup-retention approach and the chosen backup is confirmed ready.
- No current live student/fee data was imported or rewritten. Existing dues can only be relied on if they are already represented in `HmaxFeeLedger`; verify against the owner's current register before any bulk backfill.

The owner's complete business scope and operating constraints are recorded in [HMAX_ONE_MASTER_REQUIREMENTS.md](HMAX_ONE_MASTER_REQUIREMENTS.md).

## Audit findings

### Application and runtime

- The root `index.html` is the existing single-file public H-MAX coaching/consultancy website. Preserve its routes, content and behavior while expanding the platform.
- `fee-billing/` is an Astro 7 server-rendered Wix Headless app using the Wix Astro hosting adapter, Wix Data CMS, Wix Members and React islands. Its `wix.config.json` identifies a Wix app and site. This establishes intended hosting, but does not prove the live site's current deployment or settings.
- The two applications currently live in one repository but have separate entry points. No evidence in tracked files proves that the public site and management workspace share authentication, deployment, or data.

### Existing features and reusable code

- Public website: responsive coaching/consultancy marketing page in the root `index.html`.
- Fee billing workspace: overview/dashboard, member login/account UI, student register, staff access, monthly billing, payment register, printable receipts, student ledger, and a read-only audit screen.
- Shared code includes `SiteLayout.astro`, global styles, Wix SDK/auth seam, Wix CMS data helpers, member session helpers, and reusable money/phone utilities.
- No consultancy CRM, internet-cafe order flow, staff attendance/payroll, learning library, student self-service records, or consolidated business reporting was found in the tracked app routes.

### Data and migration approach

- Business records use Wix Data CMS. The live site has 14 collections: six referenced by current routes (`HmaxStudents`, `HmaxStaffRoles`, `HmaxFeeLedger`, `HmaxBillingRuns`, `HmaxPayments`, `HmaxAuditLogs`), three existing H-MAX collections (`HmaxSystemSettings`, `HmaxWaiverRequests`, `HmaxRejoiningRequests`), and five Wix app collections (`Locations`, `Members/Badges`, `Members/FullData`, `Members/PrivateMembersData`, `Members/PublicData`). Reuse the existing billing settings, waiver and rejoining collections; do not create duplicate workflows or collections.
- The three existing H-MAX collections are Native collections with ADMIN read/insert/update/remove permissions. Billing settings have `settingKey`, `settingValue`, `description`, `updatedAt`, `updatedBy`; waiver/rejoining collections have request number, student code/name, amounts, reason/status and decision fields. Their current app workflows need a code review before extending them.
- The six route-backed collections are Native and also have ADMIN read/insert/update/remove permissions. The API checks active staff roles before elevated data access. Wix's `allowedDataPermissions` indicated what the connected admin may do; it does not describe visitor permissions.
- No tracked SQL schema or migration files exist. The Wix site's regional settings are Asia/Kolkata and INR. Site context matched the configured site ID and reported it published on a Free plan; no deploy or release was run.
- CMS schema marks student and guardian phone fields, free-form notes, payment references/notes and request reasons as `encrypted: false`. No student, payment or customer values were read; only an aggregate staff-role summary was inspected. Encryption/retention changes need compatibility and privacy review before schema changes.
- Existing code applies server-side elevated Wix Data access after checking the current Wix member against the staff-role collection. Financial writes span multiple collection inserts and therefore are not a database transaction.

### Authentication, authorization and security

- Wix Members provides sign-in/session identity. Protected server routes look up an active role in `HmaxStaffRoles`; access is generally checked per route. `HmaxStaffRoles.assignedPermissions` is written on staff creation, but the reviewed routes primarily authorize using role names, so granular permissions are not yet the enforcement model.
- A read-only aggregate of `HmaxStaffRoles` found one active `owner` entry with the `ALL` permission tag; no member IDs were returned. The staff API assigns permission tags to newly created roles: accountant (`VIEW_STUDENTS`, `VIEW_LEDGER`, `RECORD_PAYMENTS`), manager (`VIEW_STUDENTS`, `VIEW_REPORTS`), teacher (`VIEW_OWN_BATCH`), student (`VIEW_OWN_RECORDS`) and admin (the four `MANAGE_*` tags). No non-owner staff are currently recorded, so the future mapping can be designed without changing an existing staff account.
- Mutating student, staff, payment and billing routes now use a shared same-origin JSON request guard before authorization and elevated writes. `astro.config.mjs` sets `security.checkOrigin: false`, so this explicit guard is the CSRF boundary for these endpoints.
- Important integrity risk: `POST /api/payments` inserts a ledger row, payment row and audit row sequentially. A failure between writes can leave a partial payment record. There is no reconciliation workflow or idempotency key in the request. Monthly billing has deterministic transaction codes and interrupted-run recovery, but its ledger/run/audit writes are also not atomic.
- Audit entries are created for student creation, staff access grants, payments and monthly billing; completeness and tamper resistance need review before treating the log as a full financial audit trail.
- Sensitive student data is returned only from authorized routes in the reviewed implementation. CMS permissions are ADMIN-only. Retention, export and deletion workflows remain unverified.
- No secrets were found in the tracked configuration reviewed; local Wix environment and production secrets were not inspected.

### Branch state and delivery checks

- Worktree was clean at audit start. Current branch is `codex/hmax-one-manager` at `96c8f4d`, tracking its same-named origin branch.
- `main` is at `69a45d0`. The current branch contains the fee-billing foundation and its subsequent work, plus the manager instructions. `origin/development/fee-billing` is at `5252e3a`; current `HEAD` includes that history and is exactly one commit ahead of it (`AGENTS.md`). Do not merge the fee-billing branch blindly; inspect its already-integrated history and validate before any future merge.
- At audit start, no `node_modules` directory or npm executable was available. Node is available (`v24.22.3`); the existing `package-lock.json` is canonical. Wix CLI rejects pnpm, so a temporary npm CLI was used for local build validation. Normal setup uses `npm ci`.
- Wix CMS metadata was read through the connected site context; only one aggregate active-owner role summary was read. Backup/restore options and production deployment were not inspected.

### Progress after the initial audit

- The existing npm lockfile was converted temporarily to install dependencies with the available pnpm runtime. The repository continues to use its original `package-lock.json` as the canonical dependency lock; no second lockfile is retained.
- A temporary npm CLI was used to run the declared `npm run build` command. Build passed with build-only placeholder Wix environment values. Real Wix IDs/secrets were not read or changed; a build against the authorized local Wix environment remains unverified.
- Added a shared same-origin JSON request guard to student, staff, payment and billing mutation routes, plus tests for missing/invalid/cross-origin requests and content-type checks.
- Centralized staff-role normalization and allow-list checks across all protected server API routes without changing their existing role allow-lists.
- The master requirement now defines the business roles and least-privilege intent. Current API routes now enforce assigned permissions within each role's maximum capability set; new staff records receive the documented default permissions. Owner `ALL` access remains valid. Consultancy/cafe capabilities will be introduced with those modules, not granted to current coaching routes.
- Latest verification after permission enforcement: 8/8 unit tests pass, `tsc --noEmit` passes, and `git diff --check` passes. The Wix CLI wrapper could not start because it did not detect a supported npm/yarn package manager; invoking the configured Astro build directly with placeholder-only local environment values succeeded.
- Added a permission-protected, read-only payment reconciliation endpoint and a control on the existing payment screen. It compares payment-register receipts with fee-ledger entries for missing/mismatched/duplicate references and ledger-only entries. It stops when either collection exceeds the 1,000-record review limit and never repairs or changes financial records. Ten unit tests and the TypeScript check pass; Wix build still needs a supported local package-manager setup.
- Payment posting now uses a per-form retry key stored in the existing fee-ledger `transactionCode` field. It creates the ledger entry first, then the payment register row and audit entry. Retrying an interrupted submission finds the same ledger reference and resumes missing steps instead of recording a second payment. This provides sequential retry recovery without a collection schema change; Wix CMS does not provide an atomic cross-collection transaction here, so simultaneous duplicate requests still require a unique constraint or server-side lock before they can be claimed as fully race-proof.
- Latest full local validation: 10/10 unit tests pass, `tsc --noEmit` passes, and direct `astro build` succeeds with build-only placeholder values. Build artifacts and temporary local config were removed. The Wix CLI wrapper still needs a supported npm/yarn runtime for wrapper-specific validation.
- The coaching student register now pages through 100-record slices using Wix Data query skip, shows page navigation and clarifies that text search applies to the current page. The API caps offsets at 10,000 and reports when additional records exist beyond that safe navigation boundary. This avoids silently limiting the register to its first 100 students without introducing schema changes.
- A manual CMS backup was created and visibly confirmed on Dec 20, 2026 at 11:50 AM. The additive `HmaxAttendance` collection was then created with nine documented fields and ADMIN-only collection permissions. On-demand backups were verified READY before adding optional `studentCode` and `assignedBatches` fields to the existing ADMIN-only `HmaxStaffRoles` collection. No student account links or attendance records were created. The attendance API/UI and student portal slice are implemented locally; 20 unit tests, TypeScript check and Astro build passed. A Wix preview for the student portal rendered earlier with an unauthenticated sign-in prompt. The latest preview upload for teacher batch assignment was blocked by sandbox network `EACCES` to `manage.wix.com`; no new preview was created. A read-only index check found only Wix system indexes; unique `attendanceKey` indexing is not configured, so simultaneous first writes could race. No production release was performed.
- Added `npm test` and `npm run typecheck` commands and local setup instructions. Latest unit tests (25/25), TypeScript check and local Wix build passed.
- Teacher batch-scoped access is now stored in the existing staff record and enforced by both attendance APIs. The staff screen allows selecting only existing active student batches; the server validates that assignment and rejects out-of-batch attendance writes. Managers retain view-only attendance access; admins can manage attendance.
- Staff management now includes an audited teacher batch reassignment action. Clearing all selected batches immediately removes teacher attendance access; only active teacher staff records can be changed, and the server revalidates every selected batch.
- Removed the hardcoded ₹700 and April 2027 defaults from the dashboard/student form. Both now read the existing `DEFAULT_MONTHLY_FEE` and `DEFAULT_FEE_EFFECTIVE_FROM` values through a permission-checked, read-only API. A student-specific fee/date override remains available; invalid or missing central settings show a prompt instead of an invented fallback.
- Owner has now confirmed the coaching fee schedule: ₹500/month currently; from 1 April 2027, ₹700 for Classes 8–10 only, while Classes 1–7 and Competition remain ₹500. Billing applies the rate by month and student class, leaves historical ledger entries and dues untouched, and keeps each student's billing start date separate. No student records or balances were bulk edited.
- Fee workflow follow-up: payment and student-ledger dropdowns now page through the student register instead of silently showing only its first 100 records. If the register exceeds the safe 10,000-record navigation boundary, the UI reports the limit rather than presenting a partial list as complete. Latest checks: 29/29 tests, TypeScript check and Astro build pass. No Wix student, payment or ledger data was changed.
- Payment entry now displays the selected student's current outstanding balance from the existing protected fee-ledger endpoint, including clear loading and error text. This is read-only and does not change the saved balance or constrain partial payment amounts. Latest checks after this UI change: 29/29 tests, TypeScript check and Astro build pass. No live CMS values changed.
- Receipt integrity follow-up: payment reconciliation now compares payment date as well as receipt number, student and amount. Receipt lookup stops if the same receipt number appears more than once instead of silently printing the first match. Latest verification: 30/30 tests, TypeScript check and Astro build pass. Checks were local; live customer/payment records were not read or changed.
- Fee display follow-up: student register and student portal now calculate the current monthly rate using the same saved fee policy as billing, including the April 2027 class change. If the private fee settings cannot be read, the screen says so instead of showing a misleading saved amount. The student's saved starting fee and old ledger remain untouched.
- Added a month-wise, batch-wise attendance summary from the existing `HmaxAttendance` collection. It returns counts by PRESENT/ABSENT/LATE/EXCUSED, omits student identifiers, rejects duplicate/invalid rows, and stops rather than showing partial totals above 1,000 rows. Teachers see only their assigned batches. No new CMS schema was needed. The collection inventory has no assessment/results collection, and the site's three on-demand backup slots are full; avoid a results schema write until an owner-approved backup-retention path is available.
- No repository source test existed before this work. Wix CMS schema received additive optional fields only; no Wix item values or student records were changed. No production release or paid service was used. Build output is local; ignored `node_modules` remain.

## Development roadmap

Priorities follow the repository instructions and known dependencies. Each slice should retain the existing marketing site and fee-billing behavior.

1. **Close the repository/deployment audit.** The live Wix site and collection metadata are now inspected read-only. Confirm how the root public site relates to the Wix app and verify backup/restore options before any schema work.
2. **Harden shared access and financial integrity.** Shared CSRF/content-type and permission checks cover current protected routes. Role defaults are least-privilege and constrained by stored tags. Read-only payment/ledger reconciliation and sequential retry recovery are implemented. Confirm CMS uniqueness/locking support and backup/rollback before claiming race-safe idempotency or making schema changes. Preserve current waiver, rejoining and billing-settings data/workflows.
3. **Owner dashboard and shared foundation.** Extend existing dashboard/navigation and CMS model for business separation, staff profiles, tasks/attendance, CRM, finance and audit coverage. Add fields/collections only after schema inventory, backup and rollback notes.
4. **Coaching vertical slice.** Student register pagination and role-gated attendance are implemented. The student portal reads only the one active student record linked to the signed-in student role, including fee ledger and attendance. Its study-material and results areas are currently placeholders, not working upload/library features. Next, extend this same portal with staff uploads and student access to study files and weekly tests, organized by class, batch, subject and week; add submissions/marks with own-student access checks. No separate portal.
5. **Consultancy vertical slice.** Add configurable service/course catalogue, leads, follow-ups, applications/checklists and customer ledger using the shared authorization and finance foundations.
6. **Internet Cafe vertical slice.** Add service/rate catalogue, job tickets, quantity/page count, status, operator, payments/balance and daily closing; keep document handling minimal and access-controlled.
7. **Consolidated reports and operations.** Add business-wise/consolidated reports, backup/restore procedures, retention controls, responsive/accessibility polish and operational documentation. Add a separate owner-only Instagram automation report page that reads the existing automation's post records and displays total posts, content, destination and confirmed status. Repository search currently found no Instagram automation code or post data model, so integration must be mapped to the existing workflow before implementation; do not invent a second posting automation.

## Safe next work and approval gates

- Safe immediately: documentation, code review, local reversible UI/server changes, and non-production checks that do not alter Wix data or publish the app. Live Wix collection/index changes require a separate approved change because they modify production-side CMS schema.
- Owner approval remains required for production release, merging into `main`, paid services, irreversible data changes, changing fee/payroll/refund/accounting rules, or decisions about sensitive-document retention that cannot be inferred.
- Before any CMS schema mutation, document the live schema, backup, migration and rollback path. Do not seed or modify the live site as part of this repository audit.

