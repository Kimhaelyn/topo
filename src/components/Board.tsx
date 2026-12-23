import { Background, ReactFlow, useNodesInitialized, useReactFlow, type Node, type NodeChangeset } from '@xyflow/react';
import { useEffect, useMemo, useState } from 'react';
import type { LayoutMode, Problem } from '../engine/types';
import { FloatingEdge, type EdgeStatus, type InfraFlowEdge } from './FloatingEdge';
import { InfraNode, ZoneNode, type NodeState } from './InfraNode';
import { layoutNodes, zoneRects } from './layout';

const nodeTypes = { infra: InfraNode, zone: ZoneNode };
const edgeTypes = { floating: FloatingEdge };

export interface BoardEdge {
  key: string;
  a: string;
  b: string;
  status: EdgeStatus;
  label?: string;
}

interface Props {
  problem: Problem;
  layout: LayoutMode;
  edges: BoardEdge[];
  selectedNode: string | null;
  selectedEdge: string | null;
  highlight: Set<string>;
  onNodeTap(id: string): void;
  onEdgeTap(key: string): void;
  onPaneTap(): void;
}

/** re-fit once every node (incl. zones) has been measured */
function AutoFit({ count }: { count: number }) {
  const ready = useNodesInitialized();
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (ready && count) requestAnimationFrame(() => fitView({ padding: 0.06, maxZoom: 1.5 }));
  }, [ready, count, fitView]);
  return null;
}

export function Board({ problem, layout, edges, selectedNode, selectedEdge, highlight, onNodeTap, onEdgeTap, onPaneTap }: Props) {
  const [nodes, setNodes] = useState<Node[]>([]);

  // (re)build nodes when the problem or layout changes
  useEffect(() => {
    const pos = layoutNodes(problem, layout);
    const zones: Node[] =
      layout === 'layered'
        ? zoneRects(problem, pos).map((z) => ({
            id: z.zone.id,
            type: 'zone',
            position: { x: z.x, y: z.y },
            data: { label: z.zone.label, tone: z.zone.tone, w: z.w, h: z.h },
            draggable: false,
            selectable: false,
            focusable: false,
            zIndex: -1,
            className: 'zone-wrap',
          }))
        : [];
    const inf: Node[] = problem.nodes.map((n) => ({
      id: n.id,
      type: 'infra',
      position: pos[n.id],
      data: { type: n.type, label: n.label, state: 'idle' as NodeState },
    }));
    setNodes([...zones, ...inf]);
  }, [problem, layout]);

  // update visual state without touching positions
  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) => {
        if (n.type !== 'infra') return n;
        const st: NodeState = n.id === selectedNode ? 'selected' : selectedNode ? 'target' : highlight.has(n.id) ? 'hint' : 'idle';
        return n.data.state === st ? n : { ...n, data: { ...n.data, state: st } };
      }),
    );
  }, [selectedNode, highlight, nodes.length]);

  const flowEdges: InfraFlowEdge[] = useMemo(
    () =>
      edges.map((e) => ({
        id: e.key,
        source: e.a,
        target: e.b,
        type: 'floating',
        data: { status: e.status, label: e.label, selected: e.key === selectedEdge },
      })),
    [edges, selectedEdge],
  );

  return (
    <div className="board">
      <ReactFlow
        key={`${problem.key}|${layout}`}
        nodes={nodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={(ch: NodeChangeset<Node>) => setNodes((n) => ch.applyTo(n))}
        onNodeClick={(_, n) => n.type === 'infra' && onNodeTap(n.id)}
        onEdgeClick={(_, e) => onEdgeTap(e.id)}
        onPaneClick={onPaneTap}
        nodesConnectable={false}
        elementsSelectable={false}
        nodeDragThreshold={6}
        fitView
        fitViewOptions={{ padding: 0.08, maxZoom: 1.5 }}
        minZoom={0.25}
        maxZoom={2.2}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} size={1.2} />
        <AutoFit count={nodes.length} />
      </ReactFlow>
    </div>
  );
}
