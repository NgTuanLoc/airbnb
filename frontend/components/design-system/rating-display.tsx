/** A card's rating, or New before its first review. */
export function CardRating({ rating, reviewCount }: Readonly<{ rating: number; reviewCount: number }>) {
  return (
    <span className="flex items-center gap-1 text-body-sm text-ink">
      <span aria-hidden>★</span>
      {reviewCount === 0 ? "New" : rating.toFixed(2)}
    </span>
  );
}

export function RatingDisplay({ value }: Readonly<{ value: number }>) {
  return (
    <div className="flex items-center justify-center gap-3" aria-label={`Rated ${value} out of 5`}>
      <span aria-hidden className="text-2xl text-ink">❧</span>
      <span className="text-rating text-ink">{value.toFixed(2)}</span>
      <span aria-hidden className="scale-x-[-1] text-2xl text-ink">❧</span>
    </div>
  );
}
