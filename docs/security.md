<!-- KIT-OWNED -->
# Security

Benchmark: OWASP ASVS (level 2 as the target for client projects) and the OWASP Top 10. This checklist is the basis for `security-reviewer`.

## Ground rules (always)
- Secrets only from the environment. `.env.example` holds names and descriptions only. `.env*` is gitignored and blocked for agents everywhere (hooks + deny rules), including read-only source folders.
- Agents never get production credentials.
- New dependencies: justify them in the ticket; prefer well-known, maintained packages.
- Git hooks: `gitleaks git --pre-commit --staged` before every commit (free, install once: `brew install gitleaks`); lint, typecheck and tests before merges and pushes. Never skipped.

## Review checklist
**Authentication & session**
- Better Auth configuration: secure cookies (HttpOnly, Secure, SameSite), session expiry, rotation after login
- Password reset/verification: tokens single-use, time-limited, never in logs
- Rate limiting on sign-in, sign-up, reset
- No account enumeration: sign-up, sign-in and "forgot password" answer identically whether an account exists or not (also in timing, best effort)
- Breached-password check (e.g. Have I Been Pwned k-anonymity API, free) where sensible

**Authorization**
- Every server action/endpoint checks permissions server-side (not just hiding UI)
- Object access: ownership/tenant is checked (IDOR)
- Supabase: RLS active if clients access the DB directly; service-role/secret key server-side only

**Input & output**
- Validate all input at the boundary (e.g. zod)
- No string-concatenated SQL (Drizzle query builder/parameters)
- XSS: no `dangerouslySetInnerHTML` without sanitizing
- File uploads: check type/size, not in the web root, signed URLs

**Transport & headers**
- HTTPS, HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`
- CORS only for known origins; CSRF protection for cookie sessions
- Client IP from proxy headers only when the hosting sets them reliably (otherwise rate limits can be bypassed)

**Data & logs**
- No passwords, tokens or complete personal data in logs
- Error messages to clients without internals
- GDPR: data minimization, deletability, processors (Supabase, Vercel, mail provider) documented

**Dependencies**
- `pnpm audit --prod` without high/critical findings, or with a justified exception

## Rhythm
See `docs/process.md`, section "Security rhythm". Results go to `docs/security/review-log.md`.
