import { ArrowsOutSimple, DotsSixVertical, X } from "@phosphor-icons/react"
import { useEffect, useRef, useState } from "react"
import type { DashboardCard } from "../api/schemas"
import {
  GRID_COLS,
  GRID_GAP,
  ROW_HEIGHT,
  clampCard,
  getCanvasRows,
  resolveLayout,
} from "./gridEngine"
import { type WidgetContext, renderWidgetBody, renderWidgetIcon } from "./widgets"

interface ActiveDrag {
  mode: "move" | "resize"
  cardId: string
  startPageX: number
  startPageY: number
  origin: DashboardCard
  previewPixel: { x: number; y: number; w: number; h: number }
  snapped: DashboardCard
}

export interface GridCanvasProps {
  cards: readonly DashboardCard[]
  editMode: boolean
  context: WidgetContext
  onChangeCards: (next: DashboardCard[]) => void
  onRemoveCard: (id: string) => void
}

export function GridCanvas({
  cards,
  editMode,
  context,
  onChangeCards,
  onRemoveCard,
}: GridCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(1100)
  const [drag, setDrag] = useState<ActiveDrag | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width
      if (width && width > 0) setContainerWidth(width)
    })
    observer.observe(el)
    setContainerWidth(el.clientWidth || 1100)
    return () => observer.disconnect()
  }, [])

  const colWidth = (containerWidth - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS

  function cardToPixels(card: DashboardCard) {
    return {
      x: card.x * (colWidth + GRID_GAP),
      y: card.y * (ROW_HEIGHT + GRID_GAP),
      w: card.w * colWidth + (card.w - 1) * GRID_GAP,
      h: card.h * ROW_HEIGHT + (card.h - 1) * GRID_GAP,
    }
  }

  function startPointerInteraction(
    mode: "move" | "resize",
    card: DashboardCard,
    event: React.PointerEvent,
  ) {
    if (!editMode) return
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()

    const originPx = cardToPixels(card)
    const initialDrag: ActiveDrag = {
      mode,
      cardId: card.id,
      startPageX: event.pageX,
      startPageY: event.pageY,
      origin: card,
      previewPixel: originPx,
      snapped: card,
    }
    setDrag(initialDrag)

    function handleMove(moveEvent: PointerEvent) {
      const dx = moveEvent.pageX - initialDrag.startPageX
      const dy = moveEvent.pageY - initialDrag.startPageY
      const colStep = colWidth + GRID_GAP
      const rowStep = ROW_HEIGHT + GRID_GAP

      let snapped: DashboardCard
      let previewPixel: { x: number; y: number; w: number; h: number }

      if (mode === "move") {
        const nextX = Math.round(card.x + dx / colStep)
        const nextY = Math.round(card.y + dy / rowStep)
        snapped = clampCard({ ...card, x: nextX, y: nextY })
        previewPixel = {
          x: Math.max(0, Math.min(containerWidth - originPx.w, originPx.x + dx)),
          y: Math.max(0, originPx.y + dy),
          w: originPx.w,
          h: originPx.h,
        }
      } else {
        const nextW = Math.round(card.w + dx / colStep)
        const nextH = Math.round(card.h + dy / rowStep)
        snapped = clampCard({ ...card, w: nextW, h: nextH })
        previewPixel = {
          x: originPx.x,
          y: originPx.y,
          w: Math.max(2 * colWidth + GRID_GAP, Math.min(containerWidth - originPx.x, originPx.w + dx)),
          h: Math.max(2 * ROW_HEIGHT + GRID_GAP, originPx.h + dy),
        }
      }

      setDrag((prev) => (prev ? { ...prev, snapped, previewPixel } : null))
    }

    function handleUp(upEvent: PointerEvent) {
      window.removeEventListener("pointermove", handleMove)
      window.removeEventListener("pointerup", handleUp)
      window.removeEventListener("pointercancel", handleUp)

      const dx = upEvent.pageX - initialDrag.startPageX
      const dy = upEvent.pageY - initialDrag.startPageY
      const colStep = colWidth + GRID_GAP
      const rowStep = ROW_HEIGHT + GRID_GAP

      const finalCard =
        mode === "move"
          ? clampCard({
              ...card,
              x: Math.round(card.x + dx / colStep),
              y: Math.round(card.y + dy / rowStep),
            })
          : clampCard({
              ...card,
              w: Math.round(card.w + dx / colStep),
              h: Math.round(card.h + dy / rowStep),
            })

      const updated = cards.map((c) => (c.id === card.id ? finalCard : c))
      onChangeCards(resolveLayout(updated, card.id))
      setDrag(null)
    }

    window.addEventListener("pointermove", handleMove)
    window.addEventListener("pointerup", handleUp)
    window.addEventListener("pointercancel", handleUp)
  }

  const displayCards = drag
    ? resolveLayout(
        cards.map((c) => (c.id === drag.cardId ? drag.snapped : c)),
        drag.cardId,
      )
    : cards

  const totalRows = getCanvasRows(displayCards) + (drag ? 2 : 0)
  const canvasHeight = totalRows * ROW_HEIGHT + Math.max(0, totalRows - 1) * GRID_GAP + 24

  return (
    <div ref={containerRef} className="grid-canvas" style={{ height: canvasHeight }}>
      {drag ? (
        <div
          className="grid-ghost"
          style={{
            transform: `translate(${cardToPixels(drag.snapped).x}px, ${cardToPixels(drag.snapped).y}px)`,
            width: cardToPixels(drag.snapped).w,
            height: cardToPixels(drag.snapped).h,
          }}
        />
      ) : null}

      {displayCards.map((card) => {
        const isDragging = drag?.cardId === card.id
        const px = isDragging ? drag.previewPixel : cardToPixels(card)

        return (
          <article
            key={card.id}
            className={`widget-card${editMode ? " is-editing" : ""}${isDragging ? " is-dragging" : ""}`}
            style={{
              transform: `translate(${px.x}px, ${px.y}px)`,
              width: px.w,
              height: px.h,
            }}
          >
            <header className="widget-header">
              <div
                className="widget-drag-handle"
                onPointerDown={(event) => startPointerInteraction("move", card, event)}
                title={editMode ? "Drag to move card" : undefined}
              >
                {editMode ? <DotsSixVertical size={16} color="var(--accent)" /> : renderWidgetIcon(card.kind)}
                <h3 className="widget-title">{card.title}</h3>
              </div>

              {editMode ? (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => onRemoveCard(card.id)}
                  aria-label={`Remove ${card.title}`}
                  title="Remove card"
                >
                  <X size={14} />
                </button>
              ) : null}
            </header>

            <div className="widget-body">{renderWidgetBody(card, context)}</div>

            {editMode ? (
              <div
                className="widget-resize-handle"
                onPointerDown={(event) => startPointerInteraction("resize", card, event)}
                title="Drag to resize card"
                aria-label={`Resize ${card.title}`}
              >
                <ArrowsOutSimple size={14} />
              </div>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}
