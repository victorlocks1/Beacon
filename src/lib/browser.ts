// Navegadores em que o protótipo vivo do Figma (embed) NÃO carrega.
// Samsung Internet (padrão nos celulares Samsung): o embed do Figma não manda
// nenhum sinal — medido em 03/12/2026, 14 de 14 sessões sem carregar, enquanto
// Chrome/Safari/desktop carregaram normalmente.
export function isSamsungInternet(ua: string | null | undefined): boolean {
  return !!ua && /SamsungBrowser\//i.test(ua)
}

/** Link que abre a mesma página no Chrome do Android (intent). */
export function chromeIntentUrl(url: string): string {
  const u = new URL(url)
  const fallback = encodeURIComponent(url)
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${fallback};end`
}
