"use client";

import { useSay } from "@/components/lang";
import Link from "next/link";
import { useActionState } from "react";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { initialFormState } from "@/lib/form";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";

export function SignUpForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signUp, initialFormState);
  const say = useSay();
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Field label="Full name" htmlFor="fullName" error={state.fieldErrors?.fullName}>
        <Input id="fullName" name="fullName" autoComplete="name" defaultValue={state.data?.fullName} required />
      </Field>
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state.data?.email} required />
      </Field>
      <Field label="Password" htmlFor="password" error={state.fieldErrors?.password} hint={say("At least 10 characters", "Hindi bababa sa 10 characters")}>
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <div>
        <label className="flex items-start gap-2.5 text-sm text-ink/85">
          <input type="checkbox" name="agree" value="yes" required className="mt-0.5 size-4 shrink-0 rounded border-zinc-400 accent-[var(--color-brand-600)]" />
          <span>
            {say("I agree to the", "Sang-ayon ako sa")}{" "}
            <Link href="/terms" target="_blank" className="font-semibold text-grape-700 hover:underline">
              Terms of Use
            </Link>{" "}
            {say("and the", "at sa")}{" "}
            <Link href="/privacy" target="_blank" className="font-semibold text-grape-700 hover:underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {state.fieldErrors?.agree ? <p className="mt-1 text-sm text-red-700">{state.fieldErrors.agree}</p> : null}
      </div>
      <SubmitButton className="w-full" pendingText="Creating account…">
        Create account
      </SubmitButton>
      <p className="text-center text-sm text-zinc-600">
        {say("Already have an account?", "May account ka na?")}{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-bold text-grape-700 hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

export function SignInForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState(signIn, initialFormState);
  const say = useSay();
  return (
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {notice ? <Alert tone="info">{notice}</Alert> : null}
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Field label="Email or username" htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" defaultValue={state.data?.email} required />
      </Field>
      <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-semibold text-grape-700 hover:underline">
          Forgot password?
        </Link>
      </div>
      <SubmitButton className="w-full" pendingText="Logging in…">
        Log in
      </SubmitButton>
      <p className="text-center text-sm text-zinc-600">
        {say("New to MyHomeSeller?", "Bago ka sa MyHomeSeller?")}{" "}
        <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-bold text-grape-700 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initialFormState);
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-4">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state.data?.email} required />
      </Field>
      <SubmitButton className="w-full" pendingText="Sending…">
        Send reset link
      </SubmitButton>
      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-grape-700 hover:underline">
          Back to log in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const say = useSay();
  const [state, action] = useActionState(updatePassword, initialFormState);
  return (
    <form action={action} className="space-y-4">
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Field label="New password" htmlFor="password" error={state.fieldErrors?.password} hint={say("At least 10 characters", "Hindi bababa sa 10 characters")}>
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={state.fieldErrors?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton className="w-full" pendingText="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}
