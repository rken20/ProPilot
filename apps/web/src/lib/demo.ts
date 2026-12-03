/**
 * The no-login demo build. `NEXT_PUBLIC_DEMO=1` is set only by the demo export
 * (scripts/demo-export.mjs); the real site never has it, so every `if (DEMO)`
 * branch is dropped from its build.
 */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
