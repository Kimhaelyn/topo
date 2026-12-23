import { BaseEdge, EdgeLabelRenderer, useInternalNode, type Edge, type EdgeProps, type InternalNode } from '@xyflow/react';
import { memo } from 'react';

export type EdgeStatus = 'user' | 'correct' | 'wrong' | 'missing' | 'hint';

export type InfraEdgeData = {
  status: EdgeStatus;
  label?: string;
  selected?: boolean;
};

export type InfraFlowEdge = Edge<InfraEdgeData, 'floating'>;

function center(n: InternalNode) {
  const w = n.measured.width ?? 0;
  const h = n.measured.height ?? 0;
  return { x: n.internals.positionAbsolute.x + w / 2, y: n.internals.positionAbsolute.y + h / 2, w: w / 2, h: h / 2 };
}

/** point where the line from `a` toward `b` leaves a's bounding box (shrunk a bit) */
function boundary(a: InternalNode, b: InternalNode) {
  const A = center(a);
  const B = center(b);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  if (dx === 0 && dy === 0) return { x: A.x, y: A.y };
  const hw = A.w * 0.82;
  const hh = A.h * 0.86;
  const t = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return { x: A.x + dx * t, y: A.y + dy * t };
}

function FloatingEdgeView({ id, source, target, data }: EdgeProps<InfraFlowEdge>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t) return null;
  const p1 = boundary(s, t);
  const p2 = boundary(t, s);
  // long edges are drawn as a gentle curve so they don't hide behind shorter, collinear ones
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  const bend = len > 170 ? Math.min(0.22 * len, 90) : 0;
  const mx = (p1.x + p2.x) / 2 - (dy / (len || 1)) * bend;
  const my = (p1.y + p2.y) / 2 + (dx / (len || 1)) * bend;
  const path = bend ? `M${p1.x},${p1.y} Q${mx},${my} ${p2.x},${p2.y}` : `M${p1.x},${p1.y} L${p2.x},${p2.y}`;
  const lx = bend ? (p1.x + 2 * mx + p2.x) / 4 : (p1.x + p2.x) / 2;
  const ly = bend ? (p1.y + 2 * my + p2.y) / 4 : (p1.y + p2.y) / 2;
  const status = data?.status ?? 'user';
  return (
    <>
      <BaseEdge id={id} path={path} className={`iedge es-${status}${data?.selected ? ' es-selected' : ''}`} interactionWidth={26} />
      {data?.label && (
        <EdgeLabelRenderer>
          <div className={`elabel es-${status}`} style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}>
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const FloatingEdge = memo(FloatingEdgeView);
