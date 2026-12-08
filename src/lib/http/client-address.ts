/**
 * The client's address as the hosting's proxy reports it (first entry of x-forwarded-for, which Vercel sets), for
 * counting attempts per client. "unknown" when there is none, so such requests share one count.
 */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}
