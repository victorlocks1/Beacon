// Navegadores em que o protótipo vivo do Figma (embed) NÃO carrega.
// Samsung Internet (padrão nos celulares Samsung): o PRÓPRIO Figma bloqueia pelo
// user-agent — o servidor devolve a página com a checagem de navegador forçada a
// "não suportado" e redireciona para /unsupported_browser (sem "continuar").
// Verificado em 03/12/2026: 14 de 14 sessões sem carregar; Chrome, Firefox,
// Edge, Opera, Xiaomi, WebViews (WhatsApp/Instagram), iPhone e desktop OK.
export function isSamsungInternet(ua: string | null | undefined): boolean {
  return !!ua && /SamsungBrowser\//i.test(ua)
}

/** Navegadores aceitos pelo Figma no Android (testados em 03/12/2026). */
export const ANDROID_BROWSERS = [
  { name: "Chrome", pkg: "com.android.chrome" },
  { name: "Firefox", pkg: "org.mozilla.firefox" },
  { name: "Edge", pkg: "com.microsoft.emmx" },
  { name: "Opera", pkg: "com.opera.browser" },
] as const

/**
 * Link que abre a mesma página no navegador `pkg` do Android (intent). Se ele
 * não estiver instalado, leva à página dele na Play Store (nunca volta ao
 * Samsung Internet).
 */
export function browserIntentUrl(url: string, pkg: string): string {
  const u = new URL(url)
  const fallback = encodeURIComponent(`https://play.google.com/store/apps/details?id=${pkg}`)
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=${pkg};S.browser_fallback_url=${fallback};end`
}
