import { Search, User, Upload, X, Tag, Plus, Info, CircleDot } from "lucide-react";
const icons = { search: Search, user: User, upload: Upload, x: X, tag: Tag, plus: Plus, info: Info };
export function FundTrackerIcon({ name, size = 18, className = "frt-app-icon" }: { name: string; size?: number; className?: string }) {
  const Icon = icons[name as keyof typeof icons] || CircleDot;
  return <Icon size={size} className={className} data-app-icon={name} aria-hidden="true" />;
}
