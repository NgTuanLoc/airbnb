import type { ReactNode } from "react";
import { cx } from "../lib/cx";

// The night hero's buildings, drawn after the Lamplit design: seven shapes, each with 20 windows in rows, every window
// 5% of a city's rooms (or nights). The artwork's colours are its own; only the windows wear the theme's.

// A row of windows: where it starts and how wide it is in the building, how far down, and how many windows.
type Row = readonly [x: number, width: number, y: number, windows: number];
type Shape = Readonly<{ width: number; height: number; art: ReactNode; rows: readonly Row[] }>;

const across = (x: number, width: number, windows: number, ys: readonly number[]): Row[] =>
  ys.map((y) => [x, width, y, windows]);

const SHAPES: readonly Shape[] = [
  {
    width: 148,
    height: 168,
    art: (
      <>
        <rect x="14" y="30" width="120" height="138" fill="#3F6B66" />
        <path d="M24 6h100l22 30c-7 4-14 3-20 1H22c-6 2-13 3-20-1z" fill="#A65846" />
        <path d="M40 6 28 37M57 6l-6 31M74 6v31M91 6l6 31M108 6l12 31" stroke="#8B4638" strokeWidth="2.5" />
        <path d="M22 4h104v5H22z" fill="#C27760" />
        <path d="M26 138h96v30H26z" fill="#1C444A" />
        <path d="M42 138v30M58 138v30M74 138v30M90 138v30M106 138v30" stroke="#3F6B66" strokeWidth="2" />
        <path d="M8 38v12M140 38v12" stroke="#8B4638" strokeWidth="1.5" />
        <ellipse cx="8" cy="57" rx="7" ry="8" fill="#E8604A" />
        <ellipse cx="140" cy="57" rx="7" ry="8" fill="#F0A02F" />
      </>
    ),
    rows: across(14, 120, 5, [46, 69, 92, 115]),
  },
  {
    width: 180,
    height: 190,
    art: (
      <>
        <path d="m-14 190 15-52 6 18 6-30 9 30 6-14 10 48zM150 190l12-44 6 14 8-36 9 38 5-10 9 38z" fill="#19494D" />
        <path d="M122 26h14v44h-14z" fill="#5F7F80" />
        <path d="M90 2 172 190H8z" fill="#2E616B" />
        <path d="M3 190 90-3l87 193" fill="none" stroke="#0F343C" strokeWidth="11" />
        <path d="M62 172h56v18H62z" fill="#184249" />
      </>
    ),
    rows: [2, 3, 4, 5, 6].map((windows, i) => [0, 180, 54 + i * 23, windows]),
  },
  {
    width: 140,
    height: 219,
    art: (
      <>
        <path d="M31 196v23M57 196v23M83 196v23M109 196v23" stroke="#4A6468" strokeWidth="6" />
        <path d="M14 72h112l-7 127H21z" fill="#4B6669" />
        <path d="m70 10 64 68h-20L70 34 26 78H6z" fill="#8B5B48" />
        <path d="M70 30 116 78H24z" fill="#6E4638" />
        <path d="M75 16 60-4M65 16 80-4" stroke="#8B5B48" strokeWidth="5" strokeLinecap="round" />
        <path d="M16 197h108v6H16z" fill="#33535A" />
      </>
    ),
    rows: across(21, 98, 4, [84, 107, 130, 153, 176]),
  },
  {
    width: 164,
    height: 200,
    art: (
      <>
        <path d="M168 200c4-34 2-62-8-88" fill="none" stroke="#4E6A58" strokeWidth="5" strokeLinecap="round" />
        <path
          d="M160 112c-16-8-28-4-34 8 12-6 22-6 34-8zM160 112c-6-16-18-22-30-18 12 4 20 10 30 18zM160 112c4-16 16-24 28-20-12 4-20 12-28 20zM160 112c14-8 28-4 32 8-10-6-20-8-32-8z"
          fill="#3F7F67"
        />
        <path d="M49 38h66v30H49zM30 84h104v30H30zM18 132h128v60H18z" fill="#3A6A64" />
        <path d="M82-2c6 20 24 34 46 42H36c22-8 40-22 46-42z" fill="#8D7750" />
        <path d="M49 64h66c6 11 16 18 30 23H19c14-5 24-12 30-23z" fill="#7D6845" />
        <path d="M30 110h104c5 11 14 19 28 25H2c14-6 23-14 28-25z" fill="#8D7750" />
        <path d="M8 190h148v10H8z" fill="#29505A" />
      </>
    ),
    rows: [[49, 66, 45, 3], [30, 104, 91, 5], ...across(18, 128, 6, [141, 164])],
  },
  {
    width: 156,
    height: 158,
    art: (
      <>
        <path d="M0 42h51v116H0z" fill="#3C7180" />
        <path d="M0 42c8-2 8-14 25-16 18 2 18 14 26 16z" fill="#548896" />
        <path d="M52 18h51v140H52z" fill="#5C8480" />
        <path d="m52 18 9-13h33l9 13z" fill="#7BA09A" />
        <path d="M104 42h52v116h-52z" fill="#46667C" />
        <path d="M104 42v-7h9v-6h9v-5h16v5h9v6h9v7z" fill="#617F94" />
        <path d="M-3 42h57v4H-3zM49 18h57v4H49zM101 42h58v4h-58z" fill="#0F343C" opacity=".45" />
        <path
          d="M9 158v-16c0-22 33-22 33 0v16zM61 158v-16c0-22 33-22 33 0v16zM113 158v-16c0-22 34-22 34 0v16z"
          fill="#143B43"
        />
      </>
    ),
    rows: [
      [52, 51, 32, 2],
      ...[55, 78, 101].flatMap((y): Row[] => [
        [0, 51, y, 2],
        [52, 51, y, 2],
        [104, 52, y, 2],
      ]),
    ],
  },
  {
    width: 170,
    height: 180,
    art: (
      <>
        <path d="M85-10v16" stroke="#D49A4E" strokeWidth="3" strokeLinecap="round" />
        <path d="M40 40h90v52H40zM20 108h130v62H20z" fill="#38656F" />
        <path d="M85 0c7 20 32 36 68 41-6 6-20 5-30 5H47c-10 0-24 1-30-5C53 36 78 20 85 0z" fill="#A65846" />
        <path d="M40 88h90c8 12 22 19 40 21-8 7-18 6-28 6H28c-10 0-20 1-28-6 18-2 32-9 40-21z" fill="#8F4B3D" />
        <path d="M12 168h146v6H12zM4 174h162v6H4z" fill="#29505A" />
      </>
    ),
    rows: [...across(40, 90, 4, [49, 71]), ...across(20, 130, 6, [121, 144])],
  },
  {
    width: 96,
    height: 284,
    art: (
      <>
        <path d="M50 14v10M66 14v10" stroke="#6F8E93" strokeWidth="3" />
        <rect x="45" y="0" width="26" height="16" rx="4" fill="#88A5A8" />
        <path d="M18 22h60v262H18z" fill="#4A7482" />
        <path d="M14 20h68v6H14z" fill="#64909C" />
        <circle cx="26" cy="15" r="7" fill="#3F7F67" />
        <circle cx="36" cy="17" r="5" fill="#4E9476" />
        <path d="M12 256h72l-4 11H16z" fill="#C9513C" />
        <path d="M28 267h40v17H28z" fill="#143B43" />
      </>
    ),
    rows: across(
      18,
      60,
      2,
      Array.from({ length: 10 }, (_, i) => 32 + i * 22),
    ),
  },
];

export const BUILDINGS = SHAPES.length;
const WINDOWS = 20;

// The order a building's windows light in: scattered, the same every time, and different from its neighbours'.
function lightingOrder(building: number) {
  const scatter = (pane: number) => ((pane * 7 + building * 5 + 3) * 13) % 41;
  const order = Array.from({ length: WINDOWS }, (_, pane) => pane).toSorted((a, b) => scatter(a) - scatter(b));
  return order.reduce<number[]>((rank, pane, place) => rank.with(pane, place), new Array<number>(WINDOWS).fill(0));
}

// Building `index`, its windows lit for `share` of its rooms; each window takes its turn to light (in order along the
// skyline), unless motion is reduced.
export function Building({ index, share }: Readonly<{ index: number; share: number }>) {
  const { width, height, art, rows } = SHAPES[index % BUILDINGS];
  const rank = lightingOrder(index);
  const lit = Math.round(share * WINDOWS);
  // The windows before row `r`.
  const before = (r: number) => rows.slice(0, r).reduce((sum, row) => sum + row[3], 0);
  return (
    <span aria-hidden="true" className="relative block" style={{ width, height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="absolute inset-0 overflow-visible"
      >
        {art}
      </svg>
      {rows.map(([x, rowWidth, y, count], r) => (
        <span
          key={y * 1000 + x}
          className="absolute flex justify-center gap-[7px]"
          style={{ left: x, top: y, width: rowWidth }}
        >
          {Array.from({ length: count }, (_, i) => {
            const place = rank[before(r) + i];
            return (
              <span
                key={place}
                className={cx(
                  "h-[15px] w-3 rounded-[2px] transition-[background-color,box-shadow] duration-400 motion-reduce:transition-none",
                  place < lit
                    ? "bg-lamp shadow-[0_0_10px_rgba(255,196,94,0.55)] motion-safe:animate-lamp"
                    : "bg-window",
                )}
                style={{ animationDelay: `${150 + place * 45 + index * 110}ms` }}
              />
            );
          })}
        </span>
      ))}
    </span>
  );
}

// The night behind the skyline: the sky's gradient, warm where the city glows, and its hills and stars.
export const NIGHT_SKY =
  "radial-gradient(70% 46% at 62% 84%, rgb(255 178 84 / 0.34), rgb(255 178 84 / 0)), linear-gradient(180deg, var(--color-night) 0%, var(--color-dusk) 60%, var(--color-glow) 100%)";

export function Sky() {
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
