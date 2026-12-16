import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useMemo, useState } from "react";
import { columnsOf, place } from "../logic/board";
import { useI18n } from "../i18n";
import { STAGES, type Application, type Stage } from "../types";
import { CardBody } from "./Card";
import { Column } from "./Column";

const COLUMN_PREFIX = "column:";
const columnId = (stage: Stage) => `${COLUMN_PREFIX}${stage}`;
const stageOfColumn = (id: UniqueIdentifier): Stage | null =>
  String(id).startsWith(COLUMN_PREFIX) ? (String(id).slice(COLUMN_PREFIX.length) as Stage) : null;

/**
 * Up and down move within a column, as usual. Left and right jump to the next column: the default
 * only looks for the nearest card, which is usually still in the same column.
 */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") return sortableKeyboardCoordinates(event, args);
  event.preventDefault();
  const { droppableContainers, droppableRects, collisionRect } = args.context;
  if (!collisionRect) return undefined;
  const columns = droppableContainers
    .getEnabled()
    .filter((c) => stageOfColumn(c.id))
    .map((c) => droppableRects.get(c.id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .sort((a, b) => a.left - b.left);
  const center = collisionRect.left + collisionRect.width / 2;
  const current = columns.findIndex((r) => center >= r.left && center <= r.right);
  const target = columns[current + (event.code === "ArrowRight" ? 1 : -1)];
  if (current === -1 || !target) return undefined;
  return { x: target.left + (target.width - collisionRect.width) / 2, y: target.top };
};

const centerY = (r: { top: number; height: number }) => r.top + r.height / 2;

/**
 * The column is picked by the horizontal position alone, then the nearest card inside it. Comparing
 * with every card on the board doesn't work: showing the card in a new column moves the cards there,
 * which can make the old column the nearest one again, and the two take turns until React gives up.
 */
const collisionDetection: CollisionDetection = ({
  active,
  collisionRect,
  droppableContainers,
  droppableRects,
  pointerCoordinates,
}) => {
  const x = pointerCoordinates?.x ?? collisionRect.left + collisionRect.width / 2;
  const y = pointerCoordinates?.y ?? collisionRect.top;
  let column: { id: UniqueIdentifier; distance: number } | null = null;
  for (const { id } of droppableContainers) {
    const rect = droppableRects.get(id);
    if (!rect || !stageOfColumn(id)) continue;
    const distance = Math.max(rect.left - x, x - rect.right, 0);
    if (!column || distance < column.distance) column = { id, distance };
  }
  if (!column) return [];

  let nearest: { id: UniqueIdentifier; distance: number } | null = null;
  let bottom = -Infinity;
  for (const { id, data } of droppableContainers) {
    const rect = droppableRects.get(id);
    if (!rect || data.current?.sortable?.containerId !== column.id) continue;
    if (id !== active.id) bottom = Math.max(bottom, rect.top + rect.height);
    const distance = Math.abs(centerY(rect) - centerY(collisionRect));
    if (!nearest || distance < nearest.distance) nearest = { id, distance };
  }
  // the empty space under the last card means "at the end"
  return [{ id: nearest && y <= bottom ? nearest.id : column.id }];
};

interface Props {
  apps: Application[];
  /** The cards that match the search; drag and drop is only offered when nothing is filtered out. */
  visible: Application[];
  now: string;
  onOpen: (id: string) => void;
  onAdd: (stage: Stage) => void;
  onMove: (id: string, stage: Stage, beforeId: string | null) => void;
}

/** Where the dragged card is shown while it hovers over another column. Nothing is saved until it's dropped. */
interface Preview {
  id: string;
  stage: Stage;
  beforeId: string | null;
}

export function BoardView({ apps, visible, now, onOpen, onAdd, onMove }: Props) {
  const { t } = useI18n();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const filtered = visible.length !== apps.length;

  const sensors = useSensors(
    // a few pixels of movement before a drag starts, so a click still opens the card
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // on a phone: press and hold, so swiping still scrolls the board
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    // Space picks a card up and puts it down; Enter is left for opening it
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const shown = useMemo(() => {
    let list = filtered ? visible : apps;
    if (preview) {
      const card = list.find((a) => a.id === preview.id);
      if (card) list = place(list, { ...card, stage: preview.stage }, preview.beforeId);
    }
    return columnsOf(list);
  }, [apps, visible, filtered, preview]);

  const stageOf = (id: UniqueIdentifier): Stage | null => {
    const column = stageOfColumn(id);
    if (column) return column;
    return STAGES.find((s) => shown[s].some((a) => a.id === id)) ?? null;
  };

  const byId = (id: UniqueIdentifier | undefined) => apps.find((a) => a.id === id);
  const active = byId(activeId ?? undefined);

  function onDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
  }

  // crossing into another column: show the card there right away, so the other cards make room
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const from = stageOf(active.id);
    const to = stageOf(over.id);
    if (!from || !to || from === to) return;
    const beforeId = stageOfColumn(over.id) ? null : String(over.id);
    setPreview({ id: String(active.id), stage: to, beforeId });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    setPreview(null);
    if (!over) return;
    const id = String(active.id);
    const stage = stageOf(over.id);
    if (!stage) return;
    let order = shown[stage].map((a) => a.id);
    if (!order.includes(id)) order.push(id);
    if (stageOfColumn(over.id)) {
      order = [...order.filter((other) => other !== id), id];
    } else if (over.id !== active.id) {
      order = arrayMove(order, order.indexOf(id), order.indexOf(String(over.id)));
    }
    const beforeId = order[order.indexOf(id) + 1] ?? null;
    const original = apps.find((a) => a.id === id);
    const originalOrder = columnsOf(apps)[stage].map((a) => a.id);
    const unchanged = original?.stage === stage && originalOrder[originalOrder.indexOf(id) + 1] === (beforeId ?? undefined);
    if (!unchanged) onMove(id, stage, beforeId);
  }

  const name = (id: UniqueIdentifier) => {
    const app = byId(id);
    return app ? `${app.company}, ${app.role}` : t.drag.card;
  };
  const where = (id: UniqueIdentifier | undefined) => {
    if (id === undefined) return "";
    const stage = stageOf(id);
    if (!stage) return "";
    const list = shown[stage];
    const index = list.findIndex((a) => a.id === id);
    const label = t.stage[stage].label;
    return index === -1 ? label : t.drag.position(label, index + 1, list.length);
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => t.drag.pickedUp(name(active.id), where(active.id)),
    onDragOver: ({ active, over }) => (over ? t.drag.over(name(active.id), where(over.id) || t.drag.column) : ""),
    onDragEnd: ({ active, over }) => t.drag.dropped(name(active.id), over ? where(over.id) : ""),
    onDragCancel: ({ active }) => t.drag.cancelled(name(active.id)),
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setPreview(null);
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: t.drag.instructions,
        },
      }}
    >
      <div className="board" data-dragging={activeId ? "" : undefined}>
        {STAGES.map((stage) => (
          <Column
            key={stage}
            id={columnId(stage)}
            stage={stage}
            apps={shown[stage]}
            total={apps.filter((a) => a.stage === stage).length}
            filtered={filtered}
            now={now}
            onOpen={onOpen}
            onAdd={onAdd}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 160, easing: "ease-out" }}>
        {active ? (
          <div className="card overlay">
            <CardBody app={active} now={now} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
