export type Category = 'network' | 'security' | 'server' | 'client' | 'cloud';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type LayoutMode = 'layered' | 'shuffled';

export interface Protocol {
  name: string;
  port?: string;
  desc: string;
}

export interface ComponentInfo {
  id: string;
  name: string;
  short: string;
  category: Category;
  summary: string;
  roles: string[];
  protocols: Protocol[];
  placement: string;
  tips: string[];
}

export interface ProblemNode {
  id: string;
  type: string;
  label: string;
  /** grid units (layered layout) */
  x: number;
  y: number;
}

export interface ProblemEdge {
  a: string;
  b: string;
  protocol: string;
  reason: string;
}

export type ZoneTone = 'external' | 'dmz' | 'internal' | 'cloud' | 'public' | 'private' | 'branch' | 'onprem' | 'mgmt';

export interface Zone {
  id: string;
  label: string;
  tone: ZoneTone;
  nodeIds: string[];
}

export interface ProblemRef {
  scenarioId: string;
  difficulty: Difficulty;
  seed: number;
}

export interface Problem extends ProblemRef {
  key: string;
  title: string;
  brief: string;
  requirements: string[];
  flowHint: string;
  nodes: ProblemNode[];
  edges: ProblemEdge[];
  zones: Zone[];
}
