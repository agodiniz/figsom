import { NextResponse } from "next/server"
import { io } from "next/cache"
import QRCode from "qrcode"
import { clientKey, rateLimit } from "@/lib/rate-limit"
import { buildPixPayload, parsePixAmount } from "@/lib/pix"

export async function GET(request: Request) {
  await io()
  const limit = rateLimit(clientKey(request, "pix"), 60, 60 * 1000)
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Calma aí. Espera um instante e gera o QR de novo." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    )
  }

  const key = process.env.PIX_KEY?.trim()
  if (!key) {
    return NextResponse.json({ enabled: false })
  }

  const amount = parsePixAmount(new URL(request.url).searchParams.get("amount"))
  if (!amount.ok) {
    return NextResponse.json({ error: amount.error }, { status: 400 })
  }

  try {
    const payload = buildPixPayload({
      key,
      name: process.env.PIX_MERCHANT_NAME,
      city: process.env.PIX_MERCHANT_CITY,
      amount: amount.amount,
    })
    const qrDataUrl = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 280,
      color: { dark: "#111B21", light: "#FFFFFF" },
    })
    return NextResponse.json({
      enabled: true,
      payload,
      qrDataUrl,
      amount: amount.amount,
    })
  } catch {
    return NextResponse.json({ error: "Não consegui montar o Pix." }, { status: 500 })
  }
}
