import type { EstadoJuego } from "./types";

export function revisarSorteo(juego: EstadoJuego) {
  const { participantes, resultados, asignacionesForzadas, config } = juego;
  const grupos = new Map(participantes.map(p => [p.id, p.grupo]));
  const destinos = new Map(resultados.map(r => [r.dadorId, r.receptorId]));
  const receptores = new Set(resultados.map(r => r.receptorId));
  const completo = participantes.length > 1 && resultados.length === participantes.length
    && destinos.size === participantes.length && receptores.size === participantes.length
    && participantes.every(p => destinos.has(p.id) && receptores.has(p.id));
  return [
    { texto: "Cada participante da y recibe exactamente un regalo", ok: completo },
    { texto: "Nadie se regala a sí mismo", ok: resultados.every(r => r.dadorId !== r.receptorId) },
    { texto: "Sin parejas recíprocas", ok: resultados.every(r => destinos.get(r.receptorId) !== r.dadorId) },
    ...(config.usarGrupos ? [{ texto: "Se respetan los grupos", ok: resultados.every(r =>
      !grupos.get(r.dadorId) || grupos.get(r.dadorId) !== grupos.get(r.receptorId)) }] : []),
    ...(asignacionesForzadas.length ? [{ texto: "Se respetan las asignaciones fijas",
      ok: asignacionesForzadas.every(f => destinos.get(f.dadorId) === f.receptorId) }] : []),
  ];
}
