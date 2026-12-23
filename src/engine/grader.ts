import { getComponent } from '../data/components';
import { pairKey } from '../data/relations';
import { josa } from './josa';
import type { Problem, ProblemEdge } from './types';

export interface UserEdge {
  a: string;
  b: string;
}

export interface WrongEdge extends UserEdge {
  explain: string;
}

export interface GradeResult {
  total: number;
  correct: ProblemEdge[];
  wrong: WrongEdge[];
  missing: ProblemEdge[];
  score: number;
  perfect: boolean;
}

export const edgeKey = (a: string, b: string) => (a < b ? `${a}~${b}` : `${b}~${a}`);

function typeMap(p: Problem) {
  return new Map(p.nodes.map((n) => [n.id, n]));
}

function adjacency(p: Problem) {
  const adj = new Map<string, string[]>();
  for (const n of p.nodes) adj.set(n.id, []);
  for (const e of p.edges) {
    adj.get(e.a)!.push(e.b);
    adj.get(e.b)!.push(e.a);
  }
  return adj;
}

function shortestPath(p: Problem, from: string, to: string): string[] | null {
  const adj = adjacency(p);
  const prev = new Map<string, string | null>([[from, null]]);
  const q = [from];
  while (q.length) {
    const cur = q.shift()!;
    if (cur === to) break;
    for (const nx of adj.get(cur) ?? []) {
      if (!prev.has(nx)) {
        prev.set(nx, cur);
        q.push(nx);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path: string[] = [];
  for (let c: string | null = to; c; c = prev.get(c) ?? null) path.unshift(c);
  return path;
}

const EXTERNAL = new Set(['user', 'internet', 'remote', 'admin']);
const INTERNAL = new Set(['was', 'db', 'rds', 'ad', 'file', 'backup', 'pc', 'ec2', 'cache', 'nac', 'siem']);
const DB = new Set(['db', 'rds']);
const DB_OK = new Set(['was', 'ec2', 'db', 'rds', 'backup', 'l3']);

function ruleExplain(ta: string, tb: string): string | null {
  const has = (t: string) => ta === t || tb === t;
  const either = (s: Set<string>) => s.has(ta) || s.has(tb);
  const other = (t: string) => (ta === t ? tb : ta);

  if (either(EXTERNAL) && either(INTERNAL))
    return '외부(인터넷/사용자)에서 내부 자원으로 바로 연결하면 방화벽 같은 모든 보안 장비를 우회하게 됩니다. 외부 트래픽은 반드시 경계 장비를 순서대로 거쳐야 합니다.';
  if (has('web') && either(DB))
    return '웹 서버가 DB에 직접 붙으면 3-Tier 구조가 깨집니다. DB 접근은 업무 로직을 담당하는 WAS만 할 수 있어야, 웹 서버가 뚫려도 DB가 보호됩니다.';
  if ((DB.has(ta) && !DB_OK.has(tb)) || (DB.has(tb) && !DB_OK.has(ta)))
    return 'DB는 가장 안쪽에 두고 애플리케이션 서버(WAS/EC2)만 접근하게 합니다. 다른 장비와 직접 연결하면 데이터가 노출될 위험이 커집니다.';
  if (has('pc') && !['l2', 'l3'].includes(other('pc')))
    return '사내 PC는 액세스(L2) 스위치에 연결되고, 다른 구간과는 스위치·방화벽을 거쳐 통신합니다.';
  if (has('awswaf'))
    return 'AWS WAF는 트래픽 경로에 놓이는 장비가 아니라 CloudFront나 ALB에 Web ACL로 "연결"하는 서비스입니다.';
  if (has('nac') || has('siem'))
    return `${josa(getComponent(has('nac') ? 'nac' : 'siem').name, '은/는')} 서비스 트래픽 경로에 두지 않고 코어 스위치에 연결해 감시·수집하는 장비입니다(Out-of-band).`;
  if (has('ec2') && has('igw'))
    return 'EC2는 프라이빗 서브넷에 있어 IGW와 직접 연결되지 않습니다. 들어오는 요청은 ALB, 나가는 통신은 NAT 게이트웨이를 거칩니다.';
  return null;
}

export function explainWrong(p: Problem, a: string, b: string): string {
  const nodes = typeMap(p);
  const A = nodes.get(a)!;
  const B = nodes.get(b)!;
  const parts: string[] = [];
  const rule = ruleExplain(A.type, B.type);
  if (rule) parts.push(rule);

  const path = shortestPath(p, a, b);
  if (path && path.length >= 3 && path.length <= 5) {
    const mid = path.slice(1, -1).map((id) => `‘${nodes.get(id)!.label}’`).join(' → ');
    parts.push(`이 구성에서 ${josa(A.label, '와/과')} ${B.label} 사이에는 ${josa(mid, '을/를')} 거쳐야 합니다.`);
  } else {
    const adj = adjacency(p);
    const na = (adj.get(a) ?? []).map((id) => nodes.get(id)!.label);
    if (na.length) parts.push(`정답에서 ${josa(A.label, '은/는')} ${josa(na.join(', '), '와/과')} 연결됩니다.`);
  }
  if (!parts.length) parts.push('이 구성에서는 두 장비를 직접 연결하지 않습니다.');
  return parts.join(' ');
}

export function grade(p: Problem, user: UserEdge[]): GradeResult {
  const answer = new Map(p.edges.map((e) => [edgeKey(e.a, e.b), e]));
  const userKeys = new Set(user.map((e) => edgeKey(e.a, e.b)));
  const correct: ProblemEdge[] = [];
  const wrong: WrongEdge[] = [];
  for (const e of user) {
    const ans = answer.get(edgeKey(e.a, e.b));
    if (ans) correct.push(ans);
    else wrong.push({ ...e, explain: explainWrong(p, e.a, e.b) });
  }
  const missing = p.edges.filter((e) => !userKeys.has(edgeKey(e.a, e.b)));
  const total = p.edges.length;
  const score = Math.max(0, Math.round(((correct.length - wrong.length * 0.5) / total) * 100));
  return { total, correct, wrong, missing, score, perfect: missing.length === 0 && wrong.length === 0 };
}

/** node ids that still lack at least one correct connection */
export function nodesNeedingLinks(p: Problem, user: UserEdge[]): string[] {
  const userKeys = new Set(user.map((e) => edgeKey(e.a, e.b)));
  const need = new Set<string>();
  for (const e of p.edges) {
    if (!userKeys.has(edgeKey(e.a, e.b))) {
      need.add(e.a);
      need.add(e.b);
    }
  }
  return [...need];
}

export function nextMissing(p: Problem, user: UserEdge[], exclude: Set<string>): ProblemEdge | null {
  const userKeys = new Set(user.map((e) => edgeKey(e.a, e.b)));
  return p.edges.find((e) => !userKeys.has(edgeKey(e.a, e.b)) && !exclude.has(edgeKey(e.a, e.b))) ?? null;
}

/** type-level pair key, used for weak-point statistics */
export function typePair(p: Problem, a: string, b: string): string {
  const nodes = typeMap(p);
  return pairKey(nodes.get(a)!.type, nodes.get(b)!.type);
}
