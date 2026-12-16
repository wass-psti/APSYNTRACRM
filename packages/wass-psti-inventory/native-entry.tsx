import { createRoot } from "react-dom/client";
import { NativeInventoryApp } from "./components/native-inventory-app";
import { createNativeInventoryRepository, type InventoryScope } from "./lib/native-inventory";
import "./app/globals.css";

export function mountInventory(container:HTMLElement,scope:InventoryScope) {
  const repository=createNativeInventoryRepository(scope);
  const root=createRoot(container);
  let disposed=false;
  const html=container.ownerDocument.documentElement;
  const media=container.ownerDocument.defaultView?.matchMedia("(prefers-color-scheme: dark)");
  function render() {
    const preference=html.getAttribute("data-aps-monday-theme");
    const theme=preference==="dark"?"dark":preference==="light"?"light":media?.matches?"dark":"light";
    if(!disposed)root.render(<NativeInventoryApp repository={repository} hostTheme={theme}/>);
  }
  const observer=new MutationObserver(render);
  observer.observe(html,{attributes:true,attributeFilter:["data-aps-monday-theme"]});
  media?.addEventListener("change",render);
  render();
  return {dispose:()=>{if(disposed)return;disposed=true;observer.disconnect();media?.removeEventListener("change",render);root.unmount();}};
}
