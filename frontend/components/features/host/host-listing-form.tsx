"use client";

import { startTransition, useActionState, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { Button, TextInput } from "@/components/design-system";
import { AMENITY_OPTIONS, HOST_CATEGORIES, HOST_CITIES, MAX_PHOTOS, PHOTO_OPTIONS, PROPERTY_TYPES } from "@/lib/host/options";
import { createHostListing, updateHostListing } from "@/lib/host/actions";
import { hostListingInputSchema, type HostListingInput } from "@/lib/host/schemas";
import { PHOTOS_PROCESSING } from "@/lib/host/uploaded-photos";
import { cn } from "@/lib/utils";
import { fieldClass, HouseRulesStep, PickedPhotos, TextAreaField } from "./listing-form-fields";
import { PhotoUploader } from "./photo-uploader";

type Field = keyof HostListingInput;
type Errors = Partial<Record<Field, string>>;

const STEPS: { label: string; title: string; fields: Field[] }[] = [
  { label: "Basics", title: "Tell us about your place", fields: ["title", "propertyType", "category", "description"] },
  { label: "Location & size", title: "Where is it, and how big?", fields: ["cityId", "address", "neighborhood", "maxGuests", "bedrooms", "beds", "baths"] },
  { label: "Amenities & photos", title: "Amenities and photos", fields: ["amenities", "photos"] },
  {
    label: "House rules & arrival",
    title: "House rules and arrival",
    fields: ["checkInFrom", "checkInUntil", "checkOutBy", "smokingAllowed", "eventsAllowed", "quietHoursFrom", "quietHoursUntil", "checkInInstructions"],
  },
  { label: "Price & review", title: "Set your price and review", fields: ["pricePerNight", "minNights", "weeklyDiscount", "monthlyDiscount"] },
];

const EMPTY: HostListingInput = {
  title: "", description: "", propertyType: "", category: "", cityId: "",
  maxGuests: 2, bedrooms: 1, beds: 1, baths: 1, amenities: [], photos: [], photoRooms: [], pricePerNight: 100,
  address: "", neighborhood: "", checkInFrom: 15, checkInUntil: null, checkOutBy: 11, smokingAllowed: false, eventsAllowed: false,
  quietHoursFrom: null, quietHoursUntil: null, checkInInstructions: "", minNights: 1, weeklyDiscount: 0, monthlyDiscount: 0,
};

export type HostListingFormProps = { mode: "create" } | { mode: "edit"; listingId: string; initial: HostListingInput };

export function HostListingForm(props: HostListingFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<HostListingInput>(props.mode === "edit" ? props.initial : EMPTY);
  const [step, setStep] = useState(0);
  // Creating goes step by step (the step bar reaches only steps already passed); editing reaches every step at once.
  const [furthest, setFurthest] = useState(props.mode === "edit" ? STEPS.length - 1 : 0);
  const [errors, setErrors] = useState<Errors>({});
  // Uploads still being processed: they hold a photo slot, and the form waits for them rather than saving without them.
  const [pendingUploads, setPendingUploads] = useState(0);
  const isLast = step === STEPS.length - 1;

  function set<K extends Field>(field: K, value: HostListingInput[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  /** Errors for the given fields only, from the one shared schema. */
  function errorsFor(fields: Field[]): Errors {
    const parsed = hostListingInputSchema.safeParse(values);
    if (parsed.success) return {};
    const found: Errors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as Field;
      if (fields.includes(field) && !found[field]) found[field] = issue.message;
    }
    return found;
  }

  function goNext() {
    const stepErrors = errorsFor(STEPS[step].fields);
    if (STEPS[step].fields.includes("photos") && pendingUploads > 0) stepErrors.photos = PHOTOS_PROCESSING;
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    setStep(step + 1);
    setFurthest(Math.max(furthest, step + 1));
  }

  // Busy until the listings page shows (the navigation is part of the action), so a second click can't publish twice.
  const [formError, save, submitting] = useActionState(async (_: string | null, input: HostListingInput): Promise<string | null> => {
    const result = props.mode === "create" ? await createHostListing(input) : await updateHostListing(props.listingId, input);
    if (!result.ok) return result.error;
    void queryClient.invalidateQueries({ queryKey: ["listings"] });
    void queryClient.invalidateQueries({ queryKey: ["search-listings"] });
    router.push(props.mode === "create" ? `/host/listings?created=${encodeURIComponent(result.data.id)}` : "/host/listings");
    return null;
  }, null);

  // Saves from any step: a mistake elsewhere opens its step instead, with the error showing.
  function submit() {
    const parsed = hostListingInputSchema.safeParse(values);
    const found = parsed.success ? {} : errorsFor(STEPS.flatMap((s) => s.fields));
    if (pendingUploads > 0) found.photos = PHOTOS_PROCESSING;
    setErrors(found);
    const firstWrong = STEPS.findIndex((s) => s.fields.some((field) => found[field]));
    if (firstWrong >= 0) setStep(firstWrong);
    else if (parsed.success) startTransition(() => save(parsed.data));
  }

  const hasErrors = (index: number) => STEPS[index].fields.some((field) => errors[field]);

  // Photos and their rooms change together: a photo keeps its room, wherever it moves.
  function setPhotos(photos: (current: string[]) => string[]) {
    setValues((current) => {
      const rooms = new Map(current.photos.map((url, i) => [url, current.photoRooms[i] ?? ""]));
      const next = photos(current.photos);
      return { ...current, photos: next, photoRooms: next.map((url) => rooms.get(url) ?? "") };
    });
  }

  function togglePhoto(url: string) {
    if (values.photos.includes(url)) setPhotos((photos) => photos.filter((p) => p !== url));
    else if (values.photos.length + pendingUploads < MAX_PHOTOS) setPhotos((photos) => [...photos, url]);
  }

  function setRoom(index: number, room: string) {
    set("photoRooms", values.photoRooms.map((r, i) => (i === index ? room : r)));
  }

  // Photos that aren't in the gallery (uploads, and ones it no longer offers) show only while selected: deselecting one
  // drops it from the listing.
  const uploadedPhotos = values.photos.filter((url) => !PHOTO_OPTIONS.includes(url));

  function addUploadedPhoto(url: string) {
    setPhotos((photos) => (photos.length < MAX_PHOTOS && !photos.includes(url) ? [...photos, url] : photos));
  }

  function toggleAmenity(amenity: string) {
    set("amenities", values.amenities.includes(amenity) ? values.amenities.filter((a) => a !== amenity) : [...values.amenities, amenity]);
  }

  type NumberField = "maxGuests" | "bedrooms" | "beds" | "baths" | "minNights" | "weeklyDiscount" | "monthlyDiscount";
  const numberField = (field: NumberField, label: string, min: number, max: number, stepBy = 1, hint?: string) => (
    <div className="flex flex-col gap-1">
      <TextInput
        label={label}
        type="number"
        min={min}
        max={max}
        step={stepBy}
        value={String(values[field])}
        onChange={(e) => set(field, Number(e.target.value))}
        error={errors[field]}
        aria-describedby={hint ? `${field}-hint` : undefined}
      />
      {hint && <span id={`${field}-hint`} className="text-body-sm text-muted">{hint}</span>}
    </div>
  );

  const select = (field: "propertyType" | "category" | "cityId", label: string, options: { value: string; label: string }[]) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={field} className="text-caption text-muted">{label}</label>
      <select id={field} value={values[field]} onChange={(e) => set(field, e.target.value)} className={fieldClass} aria-invalid={errors[field] ? true : undefined}>
        <option value="">Select…</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {errors[field] && <span className="text-body-sm text-error">{errors[field]}</span>}
    </div>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1120px] grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
    <div className="flex min-w-0 flex-col gap-6">
      <nav aria-label="Listing steps">
        <ol className="grid grid-cols-5 gap-2">
          {STEPS.map((s, index) => {
            const current = index === step;
            const done = index <= furthest && !current;
            return (
              <li key={s.label}>
                <button
                  type="button"
                  onClick={() => setStep(index)}
                  disabled={index > furthest || submitting}
                  aria-current={current ? "step" : undefined}
                  className="group flex w-full flex-col gap-2 rounded-sm text-left disabled:cursor-not-allowed"
                >
                  <span className={cn("h-1 w-full rounded-full transition-colors", index <= furthest || current ? "bg-ink" : "bg-hairline")} />
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className={cn(
                        "relative flex size-7 shrink-0 items-center justify-center rounded-full border text-caption transition-colors",
                        current && "border-ink bg-ink text-on-primary",
                        done && "border-ink bg-canvas text-ink group-hover:bg-surface-soft",
                        !current && !done && "border-hairline text-muted",
                      )}
                    >
                      {done && !hasErrors(index) ? <Check className="size-4" /> : index + 1}
                      {hasErrors(index) && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-error" />}
                    </span>
                    <span className={cn("hidden text-body-sm sm:inline", current ? "font-semibold text-ink" : "text-muted group-enabled:group-hover:text-ink")}>
                      {s.label}
                    </span>
                    <span className="sr-only sm:hidden">{s.label}</span>
                    {hasErrors(index) && <span className="sr-only">, has a problem</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <h1 className="text-display-md text-ink">{STEPS[step].title}</h1>

      {step === 0 && (
        <div className="flex flex-col gap-4">
          <TextInput label="Title" value={values.title} onChange={(e) => set("title", e.target.value)} error={errors.title} />
          {select("propertyType", "Property type", PROPERTY_TYPES.map((t) => ({ value: t, label: t })))}
          {select("category", "Category", HOST_CATEGORIES.map((c) => ({ value: c, label: c })))}
          <TextAreaField id="description" label="Description" rows={5} value={values.description}
            onChange={(v) => set("description", v)} error={errors.description} />
        </div>
      )}

      {step === 1 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">{select("cityId", "City", HOST_CITIES.map((c) => ({ value: c.id, label: `${c.name}, ${c.country}` })))}</div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <TextInput label="Address" value={values.address} onChange={(e) => set("address", e.target.value)} error={errors.address}
              aria-describedby="address-hint" />
            <span id="address-hint" className="text-body-sm text-muted">Only guests with a confirmed booking see it.</span>
          </div>
          <div className="sm:col-span-2">
            <TextAreaField id="neighborhood" label="The neighborhood (optional)" value={values.neighborhood}
              onChange={(v) => set("neighborhood", v)} error={errors.neighborhood} hint="What's nearby. Guests read it under the map." />
          </div>
          {numberField("maxGuests", "Guests", 1, 16)}
          {numberField("bedrooms", "Bedrooms", 0, 20)}
          {numberField("beds", "Beds", 1, 30)}
          {numberField("baths", "Baths", 0.5, 20, 0.5)}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-6">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-title-sm text-ink">Amenities</legend>
            <div className="grid grid-cols-2 gap-2">
              {AMENITY_OPTIONS.map((amenity) => (
                <label key={amenity} className="flex items-center gap-2 text-body-md text-ink">
                  <input type="checkbox" checked={values.amenities.includes(amenity)} onChange={() => toggleAmenity(amenity)} />
                  {amenity}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-title-sm text-ink">Photos (pick up to {MAX_PHOTOS}; the first is the cover)</legend>
            <PhotoUploader remaining={MAX_PHOTOS - values.photos.length} onReady={addUploadedPhoto} onPendingChange={setPendingUploads} />
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {uploadedPhotos.map((url, index) => (
                <button key={url} type="button" aria-label={`Uploaded photo ${index + 1}`} aria-pressed onClick={() => togglePhoto(url)}
                  className="relative aspect-square overflow-hidden rounded-sm border-2 border-ink">
                  <Image src={url} alt="" fill sizes="160px" className="object-cover" />
                  <span className="absolute left-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink text-caption text-on-primary">{values.photos.indexOf(url) + 1}</span>
                </button>
              ))}
              {PHOTO_OPTIONS.map((url, index) => {
                const position = values.photos.indexOf(url);
                return (
                  <button key={url} type="button" aria-label={`Photo ${index + 1}`} aria-pressed={position >= 0} onClick={() => togglePhoto(url)}
                    className={cn("relative aspect-square overflow-hidden rounded-sm border-2", position >= 0 ? "border-ink" : "border-transparent")}>
                    <Image src={url} alt="" fill sizes="160px" className="object-cover" />
                    {position >= 0 && (
                      <span className="absolute left-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink text-caption text-on-primary">{position + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>
            {errors.photos && <span className="text-body-sm text-error">{errors.photos}</span>}
            {values.photos.length > 0 && <PickedPhotos photos={values.photos} rooms={values.photoRooms} onRoom={setRoom} />}
          </fieldset>
        </div>
      )}

      {step === 3 && <HouseRulesStep values={values} set={set} errors={errors} />}

      {isLast && (
        <div className="flex flex-col gap-6">
          <TextInput label="Price per night" type="number" min={10} max={10000} value={String(values.pricePerNight)}
            onChange={(e) => set("pricePerNight", Number(e.target.value))} error={errors.pricePerNight} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {numberField("minNights", "Minimum stay (nights)", 1, 30)}
            {numberField("weeklyDiscount", "Weekly discount (%)", 0, 50, 1, "For stays of 7 to 27 nights")}
            {numberField("monthlyDiscount", "Monthly discount (%)", 0, 50, 1, "For stays of 28 nights or more")}
          </div>
          <dl className="flex flex-col gap-2 rounded-md border border-hairline p-4 text-body-sm text-body">
            <div className="flex justify-between"><dt>Title</dt><dd>{values.title}</dd></div>
            <div className="flex justify-between"><dt>Type</dt><dd>{values.propertyType} · {values.category}</dd></div>
            <div className="flex justify-between"><dt>City</dt><dd>{HOST_CITIES.find((c) => c.id === values.cityId)?.name}</dd></div>
            <div className="flex justify-between"><dt>Size</dt><dd>{values.maxGuests} guests · {values.bedrooms} bedrooms · {values.beds} beds · {values.baths} baths</dd></div>
            <div className="flex justify-between"><dt>Photos</dt><dd>{values.photos.length}</dd></div>
          </dl>
        </div>
      )}

      {formError && <p role="alert" className="text-body-sm text-error">{formError}</p>}

      <div className="flex justify-between gap-3 border-t border-hairline pt-4">
        <Button type="button" variant="tertiary" onClick={() => setStep((s) => s - 1)} disabled={step === 0 || submitting}>Back</Button>
        <div className="flex gap-3">
          {!isLast && <Button type="button" variant={props.mode === "edit" ? "secondary" : "primary"} onClick={goNext}>Next</Button>}
          {props.mode === "edit" && <Button type="button" onClick={submit} disabled={submitting}>Save</Button>}
          {props.mode === "create" && isLast && <Button type="button" onClick={submit} disabled={submitting}>Publish</Button>}
        </div>
      </div>
    </div>
    <ListingPreview values={values} />
    </div>
  );
}

/** The listing as guests will see its card, following the form as it's filled in. */
function ListingPreview({ values }: Readonly<{ values: HostListingInput }>) {
  const city = HOST_CITIES.find((c) => c.id === values.cityId);
  const cover = values.photos[0];
  return (
    <section aria-label="Preview" className="hidden lg:block">
      <div className="sticky top-24 flex flex-col gap-3 rounded-md p-4 shadow-airbnb">
        <p className="text-caption text-muted">What guests will see</p>
        <div className="relative aspect-square w-full overflow-hidden rounded-md bg-surface-strong">
          {cover ? (
            <Image src={cover} alt="" fill sizes="320px" className="object-cover" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-body-sm text-muted">Add a photo</span>
          )}
          {values.photos.length > 1 && (
            <span className="absolute bottom-2 right-2 rounded-full bg-canvas px-2 py-0.5 text-caption text-ink">{values.photos.length} photos</span>
          )}
        </div>
        <div className="flex flex-col gap-0.5">
          <p className={cn("text-title-sm", values.title.trim() ? "text-ink" : "text-muted")}>{values.title.trim() || "Your listing's title"}</p>
          <p className="text-body-sm text-muted">{city ? `${city.name}, ${city.country}` : "Pick a city"}</p>
          <p className="text-body-sm text-muted">
            {[values.propertyType, `${values.maxGuests} guests`, `${values.bedrooms} bedrooms`].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-body-md text-ink">
            <span className="font-semibold">${values.pricePerNight}</span> night
          </p>
        </div>
      </div>
    </section>
  );
}
