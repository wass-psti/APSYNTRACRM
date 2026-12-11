import {useEffect} from "react";
import {AppIcon, type AppIconName} from "../../../../react/ui/AppIcon";
import {Button} from "../../../../react/ui/Button";

type Section = "accounting" | "document" | "workflow";
const sections: {id: Section; label: string; icon: AppIconName}[] = [
  {id: "accounting", label: "Accounting editor", icon: "wallet"},
  {id: "document", label: "Voucher document", icon: "receipt"},
  {id: "workflow", label: "Workflow records", icon: "clipboard-list"},
];

export function FundTrackerVoucherNavigation({navigate, onReady}: {
  navigate: (section: Section) => void;
  onReady?: () => void;
}) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return (
    <nav className="frt-voucher-navigation" data-frt-voucher-react="" aria-label="Voucher sections">
      {sections.map(section => (
        <Button key={section.id} type="button" variant="outline" size="sm"
          onClick={() => navigate(section.id)}>
          <AppIcon name={section.icon} size={16}/>{section.label}
        </Button>
      ))}
    </nav>
  );
}
