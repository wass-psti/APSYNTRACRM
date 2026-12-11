import { AppIcon, type AppIconName } from "../../../../react/ui/AppIcon";

export type FuelTrackIconName = AppIconName;

/** Keep the existing FuelTrack icon sizing hooks on the shared Lucide icon. */
export function FuelTrackIcon({ name }: { name: FuelTrackIconName }) {
  return <AppIcon name={name} size={20} className="ft3-lucide" />;
}
