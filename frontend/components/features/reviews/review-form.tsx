"use client";

import { Fragment, startTransition, useActionState, useId } from "react";
import { Button } from "@/components/design-system";
import { submitReview } from "@/lib/reviews/actions";
import { REVIEW_CATEGORIES, reviewInputSchema, toReviewInput, type ReviewInput } from "@/lib/reviews/schemas";
import { postApiReviewsBodyBodyMax } from "@/lib/api-client/generated/postApiReviewsBody.zod";

// Five down to one: a checked or hovered star colours the stars after it in the DOM, which row-reverse shows before it.
const STARS = [5, 4, 3, 2, 1] as const;

function StarRating({ name, label }: Readonly<{ name: string; label: string }>) {
  const id = useId();
  return (
    <fieldset className="flex items-center justify-between gap-4">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden className="text-body-md text-ink">
        {label}
      </span>
      <div className="flex flex-row-reverse rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring">
        {STARS.map((stars) => (
          <Fragment key={stars}>
            <input id={`${id}-${stars}`} type="radio" name={name} value={stars} className="peer sr-only" />
            <label
              htmlFor={`${id}-${stars}`}
              className="peer cursor-pointer px-0.5 text-2xl leading-none text-border-strong hover:text-ink peer-checked:text-ink peer-hover:text-ink"
            >
              <span aria-hidden>★</span>
              <span className="sr-only">{stars === 1 ? "1 star" : `${stars} stars`}</span>
            </label>
          </Fragment>
        ))}
      </div>
    </fieldset>
  );
}

/** The guest's review of a stay that ended: the stars overall and in Airbnb's six categories, and a few words. */
export function ReviewForm({ bookingId }: Readonly<{ bookingId: string }>) {
  const headingId = useId();
  const bodyId = useId();
  const [error, submit, pending] = useActionState(
    async (_: string | null, input: ReviewInput): Promise<string | null> => {
      const parsed = reviewInputSchema.safeParse(input);
      if (!parsed.success) return parsed.error.issues[0]?.message ?? "Check your review";
      // The action refreshes the page, which then shows the review instead of this form.
      const result = await submitReview(parsed.data);
      return result.ok ? null : result.error;
    },
    null,
  );

  // onSubmit, not <form action>: before hydration the form stays a plain GET to this page.
  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = toReviewInput(bookingId, new FormData(event.currentTarget));
    startTransition(() => submit(input));
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-6">
      <h2 id={headingId} className="text-display-sm text-ink">
        How was your stay?
      </h2>
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
        <StarRating name="rating" label="Overall" />
        <div className="flex flex-col gap-3 border-t border-hairline pt-6">
          {REVIEW_CATEGORIES.map(({ key, label }) => (
            <StarRating key={key} name={key} label={label} />
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={bodyId} className="text-caption text-muted">
            Your review
          </label>
          <textarea
            id={bodyId}
            name="body"
            rows={5}
            maxLength={postApiReviewsBodyBodyMax}
            placeholder="What should future guests know about this place?"
            className="rounded-sm border border-hairline bg-canvas p-3 text-body-md text-ink focus:border-2 focus:border-ink focus:outline-none"
          />
        </div>
        {error && (
          <p role="alert" className="text-body-sm text-error">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? "Posting…" : "Post review"}
        </Button>
      </form>
    </section>
  );
}
