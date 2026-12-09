---
id: T-021
title: Privacy policy and sign-in lockout message match the library behaviour
type: change
status: blocked
epic: E-02
priority: P1
complexity: S
model: sonnet
areas: [ui, auth]
platforms: [web]
depends_on: [T-015]
requires_approval: false
desktop_enhancement: false
---

## Goal
As a user I want the privacy policy to describe the sign-in lock and the "already registered" mail, and a locked sign-in to tell me how long it lasts and how to get out.

## Context
- Requested by the developer (Q-005, Q-006), to be done before T-018.
- **Blocked until the developer has approved the DE/EN texts below** (drafts shown in chat).
- `src/components/legal/PrivacyPolicy.tsx`, `src/components/auth-forms/AuthForm.tsx`, `src/i18n/messages/{de,en}.json`; library `packages/auth/src/sign-in-lockout.ts`.
- Counters are effective for at most 15 minutes; expired rows are deleted only by a later Better Auth clean-up, so no fixed deletion time may be claimed.

## Acceptance criteria
1. **Given** the privacy policy **When** read in DE and EN **Then** the section "visiting the website" has a list item for the sign-in lock (hashes of e-mail and client address, purpose, duration, deletion); the legal basis stays the section's Art. 6(1)(f) line.
2. **Given** the privacy policy **When** read **Then** the mail section names the "already registered" mail (recipient, trigger, purpose).
3. **Given** a sign-in answered with `TOO_MANY_ATTEMPTS` **When** shown **Then** the message names up to 15 minutes and offers a "forgot password" link, using existing components and styles.
4. **Given** any other 429 on sign-in **When** shown **Then** today's message appears.

## Texts (draft, not yet approved)
- `privacy.visit.signInLock` (new, after `privacy.visit.rateLimit`)
  - DE: Anmeldesperre: Zum Schutz vor dem Durchprobieren von Passwörtern wird bei Anmeldeversuchen gezählt, und zwar zu einer Prüfsumme (Hash) der eingegebenen E-Mail-Adresse und zu einer Prüfsumme deiner IP-Adresse, auch wenn es zu der E-Mail-Adresse kein Konto gibt. Nach 5 falschen Passwörtern ist die Anmeldung für bis zu 15 Minuten gesperrt. Ein Zähler wirkt höchstens 15 Minuten und wird danach bei einem späteren automatischen Aufräumen gelöscht; nach einer erfolgreichen Anmeldung wird der Zähler zur E-Mail-Adresse sofort gelöscht.
  - EN: Sign-in lock: to protect against password guessing, sign-in attempts are counted against a checksum (hash) of the email address entered and a checksum of your IP address, also if no account exists for that email address. After 5 wrong passwords, sign-in is locked for up to 15 minutes. A counter is effective for 15 minutes at most and is deleted afterwards in a later automatic clean-up; after a successful sign-in, the counter for the email address is deleted immediately.
- `privacy.mail.p1` (new sentence after "… mit deinen Daten im Anhang." / "… with your data attached.")
  - DE: Versucht jemand, mit deiner bereits registrierten E-Mail-Adresse ein neues Konto anzulegen, bekommst du an diese Adresse einen Hinweis mit einem Link zu „Passwort vergessen“, damit du davon erfährst und wieder in dein Konto kommst.
  - EN: If someone tries to create a new account with your already registered email address, you receive a notice at that address with a link to "Forgot password", so that you know about it and can get back into your account.
- Lockout message (new key), followed by the link `auth.forgotPassword`
  - DE: Zu viele Anmeldeversuche. Die Anmeldung ist für bis zu 15 Minuten gesperrt. Ein neues Passwort hebt die Sperre deines Kontos auf; eine Sperre deines Netzwerks läuft erst mit der Zeit ab.
  - EN: Too many sign-in attempts. Sign-in is locked for up to 15 minutes. A new password lifts the lock on your account; a lock on your network only ends with time.

## Test plan
- Component: AuthForm for `TOO_MANY_ATTEMPTS` (message and link) and for another 429; privacy policy renders the new item.
- `e2e/auth.spec.ts` green.

## Implementation notes
- Use the approved texts verbatim.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
