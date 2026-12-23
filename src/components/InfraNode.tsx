import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import { getComponent } from '../data/components';

export type NodeState = 'idle' | 'selected' | 'hint' | 'target';

export type InfraNodeData = {
  type: string;
  label: string;
  state: NodeState;
};

export type InfraFlowNode = Node<InfraNodeData, 'infra'>;

function InfraNodeView({ data }: NodeProps<InfraFlowNode>) {
  const c = getComponent(data.type);
  return (
    <div className={`inode cat-${c.category} st-${data.state}`}>
      <Handle type="target" position={Position.Top} className="ihandle" isConnectable={false} />
      <div className="inode-icon">
        <span>{c.short}</span>
      </div>
      <div className="inode-label">{data.label}</div>
      <Handle type="source" position={Position.Bottom} className="ihandle" isConnectable={false} />
    </div>
  );
}

export const InfraNode = memo(InfraNodeView);

export type ZoneNodeData = { label: string; tone: string; w: number; h: number };
export type ZoneFlowNode = Node<ZoneNodeData, 'zone'>;

function ZoneNodeView({ data }: NodeProps<ZoneFlowNode>) {
  return (
    <div className={`zone tone-${data.tone}`} style={{ width: data.w, height: data.h }}>
      <span className="zone-label">{data.label}</span>
    </div>
  );
}

export const ZoneNode = memo(ZoneNodeView);
