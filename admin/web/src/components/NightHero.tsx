import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { staysQuery, type Listing } from "../api/admin";
import { cx } from "../lib/cx";
import { addDays } from "../lib/dates";
import { formatCount } from "../lib/format";
import { busiestCities, type CityShare } from "../lib/occupancy";
import { plural } from "../lib/plural";
import { LoadError } from "./LoadError";
import { Building, BUILDINGS } from "./Skyline";

const SPANS = [
  { nights: 1, name: "Tonight" },
  { nights: 7, name: "7 nights" },
  { nights: 30, name: "30 nights" },
] as const;
type Nights = (typeof SPANS)[number]["nights"];

const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });
const dayAndMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const NIGHT_SKY =
  "radial-gradient(70% 46% at 62% 84%, rgb(255 178 84 / 0.34), rgb(255 178 84 / 0)), linear-gradient(180deg, var(--color-ink) 0%, var(--color-dusk) 60%, var(--color-glow) 100%)";
const INSET = "px-[clamp(20px,3vw,40px)]";

type NightHeroProps = Readonly<{ rooms: UseQueryResult<readonly Listing[]>; today: string }>;

// The Overview's hero: tonight (or the next 7 or 30 nights) as a skyline of the busiest cities, one building each whose
// windows light up for its share of rooms (or nights) booked. The city under the pointer or in focus tells its numbers.
export function NightHero({ rooms, today }: NightHeroProps) {
  const [nights, setNights] = useState<Nights>(1);
  const [pointed, setPointed] = useState<string>();
  const stays = useQuery({ ...staysQuery(today, nights), placeholderData: keepPreviousData });
  // The stays still showing while the next span loads count the nights they were read for.
  const span = stays.data;
  const failed = rooms.error ?? stays.error;

  let text = { headline: "Counting the lights", sub: "" };
  let body: ReactNode = <div className="h-24" />;
  if (rooms.data && span) {
    const listed = rooms.data.map((room) => ({ id: room.id, city: room.location.city }));
    const cities = busiestCities(listed, span.stays, span.from, span.nights, Infinity);
    text = sentences(cities, span.nights, span.from, pointed);
    body = cities.length > 0 && (
      <Skyline
        cities={cities.slice(0, BUILDINGS)}
        nights={span.nights}
        onPoint={setPointed}
        refreshing={stays.isPlaceholderData}
      />
    );
  } else if (failed) {
    text = { headline: "Rooms booked, by city", sub: "" };
    body = (
      <div className={cx("relative pt-6 pb-10", INSET)}>
        <LoadError what="the rooms and their stays" error={failed} onRetry={() => void retry(rooms, stays)} />
      </div>
    );
  }

  return (
    <section
      aria-label="Rooms booked, by city"
      aria-busy={!span || stays.isPlaceholderData}
      className="night relative overflow-hidden rounded-[32px] text-paper"
      style={{ background: NIGHT_SKY }}
    >
      <Sky />
      <div className={cx("relative flex flex-wrap items-start justify-between gap-x-8 gap-y-5 pt-9 pb-2", INSET)}>
        <div className="flex-[1_1_480px]">
          <h2 className="text-display font-semibold">{text.headline}</h2>
          <p aria-live="polite" className="mt-2.5 min-h-[1.5em] text-lead text-moon">
            {text.sub}
          </p>
        </div>
        <SpanToggle nights={nights} onPick={setNights} />
      </div>
      {body}
    </section>
  );
}

function retry(...queries: readonly UseQueryResult<unknown>[]) {
  return Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()));
}

const total = (cities: readonly CityShare[], of: (city: CityShare) => number) =>
  cities.reduce((sum, city) => sum + of(city), 0);

// The headline and the line under it: the span's counts, or the city under the pointer's.
function sentences(cities: readonly CityShare[], nights: number, from: string, pointed: string | undefined) {
  const rooms = total(cities, (city) => city.rooms);
  if (rooms === 0)
    return { headline: "No rooms are listed yet", sub: "Their lights show up here once hosts list them." };
  const booked = total(cities, (city) => city.booked);
  const offered = total(cities, (city) => city.nights);
  const city = cities.find(({ city: name }) => name === pointed);
  if (nights === 1) {
    return {
      headline: `${plural(booked, "room")} ${booked === 1 ? "has" : "have"} a light on tonight`,
      sub: city
        ? `${city.city}: ${formatCount(city.booked)} of ${plural(city.rooms, "room")} occupied, ${formatCount(city.rooms - city.booked)} free.`
        : `That is ${percent.format(booked / rooms)} of ${plural(rooms, "listed room")}.`,
    };
  }
  const lastNight = dayAndMonth.format(new Date(addDays(from, nights - 1)));
  return {
    headline: `${plural(booked, "night")} ${booked === 1 ? "is" : "are"} booked ${nights === 7 ? "this week" : "for the month ahead"}`,
    sub: city
      ? `${city.city}: ${formatCount(city.booked)} of ${plural(city.nights, "night")} booked, ${formatCount(city.nights - city.booked)} free.`
      : `That is ${percent.format(booked / offered)} of the ${formatCount(offered)} nights on offer up to ${lastNight}.`,
  };
}

function SpanToggle({ nights, onPick }: Readonly<{ nights: Nights; onPick: (nights: Nights) => void }>) {
  return (
    <fieldset aria-label="Span" className="flex min-w-0 gap-0.5 rounded-full bg-deep p-1">
      {SPANS.map((span) => (
        <button
          key={span.nights}
          type="button"
          aria-pressed={span.nights === nights}
          onClick={() => onPick(span.nights)}
          className={cx(
            "h-11 cursor-pointer rounded-full px-[18px] text-small font-semibold whitespace-nowrap",
            span.nights === nights ? "bg-lamp text-ink" : "text-paper",
          )}
        >
          {span.name}
        </button>
      ))}
    </fieldset>
  );
}

type SkylineProps = Readonly<{
  cities: readonly CityShare[];
  nights: number;
  onPoint: (city: string | undefined) => void;
  refreshing: boolean;
}>;

// The cities in alphabetical order, so each keeps its place and its building while the span changes; on a narrow
// screen the skyline scrolls sideways.
function Skyline({ cities, nights, onPoint, refreshing }: SkylineProps) {
  const unit = nights === 1 ? "room" : "night";
  return (
    <>
      <div className={cx("no-scrollbar relative mt-1 overflow-x-auto transition-opacity", refreshing && "opacity-60")}>
        <div className="relative flex min-w-[1120px] items-end justify-between gap-2.5 px-10 pt-6">
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[88px] bg-ground" />
          {cities
            .toSorted((a, b) => a.city.localeCompare(b.city))
            .map((city, i) => (
              <button
                key={city.city}
                type="button"
                aria-label={`${city.city}, ${percent.format(city.share)} booked, ${formatCount(city.booked)} of ${plural(nights === 1 ? city.rooms : city.nights, unit)}`}
                onMouseEnter={() => onPoint(city.city)}
                onMouseLeave={() => onPoint(undefined)}
                onFocus={() => onPoint(city.city)}
                onBlur={() => onPoint(undefined)}
                className="relative flex cursor-default flex-col items-center rounded-xl"
              >
                <Building index={i} share={city.share} />
                <span className="flex h-[88px] flex-col items-center pt-3.5">
                  <span className="font-medium text-moon">{city.city}</span>
                  <span className="text-[23px] leading-[1.3] font-semibold tracking-[-0.02em]">
                    {percent.format(city.share)}
                  </span>
                </span>
              </button>
            ))}
        </div>
      </div>
      <Legend unit={unit} />
    </>
  );
}

function Legend({ unit }: Readonly<{ unit: string }>) {
  const swatch = "m-[3px] h-[13px] w-2.5 rounded-[2px] shadow-[0_0_0_4px_var(--color-reed)]";
  return (
    <div
      className={cx(
        "relative -mt-px flex flex-wrap gap-x-[22px] gap-y-2 bg-ground pt-px pb-[22px] text-small text-fog",
        INSET,
      )}
    >
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className={cx(swatch, "bg-lamp")} />
        Booked
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className={cx(swatch, "bg-window")} />
        Free
      </span>
      <span>The busiest cities. Each window stands for 5% of a city's {unit}s.</span>
    </div>
  );
}

function Sky() {
  const stars = [
    [742, 150, 1.6],
    [866, 128, 1.2],
    [590, 164, 1.2],
    [1012, 160, 1.8],
    [428, 176, 1.5],
    [252, 190, 1.2],
    [1108, 118, 1.2],
  ];
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 1344 500"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0"
    >
      <path
        d="M0 330c90-56 190-70 300-24 90-70 210-92 330-30 110-64 250-70 350-6 120-60 250-54 364 10v220H0z"
        opacity=".7"
        className="fill-hill"
      />
      <g className="fill-star">
        {stars.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
    </svg>
  );
}
