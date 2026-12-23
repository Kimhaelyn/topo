import { SCENARIOS, generateProblem, problemSignature } from '../src/engine/generator';
import { grade, edgeKey } from '../src/engine/grader';
import type { Difficulty } from '../src/engine/types';
import { layoutNodes, zoneRects, NW, NH } from '../src/components/layout';

const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
let errors = 0;
const err = (m: string) => { errors++; if (errors < (process.env.ALL ? 1e9 : 40)) console.log('ERR', m); };
for (const sc of SCENARIOS) {
  for (const d of diffs) {
    const counts: number[] = [];
    const nodeCounts: number[] = [];
    const variants = new Set<string>();
    for (let seed = 1; seed <= 1000; seed++) {
      const p = generateProblem({ scenarioId: sc.id, difficulty: d, seed });
      const keys = new Set<string>();
      for (const e of p.edges) {
        if (e.a === e.b) err(`${p.key} self loop ${e.a}`);
        const k = edgeKey(e.a, e.b);
        if (keys.has(k)) err(`${p.key} dup ${k}`);
        keys.add(k);
        if (e.reason.includes('직접 연결됩니다.')) err(`${p.key} generic reason ${k}`);
      }
      // every node connected
      for (const n of p.nodes) if (!p.edges.some((e) => e.a === n.id || e.b === n.id)) err(`${p.key} isolated ${n.id}`);
      // overlap
      for (let i = 0; i < p.nodes.length; i++)
        for (let j = i + 1; j < p.nodes.length; j++) {
          const A = p.nodes[i], B = p.nodes[j];
          if (Math.abs(A.y - B.y) < 0.75 && Math.abs(A.x - B.x) < 0.9) err(`${p.key} overlap ${A.id} ${B.id} (${A.x},${A.y}) (${B.x},${B.y})`);
        }
      // zones (layered layout): boxes must not partly overlap, and must not cover foreign nodes
      const pos = layoutNodes(p, 'layered');
      const rects = zoneRects(p, pos);
      const hit = (A: { x: number; y: number; w: number; h: number }, B: { x: number; y: number; w: number; h: number }) =>
        A.x < B.x + B.w - 2 && B.x < A.x + A.w - 2 && A.y < B.y + B.h - 2 && B.y < A.y + A.h - 2;
      const inside = (A: { x: number; y: number; w: number; h: number }, B: { x: number; y: number; w: number; h: number }) =>
        A.x >= B.x && A.y >= B.y && A.x + A.w <= B.x + B.w && A.y + A.h <= B.y + B.h;
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const A = rects[i], B = rects[j];
          if (hit(A, B) && !inside(A, B) && !inside(B, A)) err(`${p.key} zones overlap "${A.zone.label}" "${B.zone.label}"`);
        }
      for (const R of rects)
        for (const n of p.nodes) {
          if (R.zone.nodeIds.includes(n.id)) continue;
          const q = pos[n.id];
          if (hit({ x: q.x, y: q.y, w: NW, h: NH }, R)) err(`${p.key} node ${n.id} inside zone "${R.zone.label}"`);
        }
      const g = grade(p, p.edges);
      if (!g.perfect || g.score !== 100) err(`${p.key} self-grade failed`);
      counts.push(p.edges.length);
      nodeCounts.push(p.nodes.length);
      variants.add(problemSignature(p));
    }
    const mn = Math.min(...counts), mx = Math.max(...counts);
    console.log(`${sc.id.padEnd(7)} ${d.padEnd(6)} edges ${mn}-${mx}  nodes ${Math.min(...nodeCounts)}-${Math.max(...nodeCounts)}  variants ${variants.size}`);
  }
}
console.log(errors ? `\n${errors} errors` : '\nOK');
process.exit(errors ? 1 : 0);
