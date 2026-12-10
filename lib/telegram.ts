import { EventoAcceso } from "./types";

const TELEGRAM_API = "https://api.telegram.org";

export async function enviarAlertaTelegram(
  botToken: string,
  chatId: string,
  evento: EventoAcceso,
  chartBase64?: string
): Promise<void> {
  const hayTotales = evento.totalParticipantes > 0 && evento.totalAbiertos >= 0 && evento.totalAbiertos <= evento.totalParticipantes;
  const porcentaje = hayTotales ? Math.round(
    (evento.totalAbiertos / evento.totalParticipantes) * 100
  ) : 0;

  const progreso = generarBarraProgreso(porcentaje);

  const mensaje = `
🎁 *AUDITORÍA - AMIGO SECRETO*

👤 *Participante:* ${escapeMarkdown(evento.participanteNombre)}
🔐 *Seguridad:* Enlace Válido ✅
🌐 *IP:* \`${evento.ip}\`
📱 *Dispositivo:* ${escapeMarkdown(parsearDispositivo(evento.userAgent))}
🕐 *Hora:* ${new Date(evento.timestamp).toLocaleString("es-HN", { timeZone: "America/Tegucigalpa" })}

${hayTotales ? `📊 *PROGRESO DEL JUEGO*
${progreso} ${porcentaje}%
✅ Abiertos: ${evento.totalAbiertos}/${evento.totalParticipantes}
⏳ Pendientes: ${evento.totalParticipantes - evento.totalAbiertos}` : ""}
`.trim();

  // Send text message
  await fetch(
    `${TELEGRAM_API}/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: mensaje,
        parse_mode: "Markdown",
      }),
    }
  );

  // Send chart image if provided
  if (chartBase64) {
    const formData = new FormData();
    formData.append("chat_id", chatId);
    // Convert base64 to blob
    const blob = base64ToBlob(chartBase64, "image/png");
    formData.append("photo", blob, "progreso.png");
    formData.append(
      "caption",
      `📈 Gráfica de participación - ${evento.totalAbiertos}/${evento.totalParticipantes} abiertos`
    );

    await fetch(`${TELEGRAM_API}/bot${botToken}/sendPhoto`, {
      method: "POST",
      body: formData,
    });
  }
}

export async function enviarAlertaMultipleAcceso(
  botToken: string,
  chatId: string,
  participanteNombre: string,
  ips: string[]
): Promise<void> {
  const mensaje = `
⚠️ *ALERTA DE SEGURIDAD*

👤 *Participante:* ${escapeMarkdown(participanteNombre)}
🔍 Se detectaron *${ips.length} accesos* desde IPs distintas:
${ips.map((ip, i) => `${i + 1}. \`${ip}\``).join("\n")}

Posible filtración del enlace.
`.trim();

  await fetch(`${TELEGRAM_API}/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: mensaje,
      parse_mode: "Markdown",
    }),
  });
}

function escapeMarkdown(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, "\\$&");
}

function generarBarraProgreso(porcentaje: number): string {
  const total = 10;
  const llenos = Math.round((porcentaje / 100) * total);
  return "█".repeat(llenos) + "░".repeat(total - llenos);
}

function parsearDispositivo(userAgent: string): string {
  if (!userAgent) return "Dispositivo desconocido";

  let dispositivo = "Desktop";
  let os = "desconocido";
  let browser = "desconocido";

  if (/iPhone/i.test(userAgent)) dispositivo = "iPhone";
  else if (/iPad/i.test(userAgent)) dispositivo = "iPad";
  else if (/Android/i.test(userAgent)) {
    const match = userAgent.match(/Android[\s/]([\d.]+)/);
    dispositivo = match ? `Android ${match[1]}` : "Android";
  }

  if (/Windows/i.test(userAgent)) os = "Windows";
  else if (/Mac OS X/i.test(userAgent)) os = "macOS";
  else if (/Linux/i.test(userAgent)) os = "Linux";
  else if (/iPhone|iPad/i.test(userAgent)) os = "iOS";
  else if (/Android/i.test(userAgent)) os = "Android";

  if (/Chrome/i.test(userAgent) && !/Chromium|Edg/i.test(userAgent)) browser = "Chrome";
  else if (/Safari/i.test(userAgent) && !/Chrome/i.test(userAgent)) browser = "Safari";
  else if (/Firefox/i.test(userAgent)) browser = "Firefox";
  else if (/Edg/i.test(userAgent)) browser = "Edge";

  return `${dispositivo} / ${browser} (${os})`;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const base64Data = base64.includes(",") ? base64.split(",")[1] : base64;
  const byteChars = atob(base64Data);
  const byteNums = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNums[i] = byteChars.charCodeAt(i);
  }
  return new Blob([new Uint8Array(byteNums)], { type: mimeType });
}
