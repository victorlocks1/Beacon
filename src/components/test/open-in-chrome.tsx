"use client"
import { useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { ExternalLink, Copy, Check } from "lucide-react"
import { ANDROID_BROWSERS, browserIntentUrl, isSamsungInternet } from "@/lib/browser"
import { tt, type Lang } from "@/lib/i18n"

const noop = () => () => {}

/** true só no navegador Samsung Internet (false no servidor). */
export function useIsSamsungInternet(): boolean {
  return useSyncExternalStore(
    noop,
    () => isSamsungInternet(navigator.userAgent),
    () => false
  )
}

/**
 * Obriga a abrir o teste em OUTRO navegador (Chrome, Firefox, Edge ou Opera —
 * a pessoa escolhe). O mesmo endereço é aberto lá (no meio do teste o link já é
 * o da sessão: a pessoa continua de onde estava). Não há como seguir aqui.
 */
export function OpenInChrome({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const s = tt(lang)
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* sem permissão de área de transferência */
    }
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-5"}>
      <div className="space-y-2">
        <h2 className={compact ? "text-title-medium text-on-surface" : "text-headline-small text-on-surface"}>
          {s.chromeTitle}
        </h2>
        <p className="text-body-medium text-on-surface-variant">{s.chromeBody}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ANDROID_BROWSERS.map((b) => (
          <Button
            key={b.pkg}
            size="lg"
            variant={b.pkg === "com.android.chrome" ? "default" : "outline"}
            className="h-12"
            onClick={() => {
              window.location.href = browserIntentUrl(window.location.href, b.pkg)
            }}
          >
            <ExternalLink className="h-4 w-4 mr-2" />
            {b.name}
          </Button>
        ))}
      </div>
      <Button size="lg" variant="ghost" className="h-12 w-full" onClick={copy}>
        {copied ? <Check className="h-5 w-5 mr-2" /> : <Copy className="h-5 w-5 mr-2" />}
        {copied ? s.chromeCopied : s.chromeCopy}
      </Button>
      <p className="text-body-small text-on-surface-variant">{s.chromeOther}</p>
    </div>
  )
}

/**
 * Entrada do teste: no Samsung Internet, com protótipo AO VIVO do Figma, pede
 * para abrir no Chrome antes de começar (senão a pessoa responde as perguntas
 * iniciais e trava na tarefa). Em outros navegadores, mostra a entrada normal.
 */
export function SamsungGate({ lang, live, children }: { lang: Lang; live: boolean; children: React.ReactNode }) {
  const samsung = useIsSamsungInternet()
  if (!live || !samsung) return <>{children}</>
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-surface">
      <div className="w-full max-w-md rounded-[28px] bg-surface-container-low border border-outline-variant p-8">
        <OpenInChrome lang={lang} />
      </div>
    </div>
  )
}
