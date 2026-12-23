import { useEffect, useRef, useState } from "react";
import { getConstellation } from "./api";
import { Scene } from "./scene";

interface Props {
  onScene(scene: Scene | null): void;
}

// GraphCanvas owns the sigma canvas and hands the finished scene to its parent.
export function GraphCanvas({ onScene }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let scene: Scene | null = null;
    let cancelled = false;
    getConstellation()
      .then((backdrop) => {
        if (cancelled) return;
        scene = new Scene(el, backdrop);
        onScene(scene);
      })
      .catch(() => setError(true));
    return () => {
      cancelled = true;
      scene?.destroy();
      onScene(null);
    };
  }, [onScene]);

  return (
    <>
      <div ref={container} className="canvas" aria-hidden="true" />
      {error && <p className="canvas-error">Could not load the map. Is the server running?</p>}
    </>
  );
}
