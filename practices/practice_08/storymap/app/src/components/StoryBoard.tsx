import { useEffect, useMemo, useState, useRef } from "react";
import {
  ReactFlow,
  useNodesInitialized,
  useReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  type Node,
  type NodeProps,
  type Connection,
  type NodeChangeset,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  StickyNote,
  Clapperboard,
  UserRound,
  TriangleAlert,
} from "lucide-react";
import type { Board, Item, Issue } from "../../shared/model";
import { kindNames } from "./ItemForm";
type CardNode = Node<{ item: Item; warning: boolean }, "story">;
function StoryCard({ data, selected }: NodeProps<CardNode>) {
  const item = data.item,
    Icon =
      item.kind === "note"
        ? StickyNote
        : item.kind === "character"
          ? UserRound
          : Clapperboard;
  return (
    <article
      className={`story-card ${item.kind} paper-${item.color} ${selected ? "is-selected" : ""}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        aria-label="Входящая связь"
      />
      <div className="card-tape" aria-hidden="true" />
      <div className="card-kind">
        <Icon size={14} />
        <span>{kindNames[item.kind]}</span>
        {data.warning && (
          <TriangleAlert
            size={16}
            className="warning-icon"
            aria-label="Есть противоречие"
          />
        )}
      </div>
      {item.kind === "character" && (
        <div className="character-initial" aria-hidden="true">
          {item.title.trim()[0]}
        </div>
      )}
      <h3>{item.title}</h3>
      {item.kind === "scene" && (
        <div className="card-time">
          День {item.day} · {item.time}
          <span>{item.location}</span>
        </div>
      )}
      <p>{item.text || "Здесь ещё есть место для истории."}</p>
      {item.kind === "note" && (
        <span className="hypothesis">мысль на полях</span>
      )}
      <Handle
        type="source"
        position={Position.Right}
        aria-label="Исходящая связь"
      />
    </article>
  );
}
const nodeTypes = { story: StoryCard };
function InitialView() {
  const ready = useNodesInitialized(),
    flow = useReactFlow(),
    done = useRef(false);
  useEffect(() => {
    if (ready && !done.current) {
      done.current = true;
      void flow.fitView({
        padding: { top: 35, bottom: 65, left: 50, right: 50 },
      });
    }
  }, [ready, flow]);
  return null;
}
export function StoryBoard({
  board,
  issues,
  selected,
  onSelect,
  onMove,
  onConnect,
  busy,
  filter,
  query,
}: {
  board: Board;
  issues: Issue[];
  selected: string | null;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onConnect: (c: Connection) => void;
  busy: boolean;
  filter: string;
  query: string;
}) {
  const [nodes, setNodes] = useState<CardNode[]>([]);
  useEffect(() => {
    setNodes(
      board.items.map((item) => ({
        id: item.id,
        type: "story",
        position: { x: item.x, y: item.y },
        data: {
          item,
          warning: issues.some((i) => i.itemIds.includes(item.id)),
        },
        selected: selected === item.id,
        ariaLabel: `${kindNames[item.kind]}: ${item.title}`,
        style: {
          opacity:
            (filter === "all" || item.kind === filter) &&
            (!query ||
              `${item.title} ${item.text}`
                .toLocaleLowerCase()
                .includes(query.toLocaleLowerCase()))
              ? 1
              : 0.2,
        },
      })),
    );
  }, [board, issues, selected, filter, query]);
  const edges = useMemo(
    () =>
      board.links.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "bezier",
        label: e.label || (e.kind === "cause" ? "причина" : "связь"),
        style: {
          stroke: e.kind === "cause" ? "#9b554b" : "#8c9680",
          strokeWidth: 1.6,
          strokeDasharray: e.kind === "association" ? "5 5" : undefined,
        },
        markerEnd:
          e.kind === "cause"
            ? { type: MarkerType.ArrowClosed, color: "#9b554b" }
            : undefined,
        labelStyle: { fontSize: 12, fill: "#655e52" },
        labelBgStyle: { fill: "#ede9df", fillOpacity: 0.95 },
        labelBgPadding: [5, 4] as [number, number],
        focusable: false,
      })),
    [board.links],
  );
  return (
    <div className="flow-board" aria-label="Свободная доска истории">
      <ReactFlow
        forceColorMode="light"
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={(changes: NodeChangeset<CardNode>) => {
          setNodes((n) => changes.applyTo(n));
          for (const c of changes) {
            if (c.type === "position" && c.position && c.dragging !== true)
              onMove(c.id, c.position.x, c.position.y);
            if (c.type === "select" && c.selected) onSelect(c.id);
          }
        }}
        onNodeClick={(_, n) => onSelect(n.id)}
        onConnect={onConnect}
        nodesDraggable={!busy}
        nodesConnectable={!busy}
        deleteKeyCode={null}
        minZoom={0.25}
        maxZoom={1.7}
        proOptions={{ hideAttribution: false }}
        ariaLabelConfig={{
          "node.a11yDescription.default":
            "Нажми Enter, чтобы выбрать карточку. Стрелки перемещают её.",
          "controls.zoomIn.ariaLabel": "Увеличить",
          "controls.zoomOut.ariaLabel": "Уменьшить",
          "controls.fitView.ariaLabel": "Вместить доску",
          "controls.interactive.ariaLabel": "Переключить перемещение",
        }}
      >
        <InitialView />
        <Background color="#c6c0b3" gap={20} size={1} />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) =>
            (n.data.item as Item)?.kind === "note"
              ? "#ddc579"
              : (n.data.item as Item)?.kind === "character"
                ? "#9da88d"
                : "#fffdf5"
          }
          maskColor="#e5e0d5aa"
        />
      </ReactFlow>
    </div>
  );
}
