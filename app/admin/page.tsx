"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import {
  Participante,
  AsignacionForzada,
  EstadoJuego,
  ConfigJuego,
  Resultado,
} from "@/lib/types";
import { realizarSorteo, construirResultados } from "@/lib/sorteo";
import { construirLinkCliente } from "@/lib/cripto";

import { revisarSorteo } from "@/lib/revision";
import { claveRecibo } from "@/lib/recibo";

type Paso = "config" | "participantes" | "sorteo" | "resultado";

const PASOS: { id: Paso; label: string; icon: string }[] = [
  { id: "config", label: "Config", icon: "⚙️" },
  { id: "participantes", label: "Participantes", icon: "👥" },
  { id: "sorteo", label: "Sorteo", icon: "🎲" },
  { id: "resultado", label: "Resultados", icon: "📋" },
];

const inputCls =
  "w-full bg-[#111118] border border-white/10 rounded-xl px-4 py-3 text-base text-white focus:outline-none focus:border-amber-400/60 placeholder-white/20 transition-colors";

export default function AdminPage() {
  const [paso, setPaso] = useState<Paso>("config");
  const [config, setConfig] = useState<ConfigJuego>({
    titulo: "Amigo Secreto 2025",
    mensaje: "¡Hola! Aquí está tu amigo secreto. 🎁",
    presupuesto: "",
    fechaEvento: "",
    usarGrupos: false,
    grupos: [],
  });

  // Participants
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [grupoSeleccionado, setGrupoSeleccionado] = useState<string>("");

  // Groups modal
  const [modalGrupos, setModalGrupos] = useState(false);
  const [nuevoGrupoNombre, setNuevoGrupoNombre] = useState("");

  // Forced assignments
  const [forzadas, setForzadas] = useState<AsignacionForzada[]>([]);
  const [forzadaDador, setForzadaDador] = useState("");
  const [forzadaReceptor, setForzadaReceptor] = useState("");

  // Results
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [mostrarAsignaciones, setMostrarAsignaciones] = useState(false);
  const [visibleId, setVisibleId] = useState<string | null>(null);
  const [solicitudDeSincronizacion, solicitarSincronizacion] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [horaDeConsulta, setHoraDeConsulta] = useState("");
  const [avisoAperturas, setAvisoAperturas] = useState("Consultando aperturas…");
  const [estadoJuego, setEstadoJuego] = useState<EstadoJuego | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Import
  const [mostrarImport, setMostrarImport] = useState(false);
  const [jsonImportText, setJsonImportText] = useState("");

  // ── Groups ───────────────────────────────────────────────
  const agregarGrupo = () => {
    const nombre = nuevoGrupoNombre.trim();
    if (!nombre || config.grupos.includes(nombre)) return;
    setConfig((c) => ({ ...c, grupos: [...c.grupos, nombre] }));
    setNuevoGrupoNombre("");
  };

  const eliminarGrupo = (nombre: string) => {
    setConfig((c) => ({ ...c, grupos: c.grupos.filter((g) => g !== nombre) }));
    // remove group from participants
    setParticipantes((prev) =>
      prev.map((p) => (p.grupo === nombre ? { ...p, grupo: undefined } : p))
    );
  };

  const toggleGrupos = (val: boolean) => {
    setConfig((c) => ({ ...c, usarGrupos: val }));
    if (!val) {
      // clear group assignments
      setParticipantes((prev) => prev.map((p) => ({ ...p, grupo: undefined })));
    }
  };

  // ── Participants ─────────────────────────────────────────
  const agregarParticipante = () => {
    const nombre = nuevoNombre.trim();
    if (!nombre) return;
    setParticipantes((prev) => [
      ...prev,
      {
        id: uuidv4(),
        nombre,
        grupo:
          config.usarGrupos && grupoSeleccionado ? grupoSeleccionado : undefined,
      },
    ]);
    setNuevoNombre("");
  };

  const eliminarParticipante = (id: string) => {
    setParticipantes((prev) => prev.filter((p) => p.id !== id));
    setForzadas((prev) =>
      prev.filter((f) => f.dadorId !== id && f.receptorId !== id)
    );
  };

  const cambiarGrupoParticipante = (id: string, grupo: string) => {
    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, grupo: grupo || undefined } : p
      )
    );
  };

  // ── Forced assignments ───────────────────────────────────
  const agregarForzada = () => {
    if (!forzadaDador || !forzadaReceptor || forzadaDador === forzadaReceptor)
      return;
    if (forzadas.some((f) => f.dadorId === forzadaDador)) {
      setError("Ese participante ya tiene una asignación forzada.");
      return;
    }
    setForzadas((prev) => [
      ...prev,
      { dadorId: forzadaDador, receptorId: forzadaReceptor },
    ]);
    setForzadaDador("");
    setForzadaReceptor("");
    setError(null);
  };

  // ── Draw ─────────────────────────────────────────────────
  const generando = useRef(false);
  const realizarSorteoHandler = useCallback(async () => {
    if (generando.current) return;
    setError(null);
    if (participantes.length < 2) {
      setError("Necesitas al menos 2 participantes.");
      return;
    }

    const res = realizarSorteo(participantes, forzadas);
    if (!res.exito) {
      setError(res.error || "Error en el sorteo.");
      return;
    }

    const baseUrl =
      typeof window !== "undefined" ? window.location.origin : "";

    const parciales = construirResultados(res.asignaciones, participantes);

    generando.current = true;
    try {
      let administrador = estadoJuego?.administrador;
      try { administrador ||= localStorage.getItem("administrador-seguimiento") ?? undefined; } catch { /* Almacenamiento local opcional. */ }
      administrador ||= uuidv4();
      try { localStorage.setItem("administrador-seguimiento", administrador); } catch { /* El JSON conserva la clave. */ }
      const espacio = await claveRecibo(administrador);
      const sorteoId = uuidv4();
      const resultadosCompletos: Resultado[] = parciales.map((r) => {
        const dador = participantes.find((p) => p.id === r.dadorId);
        const payload = {
          espacio,
          sorteoId,
          totalParticipantes: participantes.length,
          dadorNombre: r.dadorNombre,
          receptorNombre: r.receptorNombre,
          titulo: config.titulo,
          mensaje: config.mensaje,
          presupuesto: config.presupuesto,
          fechaEvento: config.fechaEvento,
          dadorId: r.dadorId,
        };
        const { link, token } = construirLinkCliente(baseUrl, payload);
        return { ...r, token, linkCliente: link, dadorGrupo: dador?.grupo };
      });

      const estado: EstadoJuego = {
        administrador,
        espacio,
        sorteoId,
        config,
        participantes,
        asignacionesForzadas: forzadas,
        resultados: resultadosCompletos,
        creado: new Date().toISOString(),
      };

      let aviso = "";
      try {
        localStorage.setItem("ultimo-sorteo", JSON.stringify(estado));
      } catch {
        aviso = "Descarga el JSON para conservar este sorteo.";
      }
      try {
        const claves = await Promise.all(resultadosCompletos.map(r => claveRecibo(r.token)));
        const respuesta = await fetch("/api/aperturas", {
          method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ espacio, administrador, sorteo: sorteoId, claves }),
        });
        if (!respuesta.ok) throw new Error((await respuesta.json()).error);
      } catch {
        aviso += " El sorteo está listo. No se confirmó el seguimiento de aperturas.";
      }
      setError(aviso.trim() || null);
      setVisibleId(null);
      setAvisoAperturas("Consultando aperturas…");
      setMostrarAsignaciones(false);
      setResultados(resultadosCompletos);
      setEstadoJuego(estado);
      setPaso("resultado");
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo iniciar el seguimiento.");
    } finally {
      generando.current = false;
    }
  }, [participantes, forzadas, config, estadoJuego]);

  // ── Export / Import ──────────────────────────────────────
  const descargarJSON = () => {
    if (!estadoJuego) return;
    const blob = new Blob([JSON.stringify({ ...estadoJuego, resultados }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "amigo_secreto.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importarJSON = (texto = jsonImportText) => {
    try {
      const estado: EstadoJuego = JSON.parse(texto);
      if (!estado.config || !Array.isArray(estado.participantes) || !Array.isArray(estado.resultados)
          || !Array.isArray(estado.asignacionesForzadas)) throw new Error("Formato de partida inválido");
      setConfig(estado.config);
      setParticipantes(estado.participantes);
      setForzadas(estado.asignacionesForzadas);
      setVisibleId(null);
      setAvisoAperturas("Consultando aperturas…");
      setMostrarAsignaciones(false);
      setResultados(estado.resultados);
      setEstadoJuego(estado);
      setPaso("resultado");
      setMostrarImport(false);
      setJsonImportText("");
    } catch {
      setError("El archivo JSON no es válido.");
    }
  };

  const copiarLink = async (link: string, id: string) => {
    await navigator.clipboard.writeText(link);
    setCopiado(id);
    setTimeout(() => setCopiado(null), 2000);
  };

  useEffect(() => {
    if (!estadoJuego || paso !== "resultado") return;
    const juego = estadoJuego;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setHoraDeConsulta("");
    async function sincronizar() {
      setSincronizando(true);
      try {
        const claves = await Promise.all(juego.resultados.map(r => claveRecibo(r.token)));
        const response = await fetch("/api/aperturas", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
          body: JSON.stringify({ espacio: juego.espacio, sorteo: juego.sorteoId ?? "anterior", claves }),
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(data.error);
        const fechas = new Map(juego.resultados.map((r, i) => [r.dadorId, data.aperturas[claves[i]] as string | undefined]));
        setResultados(prev => prev.map(r => {
          const fecha = fechas.get(r.dadorId);
          return fecha ? { ...r, abierto: true, ultimoAcceso: fecha } : r;
        }));
        setHoraDeConsulta(new Date().toLocaleTimeString("es-HN"));
        setAvisoAperturas("");
      } catch (error) {
        if (!controller.signal.aborted) setAvisoAperturas(error instanceof Error ? error.message : "Sin conexión");
      } finally {
        if (!controller.signal.aborted) {
          setSincronizando(false);
          timer = setTimeout(sincronizar, 30000);
        }
      }
    }
    void sincronizar();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [estadoJuego, paso, solicitudDeSincronizacion]);

  const abiertos = resultados.filter((r) => r.abierto).length;

  // Group participants by group for display
  const participantesPorGrupo: Record<string, Participante[]> = {};
  if (config.usarGrupos) {
    const sinGrupo: Participante[] = [];
    for (const p of participantes) {
      if (p.grupo) {
        if (!participantesPorGrupo[p.grupo]) participantesPorGrupo[p.grupo] = [];
        participantesPorGrupo[p.grupo].push(p);
      } else {
        sinGrupo.push(p);
      }
    }
    if (sinGrupo.length > 0) participantesPorGrupo["Sin grupo"] = sinGrupo;
  }

  // Group results by group for display
  const resultadosPorGrupo: Record<string, Resultado[]> = {};
  if (config.usarGrupos) {
    for (const r of resultados) {
      const key = r.dadorGrupo || "Sin grupo";
      if (!resultadosPorGrupo[key]) resultadosPorGrupo[key] = [];
      resultadosPorGrupo[key].push(r);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      {/* Header */}
      <header className="border-b border-white/10 px-4 py-4 sticky top-0 bg-[#0a0a0f]/95 backdrop-blur-sm z-30">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-amber-400">🎁 Amigo Secreto</h1>
            <p className="text-xs text-white/30">Panel de Administración</p>
          </div>
          <button
            onClick={() => setMostrarImport(true)}
            className="text-xs px-3 py-1.5 border border-white/20 rounded-lg hover:border-amber-400/50 hover:text-amber-400 transition-colors"
          >
            📂 Cargar JSON
          </button>
        </div>
      </header>

      {/* Import modal */}
      {mostrarImport && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-white/10 rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <h2 className="text-lg font-bold mb-3 text-amber-400">📂 Cargar partida guardada</h2>
            <button type="button" className="mb-3 text-sm text-amber-300 underline" onClick={() => {
              try {
                const respaldo = localStorage.getItem("ultimo-sorteo");
                if (respaldo) importarJSON(respaldo);
                else { setMostrarImport(false); setError("Este navegador todavía no tiene un sorteo guardado."); }
              } catch { setMostrarImport(false); setError("No se pudo leer el respaldo local."); }
            }}>Recuperar último sorteo de este navegador</button>
            <textarea
              className="w-full h-48 bg-black/50 border border-white/10 rounded-xl p-3 text-xs text-green-400 font-mono focus:outline-none focus:border-amber-400/50 resize-none"
              placeholder="Pega aquí el contenido de tu archivo amigo_secreto.json..."
              value={jsonImportText}
              onChange={(e) => setJsonImportText(e.target.value)}
            />
            <div className="flex gap-3 mt-4">
              <button onClick={() => importarJSON()} className="flex-1 py-2.5 bg-amber-400 text-black font-bold rounded-xl hover:bg-amber-300 transition-colors">Cargar</button>
              <button onClick={() => setMostrarImport(false)} className="flex-1 py-2.5 border border-white/20 rounded-xl hover:border-white/40 transition-colors">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Groups modal */}
      {modalGrupos && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h2 className="text-lg font-bold mb-1 text-amber-400">🏷️ Administrar Grupos</h2>
            <p className="text-xs text-white/40 mb-5">Los miembros del mismo grupo no se sortearán entre sí.</p>

            {/* Add group */}
            <div className="flex gap-2 mb-4">
              <input
                className={`${inputCls} flex-1`}
                placeholder="Nombre del grupo (ej: Familia, Trabajo...)"
                value={nuevoGrupoNombre}
                onChange={(e) => setNuevoGrupoNombre(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && agregarGrupo()}
              />
              <button
                onClick={agregarGrupo}
                className="px-4 py-3 bg-amber-400 text-black font-bold rounded-xl hover:bg-amber-300 transition-colors whitespace-nowrap"
              >
                + Agregar
              </button>
            </div>

            {/* Group list */}
            <div className="space-y-2 max-h-52 overflow-y-auto mb-5">
              {config.grupos.length === 0 && (
                <p className="text-center text-white/20 text-sm py-4">Aún no hay grupos</p>
              )}
              {config.grupos.map((g) => (
                <div key={g} className="flex items-center justify-between px-4 py-3 bg-white/5 rounded-xl border border-white/5">
                  <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="font-medium">{g}</span>
                    <span className="text-xs text-white/30">
                      {participantes.filter((p) => p.grupo === g).length} personas
                    </span>
                  </div>
                  <button
                    onClick={() => eliminarGrupo(g)}
                    className="text-white/20 hover:text-red-400 transition-colors text-sm px-2"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <button
              onClick={() => setModalGrupos(false)}
              className="w-full py-3 bg-amber-400 text-black font-bold rounded-xl hover:bg-amber-300 transition-colors"
            >
              Listo
            </button>
          </div>
        </div>
      )}

      <main className="max-w-3xl mx-auto px-4 py-6">
        {/* Step tabs */}
        <div className="flex gap-1 mb-8 bg-white/5 p-1 rounded-2xl">
          {PASOS.map((p) => {
            const bloqueado = p.id === "resultado" && resultados.length === 0;
            return (
              <button
                key={p.id}
                onClick={() => !bloqueado && setPaso(p.id)}
                className={`flex-1 py-2.5 px-2 rounded-xl text-sm font-bold transition-all ${
                  paso === p.id ? "bg-amber-400 text-black" : "text-white/40 hover:text-white/70"
                } ${bloqueado ? "opacity-20 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <span>{p.icon}</span>
                <span className="hidden sm:inline ml-1.5">{p.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mb-5 p-4 bg-red-900/30 border border-red-500/40 rounded-xl text-red-300 text-sm">
            ⚠️ {error}
          </div>
        )}

        {/* ════ PASO 1: Config ════════════════════════════════════ */}
        {paso === "config" && (
          <div className="space-y-5">
            <SectionTitle icon="⚙️" title="Configuración del juego" />

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Título del evento" required>
                <input className={inputCls} value={config.titulo} onChange={(e) => setConfig({ ...config, titulo: e.target.value })} placeholder="Ej: Amigo Secreto Navidad 2025" />
              </Field>
              <Field label="Presupuesto sugerido">
                <input className={inputCls} value={config.presupuesto} onChange={(e) => setConfig({ ...config, presupuesto: e.target.value })} placeholder="Ej: L. 200 - 300" />
              </Field>
              <Field label="Fecha del evento">
                <input type="date" className={inputCls} value={config.fechaEvento} onChange={(e) => setConfig({ ...config, fechaEvento: e.target.value })} />
              </Field>
              <Field label="Mensaje personalizado">
                <input className={inputCls} value={config.mensaje} onChange={(e) => setConfig({ ...config, mensaje: e.target.value })} placeholder="Mensaje para los participantes" />
              </Field>
            </div>

            {/* Groups toggle */}
            <div className="bg-white/5 rounded-2xl p-5 border border-white/10">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold text-white">🏷️ Sorteo por Grupos</p>
                  <p className="text-xs text-white/40 mt-0.5">
                    Miembros del mismo grupo no se regalan entre sí
                  </p>
                </div>
                <button
                  onClick={() => toggleGrupos(!config.usarGrupos)}
                  className={`relative w-14 h-7 rounded-full transition-colors ${config.usarGrupos ? "bg-amber-400" : "bg-white/10"}`}
                >
                  <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${config.usarGrupos ? "left-8" : "left-1"}`} />
                </button>
              </div>

              {config.usarGrupos && (
                <div className="mt-4 pt-4 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-white/60">
                      {config.grupos.length === 0
                        ? "No hay grupos configurados"
                        : `${config.grupos.length} grupo${config.grupos.length > 1 ? "s" : ""}: ${config.grupos.join(", ")}`}
                    </p>
                    <button
                      onClick={() => setModalGrupos(true)}
                      className="text-xs px-3 py-1.5 border border-amber-400/40 text-amber-400 rounded-lg hover:bg-amber-400/10 transition-colors"
                    >
                      Gestionar grupos →
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <NavButton onClick={() => setPaso("participantes")} label="Siguiente: Participantes →" />
            </div>
          </div>
        )}

        {/* ════ PASO 2: Participantes ══════════════════════════════ */}
        {paso === "participantes" && (
          <div className="space-y-5">
            <SectionTitle icon="👥" title="Participantes" subtitle={participantes.length} />

            {/* Add participant */}
            <div className="bg-white/5 rounded-2xl p-5 border border-white/10 space-y-3">
              <p className="text-xs text-white/40 uppercase tracking-widest">Agregar participante</p>
              <div className="flex gap-3">
                <input
                  className={`${inputCls} flex-1 text-lg`}
                  placeholder="Nombre completo"
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && agregarParticipante()}
                  autoFocus
                />
                <button
                  onClick={agregarParticipante}
                  className="px-5 py-3 bg-amber-400 text-black font-bold rounded-xl hover:bg-amber-300 active:scale-95 transition-all whitespace-nowrap text-lg"
                >
                  +
                </button>
              </div>

              {/* Group selector — only when groups active */}
              {config.usarGrupos && (
                <div>
                  {config.grupos.length === 0 ? (
                    <p className="text-xs text-amber-400/60">
                      ⚠️ No hay grupos creados.{" "}
                      <button className="underline" onClick={() => setModalGrupos(true)}>Crear grupos</button>
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setGrupoSeleccionado("")}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${!grupoSeleccionado ? "bg-amber-400 text-black border-amber-400" : "border-white/20 text-white/50 hover:border-white/40"}`}
                      >
                        Sin grupo
                      </button>
                      {config.grupos.map((g) => (
                        <button
                          key={g}
                          onClick={() => setGrupoSeleccionado(g)}
                          className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${grupoSeleccionado === g ? "bg-amber-400 text-black border-amber-400" : "border-white/20 text-white/50 hover:border-white/40"}`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Participants list */}
            {participantes.length > 0 && (
              <div className="space-y-4">
                {config.usarGrupos ? (
                  /* Grouped view */
                  Object.entries(participantesPorGrupo).map(([grupo, lista]) => (
                    <div key={grupo}>
                      <div className="flex items-center gap-2 mb-2 px-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        <span className="text-xs text-amber-400/80 uppercase tracking-widest font-bold">{grupo}</span>
                        <span className="text-xs text-white/20">{lista.length} personas</span>
                      </div>
                      <div className="space-y-2">
                        {lista.map((p) => (
                          <ParticipanteRow
                            key={p.id}
                            p={p}
                            grupos={config.grupos}
                            usarGrupos={config.usarGrupos}
                            onEliminar={eliminarParticipante}
                            onCambiarGrupo={cambiarGrupoParticipante}
                          />
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  /* Flat view */
                  <div className="space-y-2">
                    {participantes.map((p) => (
                      <ParticipanteRow
                        key={p.id}
                        p={p}
                        grupos={config.grupos}
                        usarGrupos={false}
                        onEliminar={eliminarParticipante}
                        onCambiarGrupo={cambiarGrupoParticipante}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Forced assignments */}
            {participantes.length >= 2 && (
              <div className="bg-white/5 rounded-2xl p-5 border border-white/10 space-y-3">
                <p className="text-xs text-white/40 uppercase tracking-widest">Asignaciones forzadas (opcional)</p>
                <div className="flex gap-3 flex-wrap items-center">
                  <select className={`${inputCls} flex-1 min-w-32`} value={forzadaDador} onChange={(e) => setForzadaDador(e.target.value)}>
                    <option value="">¿Quién regala?</option>
                    {participantes.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                  <span className="text-white/30">→</span>
                  <select className={`${inputCls} flex-1 min-w-32`} value={forzadaReceptor} onChange={(e) => setForzadaReceptor(e.target.value)}>
                    <option value="">¿A quién le regala?</option>
                    {participantes.filter((p) => p.id !== forzadaDador).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                  <button onClick={agregarForzada} className="px-4 py-3 border border-amber-400/40 text-amber-400 rounded-xl hover:bg-amber-400/10 transition-colors whitespace-nowrap">
                    🔒 Fijar
                  </button>
                </div>
                {forzadas.length > 0 && (
                  <div className="space-y-1.5">
                    {forzadas.map((f, i) => {
                      const d = participantes.find((p) => p.id === f.dadorId);
                      const r = participantes.find((p) => p.id === f.receptorId);
                      return (
                        <div key={i} className="flex items-center justify-between text-sm bg-amber-400/10 px-4 py-2.5 rounded-xl border border-amber-400/20">
                          <span>🔒 <b>{d?.nombre}</b> → <b>{r?.nombre}</b></span>
                          <button onClick={() => setForzadas((prev) => prev.filter((_, j) => j !== i))} className="text-white/30 hover:text-red-400 ml-3">✕</button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-3">
              <NavButton onClick={() => setPaso("config")} label="← Volver" secondary />
              <NavButton onClick={() => setPaso("sorteo")} label="Siguiente: Revisar →" disabled={participantes.length < 2} />
            </div>
          </div>
        )}

        {/* ════ PASO 3: Sorteo ═════════════════════════════════════ */}
        {paso === "sorteo" && (
          <div className="space-y-5">
            <SectionTitle icon="🎲" title="Confirmar y sortear" />

            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Participantes" value={participantes.length} icon="👥" />
              <StatCard label="Grupos" value={config.usarGrupos ? config.grupos.length : "—"} icon="🏷️" />
              <StatCard label="Asignaciones fijas" value={forzadas.length} icon="🔒" />
            </div>

            {config.usarGrupos && config.grupos.length > 0 && (
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-4 text-sm text-blue-200">
                <p className="font-bold mb-1">📌 Modo grupos activo</p>
                <p className="text-blue-300/70">Miembros del mismo grupo <b>no</b> se sortearán entre sí.</p>
              </div>
            )}

            <div className="bg-white/5 rounded-2xl p-8 border border-white/10 text-center">
              <p className="text-white/50 text-sm mb-6">El sistema calculará combinaciones aleatorias respetando todas las reglas.</p>
              <button
                onClick={realizarSorteoHandler}
                className="px-10 py-4 bg-amber-400 text-black font-black text-xl rounded-2xl hover:bg-amber-300 active:scale-95 transition-all shadow-xl shadow-amber-400/20"
              >
                🎲 REALIZAR SORTEO
              </button>
            </div>

            <NavButton onClick={() => setPaso("participantes")} label="← Volver" secondary />
          </div>
        )}

        {/* ════ PASO 4: Resultados ═════════════════════════════════ */}
        {paso === "resultado" && resultados.length > 0 && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <SectionTitle icon="📋" title="Resultados" subtitle={`${abiertos}/${resultados.length} abiertos`} />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={mostrarAsignaciones}
                  aria-label="Ver asignaciones"
                  onClick={() => { setVisibleId(null); setMostrarAsignaciones(visible => !visible); }}
                  className="text-xs px-3 py-2 border border-white/20 rounded-xl hover:border-amber-400/50 hover:text-amber-400 transition-colors"
                >
                  <span aria-hidden="true">👁️</span> {mostrarAsignaciones ? "Ocultar asignaciones" : "Ver asignaciones"}
                </button>
                <button onClick={realizarSorteoHandler} className="text-xs px-3 py-2 border border-white/20 rounded-xl hover:border-amber-400/50 hover:text-amber-400 transition-colors">🔄 Re-sortear</button>
                <button onClick={descargarJSON} className="text-xs px-3 py-2 bg-amber-400 text-black font-bold rounded-xl hover:bg-amber-300 transition-colors">💾 Guardar JSON</button>
              </div>
            </div>

            <div className="bg-amber-400/10 border border-amber-400/20 rounded-2xl p-4 text-sm text-amber-200">
              <p className="font-bold">⚠️ Descarga el JSON antes de cerrar</p>
              <p className="text-amber-300/60 mt-1 text-xs">Este archivo es tu respaldo. Si el servidor se reinicia, cárgalo y los links seguirán funcionando.</p>
            </div>

            {estadoJuego && (
              <section className="rounded-2xl border border-white/10 p-4">
                <h3 className="font-bold mb-2">Verificación sin spoilers</h3>
                {revisarSorteo(estadoJuego).map(regla => (
                  <p key={regla.texto} className={regla.ok ? "text-green-400 text-sm" : "text-amber-300 text-sm"}>
                    {regla.ok ? "✓" : "⚠ Revisar ·"} {regla.texto}
                  </p>
                ))}
              </section>
            )}

            {/* Progress */}
            <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
              <div className="flex justify-between text-xs text-white/40 mb-2">
                <span>Progreso de apertura · {abiertos} abiertos · {resultados.length - abiertos} por confirmar</span>
                <span>{Math.round((abiertos / resultados.length) * 100)}%</span>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <button type="button" disabled={sincronizando}
                  onClick={() => solicitarSincronizacion(n => n + 1)}
                  className="rounded-xl border border-white/20 px-3 py-2 text-xs hover:border-amber-400/50 hover:text-amber-400 disabled:opacity-50">
                  {sincronizando ? "Sincronizando…" : "↻ Sincronizar aperturas"}
                </button>
                <span role="status" className="text-xs text-white/60">
                  {horaDeConsulta && `Última sincronización: ${horaDeConsulta}`}
                </span>
              </div>
              {estadoJuego && !estadoJuego.sorteoId && (
                <p className="text-xs text-white/60 mb-2">En partidas anteriores se cuentan las aperturas guardadas en el JSON y las registradas desde la actualización.</p>
              )}
              {avisoAperturas && <p role="status" className="text-xs text-amber-300 mb-2">Seguimiento: {avisoAperturas}</p>}
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full transition-all" style={{ width: `${(abiertos / resultados.length) * 100}%` }} />
              </div>
            </div>

            {/* Results list — grouped or flat */}
            {config.usarGrupos && Object.keys(resultadosPorGrupo).length > 0 ? (
              Object.entries(resultadosPorGrupo).map(([grupo, lista]) => (
                <div key={grupo}>
                  <div className="flex items-center gap-2 mb-2 px-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span className="text-xs text-amber-400/80 uppercase tracking-widest font-bold">{grupo}</span>
                  </div>
                  <div className="space-y-2">
                    {lista.map((r) => (
                      <ResultadoRow key={r.dadorId} r={r} mostrarAsignacion={mostrarAsignaciones || visibleId === r.dadorId} alternar={mostrarAsignaciones ? undefined : () => setVisibleId(id => id === r.dadorId ? null : r.dadorId)} sincronizado={!avisoAperturas} copiado={copiado} onCopiar={copiarLink} />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="space-y-2">
                {resultados.map((r) => (
                  <ResultadoRow key={r.dadorId} r={r} mostrarAsignacion={mostrarAsignaciones || visibleId === r.dadorId} alternar={mostrarAsignaciones ? undefined : () => setVisibleId(id => id === r.dadorId ? null : r.dadorId)} sincronizado={!avisoAperturas} copiado={copiado} onCopiar={copiarLink} />
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

function ParticipanteRow({
  p,
  grupos,
  usarGrupos,
  onEliminar,
  onCambiarGrupo,
}: {
  p: Participante;
  grupos: string[];
  usarGrupos: boolean;
  onEliminar: (id: string) => void;
  onCambiarGrupo: (id: string, grupo: string) => void;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 bg-white/5 rounded-xl border border-white/5 hover:border-white/10 transition-colors gap-3">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="w-9 h-9 rounded-full bg-amber-400/20 text-amber-400 flex items-center justify-center font-bold text-sm shrink-0">
          {p.nombre[0].toUpperCase()}
        </div>
        <span className="text-base truncate">{p.nombre}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {usarGrupos && grupos.length > 0 && (
          <select
            className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white/70 focus:outline-none focus:border-amber-400/40"
            value={p.grupo || ""}
            onChange={(e) => onCambiarGrupo(p.id, e.target.value)}
          >
            <option value="">Sin grupo</option>
            {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        )}
        <button onClick={() => onEliminar(p.id)} className="text-white/20 hover:text-red-400 transition-colors px-1">✕</button>
      </div>
    </div>
  );
}

function ResultadoRow({
  r,
  mostrarAsignacion,
  alternar,
  sincronizado,
  copiado,
  onCopiar,
}: {
  r: Resultado;
  mostrarAsignacion: boolean;
  alternar?: () => void;
  sincronizado: boolean;
  copiado: string | null;
  onCopiar: (link: string, id: string) => void;
}) {
  return (
    <div className={`flex items-center justify-between gap-3 px-4 py-3 bg-white/5 rounded-xl border transition-colors flex-wrap ${r.abierto ? "border-green-500/30" : "border-white/5"}`}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-amber-400/20 text-amber-400 flex items-center justify-center font-bold text-sm shrink-0">
          {r.dadorNombre[0]}
        </div>
        <div>
          <p className="font-medium text-base">{r.dadorNombre}</p>
          {mostrarAsignacion && (
            <p className="text-sm text-amber-200">Le regala a {r.receptorNombre}</p>
          )}
          {r.abierto && r.ultimoAcceso && (
            <p className="text-xs text-white/30">{new Date(r.ultimoAcceso).toLocaleString("es-HN")}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 ml-auto">
        {r.abierto ? (
          <span className="text-xs px-2 py-1 bg-green-500/20 text-green-400 rounded-full border border-green-500/20">✓ Abierto</span>
        ) : (
          <span className="text-xs px-2 py-1 bg-white/5 text-white/25 rounded-full border border-white/10">{sincronizado ? "Pendiente" : "Sin confirmar"}</span>
        )}
        {alternar && (
          <button type="button" aria-label={`Ver asignación de ${r.dadorNombre}`} aria-pressed={mostrarAsignacion}
            onClick={alternar} className="text-xs px-3 py-1.5 rounded-lg border border-white/20 hover:text-amber-400">
            👁️ {mostrarAsignacion ? "Ocultar" : "Ver"}
          </button>
        )}
        <button
          onClick={() => onCopiar(r.linkCliente, r.dadorId)}
          className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
            copiado === r.dadorId ? "border-green-400 text-green-400" : "border-white/20 hover:border-amber-400/50 hover:text-amber-400"
          }`}
        >
          {copiado === r.dadorId ? "✓ Copiado" : "📋 Copiar link"}
        </button>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title, subtitle }: { icon: string; title: string; subtitle?: string | number }) {
  return (
    <h2 className="text-xl font-bold mb-1">
      <span className="mr-2">{icon}</span>{title}
      {subtitle !== undefined && <span className="ml-3 text-sm font-normal text-white/30">{subtitle}</span>}
    </h2>
  );
}

function Field({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div>
      <label className="block text-xs text-white/40 uppercase tracking-widest mb-2">
        {label}{required && <span className="text-amber-400 ml-1">*</span>}
      </label>
      {children}
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number; icon: string }) {
  return (
    <div className="bg-white/5 rounded-2xl p-4 border border-white/10 text-center">
      <div className="text-2xl mb-1">{icon}</div>
      <div className="text-2xl font-black text-amber-400">{value}</div>
      <div className="text-xs text-white/30 mt-0.5">{label}</div>
    </div>
  );
}

function NavButton({ onClick, label, secondary, disabled }: { onClick: () => void; label: string; secondary?: boolean; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex-1 py-3.5 rounded-2xl font-bold transition-all ${
        disabled ? "opacity-25 cursor-not-allowed bg-white/5 border border-white/10"
        : secondary ? "border border-white/20 hover:border-white/40"
        : "bg-amber-400 text-black hover:bg-amber-300 shadow-lg shadow-amber-400/10"
      }`}
    >
      {label}
    </button>
  );
}
