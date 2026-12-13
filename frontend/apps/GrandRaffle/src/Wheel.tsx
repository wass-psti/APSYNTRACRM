import { useLayoutEffect, useRef } from "react";
import { Gift } from "lucide-react";
import { display, type Entry, type Draw } from "./selection";
import { landing } from "./geometry";
function paint(canvas: HTMLCanvasElement, pool: Entry[]) {
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 600, 600);
  const count = pool.length || 16,
    step = (Math.PI * 2) / count;
  const colors = [
    "#b32439",
    "#086650",
    "#f7d58b",
    "#10483e",
    "#d03b43",
    "#15836a",
    "#ffe7ac",
    "#063d34",
  ];
  ctx.clearRect(-600, -600, 1200, 1200);
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.rotate(step * i - Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 600, 0, step + 0.0002);
    ctx.closePath();
    ctx.fillStyle = colors[i % 8];
    ctx.fill();
    if (count <= 120) {
      ctx.strokeStyle = "#ffdf9880";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.rotate(step / 2);
    ctx.fillStyle = i % 4 === 2 ? "#663611" : "#fff8dd";
    if (pool.length && count <= 65) {
      ctx.font =
        "bold " + Math.min(44, Math.floor(1600 / count)) + "px system-ui";
      ctx.textAlign = "right";
      let label = display(pool[i]);
      if (label.length > 18)
        label = Array.from(label).slice(0, 16).join("") + "…";
      ctx.fillText(label, 550, 10, 390);
    } else if (!pool.length) {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5,
          r = k % 2 ? 17 : 39;
        ctx.lineTo(450 + r * Math.cos(a), r * Math.sin(a));
      }
      ctx.fill();
    }
    ctx.restore();
  }
}
export function Wheel({ pool, draw }: { pool: Entry[]; draw?: Draw }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => paint(ref.current!, pool), [pool]);
  useLayoutEffect(() => {
    const node = ref.current!;
    if (!draw) {
      node.style.transform = "";
      return;
    }
    const deg = landing(
      pool.findIndex((p) => p.id === draw.winner.id),
      pool.length,
    );
    const final = "rotate(" + deg + "deg)";
    const duration = draw.end - draw.start,
      elapsed = Date.now() - draw.start;
    node.style.transform = final;
    if (elapsed >= duration) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animation = node.animate(
      [{ transform: "rotate(0deg)" }, { transform: final }],
      {
        duration,
        easing: reduced ? "steps(1,end)" : "cubic-bezier(.38,0,.14,1)",
        fill: "both",
      },
    );
    animation.currentTime = Math.max(0, elapsed);
    return () => animation.cancel();
  }, [draw, pool]);
  return (
    <div className="wheel">
      <canvas width="1200" height="1200" ref={ref} />
      <span>
        <Gift />
      </span>
      <i />
    </div>
  );
}
