import { describe, expect, it } from "vitest";
import { obscureEmail, revealEmail } from "@/lib/utils/obscured-email";

describe("obscured email addresses", () => {
  it.each(["privacy@example.com", "jürgen.müller+patches@example.de"])("do not read as an address and come back unchanged: %s", (email) => {
    const obscured = obscureEmail(email);
    expect(obscured).not.toContain("@");
    expect(obscured).not.toContain(email.split("@")[0]);
    expect(revealEmail(obscured)).toBe(email);
  });
});
