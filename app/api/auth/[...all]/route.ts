import { toNextJsHandler } from "better-auth/next-js"
import { NextResponse } from "next/server"
import { getAuth } from "@/lib/auth"

function notConfigured() {
  return NextResponse.json(
    { code: "NOT_CONFIGURED", message: "O login ainda não está configurado neste site." },
    { status: 503 },
  )
}

export async function GET(request: Request) {
  const auth = getAuth()
  if (!auth) return notConfigured()
  return toNextJsHandler(auth).GET(request)
}

export async function POST(request: Request) {
  const auth = getAuth()
  if (!auth) return notConfigured()
  return toNextJsHandler(auth).POST(request)
}
