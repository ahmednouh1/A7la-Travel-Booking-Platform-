/**
 * Home hero illustration (pure SVG, no image files): an Egyptian dusk with pyramids,
 * dunes, the Nile and a plane on a dotted route. Decorative only.
 */
const STARS: [number, number, number][] = [
  [80, 60, 1.4],
  [210, 120, 1],
  [330, 40, 1.6],
  [470, 95, 1],
  [610, 30, 1.2],
  [700, 140, 0.9],
  [820, 70, 1.5],
  [960, 35, 1],
  [1120, 90, 1.3],
  [1240, 40, 1],
  [1360, 110, 1.6],
  [1400, 30, 1],
  [150, 200, 0.9],
  [540, 190, 1.1],
  [1010, 170, 0.9],
  [1300, 200, 1.2],
  [380, 230, 0.8],
  [760, 240, 0.9],
];

export function HeroArt({ fade = true }: { fade?: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 600"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#081230" />
          <stop offset="0.45" stopColor="#14307a" />
          <stop offset="0.75" stopColor="#7a4a8c" />
          <stop offset="0.92" stopColor="#f0a45e" />
        </linearGradient>
        <radialGradient id="hero-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff4c2" />
          <stop offset="0.55" stopColor="#fcd34d" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
        <radialGradient id="hero-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fcd34d" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fcd34d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hero-nile" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
        <linearGradient id="hero-fade" x1="0" y1="0" x2="0" y2="1">
          {/* fades into the page colour (white, or the dark page in dark mode: see globals.css) */}
          <stop offset="0" style={{ stopColor: "var(--page-fade, #ffffff)" }} stopOpacity="0" />
          <stop offset="1" style={{ stopColor: "var(--page-fade, #ffffff)" }} stopOpacity="1" />
        </linearGradient>
      </defs>

      <rect width="1440" height="600" fill="url(#hero-sky)" />
      {STARS.map(([x, y, r]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={r}
          fill="#ffffff"
          opacity="0.75"
        />
      ))}

      {/* sun with a soft glow, sitting behind the pyramids */}
      <circle cx="1065" cy="395" r="230" fill="url(#hero-glow)" />
      <circle cx="1065" cy="395" r="92" fill="url(#hero-sun)" />

      {/* dotted flight route and plane */}
      <path
        d="M 120 470 C 360 300, 560 250, 820 170 S 1180 110, 1300 70"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="2.5"
        strokeDasharray="2 12"
        strokeLinecap="round"
      />
      <g transform="translate(1300 70) rotate(-22) scale(1.6)">
        <path
          d="M10 0 L-6 -4.5 L-3 0 L-6 4.5 Z M-1 -1.4 L-5 -10 L-2.2 -10 L4 -1.4 Z M-1 1.4 L-5 10 L-2.2 10 L4 1.4 Z"
          fill="#ffffff"
        />
      </g>

      {/* far dunes */}
      <path
        d="M0 470 C 220 430, 420 455, 640 440 S 1060 420, 1440 445 L1440 600 L0 600 Z"
        fill="#c9844a"
        opacity="0.85"
      />

      {/* pyramids: lit face and shaded face */}
      <path d="M860 470 L1010 300 L1080 470 Z" fill="#f2c27b" />
      <path d="M1010 300 L1080 470 L1170 470 Z" fill="#c98a4b" />
      <path d="M1090 470 L1200 345 L1250 470 Z" fill="#eab36c" />
      <path d="M1200 345 L1250 470 L1320 470 Z" fill="#b97a3f" />
      <path d="M780 470 L840 400 L870 470 Z" fill="#e7ad66" />
      <path d="M840 400 L870 470 L905 470 Z" fill="#b5763c" />

      {/* palm trees on the river bank */}
      <g fill="#3b2a1c">
        <path d="M318 492 q4 -40 -2 -78 l5 0 q5 38 1 78 z" />
        <path d="M319 416 q-30 -6 -46 10 q22 -4 46 -4 z M321 416 q30 -8 48 6 q-24 -2 -48 0 z M320 414 q-14 -22 -36 -22 q20 8 34 24 z M320 414 q12 -24 34 -26 q-18 10 -32 28 z" />
        <path d="M372 495 q3 -30 -2 -58 l4 0 q4 28 1 58 z" />
        <path d="M373 439 q-22 -5 -34 8 q16 -3 34 -3 z M375 439 q22 -6 36 5 q-18 -2 -36 0 z M374 437 q-10 -17 -27 -17 q15 6 25 18 z" />
      </g>

      {/* near dunes and the Nile */}
      <path
        d="M0 520 C 260 480, 520 505, 760 492 S 1180 470, 1440 500 L1440 600 L0 600 Z"
        fill="#dba25e"
      />
      <path
        d="M0 548 C 240 520, 460 540, 700 530 S 1150 512, 1440 532 L1440 566 C 1150 548, 930 566, 700 562 S 240 552, 0 580 Z"
        fill="url(#hero-nile)"
        opacity="0.9"
      />
      <path
        d="M120 545 C 300 532, 520 546, 700 541"
        stroke="#93c5fd"
        strokeOpacity="0.7"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M820 532 C 980 524, 1160 526, 1320 532"
        stroke="#93c5fd"
        strokeOpacity="0.6"
        strokeWidth="2"
        fill="none"
      />

      {/* fade into the page so the search card can overlap */}
      {fade ? (
        <rect y="520" width="1440" height="80" fill="url(#hero-fade)" />
      ) : null}
    </svg>
  );
}
