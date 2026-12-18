import type { NextConfig } from "next"
import { withPostHogConfig } from "@posthog/nextjs-config"
import { rootEntryRedirects } from "./lib/session-entry"

// Muda a cada deploy. Fica no ambiente para os processos do build usarem todos o mesmo valor.
process.env.NEXT_PUBLIC_FIGSOM_BUILD ??=
  process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())

const scriptSrc =
  process.env.NODE_ENV === "development"
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:"
    : "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:"

// Google AdSense: o script, os anúncios (em iframe) e as imagens e medições deles vêm destes domínios.
const adsense = [
  "https://pagead2.googlesyndication.com",
  "https://*.googlesyndication.com",
  "https://*.doubleclick.net",
  "https://*.googleadservices.com",
  "https://*.google.com",
  "https://*.gstatic.com",
  "https://adservice.google.com",
  "https://fundingchoicesmessages.google.com",
].join(" ")

const contentSecurityPolicy = [
  "default-src 'self'",
  `${scriptSrc} ${adsense}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://*.public.blob.vercel-storage.com https://*.r2.dev ${adsense}`,
  "media-src 'self' blob: https://*.public.blob.vercel-storage.com https://*.r2.dev",
  `connect-src 'self' blob: https://*.public.blob.vercel-storage.com https://*.r2.dev ${adsense}`,
  "font-src 'self' data:",
  "object-src 'none'",
  `frame-src ${adsense}`,
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
]

// Mídia das figurinhas: /m/<caminho> repassa para o bucket do R2 (R2_PUBLIC_URL, hoje um pub-….r2.dev) e fica no
// cache da Vercel. Assim o r2.dev, que tem limite de requisições, só é consultado quando o arquivo não está no cache.
// Ver mediaSrc em lib/media-url.ts. Com domínio próprio no bucket, isto pode sair.
const mediaOrigin = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "")
// Uma hora no cache da Vercel: o r2.dev recebe no máximo um pedido por capa, hora e região, e a capa de uma
// figurinha apagada do R2 some do /m em até uma hora,
// sem precisar limpar o cache à mão.
const MEDIA_CDN_SECONDS = 60 * 60

// PostHog: /ingest repassa para a região escolhida (us ou eu), ver instrumentation-client.ts.
const posthogRegion = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"

if (process.env.VERCEL === "1") {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  })
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Capas das figurinhas em WebP e no tamanho da grade (thumbSrc em lib/media-url.ts). O arquivo não muda, então o
  // resultado fica um ano em cache.
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.r2.dev", pathname: "/**" }],
    imageSizes: [256, 384],
    deviceSizes: [640, 1080],
    qualities: [75],
    formats: ["image/webp"],
    minimumCacheTTL: 31536000,
  },
  // Sem experimental.inlineCss: o CSS do site tem ~117 KB e ia três vezes em cada página (no <head> e duas no RSC),
  // ~350 KB por resposta, e estourou o Fast Origin Transfer da Vercel. Em <link>, a CDN e o navegador guardam o arquivo.
  poweredByHeader: false,
  // O PostHog chama /ingest/... com barra no fim; sem isto o Next redirecionaria e quebraria o envio.
  skipTrailingSlashRedirect: true,
  // O binário do yt-dlp (baixado no build) vai junto com a rota que busca vídeo por link.
  outputFileTracingIncludes: {
    "/api/link-video": ["./bin/yt-dlp"],
  },
  // Só em `next dev`. DEV_ORIGINS=192.168.0.4 no .env.local libera testar pelo celular na mesma rede.
  allowedDevOrigins: [
    "127.0.0.1",
    ...(process.env.DEV_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean),
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // O extrato passou a morar na Carteira, e o feed saiu da home (buscas compartilhadas continuam valendo).
  // Quem tem o cookie da sessão e abre / cai em /criar (lib/session-entry.ts). A busca (?q, ?categoria) vem antes.
  async redirects() {
    return [
      { source: "/creditos/extrato", destination: "/carteira", permanent: true },
      // O Plano Ilimitado saiu da venda em 17/12: a tela dele leva à compra de créditos. A query (origem, UTM) segue
      // junto, então links antigos do bot caem certo.
      { source: "/plano", destination: "/creditos", permanent: false },
      ...rootEntryRedirects(),
    ]
  },
  async rewrites() {
    return [
      ...(mediaOrigin ? [{ source: "/m/:path*", destination: `${mediaOrigin}/:path*` }] : []),
      { source: "/ingest/static/:path*", destination: `https://${posthogRegion}-assets.i.posthog.com/static/:path*` },
      { source: "/ingest/array/:path*", destination: `https://${posthogRegion}-assets.i.posthog.com/array/:path*` },
      { source: "/ingest/:path*", destination: `https://${posthogRegion}.i.posthog.com/:path*` },
    ]
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/m/:path(.*\\.jpe?g)",
        headers: [
          { key: "x-vercel-enable-rewrite-caching", value: "1" },
          { key: "Vercel-CDN-Cache-Control", value: `max-age=${MEDIA_CDN_SECONDS}` },
          // No navegador, um ano: a capa tem o id da figurinha no endereço e não muda (ver lib/storage.ts).
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      // Vídeo fica fora do cache: a Vercel devolveria a primeira resposta (um pedaço só) a qualquer Range.
      { source: "/m/:path(.*\\.mp4)", headers: [{ key: "x-vercel-enable-rewrite-caching", value: "0" }] },
    ]
  },
}

// Source maps no PostHog: o Error tracking mostra o arquivo e a linha do nosso código em vez do JS compactado.
// Só no build que tem POSTHOG_PERSONAL_API_KEY (escopo error_tracking:write) e POSTHOG_PROJECT_ID, na Vercel; sem
// eles (build local, por exemplo), o build segue igual a antes. Os .map são apagados depois do envio, então o código
// original não fica público, e uma falha no envio não derruba o deploy.
const posthogSourceMaps = Boolean(process.env.POSTHOG_PERSONAL_API_KEY?.trim() && process.env.POSTHOG_PROJECT_ID?.trim())

export default posthogSourceMaps
  ? withPostHogConfig(nextConfig, {
      personalApiKey: process.env.POSTHOG_PERSONAL_API_KEY,
      projectId: process.env.POSTHOG_PROJECT_ID,
      host: `https://${posthogRegion}.i.posthog.com`,
      sourcemaps: {
        enabled: true,
        releaseName: "figsom",
        releaseVersion: process.env.NEXT_PUBLIC_FIGSOM_BUILD,
        deleteAfterUpload: true,
        failOnError: false,
      },
    })
  : nextConfig
