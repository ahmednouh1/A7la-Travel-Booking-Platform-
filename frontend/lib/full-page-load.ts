/**
 * Go to a page with a full browser load instead of client navigation.
 * Use it right after login, logout, registration or a password change: the client page cache may still
 * hold pages (or redirects to /login) from before the change, and a full load drops all of them.
 */
export function fullPageLoad(path: string): void {
  window.location.assign(new URL(path, window.location.origin).href);
}
