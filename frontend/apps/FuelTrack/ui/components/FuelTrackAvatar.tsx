import { createContext, useContext, type ReactNode } from "react";
import { cn } from "../../../../react/ui/utils";

/**
 * CP-FT-REQUESTOR-AVATAR-01 — an employee's profile picture.
 *
 * Renders the initials immediately and, when the signed co-member avatar read
 * holds a picture for this person, an <img> that the CRM shell hydrates with a
 * short-lived signed URL (the same mechanism Fund Tracker and TimeTracker use).
 * Until the picture loads, or if it cannot, the initials stay visible.
 */
const AvatarPaths = createContext<Record<string, string>>({});

export function FuelTrackAvatarProvider({
  paths,
  children,
}: {
  paths: Record<string, string> | undefined;
  children: ReactNode;
}) {
  return <AvatarPaths.Provider value={paths ?? {}}>{children}</AvatarPaths.Provider>;
}

export function fuelTrackInitials(name: string | null | undefined) {
  return (
    String(name || "")
      .replace(/\([^)]*\)/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] || "")
      .join("")
      .toUpperCase() || "?"
  );
}

export function FuelTrackAvatar({
  name,
  userId,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  userId?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const paths = useContext(AvatarPaths);
  const id = userId ? userId.toLowerCase() : null;
  const path = id ? paths[id] : undefined;
  return (
    <span className={cn("ft3-avatar", "ft3-avatar-" + size, className)} aria-hidden="true">
      <span data-avatar-initials="">{fuelTrackInitials(name)}</span>
      {path && id ? (
        <img data-avatar-current="" data-avatar-path={path} data-avatar-user-id={id} alt="" hidden />
      ) : null}
    </span>
  );
}
