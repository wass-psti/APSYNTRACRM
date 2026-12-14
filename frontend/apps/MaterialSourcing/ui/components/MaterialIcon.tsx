import {
  Activity, ChartNoAxesColumn, ChevronsDown, ChevronRight, ClipboardList, Download, Link, List, ListChecks, MapPin,
  Plus, RefreshCw, Search, SquareCheck, Truck, Upload,
} from 'lucide-react';

const icons = {
  activity: Activity, 'chart-no-axes-column': ChartNoAxesColumn, 'chevron-right': ChevronRight,
  'chevrons-down': ChevronsDown, 'clipboard-list': ClipboardList, download: Download, link: Link,
  list: List, 'list-checks': ListChecks, 'map-pin': MapPin,
  plus: Plus, 'refresh-cw': RefreshCw, search: Search,
  'square-check': SquareCheck, truck: Truck, upload: Upload,
} as const;

export function MaterialIcon({name}: {name: keyof typeof icons}){
  const Icon = icons[name];
  return <Icon className="ms-ui-icon" size={18} strokeWidth={1.75} aria-hidden="true" focusable="false" />;
}
