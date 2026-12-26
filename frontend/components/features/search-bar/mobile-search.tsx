"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/design-system";
import { useModalDialog } from "@/lib/hooks/use-modal-dialog";
import { searchSummary, useSearchForm, type SearchValues } from "@/lib/search/use-search-form";
import type { City } from "@/lib/types";
import { DestinationPanel } from "./destination-panel";
import { DatePanel } from "./date-panel";
import { GuestPanel } from "./guest-panel";

type Section = "where" | "when" | "who";
const SECTIONS: { key: Section; label: string }[] = [
  { key: "where", label: "Where" },
  { key: "when", label: "When" },
  { key: "who", label: "Who" },
];

export function MobileSearch({ cities, initial }: Readonly<{ cities: City[]; initial?: SearchValues }>) {
  const [open, setOpen] = useState(false);
  const summary = initial ? searchSummary(initial) : null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 w-full items-center gap-3 rounded-full border border-hairline bg-canvas px-5 text-left shadow-airbnb"
      >
        <Search aria-hidden className="size-5 text-ink" />
        <span className="flex flex-col">
          <span className="text-title-sm text-ink">{summary ? summary.where : "Start your search"}</span>
          <span className="text-caption text-muted">{summary ? `${summary.when} · ${summary.who}` : "Anywhere · Any week · Add guests"}</span>
        </span>
      </button>
      {open && <MobileSearchDialog cities={cities} initial={initial} onClose={() => setOpen(false)} />}
    </>
  );
}

function MobileSearchDialog({ cities, initial, onClose }: Readonly<{ cities: City[]; initial?: SearchValues; onClose: () => void }>) {
  const router = useRouter();
  const form = useSearchForm(initial);
  const [section, setSection] = useState<Section>("where");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const whenHeaderRef = useRef<HTMLButtonElement>(null);
  const focusWhenNext = useRef(false);

  useModalDialog(dialogRef, onClose);
  // The destination field takes focus, not the first button.
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  // Picking a city unmounts the Where content (and the button that had focus) as the section
  // switches to When, so focus would otherwise drop to <body>. Move it to the When header instead.
  useEffect(() => {
    if (section === "when" && focusWhenNext.current) {
      focusWhenNext.current = false;
      whenHeaderRef.current?.focus();
    }
  }, [section]);

  const summaries: Record<Section, string> = {
    where: form.destination || "Anywhere",
    when: form.whenLabel,
    who: form.whoLabel,
  };

  function search() {
    router.push(form.url);
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="mobile-search-title"
      className="m-0 h-full max-h-none w-full max-w-none bg-surface-soft p-0 backdrop:bg-scrim/50"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-6 py-4">
          <h2 id="mobile-search-title" className="text-title-md text-ink">
            Search
          </h2>
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-full border border-hairline bg-canvas"
          >
            <X aria-hidden className="size-4 text-ink" />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6">
          {SECTIONS.map(({ key, label }) => (
            <section key={key} className="rounded-md bg-canvas p-4 shadow-airbnb">
              <h3>
                <button
                  type="button"
                  ref={key === "when" ? whenHeaderRef : undefined}
                  aria-expanded={section === key}
                  aria-controls={`mobile-search-${key}`}
                  onClick={() => setSection(key)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-title-sm text-ink">{label}</span>
                  <span className="text-body-sm text-muted">{summaries[key]}</span>
                </button>
              </h3>
              {section === key && (
                <div id={`mobile-search-${key}`} className="mt-4">
                  {key === "where" && (
                    <DestinationPanel
                      value={form.destination}
                      suggestions={cities}
                      onChange={form.setDestination}
                      onSelect={(name) => {
                        form.setDestination(name);
                        focusWhenNext.current = true;
                        setSection("when");
                      }}
                    />
                  )}
                  {key === "when" && <DatePanel checkIn={form.checkIn} checkOut={form.checkOut} onSelect={form.selectDate} />}
                  {key === "who" && <GuestPanel value={form.guests} onChange={form.setGuests} />}
                </div>
              )}
            </section>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-hairline bg-canvas px-6 py-4">
          <button type="button" onClick={form.clear} className="text-title-sm text-ink underline">
            Clear all
          </button>
          <Button type="button" onClick={search}>
            Search
          </Button>
        </div>
      </div>
    </dialog>
  );
}
