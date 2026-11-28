/**
 * An email address in a form that does not read as one: reversed and base64 encoded. Pages send this instead of the
 * address, so it is neither in the HTML nor in the page data that crawlers harvest; the browser restores it with
 * revealEmail.
 */
export function obscureEmail(email: string): string {
  return btoa(encodeURIComponent([...email].reverse().join("")));
}

/** The address obscureEmail encoded. */
export function revealEmail(obscured: string): string {
  return [...decodeURIComponent(atob(obscured))].reverse().join("");
}
