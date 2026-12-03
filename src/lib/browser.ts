// Navegadores em que o protótipo vivo do Figma (embed) NÃO carrega.
// Samsung Internet (padrão nos celulares Samsung): o PRÓPRIO Figma bloqueia pelo
// user-agent — o servidor devolve a página com a checagem de navegador forçada a
// "não suportado" e redireciona para /unsupported_browser (sem "continuar").
// Verificado em 03/12/2026: 14 de 14 sessões sem carregar; Chrome, Firefox,
// Edge, Opera, Xiaomi, WebViews (WhatsApp/Instagram), iPhone e desktop OK.
export function isSamsungInternet(ua: string | null | undefined): boolean {
  return !!ua && /SamsungBrowser\//i.test(ua)
}

const CHROME_PLAY_STORE = "https://play.google.com/store/apps/details?id=com.android.chrome"

/**
 * Link que abre a mesma página no Chrome do Android (intent). Sem o Chrome
 * instalado, leva à página dele na Play Store (nunca volta ao Samsung Internet).
 */
export function chromeIntentUrl(url: string): string {
  const u = new URL(url)
  const fallback = encodeURIComponent(CHROME_PLAY_STORE)
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${fallback};end`
}
