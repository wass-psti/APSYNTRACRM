import { useEffect, useState, useRef } from "react";
import { Maximize, Music, Volume2, Star } from "lucide-react";
import { Button } from "./ui/Button";
import { Wheel } from "./Wheel";
import {
  display,
  prizeMethod,
  type Round,
  type Entry,
  type Mode,
} from "./selection";
function Effects({ win }: { win: boolean }) {
  return (
    <div className="effects" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 100) + "%",
            animationDelay: -((i * 13) % 17) + "s",
            animationDuration: 6 + (i % 10) + "s",
          }}
        />
      ))}
      {win &&
        Array.from({ length: 90 }, (_, i) => (
          <b
            key={i}
            style={{
              left: ((i * 43) % 100) + "%",
              animationDelay: (i % 11) * 0.13 + "s",
            }}
          />
        ))}
      {win &&
        [18, 80, 50].map((x, j) => (
          <div
            className="burst"
            key={x}
            style={{
              left: x + "%",
              top: 20 + j * 13 + "%",
              animationDelay: j * 0.48 + "s",
            }}
          >
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                style={{
                  transform: "rotate(" + 15 * i + "deg) translateY(9vw)",
                }}
              />
            ))}
          </div>
        ))}
    </div>
  );
}
function tone(ctx: AudioContext, hz: number, delay = 0) {
  const oscillator = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime + delay;
  oscillator.frequency.value = hz;
  gain.gain.setValueAtTime(0.065, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(t);
  oscillator.stop(t + 1.35);
}
function Media({ reveal }: { reveal?: number }) {
  const audio = useRef<AudioContext | null>(null),
    [music, setMusic] = useState(false),
    [fx, setFx] = useState(false),
    [error, setError] = useState("");
  function enable(toggle: () => void) {
    try {
      audio.current ??= new AudioContext();
      audio.current
        .resume()
        .then(toggle)
        .catch(() => setError("Audio unavailable"));
    } catch {
      setError("Audio unavailable");
    }
  }
  useEffect(() => {
    if (!music) return;
    const notes = [
      392, 494, 587, 784, 659, 587, 494, 392, 440, 523, 659, 880, 784, 659, 523,
      440,
    ];
    let i = 0;
    const id = setInterval(
      () => tone(audio.current!, notes[i++ % notes.length]),
      440,
    );
    return () => clearInterval(id);
  }, [music]);
  useEffect(() => {
    if (reveal && fx && Date.now() - reveal < 1500)
      [523, 659, 784, 1047, 1319].forEach((n, i) =>
        tone(audio.current!, n, 0.13 * i),
      );
  }, [reveal]);
  return (
    <footer className="row">
      {error}
      <Button aria-pressed={fx} onClick={() => enable(() => setFx(!fx))}>
        <Volume2 />
        Effects {fx ? "on" : "off"}
      </Button>
      <Button
        aria-pressed={music}
        onClick={() => enable(() => setMusic(!music))}
      >
        <Music />
        Music {music ? "on" : "off"}
      </Button>
      <Button
        onClick={async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
          } catch {
            setError("Use browser fullscreen");
          }
        }}
      >
        <Maximize />
        Fullscreen
      </Button>
    </footer>
  );
}
export function Stage({
  data,
  mode,
  spin,
  pool,
  projector,
}: {
  data: Round;
  mode: Mode;
  spin: boolean;
  pool: Entry[];
  projector: boolean;
}) {
  const last = data.cued ? undefined : data.history.at(-1);
  const win = last && !spin ? last : undefined;
  const prize = last?.prize ?? data.prizes[data.history.length];
  const designated =
    (last ? (last.method ?? "random") : prizeMethod(prize)) === "designated";
  return (
    <section className={"stage " + (projector ? "projector" : "preview")}>
      <Effects win={!!win} />
      <div className="lights" aria-hidden="true" />
      <header>
        <div className="eyebrow">
          <Star /> {mode} · Christmas Party <Star />
        </div>
        <h1>{designated ? "Award Reveal" : "Grand Raffle"}</h1>
        <div>Duyan-duyan · Paseo de Lomboy</div>
        {designated && (
          <div className="award-method" role="note">
            Designated recipient · Not a random draw
          </div>
        )}
      </header>
      <div className="show">
        <Wheel pool={last?.pool ?? pool} draw={last} />
        <div className="announcement" aria-live="polite">
          <h2>{prize?.title ?? "No prizes configured"}</h2>
          {prize?.description && <h3>{prize.description}</h3>}
          {win ? (
            <>
              <div className="eyebrow">Congratulations!</div>
              <strong>{display(win.winner)}</strong>
            </>
          ) : (
            <p>
              {spin
                ? designated
                  ? "Revealing the recipient…"
                  : "Drawing the winner…"
                : pool.length
                  ? pool.length + " eligible entries"
                  : "Waiting for entries"}
            </p>
          )}
        </div>
      </div>
      {projector && <Media reveal={win?.end} />}
    </section>
  );
}
