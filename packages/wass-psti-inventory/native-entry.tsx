import { createRoot } from "react-dom/client";
import { InventoryApp } from "./components/inventory-app";
import "./app/globals.css";
export function mountInventory(container:HTMLElement,options:{initialTheme:"light"|"dark"}) {
  const root=createRoot(container);
  root.render(<InventoryApp initialTheme={options.initialTheme}/>);
  return {dispose:()=>root.unmount()};
}
