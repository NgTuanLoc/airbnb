"use client";

import Image from "next/image";
import { ROOM_OPTIONS } from "@/lib/host/options";
import type { HostListingInput } from "@/lib/host/schemas";
import { formatHour } from "@/lib/listing/stay-rules";

type Field = keyof HostListingInput;

export interface StepProps {
  values: HostListingInput;
  set: <K extends Field>(field: K, value: HostListingInput[K]) => void;
  errors: Partial<Record<Field, string>>;
}

export const fieldClass =
  "h-14 rounded-sm border border-hairline bg-canvas px-3 text-body-md text-ink focus:border-2 focus:border-ink focus:outline-none";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
// Turning quiet hours on starts from the usual night.
const QUIET_FROM = 22;
const QUIET_UNTIL = 7;

/** A textarea with its label, and a hint read out as its description. */
export function TextAreaField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  rows = 3,
}: Readonly<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  rows?: number;
}>) {
  const hintId = `${id}-hint`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-caption text-muted">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-sm border border-hairline bg-canvas p-3 text-body-md text-ink focus:border-2 focus:border-ink focus:outline-none"
        aria-invalid={error ? true : undefined}
        aria-describedby={hint ? hintId : undefined}
      />
      {hint && (
        <span id={hintId} className="text-body-sm text-muted">
          {hint}
        </span>
      )}
      {error && <span className="text-body-sm text-error">{error}</span>}
    </div>
  );
}

/** A whole hour of the day; `noneLabel` adds an empty choice (the value ""). */
function HourSelect({
  id,
  label,
  value,
  onChange,
  noneLabel,
}: Readonly<{
  id: string;
  label: string;
  value: number | null;
  onChange: (value: string) => void;
  noneLabel?: string;
}>) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-caption text-muted">
        {label}
      </label>
      <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={fieldClass}>
        {noneLabel && <option value="">{noneLabel}</option>}
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {formatHour(hour)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Check({
  label,
  checked,
  onChange,
}: Readonly<{ label: string; checked: boolean; onChange: (checked: boolean) => void }>) {
  return (
    <label className="flex items-center gap-2 text-body-md text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** When guests arrive and leave, the rules of the house, and how to get in. */
export function HouseRulesStep({ values, set, errors }: Readonly<StepProps>) {
  function setQuietHours(on: boolean) {
    set("quietHoursFrom", on ? QUIET_FROM : null);
    set("quietHoursUntil", on ? QUIET_UNTIL : null);
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-title-sm text-ink">Arrival and departure</legend>
        <HourSelect
          id="checkInFrom"
          label="Check-in from"
          value={values.checkInFrom}
          onChange={(v) => set("checkInFrom", Number(v))}
        />
        <HourSelect
          id="checkInUntil"
          label="Check-in until"
          value={values.checkInUntil}
          noneLabel="No limit"
          onChange={(v) => set("checkInUntil", v === "" ? null : Number(v))}
        />
        <HourSelect
          id="checkOutBy"
          label="Checkout by"
          value={values.checkOutBy}
          onChange={(v) => set("checkOutBy", Number(v))}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-title-sm text-ink">Rules</legend>
        <Check label="Smoking allowed" checked={values.smokingAllowed} onChange={(on) => set("smokingAllowed", on)} />
        <Check label="Events allowed" checked={values.eventsAllowed} onChange={(on) => set("eventsAllowed", on)} />
        <Check label="Quiet hours" checked={values.quietHoursFrom !== null} onChange={setQuietHours} />
        {values.quietHoursFrom !== null && (
          <div className="grid grid-cols-2 gap-4">
            <HourSelect
              id="quietHoursFrom"
              label="Quiet hours from"
              value={values.quietHoursFrom}
              onChange={(v) => set("quietHoursFrom", Number(v))}
            />
            <HourSelect
              id="quietHoursUntil"
              label="Quiet hours until"
              value={values.quietHoursUntil}
              onChange={(v) => set("quietHoursUntil", Number(v))}
            />
          </div>
        )}
        {errors.quietHoursUntil && <span className="text-body-sm text-error">{errors.quietHoursUntil}</span>}
        <p className="text-body-sm text-muted">
          Pets and self check-in are amenities: tick them on the Amenities &amp; photos step.
        </p>
      </fieldset>

      <TextAreaField
        id="checkInInstructions"
        label="Check-in instructions"
        rows={4}
        value={values.checkInInstructions}
        onChange={(v) => set("checkInInstructions", v)}
        error={errors.checkInInstructions}
        hint="Only guests with a confirmed booking see these."
      />
    </div>
  );
}

/** The picked photos in their order, the first as the cover, each with the room it shows. */
export function PickedPhotos({
  photos,
  rooms,
  onRoom,
}: Readonly<{ photos: string[]; rooms: string[]; onRoom: (index: number, room: string) => void }>) {
  return (
    <div className="mt-2 flex flex-col gap-2">
      <h3 id="picked-photos" className="text-title-sm text-ink">Your photos</h3>
      <p className="text-body-sm text-muted">Say which room each one shows, so guests can tour the place room by room.</p>
      <ol aria-labelledby="picked-photos" className="flex flex-col gap-2">
        {photos.map((url, index) => (
          <li key={url} className="flex items-center gap-3">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-sm">
              <Image src={url} alt="" fill sizes="56px" className="object-cover" />
            </span>
            <span className="flex w-28 shrink-0 flex-col">
              <label htmlFor={`photo-room-${index}`} className="text-body-sm text-ink">Room for photo {index + 1}</label>
              {index === 0 && <span className="text-caption text-muted">Cover</span>}
            </span>
            <select id={`photo-room-${index}`} value={rooms[index] ?? ""} onChange={(e) => onRoom(index, e.target.value)} className={fieldClass}>
              <option value="">No room</option>
              {ROOM_OPTIONS.map((room) => (
                <option key={room} value={room}>{room}</option>
              ))}
            </select>
          </li>
        ))}
      </ol>
    </div>
  );
}
