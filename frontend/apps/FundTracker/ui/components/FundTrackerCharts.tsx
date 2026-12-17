import { For, Show } from "solid-js";
import { amountCents, axisScale, peso, pesoCompact } from "../money";

type Slice = { value: number; tone: string };

const point = (angle: number, radius: number) => {
  const radians = ((angle - 90) * Math.PI) / 180;
  return (120 + radius * Math.cos(radians)).toFixed(2) + " " + (120 + radius * Math.sin(radians)).toFixed(2);
};

/** Donut with the count printed inside each arc wide enough to hold it. */
export function FundTrackerDonut(props: { slices: Slice[]; label: string; class?: string }) {
  const total = () => props.slices.reduce((sum, slice) => sum + slice.value, 0);
  const arcs = () => {
    let start = 0;
    return props.slices.filter((slice) => slice.value > 0).map((slice) => {
      const span = (360 * slice.value) / total();
      const arc = { ...slice, start, span, middle: start + span / 2 };
      start += span;
      return arc;
    });
  };
  const path = (arc: { start: number; span: number }) => {
    const end = arc.start + arc.span, large = arc.span > 180 ? 1 : 0;
    return "M" + point(arc.start, 105) + "A105 105 0 " + large + " 1 " + point(end, 105) + "L" + point(end, 63) + "A63 63 0 " + large + " 0 " + point(arc.start, 63) + "Z";
  };
  return (
    <svg class={props.class || "frt-ref-donut"} viewBox="0 0 240 240" role="img" aria-label={props.label}>
      <Show when={total() > 0} fallback={<circle cx="120" cy="120" r="84" fill="none" stroke-width="42" class="frt-chart-empty" />}>
        <For each={arcs()}>{(arc) => <>
          <Show when={arc.span < 359.9} fallback={<circle cx="120" cy="120" r="84" fill="none" stroke-width="42" class={"frt-chart-ring " + arc.tone} />}>
            <path d={path(arc)} class={"frt-chart-slice " + arc.tone} />
          </Show>
          <Show when={arc.span >= 14}>
            <text x={point(arc.middle, 84).split(" ")[0]} y={Number(point(arc.middle, 84).split(" ")[1]) + 4} text-anchor="middle">{arc.value}</text>
          </Show>
        </>}</For>
      </Show>
    </svg>
  );
}

type Month = { month: string; requestedAmount: string; spentAmount: string };
const monthLabel = (value: string) => {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
};

/** Monotone cubic path: the curve never rises above or dips below the real monthly figures. */
export function smoothPath(points: [number, number][]) {
  if (points.length < 2) return points.length ? "M" + points[0].join(" ") : "";
  const slopes = points.slice(1).map((next, index) => (next[1] - points[index][1]) / (next[0] - points[index][0]));
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0];
    if (index === points.length - 1) return slopes[index - 1];
    const before = slopes[index - 1], after = slopes[index];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return "M" + points[0].map((value) => value.toFixed(2)).join(" ") + points.slice(1).map((next, index) => {
    const from = points[index], third = (next[0] - from[0]) / 3;
    return "C" + [from[0] + third, from[1] + tangents[index] * third, next[0] - third, next[1] - tangents[index + 1] * third, next[0], next[1]]
      .map((value) => value.toFixed(2)).join(" ");
  }).join("");
}

export function FundTrackerTrend(props: { months: Month[]; spentOnly?: boolean; height?: number }) {
  const height = () => props.height || 340;
  const cents = (value: string) => Number(amountCents(value));
  const scale = () => axisScale(Math.max(0, ...props.months.flatMap((month) => props.spentOnly ? [cents(month.spentAmount)] : [cents(month.requestedAmount), cents(month.spentAmount)])), 8);
  const floor = () => height() - 34;
  const x = (index: number) => props.months.length < 2 ? 515 : 76 + (index * 890) / (props.months.length - 1);
  const y = (value: number) => floor() - ((floor() - 14) * value) / scale().max;
  const line = (key: "requestedAmount" | "spentAmount") => props.months.map((month, index): [number, number] => [x(index), y(cents(month[key]))]);
  const area = (key: "requestedAmount" | "spentAmount") => smoothPath(line(key)) + "L" + x(props.months.length - 1) + " " + floor() + "L" + x(0) + " " + floor() + "Z";
  const ticks = () => Array.from({ length: scale().ticks + 1 }, (_, index) => index * scale().step);
  const label = () => (props.spentOnly ? "Monthly submitted liquidation amounts. " : "Monthly requested amounts and submitted liquidation amounts. ") +
    props.months.map((month) => monthLabel(month.month) + ": " + (props.spentOnly ? "" : "requested " + peso(month.requestedAmount) + ", ") + "spent " + peso(month.spentAmount)).join("; ");
  return (
    <div class="frt-trend">
      <div class="frt-trend-scroll">
        <svg viewBox={"0 0 1000 " + height()} role="img" aria-label={label()}>
          <For each={ticks()}>{(tick) => <>
            <line x1="76" x2="966" y1={y(tick)} y2={y(tick)} class="frt-chart-grid" />
            <text x="66" y={y(tick) + 4} text-anchor="end">{pesoCompact(BigInt(Math.round(tick)))}</text>
          </>}</For>
          <line x1="76" x2="76" y1="14" y2={floor()} class="frt-chart-axis" />
          <Show when={props.months.length > 1}>
            <Show when={!props.spentOnly}><path d={area("requestedAmount")} class="frt-trend-area is-requested" /></Show>
            <path d={area("spentAmount")} class="frt-trend-area is-spent" />
            <Show when={!props.spentOnly}><path d={smoothPath(line("requestedAmount"))} class="frt-trend-line is-requested" /></Show>
            <path d={smoothPath(line("spentAmount"))} class="frt-trend-line is-spent" />
          </Show>
          <For each={props.months}>{(month, index) => <>
            <Show when={!props.spentOnly}><circle cx={x(index())} cy={y(cents(month.requestedAmount))} r="4" class="frt-trend-point is-requested"><title>{monthLabel(month.month) + " requested: " + peso(month.requestedAmount)}</title></circle></Show>
            <circle cx={x(index())} cy={y(cents(month.spentAmount))} r="4" class="frt-trend-point is-spent"><title>{monthLabel(month.month) + " spent: " + peso(month.spentAmount)}</title></circle>
            <text x={x(index())} y={height() - 10} text-anchor={index() === props.months.length - 1 && props.months.length > 1 ? "end" : "middle"}>{monthLabel(month.month)}</text>
          </>}</For>
        </svg>
      </div>
      <div class="frt-chart-legend"><Show when={!props.spentOnly}><span><i class="is-requested" />Requested</span></Show><span><i class="is-spent" />Spent</span></div>
    </div>
  );
}

export function FundTrackerCategoryBars(props: { categories: { category: string; requestedAmount: string }[] }) {
  const items = () => props.categories.slice(0, 5);
  const scale = () => axisScale(Math.max(0, ...items().map((item) => Number(amountCents(item.requestedAmount)))), 6);
  const width = (value: string) => (470 * Number(amountCents(value))) / scale().max;
  const short = (value: string) => value.length > 24 ? value.slice(0, 22).trimEnd() + "…" : value;
  const floor = () => items().length * 56 + 14;
  return (
    <div class="frt-trend-scroll">
      <svg class="frt-category-bars" viewBox={"0 0 680 " + (floor() + 34)} role="img"
        aria-label={"Top requested expense categories. " + items().map((item) => item.category + ": " + peso(item.requestedAmount)).join("; ")}>
        <For each={Array.from({ length: scale().ticks + 1 }, (_, index) => index)}>{(tick) => <>
          <line x1={176 + (470 * tick) / scale().ticks} x2={176 + (470 * tick) / scale().ticks} y1="8" y2={floor()} class={tick ? "frt-chart-grid" : "frt-chart-axis"} />
          <text x={176 + (470 * tick) / scale().ticks} y={floor() + 22} text-anchor="middle">{pesoCompact(BigInt(Math.round(tick * scale().step)))}</text>
        </>}</For>
        <For each={items()}>{(item, index) => <>
          <text x="166" y={index() * 56 + 40} text-anchor="end">{short(item.category)}<title>{item.category}</title></text>
          <rect x="176" y={index() * 56 + 18} width={width(item.requestedAmount)} height="36" rx="4" class="frt-category-bar"><title>{item.category + ": " + peso(item.requestedAmount)}</title></rect>
        </>}</For>
      </svg>
    </div>
  );
}
