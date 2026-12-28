// What couldn't be read and why, and a way to try again.
export function LoadError({
  what,
  error,
  onRetry,
}: Readonly<{ what: string; error: Error | null; onRetry: () => void }>) {
  return (
    <div className="grid justify-items-start gap-3 py-2">
      <p>
        Couldn't read {what}: {error?.message ?? "the console's backend didn't answer."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="press h-11 cursor-pointer rounded-full bg-mist px-5 font-semibold text-ink"
      >
        Try again
      </button>
    </div>
  );
}
