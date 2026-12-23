import {
  Activity, Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight,
  BookOpen, Briefcase, Calendar, CalendarCheck, ChartNoAxesColumn, Check,
  CircleCheck, ChevronDown, ChevronLeft, ChevronRight, CircleAlert,
  ClipboardCheck, ClipboardList, Clock, Download, Eye, EyeOff, FileCheck,
  FilePlus, FileText, Filter, FolderOpen, GripVertical, Info, LayoutTemplate,
  Link, List, ListFilter, MessageSquarePlus, MoreHorizontal, Package, Pencil, Plus,
  Printer, Receipt, RefreshCw, RotateCcw, Save, Search, Send, Settings2,
  ShieldCheck, SlidersHorizontal, Trash2, Truck, Upload, UserCheck, UserRound,
  Users, Wallet, X, CircleX, CircleDot, Fuel, LayoutDashboard, PackageSearch,
  Inbox, DollarSign, Droplet, TrendingUp, MapPin, Navigation, Gauge, Camera,
  Keyboard, UserPlus, Box, Layers, History, TriangleAlert, Ruler, ArrowUpDown, Bookmark
} from "lucide-react";

const icons = {
  activity: Activity, archive: Archive, "arrow-down": ArrowDown,
  "arrow-left": ArrowLeft, "arrow-right": ArrowRight,
  "arrow-up": ArrowUp, "arrow-up-right": ArrowUpRight,
  "book-open": BookOpen, analytics: ChartNoAxesColumn, "calendar-check": CalendarCheck,
  calendar: Calendar, check: Check, "check-circle": CircleCheck,
  "chevron-down": ChevronDown, "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight, alert: CircleAlert,
  "clipboard-check": ClipboardCheck, packing: ClipboardList, clock: Clock,
  download: Download, eye: Eye, "eye-off": EyeOff, "file-check": FileCheck,
  "file-plus": FilePlus, quotation: FileText, filter: Filter,
  "folder-open": FolderOpen, grip: GripVertical, info: Info,
  templates: LayoutTemplate, brand: Link, documents: List, list: List,
  "list-filter": ListFilter, "message-plus": MessageSquarePlus,
  more: MoreHorizontal, package: Package, edit: Pencil, plus: Plus, print: Printer,
  esi: Receipt, refresh: RefreshCw, restore: RotateCcw, save: Save,
  search: Search, send: Send, settings: Settings2, shield: ShieldCheck,
  sliders: SlidersHorizontal, remove: Trash2, delivery: Truck,
  upload: Upload, "user-check": UserCheck, user: UserRound,
  users: Users, payment: Wallet, close: X, reject: CircleX,
  po: Briefcase,
  "chart-no-axes-column": ChartNoAxesColumn, "circle-check": CircleCheck,
  "circle-dot": CircleDot, "clipboard-list": ClipboardList, "file-text": FileText,
  fuel: Fuel, "layout-dashboard": LayoutDashboard, "package-search": PackageSearch,
  receipt: Receipt, "refresh-cw": RefreshCw, "shield-check": ShieldCheck,
  "sliders-horizontal": SlidersHorizontal, truck: Truck, wallet: Wallet, x: X,
  inbox: Inbox, "dollar-sign": DollarSign, droplet: Droplet, "trending-up": TrendingUp,
  "map-pin": MapPin, navigation: Navigation, gauge: Gauge, camera: Camera,
  keyboard: Keyboard, "user-plus": UserPlus, box: Box, layers: Layers, history: History,
  "triangle-alert": TriangleAlert, ruler: Ruler, "arrow-up-down": ArrowUpDown, bookmark: Bookmark
} as const;

export type AppIconName = keyof typeof icons;

/** Decorative icon; the parent control supplies the accessible name. */
export function AppIcon({ name, size = 18, className }: { name: AppIconName; size?: number; className?: string }) {
  const Icon = icons[name];
  return (
    <Icon
      size={size}
      strokeWidth={1.8}
      aria-hidden="true"
      focusable="false"
      data-app-icon={name}
      className={className ? "tw:shrink-0 " + className : "tw:shrink-0"}
    />
  );
}
