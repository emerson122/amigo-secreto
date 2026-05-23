import { PayloadCliente } from "./types";

/**
 * Codifica un PayloadCliente en Base64 URL-safe para el fragmento del link.
 * No hay cifrado — es solo codificación. Adecuado para uso de un solo evento.
 */
export function cifrarPayload(payload: PayloadCliente): string {
  const json = JSON.stringify(payload);
  // btoa only works with latin1 — use encodeURIComponent to handle UTF-8
  const b64 = btoa(unescape(encodeURIComponent(json)));
  // Make URL-safe
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "~");
}

/**
 * Decodifica el token Base64 URL-safe de vuelta a PayloadCliente.
 */
export function descifrarPayload(token: string): PayloadCliente | null {
  try {
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/").replace(/~/g, "=");
    const json = decodeURIComponent(escape(atob(b64)));
    return JSON.parse(json) as PayloadCliente;
  } catch {
    return null;
  }
}

/**
 * Construye el link del cliente con el payload en el fragmento #.
 * El servidor (Vercel) NUNCA ve lo que viene después del #.
 * El navegador lo decodifica localmente.
 *
 * Formato: /cliente#data=<base64>
 */
export function construirLinkCliente(
  baseUrl: string,
  payload: PayloadCliente
): { link: string; token: string } {
  const token = cifrarPayload(payload);
  const link = `${baseUrl}/cliente#data=${token}`;
  return { link, token };
}
