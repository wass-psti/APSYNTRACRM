export const RICH_MARK: string;
export const RICH_COLORS: readonly (readonly [string, string])[];
export const RICH_ALIGNMENTS: readonly string[];
export function tradeLinkDescriptionToDoc(value: string): { type: "doc"; content: object[] };
export function tradeLinkDescriptionFromDoc(doc: object): string;
export function tradeLinkPlainDescription(value: unknown): string;
export function renderTradeLinkDescription(value: unknown): string;
