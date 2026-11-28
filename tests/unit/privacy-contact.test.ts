import { describe, expect, it } from "vitest";
import { privacyContact } from "@/lib/legal/privacy-contact";

describe("privacy policy contact", () => {
  it("comes from the instance's environment, trimmed", () => {
    expect(privacyContact({ PRIVACY_CONTACT_NAME: " Jane Doe ", PRIVACY_CONTACT_EMAIL: "privacy@example.com " })).toEqual({
      name: "Jane Doe",
      email: "privacy@example.com",
    });
  });

  it.each([
    [{}],
    [{ PRIVACY_CONTACT_NAME: "Jane Doe" }],
    [{ PRIVACY_CONTACT_EMAIL: "privacy@example.com" }],
    [{ PRIVACY_CONTACT_NAME: " ", PRIVACY_CONTACT_EMAIL: "privacy@example.com" }],
  ])("is missing unless name and address are both set: %o", (env) => {
    expect(privacyContact(env)).toBeNull();
  });
});
