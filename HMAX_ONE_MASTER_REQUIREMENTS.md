# H-MAX ONE — Master Business Requirements

**Status:** Owner-provided master scope  
**Recorded:** 2026-12-19  
**System direction:** One integrated platform for H-MAX Coaching, H-MAX Consultancy and H-MAX Internet Cafe. Extend the existing public site and Wix/Astro fee-billing application; do not create duplicate applications or workflows.

## Business workspaces

### H-MAX Coaching

Serve Classes 1–10, primarily CBSE and BSEB. The workspace must support:

- Student enquiry, follow-up, admission and registration.
- Configurable classes, boards, batches, subjects and courses.
- Attendance, tests, marks, results and student/parent feedback.
- Configurable fee plans and academic sessions, monthly charges, collection, dues, ledger and receipts.
- A permitted study library for PDF, video, audio and MCQ material.
- Within the existing study portal, teachers/admins can upload and organize weekly test questions by class, batch, subject and week. Students can see only tests allowed for their own class/batch, attempt or download them as permitted, and view their own marks/result after checking. The owner/staff can see upload, test date, submission and result status. Do not create a separate duplicate portal.
- A student login that reveals only that student's fee, attendance, result and allowed material.
- Teacher management, attendance, salary and incentives.
- Batch-wise and monthly reports.

### H-MAX Consultancy

Support admission guidance for ITI, Polytechnic, B.Tech, B.Ed, D.El.Ed, ANM, GNM, Nursing, Paramedical, MBBS, B.Pharm, BBOSE and future courses through a configurable catalogue. The workspace must support:

- Customer enquiries, CRM, counselling notes and follow-up reminders.
- Course and college information.
- Applications, checklist-driven document handling and status tracking.
- Service charges, payments, receipts, customer ledger and conversion reports.
- Government job updates and online form-filling services.

### H-MAX Internet Cafe

This is a computer service centre, not a food cafe. Support online forms, printing, Xerox/photocopy, scanning, lamination, typing, photo and document services. The workspace must support:

- Walk-in customer registration, configurable service/rate list and job tickets.
- Pages/quantity, operator, order status, delivery, payment and pending balance.
- Receipts, daily cash collection, staff-wise work and daily business reports.

## Central management

Provide one owner dashboard with business-wise and combined views for:

- Income, expenses, cash/bank/UPI, daily collection, pending payments, ledgers and receipts.
- Monthly profit/loss and consolidated reports.
- Staff attendance, salary, incentives, tasks and performance.
- Enquiries, follow-ups, admissions and conversion.
- Notifications, reminders, audit trail, backup and restore operations.
- A separate owner-only Instagram automation page showing total posts, each post's content/preview, date/time, destination account or platform, and posting result/status. It must read from the existing automation workflow and show failed/pending posts clearly; never report a post as published without confirmation from the platform.

Financial events must retain their business, actor, date, reference and audit history. Prevent silent payment loss or duplication.

## Roles and access direction

Use separate accounts and least-privilege server-side permissions. Initial role intent:

| Role | Intended scope |
| --- | --- |
| Owner | Full access across all H-MAX businesses and consolidated reporting |
| Admin | Owner-delegated operational access across assigned businesses |
| Manager | Assigned business workspace, team operations and permitted reports |
| Accountant | Financial registers, collections, dues, receipts and permitted finance reports |
| Teacher | Assigned coaching batches, attendance, tests/results and permitted student material |
| Counsellor | Consultancy enquiries, counselling, follow-ups and assigned applications |
| Internet Cafe Operator | Cafe services, assigned orders, job status and permitted collections |
| Student | Own coaching fee, attendance, results and permitted learning material only |
| Customer | Own consultancy/application or cafe order records and payment status only |

Every protected server operation must check both the signed-in identity and the required business permission. A hidden menu item is not authorization. Use separate business permissions and own-record scoping for student/customer portals.

## Data, privacy and financial rules

- Course catalogues, service rates, fees and academic sessions are configurable. Do not hardcode one fee, course list or service rate as permanent.
- Confirmed coaching fee rule (owner, 2026-12-20): current monthly rate is ₹500 per student. From 1 April 2027, only Classes 8, 9 and 10 are ₹700/month. Classes 1–7 and Competition batch remain ₹500/month. Competition batch takes precedence if a student is also labeled with a school class. Keep each student's billing start date separate from this rate-change date. Never rewrite existing fee-ledger entries or dues when applying the new rate; historical months use the student's saved rate, and the new tier is calculated only for April 2027 onward.
- Preserve current fee-billing, waiver, rejoining and billing-settings behavior while extending it.
- Treat student, guardian, customer and application details as sensitive. Restrict access, collect only required files, document a retention period before implementing storage, and support secure deletion when approved.
- Do not change fees, salary, incentives, refunds, accounting treatment, privacy retention or live permissions without an explicit business rule and required owner approval.
- Before a live CMS schema change or migration, inspect the schema, verify a backup/restore path, and document rollback. Do not silently edit or delete existing records.

## Product and delivery expectations

- Compact, simple, mobile-friendly screens with clear loading, empty, success and error states.
- Reuse existing authentication, navigation, components and fee-billing foundations wherever sound.
- Prefer free/open-source options that meet reliability and security requirements. Do not start paid services or enable billable resources without owner approval.
- Build and test one end-to-end slice at a time. Test authorization boundaries and financial/data integrity alongside user-facing flows.
- Work on a feature branch. Do not merge into `main`, publish, change DNS or deploy to production without explicit approval.

## Current repository baseline

The repository has a single-file public site at the root and an Astro server-rendered Wix Headless fee-billing app under `fee-billing/`. Existing app functions include student registration, staff access, monthly billing, payment receipts, ledgers and a read-only audit screen. Live CMS metadata also confirms existing billing settings, waiver and rejoining collections. The detailed audit and phased delivery plan are in [HMAX_ONE_AUDIT_ROADMAP.md](HMAX_ONE_AUDIT_ROADMAP.md).
