import {useEffect} from "react";
import {AppIcon, type AppIconName} from "../../../../react/ui/AppIcon";
import {Button} from "../../../../react/ui/Button";

type DetailSection = "information" | "transfer" | "activity" | "discussion";
const sections: {id: DetailSection; label: string; icon: AppIconName}[] = [
  {id: "information", label: "Request information", icon: "file-text"},
  {id: "transfer", label: "Transfer", icon: "wallet"},
  {id: "activity", label: "Activity", icon: "activity"},
  {id: "discussion", label: "Discussion", icon: "message-plus"},
];

export function FundTrackerDetailNavigation({navigate, onReady}: {
  navigate: (section: DetailSection) => void;
  onReady?: () => void;
}) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return (
    <nav className="frt-detail-navigation" data-frt-detail-react="" aria-label="Request detail sections">
      {sections.map(section => (
        <Button key={section.id} type="button" variant="outline" size="sm"
          onClick={() => navigate(section.id)}>
          <AppIcon name={section.icon} size={16}/>{section.label}
        </Button>
      ))}
    </nav>
  );
}
