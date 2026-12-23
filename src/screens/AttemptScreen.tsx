import { useMemo, useState } from 'react';
import { Board, type BoardEdge } from '../components/Board';
import { DIFF_LABEL, Icon, Segmented } from '../components/ui';
import { generateProblem } from '../engine/generator';
import { edgeKey, grade } from '../engine/grader';
import type { ProblemRef } from '../engine/types';
import type { Attempt } from '../store/storage';

const toEdges = (keys: string[]) => keys.map((k) => {
  const [a, b] = k.split('~');
  return { a, b };
});

/** read-only replay of a saved submission: what I connected, what was wrong, what I missed */
export function AttemptScreen({ attempt, onExit, onRetry }: { attempt: Attempt; onExit(): void; onRetry(ref: ProblemRef): void }) {
  const problem = useMemo(() => generateProblem(attempt.ref), [attempt.ref]);
  const hasLast = !!attempt.lastEdges && attempt.lastEdges.join() !== attempt.firstEdges?.join();
  const [which, setWhich] = useState<'first' | 'last'>('first');
  const [sel, setSel] = useState<string | null>(null);

  const keys = (which === 'last' && attempt.lastEdges) || attempt.firstEdges || [];
  const result = useMemo(() => grade(problem, toEdges(keys)), [problem, keys]);
  const name = (id: string) => problem.nodes.find((n) => n.id === id)?.label ?? id;

  const edges: BoardEdge[] = useMemo(() => {
    const out: BoardEdge[] = [];
    for (const e of result.correct) out.push({ key: edgeKey(e.a, e.b), a: e.a, b: e.b, status: 'correct' });
    for (const e of result.wrong) out.push({ key: edgeKey(e.a, e.b), a: e.a, b: e.b, status: 'wrong' });
    for (const e of result.missing) out.push({ key: edgeKey(e.a, e.b), a: e.a, b: e.b, status: 'missing' });
    return out;
  }, [result]);

  const info = useMemo(() => {
    if (!sel) return null;
    const c = result.correct.find((e) => edgeKey(e.a, e.b) === sel);
    if (c) return { kind: 'ok', a: c.a, b: c.b, text: `${c.protocol} · ${c.reason}` };
    const w = result.wrong.find((e) => edgeKey(e.a, e.b) === sel);
    if (w) return { kind: 'bad', a: w.a, b: w.b, text: w.explain };
    const m = result.missing.find((e) => edgeKey(e.a, e.b) === sel);
    if (m) return { kind: 'miss', a: m.a, b: m.b, text: `${m.protocol} · ${m.reason}` };
    return null;
  }, [sel, result]);

  return (
    <div className="play">
      <header className="play-top">
        <button className="icon-btn" onClick={onExit} aria-label="뒤로">
          <Icon name="back" />
        </button>
        <div className="play-title">
          <div className="t1">내 풀이 · {problem.title}</div>
          <div className="t2">
            <span className={`diff d-${attempt.ref.difficulty}`}>{DIFF_LABEL[attempt.ref.difficulty]}</span>
            <span>{result.score}점</span>
            <span>· {new Date(attempt.date).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span>
          </div>
        </div>
      </header>

      <Board
        problem={problem}
        layout="layered"
        edges={edges}
        selectedNode={null}
        selectedEdge={sel}
        highlight={new Set()}
        onNodeTap={() => setSel(null)}
        onEdgeTap={(k) => setSel(k === sel ? null : k)}
        onPaneTap={() => setSel(null)}
      />

      <div className="play-bottom">
        {info ? (
          <div className={`replay-info ${info.kind}`}>
            <div className="ri-head">
              <b>{name(info.a)} ↔ {name(info.b)}</b>
              <span>{info.kind === 'ok' ? '정답' : info.kind === 'bad' ? '오답' : '놓친 연결'}</span>
            </div>
            <p>{info.text}</p>
          </div>
        ) : (
          <div className="replay-legend">
            <span className="c ok">정답 {result.correct.length}</span>
            <span className="c bad">오답 {result.wrong.length}</span>
            <span className="c miss">놓침 {result.missing.length}</span>
            <span className="muted small">선을 탭하면 설명</span>
          </div>
        )}
        {hasLast && (
          <Segmented
            value={which}
            onChange={(v) => { setWhich(v); setSel(null); }}
            options={[{ value: 'first', label: '첫 제출' }, { value: 'last', label: '마지막 제출' }]}
          />
        )}
        <button className="btn primary block" onClick={() => onRetry(attempt.ref)}>
          <Icon name="reset" /> 이 문제 다시 풀기
        </button>
      </div>
    </div>
  );
}
