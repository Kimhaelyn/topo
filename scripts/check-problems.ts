import { SCENARIOS, generateProblem } from '../src/engine/generator';
import { grade, edgeKey } from '../src/engine/grader';
import type { Difficulty } from '../src/engine/types';

const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
let errors = 0;
const err = (m: string) => { errors++; if (errors < 40) console.log('ERR', m); };
for (const sc of SCENARIOS) {
  for (const d of diffs) {
    const counts: number[] = [];
    const nodeCounts: number[] = [];
    const variants = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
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
      const g = grade(p, p.edges);
      if (!g.perfect || g.score !== 100) err(`${p.key} self-grade failed`);
      counts.push(p.edges.length);
      nodeCounts.push(p.nodes.length);
      variants.add(p.nodes.map((n) => n.type).sort().join(','));
    }
    const mn = Math.min(...counts), mx = Math.max(...counts);
    console.log(`${sc.id.padEnd(7)} ${d.padEnd(6)} edges ${mn}-${mx}  nodes ${Math.min(...nodeCounts)}-${Math.max(...nodeCounts)}  variants ${variants.size}`);
  }
}
console.log(errors ? `\n${errors} errors` : '\nOK');
process.exit(errors ? 1 : 0);
