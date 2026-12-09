<!-- PROJECT-OWNED. One entry per security review. The next review checks only the delta from the last commit listed here. -->
# Security review log

| Date | Base → commit | Scope | Result |
|---|---|---|---|
| 2026-12-09 | 4f04e02 → 3b715c3 | mi-common-libs integration: auth/session, sign-in lockout, email verification, role change/deactivation, API route guards, client-IP/env/secrets, storage, mail, deps (better-auth 1.7.29, drizzle-orm 0.45.4, tsx, @mi/*), auth schema (no migration change), Vercel submodule fetch | 0 critical / 0 high / 0 medium / 4 low (dompurify <3.5.0 transitive, not exploitable in current config; role-change TOCTOU accepted; shared setup-token bucket with IP header "none"; dev mail provider in prod logs links); gitleaks clean. Open inbox item: grantSecret() dev fallback (not covered by this review). |
