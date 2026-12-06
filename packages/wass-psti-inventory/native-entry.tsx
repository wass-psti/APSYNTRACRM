import { createRoot } from "react-dom/client";
import { InventoryApp } from "./components/inventory-app";
import "./app/globals.css";

export function mountInventory(container:HTMLElement) {
  const root=createRoot(container);
  const html=container.ownerDocument.documentElement;
  const media=container.ownerDocument.defaultView?.matchMedia("(prefers-color-scheme: dark)");
  function render() {
    const preference=html.getAttribute("data-aps-monday-theme");
    const theme=preference==="dark"?"dark":preference==="light"?"light":media?.matches?"dark":"light";
    root.render(<InventoryApp hostTheme={theme}/>);
  }
  const observer=new MutationObserver(render);
  observer.observe(html,{attributes:true,attributeFilter:["data-aps-monday-theme"]});
  media?.addEventListener("change",render);
  render();
  return {dispose:()=>{observer.disconnect();media?.removeEventListener("change",render);root.unmount();}};
}
