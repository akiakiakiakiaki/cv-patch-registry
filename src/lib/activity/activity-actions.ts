/** Every action the activity log knows, with its category (which decides how long it is kept, see retention). */
export const ACTIVITY_ACTIONS = {
  // Security: sign-ins, passwords, the own account, backups.
  "auth.sign-up": "security",
  "auth.sign-in": "security",
  "auth.sign-out": "security",
  "auth.sign-in-failed": "security",
  "auth.password-change": "security",
  "auth.password-reset": "security",
  "auth.password-locked": "security",
  "auth.setup": "security",
  "account.profile": "security",
  "account.picture": "security",
  "account.privacy": "security",
  "account.deletion-request": "security",
  "backup.export": "security",
  "backup.restore": "security",
  // Admin: what admins and the owner do to accounts and synths.
  "user.activate": "admin",
  "user.deactivate": "admin",
  "user.verify-email": "admin",
  "user.role": "admin",
  "user.delete": "admin",
  "synth.approve": "admin",
  "synth.revoke": "admin",
  "synth.delete": "admin",
  "synth.restore": "admin",
  "synth.purge": "admin",
  "synth.reduce-revisions": "admin",
  // Content: patches and synths.
  "patch.create": "content",
  "patch.edit": "content",
  "patch.publish": "content",
  "patch.unpublish": "content",
  "patch.delete": "content",
  "patch.import": "content",
  "synth.create": "content",
  "synth.edit": "content",
  // Older content entries condensed into one per account and day (see maintainActivityLog).
  "summary.day": "content",
} as const;

export type ActivityAction = keyof typeof ACTIVITY_ACTIONS;
export type ActivityCategory = (typeof ACTIVITY_ACTIONS)[ActivityAction];
export const ACTIVITY_CATEGORIES = ["content", "admin", "security"] as const satisfies readonly ActivityCategory[];
