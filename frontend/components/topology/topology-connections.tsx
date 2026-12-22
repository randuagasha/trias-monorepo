import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

export interface TopologyEdge {
  id: string;
  path: string;
  emphasis: "normal" | "related" | "muted";
  tone: "neutral" | "warning" | "critical";
}

export function TopologyConnections({
  edges,
  reduceMotion,
}: {
  edges: TopologyEdge[];
  reduceMotion: boolean;
}) {
  const arrow = useId();
  const layer = useRef<SVGSVGElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const svg = layer.current;
    if (reduceMotion || !svg || typeof IntersectionObserver === "undefined") return;
    const viewport = svg.closest(".topology-viewport");
    if (!viewport) return;
    // Observe the canvas because the connection layer has no intrinsic graph-sized box.
    let inView = false;
    const update = () => setPlaying(inView && document.visibilityState === "visible");
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(viewport);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [reduceMotion]);

  const animated = new Set<string>();
  if (!reduceMotion && playing) {
    for (const state of ["related", "normal"]) {
      for (const edge of edges) {
        if (animated.size >= 8) break;
        if (edge.emphasis === state) animated.add(edge.id);
      }
    }
  }

  return (
    <svg ref={layer} className="topology-edges" aria-hidden="true" width="1" height="1">
      <defs>
        <marker
          id={arrow}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path
            d="M1.5 1.5 L7 4 L1.5 6.5"
            fill="none"
            stroke="context-stroke"
            strokeWidth="1.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>
      {edges.map((edge, index) => {
        return (
          <g
            key={edge.id}
            className="topology-relationship"
            data-emphasis={edge.emphasis}
            data-tone={edge.tone}
            style={{ "--edge-enter-delay": `${Math.min(index, 8) * 22}ms` } as CSSProperties}
          >
            <path
              className="topology-edge"
              d={edge.path}
              markerEnd={`url(#${arrow})`}
              data-incident-link={edge.id}
              data-emphasis={edge.emphasis}
            />
            {animated.has(edge.id) && (
              <path className="topology-particle" d="M-3.6 -1.8 L3.4 0 L-3.6 1.8 L-2.3 0 Z">
                <animateMotion
                  path={edge.path}
                  rotate="auto"
                  begin={`-${(index % 9) * 0.61}s`}
                  dur={`${4.8 + (index % 4) * 0.5}s`}
                  repeatCount="indefinite"
                />
              </path>
            )}
          </g>
        );
      })}
    </svg>
  );
}
