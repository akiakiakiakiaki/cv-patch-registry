import { renderHook, waitFor } from "@testing-library/react";
import { afterAll, describe, expect, it, vi } from "vitest";
import { authClient } from "@/lib/auth/client";

const requests = vi.hoisted(() => {
  const urls: string[] = [];
  // Stubbed before the client module is loaded: it keeps the `fetch` it finds then.
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    urls.push(String(input instanceof Request ? input.url : input));
    return new Response(JSON.stringify({ session: { id: "s1" }, user: { id: "u1", role: "admin", disabledAt: "2026-12-01T00:00:00.000Z" } }), {
      headers: { "content-type": "application/json" },
    });
  });
  return urls;
});

afterAll(() => vi.unstubAllGlobals());

describe("auth client", () => {
  it("reads the session of this site as a React hook, with the app's user fields", async () => {
    const { result } = renderHook(() => authClient.useSession());
    await waitFor(() => expect(result.current.data?.user.id).toBe("u1"));
    expect(result.current.data?.user.disabledAt).toBeInstanceOf(Date);
    expect(requests[0]).toBe(`${window.location.origin}/api/auth/get-session`);
  });

  it("sends sign-in to the auth routes", async () => {
    await authClient.signIn.email({ email: "a@example.test", password: "correct-horse-battery" });
    expect(requests).toContain(`${window.location.origin}/api/auth/sign-in/email`);
  });
});
