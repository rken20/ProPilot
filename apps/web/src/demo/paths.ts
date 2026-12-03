/**
 * Where a page of the no-login demo lives once it is saved as a plain file.
 * A file host ignores the "?…" part of an address, so a page with one
 * (`/app/inbox?c=123`) is saved beside the plain page under a name made from
 * it (`/app/inbox/~c_123`). The export script and the script in the page both
 * use this one function. It must stay self-contained: the page gets its source text.
 */
export function staticPath(pathname: string, search: string): string {
  const path = pathname.replace(/\/+$/, "");
  const query = search.replace(/^\?/, "");
  return query ? `${path}/~${query.replace(/[^A-Za-z0-9_.-]/g, "_")}` : path || "/";
}
