import { NextRequest, NextResponse } from "next/server";
import { enviarAlertaTelegram, enviarAlertaMultipleAcceso } from "@/lib/telegram";
import { EventoAcceso } from "@/lib/types";

export const runtime = "edge";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      participanteNombre,
      dadorId,
      totalParticipantes,
      totalAbiertos,
      userAgent,
      chartBase64,
      ipsAnteriores,
    } = body;

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!botToken || !chatId) {
      // Telegram not configured — still return 200 to not break the client
      return NextResponse.json({ ok: true, telegram: false });
    }

    // Get real IP from headers
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "IP desconocida";

    const evento: EventoAcceso = {
      participanteNombre,
      ip,
      userAgent: userAgent || req.headers.get("user-agent") || "",
      timestamp: new Date().toISOString(),
      dadorId,
      totalParticipantes,
      totalAbiertos,
    };

    await enviarAlertaTelegram(botToken, chatId, evento, chartBase64);

    // Check for suspicious multi-IP access
    if (ipsAnteriores && Array.isArray(ipsAnteriores) && ipsAnteriores.length > 0) {
      const todasIps = [...ipsAnteriores, ip];
      const ipsUnicas = [...new Set(todasIps)];
      if (ipsUnicas.length > 1) {
        await enviarAlertaMultipleAcceso(botToken, chatId, participanteNombre, ipsUnicas);
      }
    }

    return NextResponse.json({ ok: true, telegram: true, ip });
  } catch (error) {
    console.error("Notify error:", error);
    return NextResponse.json({ ok: false, error: "Internal error" }, { status: 500 });
  }
}
