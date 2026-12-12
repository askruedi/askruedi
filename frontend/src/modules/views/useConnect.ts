import type { Connection, Edge, IsValidConnection } from "@xyflow/react"
import { useCallback, useEffect, useRef, useState } from "react"

import type { Model, ViewDetail, ViewLine } from "@/api/types"
import { useRelationshipMutations } from "../model/queries"
import {
  connect,
  isReattach,
  mayDrop,
  sideOfHandle,
  waitingSource,
} from "./connect"
import type { LineEdgeData } from "./graph"
import { useViewMutations } from "./queries"
import type { OnView } from "./useViews"

type LineEdge = Edge<LineEdgeData>

/**
 * Drawing relationships on the canvas: by dragging from a card's
 * connection point to another card's, or from the card's menu ("Connect", then a click on
 * the target). The relationship is created through Model's own mutation, the sides are
 * stored on the view, and the new relationship is selected. Dragging an end of a selected
 * line to another side of the same card changes where it attaches. `connecting` is true
 * while a line or an end is being dragged, so that every card shows its points.
 */
export function useConnect({
  workspace,
  view,
  model,
  select,
  onRefused,
  onStart,
}: {
  workspace: string
  view: ViewDetail
  model: Model
  select: (on: OnView) => void
  /** Model or the view refused. */
  onRefused: (error: unknown) => void
  /** Something is being drawn: an earlier refusal is no longer news. */
  onStart: () => void
}) {
  const relationships = useRelationshipMutations(workspace)
  const { attach, reread } = useViewMutations(workspace)
  // The line whose end is being dragged; while it is set, only a change of side is valid.
  const reattaching = useRef<ViewLine | null>(null)
  const [connecting, setConnecting] = useState(false)
  // The card "Connect" was chosen on, waiting for a click on the target.
  const [chosen, setChosen] = useState<string | null>(null)
  const cancel = useCallback(() => setChosen(null), [])
  // The wait ends once its card is no longer on the view, however it went.
  const from = waitingSource(chosen, view)
  if (chosen !== null && from === null) setChosen(null)

  useEffect(() => {
    if (!from) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChosen(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [from])

  const draw = (ends: {
    source: string
    target: string
    sourceHandle?: string | null
    targetHandle?: string | null
  }) => {
    onStart()
    connect(
      {
        createRelationship: (body) => relationships.create.mutateAsync(body),
        attach: (relationship, sides) =>
          attach.mutateAsync({ id: view.id, relationship, ...sides }),
      },
      ends
    )
      .then((created) => select({ type: "relationship", id: created.id }))
      .catch(onRefused)
      // The canvas is drawn again from the view as the server has it now.
      .finally(() => void reread(view.id))
  }

  const isValidConnection: IsValidConnection<LineEdge> = (connection) => {
    const line = reattaching.current
    return line
      ? isReattach(line, connection)
      : mayDrop(model, connection.source, connection.target)
  }

  const onConnect = (connection: Connection) => {
    if (reattaching.current) return
    if (!mayDrop(model, connection.source, connection.target)) return
    draw(connection)
  }

  // An end of a line was dropped on a point: if it is the same card, the side changes.
  // The end that did not move keeps what it had, set or automatic.
  const onReconnect = (edge: LineEdge, connection: Connection) => {
    const data = edge.data
    if (!data?.single || !isReattach(data.line, connection)) return
    const sourceMoved = connection.sourceHandle !== edge.sourceHandle
    const targetMoved = connection.targetHandle !== edge.targetHandle
    if (!sourceMoved && !targetMoved) return
    onStart()
    attach.mutate(
      {
        id: view.id,
        relationship: data.single.id,
        sourceSide: sourceMoved
          ? sideOfHandle(connection.sourceHandle)
          : (data.line.sourceSide ?? null),
        targetSide: targetMoved
          ? sideOfHandle(connection.targetHandle)
          : (data.line.targetSide ?? null),
      },
      { onError: onRefused }
    )
  }

  return {
    connecting,
    /** The card waiting for a target after "Connect", or null. */
    from,
    isValidConnection,
    onConnect,
    onConnectStart: () => setConnecting(true),
    onConnectEnd: () => setConnecting(false),
    onReconnect,
    onReconnectStart: (_: unknown, edge: LineEdge) => {
      reattaching.current = edge.data?.line ?? null
      setConnecting(true)
    },
    onReconnectEnd: () => {
      reattaching.current = null
      setConnecting(false)
    },
    /** "Connect" on a card's menu: the next click on a card is the target. */
    start: (element: string) => setChosen(element),
    /** Ends the wait for a target. */
    cancel,
    /**
     * A card was clicked while "Connect" waits: it becomes the target if Model allows the
     * line; otherwise nothing happens and the wait goes on.
     */
    pick: (target: string) => {
      if (!from || !mayDrop(model, from, target)) return
      setChosen(null)
      draw({ source: from, target })
    },
  }
}
