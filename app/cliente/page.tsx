"use client";

import { useEffect, useState, useRef } from "react";
import { descifrarPayload } from "@/lib/cripto";
import { PayloadCliente } from "@/lib/types";

import { claveRecibo } from "@/lib/recibo";

type Estado = "cargando" | "valido" | "error" | "revelado";

export default function ClientePage() {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [payload, setPayload] = useState<PayloadCliente | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [presionando, setPresionando] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [falloRecibo, setFalloRecibo] = useState(false);
  const tokenRef = useRef("");
  const notificado = useRef(false);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) {
      setErrorMsg("No se encontró información en el enlace. Asegúrate de usar el link completo.");
      setEstado("error");
      return;
    }

    const params = new URLSearchParams(hash);
    const data = params.get("data");

    if (!data) {
      setErrorMsg("El enlace está incompleto o fue modificado.");
      setEstado("error");
      return;
    }

    const decrypted = descifrarPayload(data);
    if (!decrypted) {
      setErrorMsg("No se pudo leer el enlace. Puede estar dañado o ser de una versión antigua.");
      setEstado("error");
      return;
    }

    tokenRef.current = data;
    setPayload(decrypted);
    setEstado("valido");
  }, []);

  async function registrar(p: PayloadCliente): Promise<number | undefined> {
    setFalloRecibo(false);
    try {
      const clave = await claveRecibo(tokenRef.current);
      const response = await fetch("/api/aperturas", {
        method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ sorteo: p.sorteoId ?? "anterior", clave }),
      });
      if (!response.ok) throw new Error("recibo");
      return (await response.json()).total;
    } catch {
      setFalloRecibo(true);
    }
  }

  const enviarNotificacion = async (p: PayloadCliente) => {
    if (notificado.current) return;
    notificado.current = true;
    const total = await registrar(p);
    try {
      await fetch("/api/notify", {
        keepalive: true,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participanteNombre: p.dadorNombre,
          dadorId: p.dadorId,
          totalParticipantes: p.totalParticipantes ?? 0,
          totalAbiertos: total ?? -1,
          userAgent: navigator.userAgent,
        }),
      });
    } catch { /* silent */ }
  };

  const iniciarPresion = () => {
    if (estado === "revelado") return;
    setPresionando(true);
    let p = 0;
    intervalRef.current = setInterval(() => {
      p += 2.5;
      setProgreso(p);
      if (p >= 100) {
        clearInterval(intervalRef.current!);
        setPresionando(false);
        setEstado("revelado");
        if (payload) enviarNotificacion(payload);
      }
    }, 30);
  };

  const terminarPresion = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (estado !== "revelado") {
      setPresionando(false);
      setProgreso(0);
    }
  };

  if (estado === "cargando") {
    return (
      <Pantalla>
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-2 border-amber-400/20 border-t-amber-400 animate-spin" />
          <p className="text-white/30 text-sm">Verificando enlace...</p>
        </div>
      </Pantalla>
    );
  }

  if (estado === "error") {
    return (
      <Pantalla>
        <div className="text-center max-w-xs px-4">
          <div className="text-5xl mb-5">❌</div>
          <h1 className="text-xl font-bold text-red-400 mb-3">Enlace inválido</h1>
          <p className="text-white/40 text-sm leading-relaxed">{errorMsg}</p>
        </div>
      </Pantalla>
    );
  }

  const circunferencia = 2 * Math.PI * 36;

  return (
    <Pantalla>
      {/* Background sparkles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        {Array.from({ length: 24 }).map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full bg-amber-400/20"
            style={{
              width: `${Math.random() * 3 + 1}px`,
              height: `${Math.random() * 3 + 1}px`,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              opacity: Math.random() * 0.4 + 0.1,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 text-center w-full max-w-sm px-5 flex flex-col items-center gap-6">
        {/* Header */}
        <div>
          <p className="text-xs text-amber-400/60 uppercase tracking-[0.2em] mb-1">{payload?.titulo}</p>
          <h1 className="text-3xl font-black text-white leading-tight">
            ¡Hola,<br />{payload?.dadorNombre}!
          </h1>
          {payload?.mensaje && (
            <p className="text-white/40 text-sm mt-2 leading-relaxed">{payload.mensaje}</p>
          )}
        </div>

        {falloRecibo && payload && (
          <button onClick={() => void registrar(payload)} className="text-xs text-amber-300 underline">
            No se confirmó tu apertura. Reintentar
          </button>
        )}
        {/* Gift card */}
        <div className="relative w-72 h-72">
          {/* Base: always the gift */}
          <div className="absolute inset-0 rounded-[2rem] bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 shadow-2xl shadow-amber-500/30 flex flex-col items-center justify-center">
            {estado === "revelado" ? (
              <div className="flex flex-col items-center gap-3 px-6">
                <div className="text-5xl animate-bounce">🎉</div>
                <p className="text-white/70 text-xs uppercase tracking-widest">Le vas a regalar a</p>
                <p className="text-white text-3xl font-black text-center leading-tight">
                  {payload?.receptorNombre}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <div className="text-6xl select-none">🎁</div>
                <p className="text-white/60 text-sm">Tu amigo secreto</p>
              </div>
            )}
          </div>

          {/* Frosted reveal overlay — fades out when revealed */}
          <div
            className="absolute inset-0 rounded-[2rem] flex flex-col items-center justify-center gap-4 transition-opacity duration-700"
            style={{
              opacity: estado === "revelado" ? 0 : 1,
              pointerEvents: estado === "revelado" ? "none" : "auto",
              background: "rgba(10,10,15,0.88)",
              backdropFilter: "blur(8px)",
            }}
          >
            {/* Progress ring */}
            <div className="relative w-24 h-24">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                <circle
                  cx="40" cy="40" r="36"
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={circunferencia}
                  strokeDashoffset={circunferencia * (1 - progreso / 100)}
                  style={{ transition: "stroke-dashoffset 0.03s linear" }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                {presionando
                  ? <span className="text-amber-400 font-black text-lg">{Math.round(progreso)}%</span>
                  : <span className="text-3xl">🔒</span>
                }
              </div>
            </div>
            <p className="text-white/30 text-xs">
              {presionando ? "¡Sigue!" : "Mantén presionado"}
            </p>
          </div>
        </div>

        {/* Hold button */}
        {estado !== "revelado" && (
          <button
            className={`w-full py-4 rounded-2xl font-bold text-lg select-none touch-none transition-all duration-150 ${
              presionando
                ? "bg-amber-400 text-black scale-95 shadow-xl shadow-amber-400/30"
                : "bg-white/10 text-white border border-white/15 hover:bg-white/15"
            }`}
            onMouseDown={iniciarPresion}
            onMouseUp={terminarPresion}
            onMouseLeave={terminarPresion}
            onTouchStart={(e) => { e.preventDefault(); iniciarPresion(); }}
            onTouchEnd={terminarPresion}
            onContextMenu={(e) => e.preventDefault()}
          >
            {presionando ? "⏳ Manteniendo..." : "👆 Mantén presionado para revelar"}
          </button>
        )}

        {/* Extra info revealed */}
        {estado === "revelado" && (
          <div className="w-full space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-500">
            {payload?.presupuesto && (
              <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-white/40">💰 Presupuesto</span>
                <span className="font-bold">{payload.presupuesto}</span>
              </div>
            )}
            {payload?.fechaEvento && (
              <div className="bg-white/5 border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-white/40">📅 Fecha</span>
                <span className="font-bold">
                  {new Date(payload.fechaEvento + "T12:00:00").toLocaleDateString("es-HN", { year: "numeric", month: "long", day: "numeric" })}
                </span>
              </div>
            )}
            <p className="text-white/20 text-xs pt-1">¡No le cuentes a nadie! 🤫</p>
          </div>
        )}
      </div>
    </Pantalla>
  );
}

function Pantalla({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="min-h-screen bg-[#0a0a0f] flex items-center justify-center relative overflow-hidden"
      style={{ fontFamily: "'JetBrains Mono', monospace" }}
    >
      {children}
    </div>
  );
}
