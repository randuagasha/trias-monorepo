interface AuthBlueprintPanelProps {
  variant: "login" | "register";
}

const CENTER = 250;
const ROUND = (value: number) => Number(value.toFixed(2));

function pointOnCircle(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: ROUND(CENTER + Math.cos(rad) * radius),
    y: ROUND(CENTER + Math.sin(rad) * radius),
  };
}

function arcPath(startDeg: number, endDeg: number, radius: number) {
  const start = pointOnCircle(startDeg, radius);
  const end = pointOnCircle(endDeg, radius);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function sectorPath(
  startDeg: number,
  endDeg: number,
  outerRadius: number,
  innerRadius: number,
) {
  const oStart = pointOnCircle(startDeg, outerRadius);
  const oEnd = pointOnCircle(endDeg, outerRadius);
  const iEnd = pointOnCircle(endDeg, innerRadius);
  const iStart = pointOnCircle(startDeg, innerRadius);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${oStart.x} ${oStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${oEnd.x} ${oEnd.y}`,
    `L ${iEnd.x} ${iEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${iStart.x} ${iStart.y}`,
    "Z",
  ].join(" ");
}

const TICKS = Array.from({ length: 72 }, (_, index) => {
  const angle = index * 5 - 90;
  const isMajor = index % 6 === 0;
  const isMid = index % 3 === 0;
  const inner = isMajor ? 204 : isMid ? 209 : 212;
  const outer = 220;
  return {
    index,
    isMajor,
    a: pointOnCircle(angle, inner),
    b: pointOnCircle(angle, outer),
  };
});

const SECTORS = Array.from({ length: 5 }, (_, index) => {
  const start = -126 + index * 72;
  const end = start + 58;
  return {
    index,
    d: sectorPath(start, end, 178, 128),
    fillClass:
      index === 0
        ? "fill-[var(--color-powder-blue)]/[0.58]"
        : index === 1
          ? "fill-[var(--color-dusty-rose)]/[0.52]"
          : index === 2
            ? "fill-[var(--color-paper)]/[0.74]"
            : "fill-[var(--color-soft-gray)]/[0.46]",
  };
});

const TRACE_NODES = [
  { id: "n1", angle: -90, radius: 194, label: "GATE", delay: "0s" },
  { id: "n2", angle: -18, radius: 194, label: "AUTH", delay: "0.9s" },
  { id: "n3", angle: 54, radius: 194, label: "SIGN", delay: "1.8s" },
  { id: "n4", angle: 126, radius: 194, label: "SYNC", delay: "2.7s" },
  { id: "n5", angle: 198, radius: 194, label: "CORE", delay: "3.6s" },
];

const INNER_NODES = [
  { id: "i1", angle: -45, radius: 108, delay: "0.5s" },
  { id: "i2", angle: 45, radius: 108, delay: "1.7s" },
  { id: "i3", angle: 135, radius: 108, delay: "2.9s" },
  { id: "i4", angle: 225, radius: 108, delay: "4.1s" },
];

export function AuthBlueprintPanel({ variant }: AuthBlueprintPanelProps) {
  const isLogin = variant === "login";
  const watermarkTop = isLogin ? "TRIASE" : "ACCESS";
  const watermarkBottom = isLogin ? "GATE·01" : "NODE·02";
  const panelCode = isLogin ? "SYS // AUTH-IN" : "SYS // ONBOARD";
  const hubTitle = isLogin ? "AUTH GATEWAY" : "KEY REGISTRY";
  const hubMeta = isLogin ? "VERIFICATION · ACTIVE" : "IDENTITY · PROVISION";

  const borderClass = isLogin
    ? "border-r border-[var(--color-charcoal)] max-[960px]:border-r-0 max-[960px]:border-b"
    : "border-l border-[var(--color-charcoal)] max-[960px]:border-l-0 max-[960px]:border-b";

  return (
    <aside
      className={`pointer-events-none relative flex min-h-svh select-none flex-col justify-between overflow-hidden bg-[var(--color-sage)] px-[clamp(24px,3vw,40px)] py-6 text-[var(--color-charcoal)] max-[960px]:order-0 max-[960px]:h-[84px] max-[960px]:min-h-[84px] max-[960px]:justify-center max-[960px]:px-5 max-[960px]:py-0 max-[520px]:h-16 max-[520px]:min-h-16 max-[520px]:px-4 ${borderClass}`}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-[linear-gradient(rgba(52,58,54,0.11)_1px,transparent_1px),linear-gradient(90deg,rgba(52,58,54,0.11)_1px,transparent_1px)] bg-[size:44px_44px] opacity-80" />
      <div className="absolute inset-x-0 top-1/2 h-px bg-[rgba(52,58,54,0.18)]" />
      <div className="absolute inset-y-0 left-1/2 w-px bg-[rgba(52,58,54,0.18)]" />

      <div className="absolute top-[38px] -left-[18px] z-0 whitespace-nowrap font-sans text-[clamp(96px,11vw,172px)] font-black leading-[0.82] tracking-[-0.07em] text-transparent [-webkit-text-stroke:1px_rgba(52,58,54,0.2)] max-[960px]:top-[10px] max-[960px]:-left-2 max-[960px]:text-[72px]">
        {watermarkTop}
      </div>
      <div className="absolute -right-5 bottom-6 z-0 whitespace-nowrap font-sans text-[clamp(96px,11vw,172px)] font-black leading-[0.82] tracking-[-0.07em] text-transparent [-webkit-text-stroke:1px_rgba(52,58,54,0.2)] max-[960px]:hidden">
        {watermarkBottom}
      </div>

      <div className="relative z-2 flex items-center justify-between gap-3 border-b border-[rgba(52,58,54,0.24)] pb-3 font-mono text-[9px] font-semibold uppercase leading-none tracking-[0.13em] text-[var(--color-charcoal)] max-[960px]:border-b-0 max-[960px]:pb-0">
        <span>{panelCode}</span>
        <span className="inline-flex items-center gap-[7px]">
          <i className="inline-block h-[6px] w-[6px] animate-[pulse_2.8s_ease-in-out_infinite] border border-[var(--color-charcoal)] bg-[var(--color-paper)] motion-reduce:animate-none" />
          LINK NOMINAL
        </span>
      </div>

      <div className="relative z-1 grid flex-1 place-items-center py-[18px] max-[960px]:absolute max-[960px]:-top-[120px] max-[960px]:left-1/2 max-[960px]:w-[320px] max-[960px]:-translate-x-1/2 max-[960px]:py-0 max-[960px]:opacity-[0.32]">
        <svg
          className="block h-auto w-[min(100%,540px)]"
          viewBox="0 0 500 500"
          fill="none"
          focusable="false"
        >
          {/* Fixed reference frame */}
          <line x1="20" y1="250" x2="480" y2="250" stroke="rgba(52,58,54,0.22)" strokeWidth="0.8" />
          <line x1="250" y1="20" x2="250" y2="480" stroke="rgba(52,58,54,0.22)" strokeWidth="0.8" />
          <line x1="88" y1="88" x2="412" y2="412" stroke="rgba(52,58,54,0.12)" strokeWidth="0.8" strokeDasharray="4 6" />
          <line x1="412" y1="88" x2="88" y2="412" stroke="rgba(52,58,54,0.12)" strokeWidth="0.8" strokeDasharray="4 6" />

          <circle cx="250" cy="250" r="238" stroke="var(--color-charcoal)" strokeOpacity="0.2" strokeWidth="0.8" />
          <circle cx="250" cy="250" r="222" stroke="var(--color-charcoal)" strokeOpacity="0.45" strokeWidth="1" />
          <circle cx="250" cy="250" r="194" stroke="var(--color-charcoal)" strokeOpacity="0.2" strokeWidth="0.8" />

          {/* Corner calibration brackets */}
          <path d="M 38 72 V 38 H 72" stroke="rgba(52,58,54,0.42)" strokeWidth="1.1" />
          <path d="M 462 72 V 38 H 428" stroke="rgba(52,58,54,0.42)" strokeWidth="1.1" />
          <path d="M 38 428 V 462 H 72" stroke="rgba(52,58,54,0.42)" strokeWidth="1.1" />
          <path d="M 462 428 V 462 H 428" stroke="rgba(52,58,54,0.42)" strokeWidth="1.1" />

          {/* Outer degree tick ring — slow clockwise */}
          <g className="animate-[spin_96s_linear_infinite] [transform-box:view-box] [transform-origin:250px_250px] motion-reduce:animate-none">
            {TICKS.map((tick) => (
              <line
                key={tick.index}
                x1={tick.a.x}
                y1={tick.a.y}
                x2={tick.b.x}
                y2={tick.b.y}
                stroke={tick.isMajor ? "var(--color-charcoal)" : "rgba(52,58,54,0.32)"}
                strokeWidth={tick.isMajor ? "1.1" : "0.8"}
              />
            ))}
            <path d={arcPath(-35, 35, 230)} stroke="var(--color-charcoal)" strokeOpacity="0.72" strokeWidth="2" />
            <path d={arcPath(145, 215, 230)} stroke="var(--color-charcoal)" strokeOpacity="0.72" strokeWidth="2" />
          </g>

          {/* Radial trace lines and pulsing perimeter nodes — fixed */}
          <g>
            {TRACE_NODES.map((node) => {
              const outer = pointOnCircle(node.angle, node.radius);
              const inner = pointOnCircle(node.angle, 94);
              const labelPos = pointOnCircle(node.angle, 240);
              return (
                <g key={node.id}>
                  <line
                    x1={inner.x}
                    y1={inner.y}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="rgba(52,58,54,0.35)"
                    strokeWidth="0.9"
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx={outer.x}
                    cy={outer.y}
                    r="11"
                    className="animate-[pulse_4.5s_ease-in-out_infinite] fill-[var(--color-paper)]/[0.25] stroke-[var(--color-charcoal)]/[0.5] motion-reduce:animate-none"
                    strokeWidth="0.8"
                    style={{ animationDelay: node.delay }}
                  />
                  <circle
                    cx={outer.x}
                    cy={outer.y}
                    r="4.5"
                    fill="var(--color-paper)"
                    stroke="var(--color-charcoal)"
                    strokeWidth="1.2"
                  />
                  <text
                    x={labelPos.x}
                    y={ROUND(labelPos.y + 3)}
                    textAnchor="middle"
                    className="fill-[var(--color-charcoal)] font-mono text-[8px] font-bold tracking-[0.14em]"
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Five-sector schematic ring — slow counter-clockwise */}
          <g className="animate-[spin_68s_linear_infinite_reverse] [transform-box:view-box] [transform-origin:250px_250px] motion-reduce:animate-none">
            {SECTORS.map((sector) => (
              <path
                key={sector.index}
                d={sector.d}
                className={sector.fillClass}
                stroke="rgba(52,58,54,0.42)"
                strokeWidth="1"
              />
            ))}
          </g>

          {/* Dashed orbital ring — medium clockwise */}
          <g className="animate-[spin_44s_linear_infinite] [transform-box:view-box] [transform-origin:250px_250px] motion-reduce:animate-none">
            <circle
              cx="250"
              cy="250"
              r="118"
              stroke="var(--color-charcoal)"
              strokeOpacity="0.55"
              strokeWidth="1"
              strokeDasharray="5 7"
            />
            {INNER_NODES.map((node) => {
              const pos = pointOnCircle(node.angle, node.radius);
              return (
                <g key={node.id}>
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="7"
                    className="animate-[pulse_4.5s_ease-in-out_infinite] fill-[var(--color-powder-blue)]/[0.35] stroke-[var(--color-charcoal)]/[0.5] motion-reduce:animate-none"
                    strokeWidth="0.8"
                    style={{ animationDelay: node.delay }}
                  />
                  <circle cx={pos.x} cy={pos.y} r="2.7" fill="var(--color-charcoal)" />
                </g>
              );
            })}
          </g>

          {/* Inner technical reticle — slow counter-clockwise */}
          <g className="animate-[spin_56s_linear_infinite_reverse] [transform-box:view-box] [transform-origin:250px_250px] motion-reduce:animate-none">
            <circle
              cx="250"
              cy="250"
              r="98"
              stroke="var(--color-charcoal)"
              strokeOpacity="0.38"
              strokeWidth="1"
              strokeDasharray="1.5 6"
            />
            <path d={arcPath(-18, 48, 103)} stroke="var(--color-paper)" strokeWidth="2" />
            <path d={arcPath(162, 228, 103)} stroke="var(--color-paper)" strokeWidth="2" />
          </g>

          {/* Static central core hub */}
          <g>
            <circle cx="250" cy="250" r="88" fill="rgba(52,58,54,0.16)" />
            <circle
              cx="250"
              cy="250"
              r="84"
              fill="var(--color-paper)"
              stroke="var(--color-charcoal)"
              strokeWidth="1.2"
            />
            <circle
              cx="250"
              cy="250"
              r="76"
              stroke="rgba(52,58,54,0.22)"
              strokeWidth="0.8"
              strokeDasharray="2 5"
            />
            <line x1="214" y1="238" x2="286" y2="238" stroke="rgba(52,58,54,0.26)" strokeWidth="0.8" />
            <line x1="214" y1="268" x2="286" y2="268" stroke="rgba(52,58,54,0.26)" strokeWidth="0.8" />
            <text
              x="250"
              y="228"
              textAnchor="middle"
              className="fill-[var(--color-muted-on-light)] font-mono text-[7.5px] font-semibold tracking-[0.14em]"
            >
              TRIASE / 01
            </text>
            <text
              x="250"
              y="257"
              textAnchor="middle"
              className="fill-[var(--color-charcoal)] font-mono text-[10.5px] font-extrabold tracking-[0.08em]"
            >
              {hubTitle}
            </text>
            <text
              x="250"
              y="283"
              textAnchor="middle"
              className="fill-[var(--color-muted-on-light)] font-mono text-[6.5px] font-semibold tracking-[0.1em]"
            >
              {hubMeta}
            </text>
            <circle
              cx="250"
              cy="300"
              r="3"
              className="animate-[pulse_2.4s_ease-in-out_infinite] fill-[var(--color-dusty-rose)] stroke-[var(--color-charcoal)] motion-reduce:animate-none"
              strokeWidth="0.8"
            />
          </g>
        </svg>
      </div>

      <div className="relative z-2 flex items-center justify-between gap-3 border-t border-[rgba(52,58,54,0.24)] pt-3 font-mono text-[9px] font-semibold uppercase leading-none tracking-[0.13em] text-[var(--color-muted-on-light)] max-[960px]:hidden">
        <span>
          <i className="mr-[6px] not-italic text-[var(--color-charcoal)]">+</i>
          5-STAGE TOPOLOGY
        </span>
        <span>RADIAL MONITOR / 0.12 RPM</span>
      </div>
    </aside>
  );
}
