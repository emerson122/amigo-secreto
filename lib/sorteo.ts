import type { Participante, AsignacionForzada, Resultado } from "./types";

/**
 * Fisher-Yates shuffle
 */
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Validates that a dador can give to a receptor:
 * - They are not the same person
 * - They are not in the same group (if groups are defined)
 */
function puedeRegalar(
  dador: Participante,
  receptor: Participante,
  asignados: Set<string>
): boolean {
  if (dador.id === receptor.id) return false;
  if (asignados.has(receptor.id)) return false;
  if (dador.grupo && receptor.grupo && dador.grupo === receptor.grupo)
    return false;
  return true;
}

export interface ResultadoSorteo {
  asignaciones: Map<string, string>; // dadorId -> receptorId
  exito: boolean;
  error?: string;
}

/**
 * Draw a random cycle, or search for a draw respecting group and forced assignments.
 * Returns a map of dadorId -> receptorId.
 */
export function realizarSorteo(
  participantes: Participante[],
  forzadas: AsignacionForzada[],
  maxIntentos = 1000
): ResultadoSorteo {
  const ids = participantes.map((p) => p.id);
  const byId = new Map(participantes.map((p) => [p.id, p]));

  const fijas = new Map<string, string>();
  const receptoresFijos = new Set<string>();
  let paresFijos = 0;

  // Validate forced assignments first
  for (const f of forzadas) {
    const dador = byId.get(f.dadorId);
    const receptor = byId.get(f.receptorId);
    if (!dador || !receptor) {
      return {
        asignaciones: new Map(),
        exito: false,
        error: `Asignación forzada inválida: IDs no encontrados (${f.dadorId} -> ${f.receptorId})`,
      };
    }
    if (dador.grupo && receptor.grupo && dador.grupo === receptor.grupo) {
      return {
        asignaciones: new Map(),
        exito: false,
        error: `Conflicto: ${dador.nombre} y ${receptor.nombre} están en el mismo grupo, pero tienes una asignación forzada entre ellos.`,
      };
    }
    if (dador.id === receptor.id) {
      return {
        asignaciones: new Map(),
        exito: false,
        error: `Conflicto: ${dador.nombre} no puede regalarse a sí mismo.`,
      };
    }
    if (fijas.has(dador.id) || receptoresFijos.has(receptor.id)) {
      return {
        asignaciones: new Map(),
        exito: false,
        error: "Cada persona solo puede dar y recibir un regalo en las asignaciones forzadas.",
      };
    }
    if (fijas.get(receptor.id) === dador.id) paresFijos++;
    fijas.set(dador.id, receptor.id);
    receptoresFijos.add(receptor.id);
  }

  if (ids.length >= 2 && !forzadas.length && !participantes.some(p => p.grupo)) {
    const orden = shuffle(ids);
    const asignaciones = new Map<string, string>();
    orden.forEach((id, i) => asignaciones.set(id, orden[(i + 1) % orden.length]));
    return { asignaciones, exito: true };
  }

  let mejor: Map<string, string> | undefined;
  let minimoPares = Infinity;
  for (let intento = 0; intento < maxIntentos; intento++) {
    const asignaciones = new Map(fijas);
    const asignados = new Set(receptoresFijos);
    let pares = paresFijos;
    let valido = true;

    // Shuffle remaining dadores (those not already assigned by force)
    const dadoresLibres = shuffle(
      ids.filter((id) => !asignaciones.has(id))
    );

    for (const dadorId of dadoresLibres) {
      const dador = byId.get(dadorId)!;
      // Shuffle potential receptors
      const candidatos = shuffle(
        ids.filter((id) => {
          const receptor = byId.get(id)!;
          return puedeRegalar(dador, receptor, asignados);
        })
      );

      if (candidatos.length === 0) {
        valido = false;
        break;
      }

      const elegido = candidatos.find(id => asignaciones.get(id) !== dadorId) ?? candidatos[0];
      if (asignaciones.get(elegido) === dadorId) pares++;
      asignaciones.set(dadorId, elegido);
      asignados.add(elegido);
    }

    if (valido && asignaciones.size === participantes.length && pares < minimoPares) {
      if (pares === paresFijos || ids.length === 2) return { asignaciones, exito: true };
      mejor = asignaciones;
      minimoPares = pares;
    }
  }

  if (mejor) return { asignaciones: mejor, exito: true };

  return {
    asignaciones: new Map(),
    exito: false,
    error:
      "No se pudo encontrar una combinación válida después de muchos intentos. Revisa las restricciones de grupos o asignaciones forzadas.",
  };
}

/**
 * Builds Resultado objects from the draw map.
 * Token generation is done separately (needs AES key).
 */
export function construirResultados(
  asignaciones: Map<string, string>,
  participantes: Participante[]
): Omit<Resultado, "token" | "linkCliente">[] {
  const byId = new Map(participantes.map((p) => [p.id, p]));
  const resultados: Omit<Resultado, "token" | "linkCliente">[] = [];

  for (const [dadorId, receptorId] of asignaciones) {
    const dador = byId.get(dadorId)!;
    const receptor = byId.get(receptorId)!;
    resultados.push({
      dadorId,
      dadorNombre: dador.nombre,
      receptorId,
      receptorNombre: receptor.nombre,
      abierto: false,
    });
  }

  return resultados;
}
