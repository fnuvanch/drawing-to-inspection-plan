import { Provenance } from "./ui";

interface PipelineSchematicProps {
  drawingCount: number;
  featureCount: number;
  openFlagCount: number;
  releasedCount: number;
}

export function PipelineSchematic({
  drawingCount,
  featureCount,
  openFlagCount,
  releasedCount,
}: PipelineSchematicProps) {
  const stages = [
    {
      step: "01",
      title: "Sheet Rasterize",
      metric: `${drawingCount} prints`,
      sub: "PDF / PNG sheets",
    },
    {
      step: "02",
      title: "GD&T Extraction",
      metric: `${featureCount} balloons`,
      sub: "Nominal, tol, datums",
    },
    {
      step: "03",
      title: "Gage & 18-Rule Check",
      metric: `${openFlagCount} flags`,
      sub: "10:1 capability & cal",
    },
    {
      step: "04",
      title: "Control Plan & FAIR",
      metric: `${releasedCount} released`,
      sub: "HITL sign-off & export",
    },
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Extraction-to-control-plan flow</h2>
          <p className="text-xs text-slate-500">Deterministic metrology gating from ballooned print to AS9102 FAIR release</p>
        </div>
        <Provenance>AS9102 / AIAG PPAP</Provenance>
      </div>

      {/* Inline SVG flow connectors with zero-dep stroke-dashoffset draw-in */}
      <div className="relative overflow-hidden rounded-lg border border-slate-100 bg-[#F8F9FB] px-3 py-3">
        <svg
          viewBox="0 0 800 32"
          className="mb-2 hidden h-6 w-full sm:block"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <marker id="flow-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0,1 L6,4 L0,7" stroke="var(--brand, #D97706)" strokeWidth="1.5" fill="none" />
            </marker>
          </defs>
          {/* Node dots */}
          <circle cx="96" cy="16" r="4" fill="var(--brand, #D97706)" />
          <circle cx="300" cy="16" r="4" fill="var(--brand, #D97706)" />
          <circle cx="504" cy="16" r="4" fill={openFlagCount > 0 ? "#D97706" : "#059669"} />
          <circle cx="704" cy="16" r="4" fill={releasedCount > 0 ? "#059669" : "#94A3B8"} />
          {/* Animated flow paths */}
          <path
            d="M108 16 H286"
            stroke="var(--brand, #D97706)"
            strokeWidth="1.75"
            strokeLinecap="round"
            markerEnd="url(#flow-arrow)"
            className="t-flow-path"
          />
          <path
            d="M312 16 H490"
            stroke="var(--brand, #D97706)"
            strokeWidth="1.75"
            strokeLinecap="round"
            markerEnd="url(#flow-arrow)"
            className="t-flow-path"
            style={{ animationDelay: "120ms" }}
          />
          <path
            d="M516 16 H690"
            stroke="var(--brand, #D97706)"
            strokeWidth="1.75"
            strokeLinecap="round"
            markerEnd="url(#flow-arrow)"
            className="t-flow-path"
            style={{ animationDelay: "240ms" }}
          />
        </svg>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:divide-x sm:divide-slate-200/80 sm:gap-0">
          {stages.map((stage, index) => (
            <div key={stage.step} className={index > 0 ? "sm:pl-4" : ""}>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                STAGE {stage.step}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-900">{stage.title}</p>
              <p className="mt-1 font-mono-num text-xs font-semibold text-[var(--brand-text,#92400E)]">{stage.metric}</p>
              <p className="text-[11px] text-slate-500">{stage.sub}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
