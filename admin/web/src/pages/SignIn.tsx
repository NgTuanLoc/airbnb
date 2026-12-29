import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useActionState, useId } from "react";
import { safeNext, sessionQuery, signIn } from "../api/session";
import { Brand } from "../components/BrandMark";
import { Building, BUILDINGS, NIGHT_SKY, Sky } from "../components/Skyline";

const route = getRouteApi("/sign-in");

// How lit each building of the skyline behind the form is.
const LIT = [0.6, 0.35, 0.8, 0.5, 0.7, 0.4, 0.55];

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
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <Night />
      <div className="relative w-full max-w-[420px] rounded-[32px] bg-paper px-8 ring-1 ring-line pt-8 pb-9">
        <Brand />
        <h1 className="pt-7 text-display font-semibold">Sign in</h1>
        <form action={submit} className="grid gap-2 pt-6">
          <label htmlFor={passwordId} className="font-semibold">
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
            className="h-[52px] rounded-full border border-line bg-paper px-5"
          />
          <p id={`${passwordId}-hint`} className="px-1 text-small text-muted">
            The AppHost generates it: admin-password, among the parameters in the Aspire dashboard.
          </p>
          {error && (
            <p role="alert" className="flex items-start gap-2 px-1 pt-1 font-medium text-danger">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="press mt-5 h-[54px] cursor-pointer rounded-full bg-brand px-8 font-semibold text-snow disabled:cursor-default disabled:opacity-60"
          >
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}

// The Overview's night behind the form: its sky, and its buildings with their windows lighting up.
function Night() {
  return (
    <div aria-hidden="true" className="absolute inset-0" style={{ background: NIGHT_SKY }}>
      <Sky />
      <div className="absolute inset-x-0 bottom-0 h-16 bg-ground" />
      <div className="absolute inset-x-0 bottom-16 flex items-end justify-center gap-2.5">
        {Array.from({ length: BUILDINGS }, (_, building) => building).map((building) => (
          <Building key={building} index={building} share={LIT[building]} />
        ))}
      </div>
    </div>
  );
}
