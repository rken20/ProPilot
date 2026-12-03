/**
 * The demo's stand-in for the browser's Supabase client. The browser only ever
 * uploads files with it, and the demo saves nothing, so every call is refused
 * politely. It holds no sample data, which keeps data.json out of the browser.
 */
const refused = { data: null, error: { message: "This is a demo: nothing is saved or sent." } };

export function demoBrowserClient() {
  const channel = { on: () => channel, subscribe: () => channel, unsubscribe: async () => "ok" };
  return {
    storage: {
      from: () => ({
        upload: async () => refused,
        uploadToSignedUrl: async () => refused,
        remove: async () => ({ data: [], error: null }),
        getPublicUrl: () => ({ data: { publicUrl: "" } }),
      }),
    },
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
    },
    channel: () => channel,
    removeChannel: async () => "ok",
  };
}
