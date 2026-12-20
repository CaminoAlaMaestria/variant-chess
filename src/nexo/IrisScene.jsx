import { useEffect, useRef, useState } from "react";

// Frases de Iris (escritas para el juego). Las tres audios están en /public/audio.
export const IRIS_LINES = [
  {
    src: "/audio/iris-naia-01.mp3",
    text: "Otra vez tú. Me alegra, porque nadie llega hasta aquí sin merecer una segunda oportunidad. Ahora quiero que conozcas a Naia, la estratega de las corrientes. Su suelo está mojado: cada movimiento deja una estela, y el final llega antes de lo que crees.",
  },
  {
    src: "/audio/iris-naia-02.mp3",
    text: "Vaya, has vuelto a ganarme. Quien regresa tras perder merece conocer a alguien más. Te presento a Naia, la estratega de las corrientes. Con el suelo mojado, cada jugada deja una estela. Mira bien dónde pisas.",
  },
  {
    src: "/audio/iris-naia-03.mp3",
    text: "Otra victoria tuya, y otra oportunidad para presentarte a mi amiga. Naia domina el suelo mojado: nada se queda quieto y cada movimiento cambia el camino. Dale la bienvenida al tablero.",
  },
];

const KEY = "evolution-iris-line-v1";
// Rota entre las tres frases para no repetir siempre la misma. Devuelve el índice a usar.
export function nextIrisLine() {
  try {
    const n = Number(window.localStorage.getItem(KEY)) || 0;
    window.localStorage.setItem(KEY, String((n + 1) % IRIS_LINES.length));
    return n % IRIS_LINES.length;
  } catch {
    return 0;
  }
}

export default function IrisScene({ line = 0, onClose }) {
  const item = IRIS_LINES[line % IRIS_LINES.length];
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const a = audio.current;
    if (!a) return undefined;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    return () => a.pause();
  }, []);
  const listen = () => audio.current?.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  return (
    <div className="modal-overlay iris-scene" role="dialog" aria-modal="true" aria-label="IRIS presenta a NAIA">
      <section className="modal iris-modal">
        <img src="/iris.png" alt="" className="iris-portrait" />
        <p className="iris-name">IRIS</p>
        <p className="iris-text">{item.text}</p>
        <audio ref={audio} src={item.src} preload="auto" onEnded={() => setPlaying(false)} />
        <div className="iris-actions">
          {!playing && (
            <button className="button" onClick={listen}>Escuchar</button>
          )}
          <button className="button primary" onClick={onClose}>Conocer a NAIA</button>
        </div>
      </section>
    </div>
  );
}
