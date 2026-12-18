/**
 * Small illustrated city scenes for the "Where to next?" cards, in the same flat style as the
 * home hero (sky gradient, sun, dark landmark silhouettes). Pure SVG: nothing to download.
 */

type Scene = "DXB" | "LXR" | "CDG" | "LHR";

const SKY: Record<Scene, [string, string, string]> = {
  DXB: ["#0b1f4d", "#2f6fb8", "#f6c27a"],
  LXR: ["#3b1d5c", "#c4573a", "#f8c66a"],
  CDG: ["#26214f", "#a8558f", "#f5b49a"],
  LHR: ["#0f2a3f", "#3f7c8c", "#e9c48c"],
};

const INK = "#0d1630";

function Skyline({ code }: { code: Scene }) {
  switch (code) {
    case "CDG":
      return (
        <g fill={INK}>
          {/* Paris rooftops */}
          <path
            d="M0 260V222h34l8-10 8 10h30v-14h26v14h22l10-12 10 12h20v38z"
            opacity=".55"
          />
          <path d="M360 260v-30h18l10-12 10 12h2v30z" opacity=".55" />
          {/* Eiffel Tower */}
          <path
            fillRule="evenodd"
            d="M222 260l34-86h68l34 86h-22c-6-30-24-46-46-46s-40 16-46 46z"
          />
          <rect x="246" y="168" width="88" height="9" rx="2" />
          <path d="M262 168l16-70h24l16 70z" />
          <rect x="270" y="92" width="40" height="7" rx="2" />
          <path d="M281 92l7-58h4l7 58z" />
          <rect x="288.5" y="14" width="3" height="22" />
        </g>
      );
    case "DXB":
      return (
        <g fill={INK}>
          {/* skyline */}
          <path d="M0 260v-46h22v-20h18v30h16v-48h20v84z" opacity=".55" />
          <path
            d="M150 260v-64h16v-18h14v82zM196 260v-40h18v40z"
            opacity=".55"
          />
          {/* Burj Khalifa */}
          <path d="M232 260V128h10V96h8V66h6V40h4V8h2v32h4v26h6v30h8v32h10v132z" />
          {/* Burj Al Arab */}
          <path d="M326 260V142c26 22 46 62 48 118z" />
          <rect x="322" y="130" width="4" height="130" />
        </g>
      );
    case "LXR":
      return (
        <g fill={INK}>
          {/* palm */}
          <g opacity=".6">
            <rect x="52" y="190" width="5" height="70" />
            <path d="M54 192c-14-14-30-14-40-8 14-2 26 2 40 8zM55 192c14-14 30-14 40-8-14-2-26 2-40 8zM54 190c-4-18-16-28-28-30 10 6 20 16 28 30zM56 190c4-18 16-28 28-30-10 6-20 16-28 30z" />
          </g>
          {/* obelisk */}
          <path d="M150 260l4-140 6-12 6 12 4 140z" />
          {/* temple pylon with gate */}
          <path d="M196 260l10-92h58l6 92zM286 260l6-92h58l10 92z" />
          <path d="M268 260v-62h20v62z" opacity=".7" />
          {/* columns */}
          <g opacity=".75">
            <rect x="366" y="198" width="10" height="62" />
            <rect x="384" y="198" width="10" height="62" />
            <rect x="362" y="190" width="36" height="8" />
          </g>
        </g>
      );
    case "LHR":
      return (
        <g fill={INK}>
          {/* London Eye */}
          <g fill="none" stroke={INK} strokeWidth="3" opacity=".55">
            <circle cx="82" cy="170" r="62" />
            <path
              d="M82 108v124M20 170h124M38 126l88 88M126 126l-88 88"
              strokeWidth="1.5"
            />
          </g>
          <path d="M70 260l12-28 12 28z" opacity=".55" />
          {/* Parliament */}
          <path d="M150 260v-58h8v-10h6v10h20v-10h6v10h20v-10h6v10h20v-10h6v10h12v58z" />
          {/* Big Ben */}
          <path d="M268 260V88h36v172z" />
          <path d="M264 92l22-44 22 44z" />
          <rect x="284.5" y="22" width="3" height="28" />
          <circle cx="286" cy="112" r="11" fill="#f5e2b8" />
          <path d="M286 112v-7M286 112h5" stroke={INK} strokeWidth="1.6" />
        </g>
      );
  }
}

export function Landmark({ code }: { code: Scene }) {
  const [top, mid, low] = SKY[code];
  const id = `sky-${code}`;
  return (
    <svg
      viewBox="0 0 400 260"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset=".6" stopColor={mid} />
          <stop offset="1" stopColor={low} />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill={`url(#${id})`} />
      <circle cx="330" cy="70" r="26" fill="#ffd27a" opacity=".9" />
      <circle cx="330" cy="70" r="44" fill="#ffd27a" opacity=".15" />
      <g fill="#fff" opacity=".7">
        <circle cx="40" cy="30" r="1.2" />
        <circle cx="120" cy="54" r="1" />
        <circle cx="200" cy="22" r="1.3" />
        <circle cx="380" cy="140" r="1" />
      </g>
      <Skyline code={code} />
    </svg>
  );
}
