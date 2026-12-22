# v1.4.7 Production RC — Clinical Label & Release Safety
Base: main 9d70be387b0a746126875b336b1fd3aa159cfc5e (tree 89706b84a81607c42e345a0fa0cb32b0f9bc87bb).
This is an isolated code-only correction, not a production release or clinical approval.
The prior PEDIATRIC-ADIME-STAGING and PEDIATRIC-REKAP-STAGING documents describe the historical staging scope; the RC also contains a separate controlled clinical production mode.

## Defect and correction
The anthropometry helper previously prefixed successful notes with "Data fiktif staging." irrespective of the assessment mode. The prefix could be shown in the browser, captured in the server snapshot, projected into spreadsheet source documentation, and printed/exported.

- New clinical-mode anthropometry notes use "Dokumentasi mode klinis.".
- New UAT notes retain "Data fiktif staging."; warnings for unavailable anthropometry also carry the correct mode label.
- Server derives the mode from existing verified environment and clinical/fictional confirmation; an input field claiming an alternative mode cannot override this. Browser preview uses its existing exact-origin/verified-page gate. Neither gate nor permission is modified.
- Excel's existing "Data UAT" field explicitly shows "Tidak" for a stored clinical record, "Ya" for UAT. No new schema/column.
- Reports/exports use stored snapshot text. Old records (including missing workflow marker) remain untouched; they are not migrated, recomputed, or relabelled. If a historical clinical record with inconsistent wording is ever identified, review separately; do not rewrite automatically.
- No formula coefficient, LMS, growth table, Z-score, threshold, unit, validation, API permission, encryption, registry, session, data binding, migration or NCP Care Pro change. Generated pages and service-worker release hash are rebuilt deterministically.

## Verification and remaining gates
- 513 automated tests pass, including five new regression tests (pure mode labels, actual browser preview DOM mock, Excel projection, report/PDF render projection, mock Sheets save/history and forged mode input).
- Separate 1,728-case synthetic comparison with the prior code checks all non-note anthropometry output fields for both clinical and UAT modes. This is not independent clinical validation.
- No patient data or live spreadsheet/database reads or writes in these tests.
- Actual Cloudflare dry-run in Codespaces, clinical review by the responsible nutrition service, complete backup and rollback readiness still required. Do not mark the release clinically approved or deploy based on this patch alone.
