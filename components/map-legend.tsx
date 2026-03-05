import { GRADE_COLORS, GRADE_LABELS } from "@/lib/types"
import type { CustomerGrade } from "@/lib/types"

const grades: CustomerGrade[] = ["1A", "2A", "3A", "4A", "5A"]

export function MapLegend() {
  return (
    <>
      {/* Desktop: vertical legend at bottom-left */}
      <div className="absolute bottom-4 left-4 z-10 hidden md:block rounded-xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur-sm">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-card-foreground/70">
          客户等级
        </p>
        <div className="flex flex-col gap-1.5">
          {grades.map((grade) => (
            <div key={grade} className="flex items-center gap-2.5">
              <span
                className="inline-block size-3 shrink-0 rounded-sm"
                style={{ backgroundColor: GRADE_COLORS[grade] }}
              />
              <span
                className="text-xs font-bold"
                style={{ color: GRADE_COLORS[grade] }}
              >
                {grade}
              </span>
              <span className="text-xs text-muted-foreground">
                {GRADE_LABELS[grade]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Mobile: compact horizontal legend at bottom */}
      <div className="absolute bottom-3 left-3 right-3 z-10 md:hidden rounded-lg border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur-sm">
        <div className="flex items-center justify-between gap-1">
          {grades.map((grade) => (
            <div key={grade} className="flex items-center gap-1">
              <span
                className="inline-block size-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: GRADE_COLORS[grade] }}
              />
              <span
                className="text-[10px] font-bold leading-none"
                style={{ color: GRADE_COLORS[grade] }}
              >
                {grade}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
