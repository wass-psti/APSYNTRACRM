import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createWorkspaceScene } from "./create-workspace-scene";

const enhancedDisplay = "(min-width: 1100px) and (prefers-reduced-motion: no-preference)";
function OverviewScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const media = matchMedia(enhancedDisplay);
    if (!media.matches) return;
    let scene: ReturnType<typeof createWorkspaceScene>;
    try {
      scene = createWorkspaceScene(canvas);
    } catch {
      return;
    }
    let lost = false;
    function draw() {
      if (lost || !canvas || !media.matches) {
        setReady(false);
        return;
      }
      const bounds = canvas.getBoundingClientRect();
      try {
        setReady(scene.draw(Math.round(bounds.width), Math.round(bounds.height)));
      } catch {
        setReady(false);
      }
    }
    function lostContext(event: Event) {
      event.preventDefault();
      lost = true;
      setReady(false);
    }
    function restoredContext() {
      lost = false;
      draw();
    }
    canvas.addEventListener("webglcontextlost", lostContext);
    canvas.addEventListener("webglcontextrestored", restoredContext);
    media.addEventListener("change", draw);
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => {
      observer.disconnect();
      media.removeEventListener("change", draw);
      canvas.removeEventListener("webglcontextlost", lostContext);
      canvas.removeEventListener("webglcontextrestored", restoredContext);
      scene.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="overview-scene-canvas" data-scene-ready={ready ? "true" : "false"} />;
}

export function mountOverviewScene(hero: HTMLElement) {
  const container = document.createElement("div");
  container.className = "overview-scene";
  container.setAttribute("aria-hidden", "true");
  hero.prepend(container);
  const root = createRoot(container);
  root.render(<OverviewScene />);
  return () => {
    root.unmount();
    container.remove();
  };
}
