import { useState } from "react";
import { cx } from "../lib/cx";

type PhotoProps = Readonly<{ src: string | undefined; alt: string; className: string }>;

// A room's photo; one that's missing or doesn't load leaves the tile empty instead of a broken image.
export function Photo({ src, alt, className }: PhotoProps) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span aria-hidden="true" className={cx("block border border-rule bg-paper", className)} />;
  return (
    <img src={src} alt={alt} onError={() => setFailed(true)} className={cx("bg-canvas object-cover", className)} />
  );
}
