"use client"
import { useEffect, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { ExternalLink, Copy, Check } from "lucide-react"
import { chromeIntentUrl, isSamsungInternet } from "@/lib/browser"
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
 * Obriga a abrir o teste em outro navegador (Chrome). O mesmo endereço é aberto
 * lá (no meio do teste o link já é o da sessão: a pessoa continua de onde
 * estava). Tenta abrir sozinho ao aparecer; o botão fica para o caso de o
 * celular exigir um toque.
 */
export function OpenInChrome({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const s = tt(lang)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    try {
      window.location.href = chromeIntentUrl(window.location.href)
    } catch {
      /* bloqueado sem toque: fica o botão */
    }
  }, [])

  function open() {
    window.location.href = chromeIntentUrl(window.location.href)
  }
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
      <div className="flex flex-wrap gap-2">
        <Button size="lg" className="h-12 px-6" onClick={open}>
          <ExternalLink className="h-5 w-5 mr-2" />
          {s.chromeOpen}
        </Button>
        <Button size="lg" variant="outline" className="h-12 px-6" onClick={copy}>
          {copied ? <Check className="h-5 w-5 mr-2" /> : <Copy className="h-5 w-5 mr-2" />}
          {copied ? s.chromeCopied : s.chromeCopy}
        </Button>
      </div>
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
