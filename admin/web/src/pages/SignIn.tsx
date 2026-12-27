import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useActionState, useId } from "react";
import { safeNext, sessionQuery, signIn } from "../api/session";
import { BrandMark } from "../components/BrandMark";

const route = getRouteApi("/sign-in");

const refusals = {
  wrong: "That password isn't right.",
  "too-many": "Too many tries. Wait a minute, then try again.",
} as const;

export function SignIn() {
  const { next } = route.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const passwordId = useId();

  const [error, submit, pending] = useActionState(async (_previous: string | undefined, form: FormData) => {
    try {
      const password = form.get("password");
      const result = await signIn(typeof password === "string" ? password : "");
      if (result !== "ok") return refusals[result];
    } catch (error_) {
      return error_ instanceof Error ? error_.message : String(error_);
    }
    queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
    await router.navigate({ href: safeNext(next) });
    return undefined;
  }, undefined);

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[380px] rounded-panel border border-rule bg-paper p-8">
        <BrandMark className="size-10" />
        <h1 className="mt-6 text-lg font-semibold tracking-tight">Sign in to Admin</h1>
        <form action={submit} className="mt-6 grid gap-2">
          <label htmlFor={passwordId} className="font-medium">
            Password
          </label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-describedby={`${passwordId}-hint`}
            aria-invalid={error ? true : undefined}
            className="rounded-md border border-rule bg-paper px-3 py-2 text-md outline-pulse focus-visible:outline-2 focus-visible:outline-offset-1"
          />
          <p id={`${passwordId}-hint`} className="text-sm text-slate">
            The AppHost generates it: admin-password, among the parameters in the Aspire dashboard.
          </p>
          {error && (
            <p role="alert" className="mt-1 flex items-start gap-2 text-sm">
              <CircleAlert aria-hidden="true" className="mt-px size-4 shrink-0 text-critical" />
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="mt-4 rounded-md bg-pulse px-4 py-2.5 font-medium text-on-pulse transition-opacity outline-pulse hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
          >
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}
