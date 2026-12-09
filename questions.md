<!-- PROJECT-OWNED. Blocking questions for the developer. Write the answer on the same line after "Answer:". -->
# Open questions

Format:
```
### Q-001 (T-012, blocked): <question>
Proposal: <default>
Answer:
```

### Q-001 (T-005, blocked): The library counts the 80-character name limit in code points, so the server accepts longer names than today (e.g. 80 emoji = 160 UTF-16 units). Accept this, or keep today's limit?
Proposal: keep today's limit: the app additionally rejects `name.trim().length > MAX_NAME_LENGTH` on sign-up, update-user and name-available, with a test (a few lines; `spec.md` and its approval stay valid). Alternative: accept the looser limit and record it in `spec.md` section 9 (invalidates the spec approval). The work is finished on branch `t/T-005-core-utilities`, not merged.
Answer: Vorschlag. Die App prüft zusätzlich das heutige Limit (wie bisher gezählt), die Spec bleibt unverändert. (2026-12-08)
