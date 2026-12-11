import { createElement } from "react";
import { lucideNodes } from "../../../../lucide-icons.js";

/** Decorative icons reuse the CRM's pinned, local Lucide geometry. */
export function FuelTrackIcon({ name }: { name: string }) {
  const nodes = lucideNodes(name) as [string, Record<string, string | number>][];
  return (
    <svg className="ft3-lucide" width="20" height="20" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false">
      {nodes.map(([tag, attributes], index) => createElement(tag, { ...attributes, key: index }))}
    </svg>
  );
}
