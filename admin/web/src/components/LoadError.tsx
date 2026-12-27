// What couldn't be read and why, and a way to try again.
export function LoadError({ what, error, onRetry }: Readonly<{ what: string; error: Error | null; onRetry: () => void }>) {
  return (
    <div className="grid justify-items-start gap-3">
      <p>
        Couldn't read {what}: {error?.message ?? "the console's backend didn't answer."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg border border-rule px-3 py-1.5 text-sm font-medium hover:bg-canvas"
      >
        Try again
      </button>
    </div>
  );
}
