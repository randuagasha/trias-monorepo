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
    tone:
      index === 0
        ? "sector-blue"
        : index === 1
          ? "sector-rose"
          : index === 2
            ? "sector-paper"
            : "sector-neutral",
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

  return (
    <aside className={`auth-blueprint auth-blueprint--${variant}`} aria-hidden="true">
      <div className="auth-blueprint-grid" />
      <div className="auth-blueprint-crosshair auth-blueprint-crosshair--h" />
      <div className="auth-blueprint-crosshair auth-blueprint-crosshair--v" />

      <div className="auth-blueprint-wordmark auth-blueprint-wordmark--top">
        {watermarkTop}
      </div>
      <div className="auth-blueprint-wordmark auth-blueprint-wordmark--bottom">
        {watermarkBottom}
      </div>

      <div className="auth-blueprint-meta auth-blueprint-meta--top">
        <span>{panelCode}</span>
        <span className="auth-blueprint-status">
          <i className="auth-pulse-dot" />
          LINK NOMINAL
        </span>
      </div>

      <div className="auth-blueprint-stage">
        <svg
          className="auth-blueprint-svg"
          viewBox="0 0 500 500"
          fill="none"
          focusable="false"
        >
          {/* Fixed reference frame */}
          <line x1="20" y1="250" x2="480" y2="250" className="bp-axis" />
          <line x1="250" y1="20" x2="250" y2="480" className="bp-axis" />
          <line x1="88" y1="88" x2="412" y2="412" className="bp-axis bp-axis--diag" />
          <line x1="412" y1="88" x2="88" y2="412" className="bp-axis bp-axis--diag" />

          <circle cx="250" cy="250" r="238" className="bp-ring bp-ring--hairline" />
          <circle cx="250" cy="250" r="222" className="bp-ring bp-ring--solid" />
          <circle cx="250" cy="250" r="194" className="bp-ring bp-ring--hairline" />

          {/* Corner calibration brackets */}
          <path d="M 38 72 V 38 H 72" className="bp-bracket" />
          <path d="M 462 72 V 38 H 428" className="bp-bracket" />
          <path d="M 38 428 V 462 H 72" className="bp-bracket" />
          <path d="M 462 428 V 462 H 428" className="bp-bracket" />

          {/* Outer degree tick ring — slow clockwise */}
          <g className="bp-spin bp-spin--cw-slow">
            {TICKS.map((tick) => (
              <line
                key={tick.index}
                x1={tick.a.x}
                y1={tick.a.y}
                x2={tick.b.x}
                y2={tick.b.y}
                className={tick.isMajor ? "bp-tick bp-tick--major" : "bp-tick"}
              />
            ))}
            <path d={arcPath(-35, 35, 230)} className="bp-arc-accent" />
            <path d={arcPath(145, 215, 230)} className="bp-arc-accent" />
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
                    className="bp-trace-line"
                  />
                  <circle
                    cx={outer.x}
                    cy={outer.y}
                    r="11"
                    className="bp-node-halo"
                    style={{ animationDelay: node.delay }}
                  />
                  <circle cx={outer.x} cy={outer.y} r="4.5" className="bp-node-core" />
                  <text
                    x={labelPos.x}
                    y={ROUND(labelPos.y + 3)}
                    textAnchor="middle"
                    className="bp-node-label"
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Five-sector schematic ring — slow counter-clockwise */}
          <g className="bp-spin bp-spin--ccw-med">
            {SECTORS.map((sector) => (
              <path
                key={sector.index}
                d={sector.d}
                className={`bp-sector bp-${sector.tone}`}
              />
            ))}
          </g>

          {/* Dashed orbital ring — medium clockwise */}
          <g className="bp-spin bp-spin--cw-med">
            <circle cx="250" cy="250" r="118" className="bp-ring bp-ring--dashed" />
            {INNER_NODES.map((node) => {
              const pos = pointOnCircle(node.angle, node.radius);
              return (
                <g key={node.id}>
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="7"
                    className="bp-node-halo bp-node-halo--sm"
                    style={{ animationDelay: node.delay }}
                  />
                  <circle cx={pos.x} cy={pos.y} r="2.7" className="bp-node-dot" />
                </g>
              );
            })}
          </g>

          {/* Inner technical reticle — slow counter-clockwise */}
          <g className="bp-spin bp-spin--ccw-fast">
            <circle cx="250" cy="250" r="98" className="bp-ring bp-ring--dotted" />
            <path d={arcPath(-18, 48, 103)} className="bp-arc-secondary" />
            <path d={arcPath(162, 228, 103)} className="bp-arc-secondary" />
          </g>

          {/* Static central core hub */}
          <g>
            <circle cx="250" cy="250" r="88" className="bp-hub-shadow" />
            <circle cx="250" cy="250" r="84" className="bp-hub-face" />
            <circle cx="250" cy="250" r="76" className="bp-hub-inner" />
            <line x1="214" y1="238" x2="286" y2="238" className="bp-hub-rule" />
            <line x1="214" y1="268" x2="286" y2="268" className="bp-hub-rule" />
            <text x="250" y="228" textAnchor="middle" className="bp-hub-kicker">
              TRIASE / 01
            </text>
            <text x="250" y="257" textAnchor="middle" className="bp-hub-title">
              {hubTitle}
            </text>
            <text x="250" y="283" textAnchor="middle" className="bp-hub-meta">
              {hubMeta}
            </text>
            <circle cx="250" cy="300" r="3" className="bp-hub-led" />
          </g>
        </svg>
      </div>

      <div className="auth-blueprint-meta auth-blueprint-meta--bottom">
        <span>
          <i className="auth-axis-chip">+</i>
          5-STAGE TOPOLOGY
        </span>
        <span>RADIAL MONITOR / 0.12 RPM</span>
      </div>
    </aside>
  );
}
