import {
  Activity, ArrowDown, ArrowUp, BookOpen, ChartNoAxesColumn, ChevronRight,
  ClipboardList, FileText, GripVertical, LayoutTemplate, Link, List, Plus,
  Printer, Receipt, Save, Trash2, Truck, UserRound, Wallet, Briefcase
} from "lucide-react";

const icons = {
  activity: Activity, "arrow-down": ArrowDown, "arrow-up": ArrowUp,
  "book-open": BookOpen, analytics: ChartNoAxesColumn, "chevron-right": ChevronRight,
  packing: ClipboardList, quotation: FileText, grip: GripVertical,
  templates: LayoutTemplate, brand: Link, documents: List, plus: Plus,
  print: Printer, esi: Receipt, save: Save, remove: Trash2,
  delivery: Truck, user: UserRound, payment: Wallet, po: Briefcase
} as const;

export type AppIconName = keyof typeof icons;

/** Decorative icon; the parent control supplies the accessible name. */
export function AppIcon({ name, size = 18 }: { name: AppIconName; size?: number }) {
  const Icon = icons[name];
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" focusable="false"
    data-app-icon={name} className="tw:shrink-0" />;
}
