import { describe, expect, it } from "vitest";
import { chromeIntent, deviceFromKey, deviceKey, installDevice } from "./install-rules";

const UA = {
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
  androidFacebook:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]",
  androidMessenger:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.0;]",
  androidWebview: "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneSafari26: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  ipadSafari: "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1",
  iphoneFacebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0;FBDV/iPhone15,2]",
  iphoneInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  winEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  winFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  winOpera: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0",
};

describe("how a device installs the app", () => {
  it("lets Chrome-family browsers install from a button", () => {
    for (const ua of [UA.androidChrome, UA.samsung, UA.macChrome, UA.winEdge]) expect(installDevice(ua).way).toBe("prompt");
  });

  it("sends iPhones to Share, and knows where Share is", () => {
    expect(installDevice(UA.iphoneSafari)).toEqual({ way: "ios", inApp: null, ios: "safari" });
    expect(installDevice(UA.iphoneSafari26)).toEqual({ way: "ios", inApp: null, ios: "safari26" });
    expect(installDevice(UA.ipadSafari)).toEqual({ way: "ios", inApp: null, ios: "ipad" });
    expect(installDevice(UA.iphoneChrome)).toEqual({ way: "ios", inApp: null, ios: "other" });
    expect(installDevice(UA.androidChrome).ios).toBe("");
  });

  it("knows an iPad from a Mac by its touch screen", () => {
    expect(installDevice(UA.macSafari, 0).way).toBe("mac-safari");
    expect(installDevice(UA.macSafari, 5)).toEqual({ way: "ios", inApp: null, ios: "ipad" });
  });

  it("spots the browsers built into other apps, which can't install", () => {
    expect(installDevice(UA.androidFacebook)).toMatchObject({ way: "in-app-android", inApp: "Facebook" });
    expect(installDevice(UA.androidMessenger)).toMatchObject({ way: "in-app-android", inApp: "Messenger" });
    expect(installDevice(UA.androidWebview)).toMatchObject({ way: "in-app-android", inApp: "this app" });
    expect(installDevice(UA.iphoneFacebook)).toEqual({ way: "in-app-ios", inApp: "Facebook", ios: "other" });
    expect(installDevice(UA.iphoneInstagram)).toMatchObject({ way: "in-app-ios", inApp: "Instagram" });
  });

  it("gives written steps where no button can work", () => {
    expect(installDevice(UA.androidFirefox).way).toBe("firefox-android");
    expect(installDevice(UA.winFirefox).way).toBe("unsupported");
    expect(installDevice(UA.winOpera).way).toBe("unsupported");
    expect(installDevice("").way).toBe("unsupported");
  });

  it("round-trips a device through its key", () => {
    for (const ua of Object.values(UA)) {
      const d = installDevice(ua);
      expect(deviceFromKey(deviceKey(d))).toEqual(d);
    }
  });

  it("builds a link that opens the page in Chrome", () => {
    expect(chromeIntent("https://myhomeseller.ai/get-app")).toBe(
      "intent://myhomeseller.ai/get-app#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fmyhomeseller.ai%2Fget-app;end",
    );
    expect(chromeIntent("http://localhost:3000/get-app")).toBeNull();
    expect(chromeIntent("javascript:alert(1)")).toBeNull();
    expect(chromeIntent("nonsense")).toBeNull();
  });
});
