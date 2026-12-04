export type LucideNodeAttributes = Record<string, string | number>;
export type LucideNode = [string, LucideNodeAttributes];

export interface LucideSvgOptions {
  size?: number;
  strokeWidth?: number;
  className?: string;
  fill?: string;
  stroke?: string;
  label?: string;
  attributes?: Record<string, string | number>;
}

export const LUCIDE_SEMANTIC_ICONS: Readonly<Record<string, string>>;
export const LUCIDE_ICON_NAMES: readonly string[];
export function lucideSemanticIconName(name: string): string;
export function lucideNodes(name: string): LucideNode[];
export function lucideMarkup(name: string): string;
export function lucideSvgMarkup(name: string, options?: LucideSvgOptions): string;
export function lucideSvgElement(
  name: string,
  options?: LucideSvgOptions & { document?: Document }
): SVGSVGElement | null;
