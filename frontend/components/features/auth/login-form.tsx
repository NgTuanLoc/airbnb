"use client";

import { startTransition, useActionState, useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Button, TextInput } from "@/components/design-system";
import { logIn } from "@/lib/auth/actions";
import { loginSchema, type LoginInput } from "@/lib/auth/schemas";
import { useSessionState } from "./session-provider";

type FieldErrors = Partial<Record<keyof LoginInput, string>>;
interface LoginState {
  errors: FieldErrors;
  formError: string | null;
}
const NO_ERRORS: LoginState = { errors: {}, formError: null };

export function LoginForm({ next = "/" }: Readonly<{ next?: Route }>) {
  const router = useRouter();
  const session = useSessionState();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [state, submit, pending] = useActionState(async (_: LoginState, input: LoginInput): Promise<LoginState> => {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "email" || key === "password") errors[key] = issue.message;
      }
      return { errors, formError: null };
    }
    const result = await logIn(parsed.data);
    if (!result.ok) return { errors: {}, formError: result.error };
    await session?.refresh();
    router.push(next);
    return NO_ERRORS;
  }, NO_ERRORS);

  // onSubmit, not <form action>: before hydration the form stays a plain GET to this page (React renders a function
  // action as one that throws).
  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => submit({ email, password }));
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      {/* A submit before hydration is a native GET to this page; this keeps ?next= through it. */}
      <input type="hidden" name="next" value={next} />
      <TextInput label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={state.errors.email} />
      <TextInput label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={state.errors.password} />
      {state.formError && (
        <p role="alert" className="text-body-sm text-error">
          {state.formError}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
