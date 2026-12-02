/**
 * Opening the installed app while signed out. Someone who has signed in on this
 * device before goes to the sign-in page; someone who never has goes to Choose
 * a plan, the start of signing up. The device is "known" once any signed-in
 * request has been seen on it, remembered in a cookie that sign-out leaves alone.
 */

export const KNOWN_COOKIE = "pp_known";
/** Where the home-screen icon opens. The mark tells the installed app's front door from a typed address. */
export const INSTALLED_PARAM = "installed";
export const APP_START = `/app?from=${INSTALLED_PARAM}`;

/** The page for a signed-out person at `path`: the plans page for a first-timer opening the installed app, sign-in for everyone else. */
export function signedOutEntry(path: string, from: string | null, known: boolean): "/plans" | "/login" {
  return path === "/app" && from === INSTALLED_PARAM && !known ? "/plans" : "/login";
}
