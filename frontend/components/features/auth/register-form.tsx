"use client";

import { startTransition, useActionState, useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Button, TextInput } from "@/components/design-system";
import { register } from "@/lib/auth/actions";
import { registerSchema, type RegisterInput } from "@/lib/auth/schemas";
import { useSessionState } from "./session-provider";

type RegisterField = keyof RegisterInput;
type FieldErrors = Partial<Record<RegisterField, string>>;
interface RegisterState {
  errors: FieldErrors;
  formError: string | null;
}
const NO_ERRORS: RegisterState = { errors: {}, formError: null };

export function RegisterForm({ next = "/" }: Readonly<{ next?: Route }>) {
  const router = useRouter();
  const session = useSessionState();
  const [values, setValues] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [state, submit, pending] = useActionState(async (_: RegisterState, input: RegisterInput): Promise<RegisterState> => {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as RegisterField;
        if (!errors[key]) errors[key] = issue.message;
      }
      return { errors, formError: null };
    }
    const result = await register(parsed.data);
    if (!result.ok) return { errors: {}, formError: result.error };
    await session?.refresh();
    router.push(next);
    return NO_ERRORS;
  }, NO_ERRORS);

  function update(field: RegisterField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  // onSubmit, not <form action>: before hydration the form stays a plain GET to this page (React renders a function
  // action as one that throws).
  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => submit(values));
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      {/* A submit before hydration is a native GET to this page; this keeps ?next= through it. */}
      <input type="hidden" name="next" value={next} />
      <TextInput label="Name" value={values.name} onChange={(e) => update("name", e.target.value)} error={state.errors.name} />
      <TextInput label="Email" type="email" value={values.email} onChange={(e) => update("email", e.target.value)} error={state.errors.email} />
      <TextInput label="Password" type="password" value={values.password} onChange={(e) => update("password", e.target.value)} error={state.errors.password} />
      <TextInput label="Confirm password" type="password" value={values.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} error={state.errors.confirmPassword} />
      {state.formError && (
        <p role="alert" className="text-body-sm text-error">
          {state.formError}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating account…" : "Sign up"}
      </Button>
    </form>
  );
}
