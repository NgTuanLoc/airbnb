"use client";

import { startTransition, useActionState, useState } from "react";
import { z } from "zod";
import { Button, TextInput } from "@/components/design-system";
import { startOAuth } from "@/lib/auth/actions";
import { navigateTo } from "@/lib/navigation";

const workEmail = z.email("Enter a valid work email");

interface SsoState {
  fieldError?: string;
  formError: string | null;
}

/** Work email → the company's identity provider (OAuth spec section 2); "not set up" shows here, not on a new page. */
export function SsoForm({ next = "/" }: Readonly<{ next?: string }>) {
  const [email, setEmail] = useState("");
  const [state, submit, pending] = useActionState(async (_: SsoState, input: string): Promise<SsoState> => {
    const parsed = workEmail.safeParse(input.trim());
    if (!parsed.success) return { fieldError: parsed.error.issues[0]?.message, formError: null };
    const result = await startOAuth({ provider: "sso", email: parsed.data, next });
    if (!result.ok) return { formError: result.error };
    navigateTo(result.data);
    return { formError: null };
  }, { formError: null });

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => submit(email));
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <TextInput label="Work email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={state.fieldError} />
      {state.formError && (
        <p role="alert" className="text-body-sm text-error">
          {state.formError}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Redirecting…" : "Continue"}
      </Button>
    </form>
  );
}
