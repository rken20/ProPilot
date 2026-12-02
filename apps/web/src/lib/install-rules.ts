/**
 * How this device can install MyHomeSeller, worked out from its browser's name.
 * Chrome-family browsers can show an install prompt from a button; iPhones can't
 * (Apple allows only Share, then Add to Home Screen); and the browsers built into
 * Facebook, Messenger and the like can't install anything, so the page has to be
 * opened in a real browser first.
 */

export type InstallWay =
  /** Chrome, Edge, Samsung Internet and the like: a button can open the browser's own install prompt. */
  | "prompt"
  /** iPhone or iPad: Share, then Add to Home Screen. */
  | "ios"
  /** Inside another app's browser on Android: open in Chrome first. */
  | "in-app-android"
  /** Inside another app's browser on an iPhone: open in Safari first. */
  | "in-app-ios"
  /** Safari on a Mac: Share, then Add to Dock. */
  | "mac-safari"
  /** Firefox on Android: its menu has Install, but no page can open it. */
  | "firefox-android"
  /** A computer browser that can't install web apps. */
  | "unsupported";

export type InstallDevice = {
  way: InstallWay;
  /** The app whose built-in browser this is, as people call it, or null in a real browser. */
  inApp: string | null;
  /**
   * On an iPhone or iPad, where Share is, since that decides what to point at:
   * "safari26" is Safari 26 or later on an iPhone, which tucks Share behind the
   * ··· button at the bottom right; "safari" is older iPhone Safari, with Share
   * in the middle of the bottom bar; "ipad" has it at the top; "other" is
   * another browser. Empty off iOS.
   */
  ios: "" | "safari26" | "safari" | "ipad" | "other";
};

function inAppName(ua: string): string | null {
  if (/Messenger|Orca-Android/i.test(ua)) return "Messenger";
  if (/FBAN|FBAV|FB_IAB|FBIOS/.test(ua)) return "Facebook";
  if (/Instagram/.test(ua)) return "Instagram";
  if (/musical_ly|TikTok|BytedanceWebview/i.test(ua)) return "TikTok";
  if (/\bLine\//.test(ua)) return "LINE";
  // Any other Android app showing a web page inside itself.
  if (/Android/.test(ua) && /; wv\)/.test(ua)) return "this app";
  return null;
}

/** `maxTouchPoints` tells an iPad (which calls itself a Mac) from a real Mac; the server doesn't know it and passes 0. */
export function installDevice(ua: string, maxTouchPoints = 0): InstallDevice {
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const inApp = inAppName(ua);
  const safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua) && !inApp;
  // Safari says its own version in "Version/26.0"; the iOS number beside it stopped changing at 18.
  const version = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
  const where: InstallDevice["ios"] = !ios ? "" : !safari ? "other" : !/iPhone|iPod/.test(ua) ? "ipad" : version >= 26 ? "safari26" : "safari";
  const done = (way: InstallWay): InstallDevice => ({ way, inApp, ios: where });

  if (inApp && android) return done("in-app-android");
  if (inApp && ios) return done("in-app-ios");
  if (ios) return done("ios");
  if (android) return done(/Firefox\//.test(ua) ? "firefox-android" : "prompt");
  // A computer. Opera says Chrome too, but has no install.
  if (/OPR\//.test(ua)) return done("unsupported");
  if (/Chrome\/|Chromium\/|Edg\//.test(ua)) return done("prompt");
  if (ua.includes("Macintosh") && /Safari\//.test(ua)) return done("mac-safari");
  return done("unsupported");
}

/** The device as one string, so the server's guess and the browser's own answer can be compared cheaply. */
export const deviceKey = (d: InstallDevice) => `${d.way}|${d.inApp ?? ""}|${d.ios}`;
export function deviceFromKey(key: string): InstallDevice {
  const [way, inApp, ios] = key.split("|");
  return { way: way as InstallWay, inApp: inApp || null, ios: (ios ?? "") as InstallDevice["ios"] };
}

/**
 * A link that takes an Android phone out of an app's built-in browser and into
 * Chrome, on the same page. If Chrome isn't there, Android opens the page in
 * whatever browser is. Returns null for anything but a plain https address.
 */
export function chromeIntent(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.toString())};end`;
}
