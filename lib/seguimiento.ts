import { claveRecibo } from "./recibo";

interface Consulta {
  espacio: string;
  sorteo: string;
  clave?: string;
  claves?: string[];
  administrador?: string;
}

interface Registro {
  sorteo: string;
  aperturas: Record<string, string | null>;
}

export async function seguimientoActual(body: Consulta, headers: Record<string, string>) {
  const { espacio, sorteo, clave, claves, administrador } = body;
  const error = (mensaje: string, status: number) => Response.json({ error: mensaje }, { status });
  if (!/^[a-f0-9]{64}$/.test(espacio)) return error("Espacio inválido", 400);
  if (administrador !== undefined && (typeof administrador !== "string" || !claves?.length ||
      await claveRecibo(administrador) !== espacio)) return error("Permiso inválido", 403);

  const path = `seguimiento/${espacio}.json`;
  const store = headers["x-vercel-blob-store-id"];
  const url = `https://${store}.private.blob.vercel-storage.com/${path}?cache=0`;
  for (let intento = 0; intento < 8; intento++) {
    // Use the Blob API version for conditional writes; the download's HTTP ETag
    // can have a different representation. Read metadata before the fresh body.
    let version: string | undefined;
    if (clave && !administrador) {
      const metadata = await fetch(`https://vercel.com/api/blob?${new URLSearchParams({ url: path })}`, {
        headers, cache: "no-store",
      });
      if (metadata.ok) {
        const head = await metadata.json();
        if (typeof head.etag !== "string" || !head.etag) throw new Error("versión no disponible");
        version = head.etag;
      } else if (metadata.status === 404) {
        return error("El seguimiento de este sorteo no está disponible.", 410);
      } else {
        throw new Error("metadatos no disponibles");
      }
    }
    const lectura = await fetch(url, { headers: { authorization: headers.authorization }, cache: "no-store" });
    if (!lectura.ok && lectura.status !== 404) throw new Error("lectura");
    let registro: Registro | null = lectura.ok ? await lectura.json() : null;
    if (administrador) {
      if (registro?.sorteo === sorteo) return Response.json({ ok: true });
      registro = { sorteo, aperturas: Object.fromEntries(claves!.map(k => [k, null])) };
    } else {
      if (!registro || registro.sorteo !== sorteo) return error("El seguimiento corresponde a un sorteo anterior.", 410);
      if (!clave) {
        const aperturas = Object.fromEntries((claves ?? []).filter(k => registro!.aperturas[k]).map(k => [k, registro!.aperturas[k]]));
        return Response.json({ aperturas });
      }
      if (!Object.prototype.hasOwnProperty.call(registro.aperturas, clave)) return error("Comprobante desconocido", 404);
      if (registro.aperturas[clave]) return Response.json({ ok: true, total: Object.values(registro.aperturas).filter(Boolean).length });
      registro.aperturas[clave] = new Date().toISOString();
    }
    const escritura = await fetch(`https://vercel.com/api/blob/?${new URLSearchParams({ pathname: path })}`, {
      method: "PUT", cache: "no-store", headers: { ...headers, "x-vercel-blob-access": "private",
        "x-add-random-suffix": "0", "x-content-type": "application/json",
        "x-allow-overwrite": "1", ...(version ? { "x-if-match": version } : {}) },
      body: JSON.stringify(registro),
    });
    if (escritura.ok) return Response.json({ ok: true, total: Object.values(registro.aperturas).filter(Boolean).length });
    const detalle = await escritura.json().catch(() => ({}));
    if (escritura.status !== 412 && escritura.status !== 409 && detalle.error?.code !== "precondition_failed") {
      console.error("Blob: escritura de apertura rechazada", escritura.status, detalle.error?.code);
      throw new Error("escritura");
    }
    await new Promise(resolve => setTimeout(resolve, 20 + Math.random() * 80));
  }
  return error("Hay varias aperturas simultáneas. Reintenta en un momento.", 503);
}
