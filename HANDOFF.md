# Handoff

- Done, uncommitted on `main` (after a615400; stash@{0} is a backup): teams + routing, permission-based roles, Settings page (Profile, Team & Users, Teams, Roles, Automation, Knowledge base), demo seed (`npm run seed:demo -- --yes`), `npm run demo:live`, dev quick-login for 5 demo accounts.
- Key code: `backend/src/services/{routing,access,admin,settings}.service.js`, `utils/permissions.js`, `frontend/src/pages/settings/*`, `auth/AuthContext.jsx` (`can()`).
- Verified: backend access test (migration, routing, scopes, settings, KB), seed test (700 tickets, 11 reports, 40/36/24 mix), `vite build`. Not verified: browser pass over new Settings tabs, `demo:live` against a running stack with real ML, Docker, lint (Smart App Control blocks oxlint).
- Stale scratch tests (auth-test, validation-test, auth-ui, shots) still use old role strings; README screenshots predate the new Settings page.
- Open: password sign-up has no email verification; ML `/retrain` unauthenticated; migrated users join all teams; commits only when asked, no Co-Authored-By or AI attribution.
