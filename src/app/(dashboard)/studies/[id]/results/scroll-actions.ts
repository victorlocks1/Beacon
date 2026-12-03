"use server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { studyViewWhere } from "@/lib/access"
import {
  extractCountedClicks,
  clickContentPoint,
  clickScreenPoint,
  hotspotAt,
  CLICK_RULE_V2_FROM,
  HOTSPOT_RULE_FROM,
  FIXED_RULE_FROM,
  type FixedBoxes,
  type CountedClick,
  type HotspotRect,
  type RawFigmaEvent,
} from "@/lib/figma-clicks"
import type { ScrollFrameGeom } from "@/lib/figma"

export type StripPoint = { x: number; y: number; handled: boolean }
export type ScrollStrip = {
  figmaId: string
  axis: "horizontal" | "vertical" | "both"
  isPage: boolean // true = scroll da PÁGINA inteira (vira o heatmap principal)
  contentW: number
  contentH: number
  pieces: { url: string; x: number; y: number; w: number; h: number }[]
  points: StripPoint[]
}

export type OverlayPoint = { x: number; y: number; type: "click" | "misclick" }

// Clique "válido" = o Figma tratou OU caiu num hotspot desenhado no Beacon —
// a mesma regra do runner, para o relatório bater com os eventos gravados.
function makeIsHandled(screen: {
  width: number
  height: number
  scrollFrames: unknown
  fixedBoxes?: unknown
  hotspots: { id: string; coords: unknown }[]
}) {
  const hotspots: HotspotRect[] = screen.hotspots.map((h) => ({
    id: h.id,
    ...(h.coords as { x: number; y: number; w: number; h: number }),
  }))
  const origins = new Map(
    ((screen.scrollFrames as ScrollFrameGeom[] | null) ?? []).map((f) => [f.figmaId, { x: f.x, y: f.y }])
  )
  const size = { w: screen.width, h: screen.height }
  // `hotspotRule` = a sessão é posterior a HOTSPOT_RULE_FROM (antes disso vale só
  // o que o Figma informou — não recalculamos testes já realizados).
  // `fixedRule` = sessão posterior a FIXED_RULE_FROM: clique em elemento fixo
  // (barra de abas) é localizado na posição de design do elemento.
  const fixedBoxes = (screen.fixedBoxes as FixedBoxes | null | undefined) ?? null
  return (cl: CountedClick, hotspotRule: boolean, fixedRule = false) => {
    if (cl.handled) return true
    if (!hotspotRule) return false
    const origin = cl.scrollFrameId ? origins.get(cl.scrollFrameId) : null
    const pt = fixedRule
      ? clickScreenPoint(cl, size, origin, fixedBoxes)
      : clickContentPoint(cl, size, origin)
    return !!hotspotAt(pt, hotspots)
  }
}

// Heatmap FIEL de uma OVERLAY (bottomsheet/modal): o embed manda a posição do
// clique relativa ao ELEMENTO, não à tela. Aqui plotamos em
// origem_do_elemento (Screen.nodeBoxes) + posição_dentro_dele, e descartamos os
// cliques cujo elemento não pertence à overlay (vazam da tela de trás).
// Retorna null quando a tela não é overlay (sem nodeBoxes).
export async function getOverlayPoints(
  studyId: string,
  missionId: string,
  screenId: string
): Promise<{ ok: true; points: OverlayPoint[] | null } | { ok: false; error: string }> {
  try {
    const session = await auth()
    if (!session?.user?.id) return { ok: false, error: "unauthorized" }
    const screen = await prisma.screen.findFirst({
      where: { id: screenId, prototype: { study: { id: studyId, ...studyViewWhere(session.user.id) } } },
      select: {
        figmaNodeId: true,
        width: true,
        height: true,
        nodeBoxes: true,
        scrollFrames: true,
        fixedBoxes: true,
        hotspots: { select: { id: true, coords: true } },
      },
    })
    if (!screen?.figmaNodeId) return { ok: false, error: "screen_not_found" }
    const boxes = screen.nodeBoxes as Record<string, [number, number]> | null
    if (!boxes) return { ok: true, points: null } // não é overlay

    const screenNodes = new Set(
      (
        await prisma.screen.findMany({
          where: { prototype: { studyId } },
          select: { figmaNodeId: true },
        })
      )
        .map((s) => s.figmaNodeId)
        .filter((n): n is string => !!n)
    )
    const raw = await prisma.figmaEventLog.findMany({
      where: { missionId, session: { studyId } },
      select: {
        sessionId: true,
        type: true,
        data: true,
        clientTsMs: true,
        missionId: true,
        session: { select: { startedAt: true } },
      },
      orderBy: { clientTsMs: "asc" },
    })
    const startedAt = new Map<string, Date>()
    const bySession = new Map<string, RawFigmaEvent[]>()
    for (const e of raw) {
      startedAt.set(e.sessionId, e.session.startedAt)
      const arr = bySession.get(e.sessionId) ?? []
      arr.push({
        type: e.type,
        data: e.data as Record<string, unknown> | null,
        clientTsMs: Number(e.clientTsMs),
        missionId: e.missionId,
      })
      bySession.set(e.sessionId, arr)
    }
    const w = screen.width || 1
    const h = screen.height || 1
    const isHandled = makeIsHandled(screen)
    const points: OverlayPoint[] = []
    for (const [sid, events] of bySession) {
      // cada sessão é lida com a regra vigente quando ela aconteceu
      const at = startedAt.get(sid) ?? new Date(0)
      const hotspotRule = at >= HOTSPOT_RULE_FROM
      const fixedRule = at >= FIXED_RULE_FROM
      for (const cl of extractCountedClicks(events, (id) => screenNodes.has(id), {
        legacyPairing: at < CLICK_RULE_V2_FROM,
      })) {
        if (cl.presentedNode !== screen.figmaNodeId || !cl.targetNode) continue
        const origin = boxes[cl.targetNode]
        if (!origin) continue // elemento não é da overlay (ex.: tela de trás) → descarta
        const x = origin[0] + cl.tx / w
        const y = origin[1] + cl.ty / h
        if (x < -0.02 || x > 1.02 || y < -0.02 || y > 1.02) continue
        points.push({
          x: Math.max(0, Math.min(1, x)),
          y: Math.max(0, Math.min(1, y)),
          type: isHandled(cl, hotspotRule, fixedRule) ? "click" : "misclick",
        })
      }
    }
    return { ok: true, points }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "failed" }
  }
}

// Calcula, para uma TELA, as tiras roláveis (carrossel) com conteúdo escondido e o
// heatmap desenrolado de cada uma — posição do clique = viewport + offset de scroll,
// normalizada pelo tamanho do conteúdo. Lê o log cru (FigmaEventLog) sob demanda.
export async function getScrollStrips(
  studyId: string,
  missionId: string,
  screenId: string
): Promise<{ ok: true; strips: ScrollStrip[] } | { ok: false; error: string }> {
  try {
    const session = await auth()
    if (!session?.user?.id) return { ok: false, error: "unauthorized" }

    // a tela precisa pertencer a um estudo do usuário
    const screen = await prisma.screen.findFirst({
      where: { id: screenId, prototype: { study: { id: studyId, ...studyViewWhere(session.user.id) } } },
      select: {
        figmaNodeId: true,
        width: true,
        height: true,
        scrollFrames: true,
        fixedBoxes: true,
        hotspots: { select: { id: true, coords: true } },
      },
    })
    if (!screen?.figmaNodeId) return { ok: false, error: "screen_not_found" }

    const frames = (screen.scrollFrames as ScrollFrameGeom[] | null) ?? []
    // só as que têm tira exportada (pieces com url) e dimensão de conteúdo
    const strips = frames.filter(
      (f) => f.contentW && f.contentH && (f.pieces ?? []).some((p) => p.url)
    )
    if (!strips.length) return { ok: true, strips: [] }
    const stripById = new Map(strips.map((f) => [f.figmaId, f]))

    // telas do estudo (para detectar navegação no pareamento)
    const screenNodes = new Set(
      (
        await prisma.screen.findMany({
          where: { prototype: { studyId } },
          select: { figmaNodeId: true },
        })
      )
        .map((s) => s.figmaNodeId)
        .filter((n): n is string => !!n)
    )

    // eventos crus da missão, por sessão, em ordem de tempo
    const raw = await prisma.figmaEventLog.findMany({
      where: { missionId, session: { studyId } },
      select: {
        sessionId: true,
        type: true,
        data: true,
        clientTsMs: true,
        missionId: true,
        session: { select: { startedAt: true } },
      },
      orderBy: { clientTsMs: "asc" },
    })
    const startedAt = new Map<string, Date>()
    const bySession = new Map<string, RawFigmaEvent[]>()
    for (const e of raw) {
      startedAt.set(e.sessionId, e.session.startedAt)
      const arr = bySession.get(e.sessionId) ?? []
      arr.push({
        type: e.type,
        data: e.data as Record<string, unknown> | null,
        clientTsMs: Number(e.clientTsMs),
        missionId: e.missionId,
      })
      bySession.set(e.sessionId, arr)
    }

    const isHandled = makeIsHandled(screen)
    const pointsByFrame = new Map<string, StripPoint[]>()
    for (const [sid, events] of bySession) {
      // cada sessão é lida com a regra vigente quando ela aconteceu
      const at = startedAt.get(sid) ?? new Date(0)
      const hotspotRule = at >= HOTSPOT_RULE_FROM
      const fixedRule = at >= FIXED_RULE_FROM
      const clicks = extractCountedClicks(events, (id) => screenNodes.has(id), {
        legacyPairing: at < CLICK_RULE_V2_FROM,
      })
      for (const cl of clicks) {
        if (cl.presentedNode !== screen.figmaNodeId || !cl.scrollFrameId) continue
        const strip = stripById.get(cl.scrollFrameId)
        if (!strip || !strip.contentW || !strip.contentH) continue
        const cx = (cl.vx + cl.ox) / strip.contentW
        const cy = (cl.vy + cl.oy) / strip.contentH
        if (cx < -0.02 || cx > 1.02 || cy < -0.02 || cy > 1.02) continue
        const arr = pointsByFrame.get(strip.figmaId) ?? []
        arr.push({ x: Math.max(0, Math.min(1, cx)), y: Math.max(0, Math.min(1, cy)), handled: isHandled(cl, hotspotRule, fixedRule) })
        pointsByFrame.set(strip.figmaId, arr)
      }
    }

    return {
      ok: true,
      strips: strips.map((f) => ({
        figmaId: f.figmaId,
        axis: f.axis ?? "horizontal",
        isPage: f.figmaId === screen.figmaNodeId,
        contentW: f.contentW!,
        contentH: f.contentH!,
        pieces: (f.pieces ?? [])
          .filter((p) => p.url)
          .map((p) => ({ url: p.url!, x: p.x, y: p.y, w: p.w, h: p.h })),
        points: pointsByFrame.get(f.figmaId) ?? [],
      })),
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "failed" }
  }
}
