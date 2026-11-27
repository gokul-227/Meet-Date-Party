# Pairly phased implementation plan

The supplied `../match_making.md` is the requirements baseline. All project work remains inside `match-making/`; unrelated repositories and the personal Tinder account are preserved. Status follows evidence, not file counts.

| Phase | Required gate | Current evidence/status |
|---|---|---|
| 0 Environment | Runtime, browser, REA, database verified | Verified scoped REA doctor/MCP browser calls and initial database migration; runtime helper machine-specific |
| 1 Research | Observable product inventory; unknowns explicit | Read-only available surfaces documented; unobservable engagement/mobile/backend behavior remains unknown |
| 2 Product | Original identity and full independent scope | Original brand/screens implemented; desktop/mobile browser journeys and automated accessibility verified |
| 3 Architecture | Schema, API and authorization/transactions | Migration, architecture/docs and22/22 backend checks verified locally |
| 4 Foundation | Running frontend/API/PostgreSQL | Database, production SPA/API and non-root container smoke verified locally |
| 5 Frontend | Responsive connected product screens | Connected responsive screens verified by5/5 browser journeys;17axe screen checks zero violations |
| 6 Backend | Persistent authenticated validated services | Implemented;22/22 backend checks passed |
| 7 Matching | Mutual preference feed and atomic unique match | Concurrent mutual-match, eligibility/exclusion and authorization tests passed |
| 8 Messaging | Authorized realtime conversations/receipts | Actual websocket transport/receipt tests and two-account realtime browser journey passed |
| 9 Monetization | Provider-verified sandbox lifecycle | Architecture implemented; external Stripe configuration/acceptance pending |
| 10 Admin | RBAC and audited moderation | RBAC/audit/manual moderation integration and admin browser journey passed |
| 11 QA | Passing automated and browser journeys | Backend22/22,browser5/5,audit0,17axe screens0violations,build/container smoke passed |
| 12 Release | Reproducible release candidate and documentation | Local production container verified; documentation complete; external real-user gates unresolved |

Each gate records created areas, commands, tests, unresolved issues and next steps in `DOCS/implementation-progress.md`. Commit/rollback strategy: keep small recoverable local commits after verified milestones; retain previous application build and backups; never drop databases/volumes as routine rollback. Publication/deployment must have explicit target configuration and live evidence.
