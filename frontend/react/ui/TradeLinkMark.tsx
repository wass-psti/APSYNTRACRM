/**
 * TradeLink application mark.
 *
 * Original artwork drawn for this repository, following the APSYNTRA winged
 * roundel: stepped wing bars sweeping out from a ring, with two interlocking
 * links at the centre for the trade documents TradeLink connects. Geometry
 * only — it inherits currentColor, so it sits on any themed surface, and it
 * replaces the generic chain glyph the portal used as a stand-in.
 */
export function TradeLinkMark(
  { size = 24, title, className }: { size?: number; title?: string; className?: string }
) {
  const labelled = typeof title === "string" && title.length > 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role={labelled ? "img" : undefined}
      aria-hidden={labelled ? undefined : "true"}
      aria-label={labelled ? title : undefined}
      focusable="false"
      data-app-icon="tradelink-mark"
      className={className ? "tw:shrink-0 " + className : "tw:shrink-0"}
    >
      {labelled ? <title>{title}</title> : null}
      {/* Wings: three stepped bars a side, swept at the outer end and running
          under the ring. Lighter, so the ring and links carry the mark. */}
      <g fill="currentColor" opacity="0.6">
        <path d="M2 19.5h11V23H5.5Z" />
        <path d="M5 25h9.5v3.5H8.5Z" />
        <path d="M8 30.5h8V34h-4.5Z" />
        <path d="M46 19.5H35V23h7.5Z" />
        <path d="M43 25h-9.5v3.5h6Z" />
        <path d="M40 30.5h-8V34h4.5Z" />
      </g>
      <circle cx="24" cy="24" r="13" stroke="currentColor" strokeWidth="3" />
      {/* Two links overlapping along the ring's diagonal. */}
      <g stroke="currentColor" strokeWidth="2.4" transform="rotate(-45 24 24)">
        <rect x="14.5" y="20.6" width="11" height="6.8" rx="3.4" />
        <rect x="22.5" y="20.6" width="11" height="6.8" rx="3.4" />
      </g>
    </svg>
  );
}
