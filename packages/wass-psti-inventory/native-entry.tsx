import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { NativeInventoryApp, type InventoryNavigation } from "./components/native-inventory-app";
import { createNativeInventoryRepository, type InventoryScope } from "./lib/native-inventory";
import "./app/globals.css";

export function mountInventory(container:HTMLElement,scope:InventoryScope,options?:Omit<InventoryNavigation,"register">) {
  let controls:Parameters<InventoryNavigation["register"]>[0]=null;
  const navigation:InventoryNavigation={
    initialView:options?.initialView??"dashboard",onViewChange:options?.onViewChange,
    register:next=>{controls=next;}
  };
  const repository=createNativeInventoryRepository(scope);
  const root=createRoot(container);
  let disposed=false;
  const html=container.ownerDocument.documentElement;
  const media=container.ownerDocument.defaultView?.matchMedia("(prefers-color-scheme: dark)");
  function render() {
    const preference=html.getAttribute("data-aps-monday-theme");
    const theme=preference==="dark"?"dark":preference==="light"?"light":media?.matches?"dark":"light";
    if(!disposed)root.render(<NativeInventoryApp repository={repository} hostTheme={theme} navigation={navigation}/>);
  }
  const observer=new MutationObserver(render);
  observer.observe(html,{attributes:true,attributeFilter:["data-aps-monday-theme"]});
  media?.addEventListener("change",render);
  flushSync(render);
  return {refreshQuiet:(canApply:()=>boolean)=>controls?.refreshQuiet(canApply)??Promise.resolve(false),select:(view:InventoryNavigation["initialView"])=>controls?.select(view)??null,dispose:()=>{if(disposed)return;disposed=true;observer.disconnect();media?.removeEventListener("change",render);root.unmount();}};
}
