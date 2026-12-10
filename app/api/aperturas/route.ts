import { NextResponse } from "next/server";

import { seguimientoActual } from "@/lib/seguimiento";

const api = "https://vercel.com/api/blob";
const claveValida = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { sorteo, clave, claves } = body ?? {};
  const registrar = typeof clave === "string";
  if (!(sorteo === "anterior" || (typeof sorteo === "string" && uuid.test(sorteo))) ||
      (registrar ? !claveValida.test(clave) : !Array.isArray(claves) ||
       !claves.length || claves.some(k => typeof k !== "string" || !claveValida.test(k)))) {
    return NextResponse.json({ error: "Consulta inválida" }, { status: 400 });
  }

  const contextKey = Symbol.for("@vercel/request-context");
  const runtime = globalThis as typeof globalThis & {
    [contextKey]?: { get(): { headers?: Record<string, string> } | undefined };
  };
  const store = process.env.BLOB_STORE_ID?.replace(/^store_/, "");
  const oidc = store && (runtime[contextKey]?.get()?.headers?.["x-vercel-oidc-token"]
    || process.env.VERCEL_OIDC_TOKEN);
  const legacy = process.env.BLOB_READ_WRITE_TOKEN;
  const token = oidc || legacy;
  const storeId = oidc ? store : legacy?.split("_")[3];
  if (!token || !storeId) return NextResponse.json({ error: "Falta conectar Vercel Blob privado." }, { status: 503 });
  const headers = {
    authorization: `Bearer ${token}`,
    "x-api-version": "13",
    "x-vercel-blob-store-id": storeId,
  };
  const prefix = `aperturas/${sorteo}/`;
  try {
    if (body.espacio !== undefined) return await seguimientoActual(body, headers);
    if (registrar) {
      const params = new URLSearchParams({ pathname: prefix + clave });
      const response = await fetch(`${api}/?${params}`, {
        method: "PUT", headers: { ...headers, "x-vercel-blob-access": "private",
          "x-add-random-suffix": "0", "x-allow-overwrite": "1", "x-content-type": "text/plain" },
        body: "1", cache: "no-store",
      });
      if (!response.ok) throw new Error("write");
      if (sorteo === "anterior") return NextResponse.json({ ok: true });
    }
    const solicitadas = new Set<string>(claves ?? []);
    const aperturas: Record<string, string> = {};
    let total = 0;
    let cursor: string | undefined;
    do {
      const params = new URLSearchParams({ prefix, limit: "1000" });
      if (cursor) params.set("cursor", cursor);
      const response = await fetch(`${api}?${params}`, { headers, cache: "no-store" });
      if (!response.ok) throw new Error("list");
      const page = await response.json();
      for (const blob of page.blobs) {
        const id = blob.pathname.slice(prefix.length);
        if (!claveValida.test(id)) continue;
        total++;
        if (solicitadas.has(id)) aperturas[id] = blob.uploadedAt;
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return NextResponse.json(registrar ? { ok: true, total } : { aperturas });
  } catch {
    return NextResponse.json({ error: "No se pudo sincronizar con Vercel Blob." }, { status: 503 });
  }
}
