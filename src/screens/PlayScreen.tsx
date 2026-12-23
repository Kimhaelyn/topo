import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board, type BoardEdge } from '../components/Board';
import { ComponentDetail } from '../components/ComponentDetail';
import { DIFF_LABEL, Icon, Sheet } from '../components/ui';
import { freshRef, generateProblem, problemSignature } from '../engine/generator';
import { edgeKey, grade, nextMissing, nodesNeedingLinks, typePair, type GradeResult, type UserEdge } from '../engine/grader';
import type { ProblemEdge, ProblemRef } from '../engine/types';
import { store, useStore } from '../store/storage';

type Phase = 'build' | 'graded' | 'revealed';
type SheetKind = null | 'req' | 'hint' | 'result' | 'node' | 'edge';

interface Props {
  initial: ProblemRef;
  onExit(): void;
}

export function PlayScreen({ initial, onExit }: Props) {
  const [ref, setRef] = useState(initial);
  const problem = useMemo(() => generateProblem(ref), [ref]);
  useEffect(() => store.markSeen(problemSignature(problem)), [problem]);
  const { settings } = useStore();
  const layout = settings.layout;

  const [edges, setEdges] = useState<UserEdge[]>([]);
  const [selNode, setSelNode] = useState<string | null>(null);
  const [selEdge, setSelEdge] = useState<string | null>(null);
  const [infoNode, setInfoNode] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('build');
  const [result, setResult] = useState<GradeResult | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetKind>('req');
  const [hints, setHints] = useState(0);
  const [flowShown, setFlowShown] = useState(false);
  const [highlightOn, setHighlightOn] = useState(false);
  const [hintEdges, setHintEdges] = useState<ProblemEdge[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const nodeById = useMemo(() => new Map(problem.nodes.map((n) => [n.id, n])), [problem]);
  const answerByKey = useMemo(() => new Map(problem.edges.map((e) => [edgeKey(e.a, e.b), e])), [problem]);
  const userKeys = useMemo(() => new Set(edges.map((e) => edgeKey(e.a, e.b))), [edges]);
  const name = (id: string) => nodeById.get(id)?.label ?? id;

  const toastTimer = useRef<number | undefined>(undefined);
  const flash = (m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1600);
  };

  const resetSession = useCallback((next?: ProblemRef) => {
    if (next) setRef(next);
    setEdges([]);
    setSelNode(null);
    setSelEdge(null);
    setPhase('build');
    setResult(null);
    setAttemptId(null);
    setHints(0);
    setFlowShown(false);
    setHighlightOn(false);
    setHintEdges([]);
    setSheet(next ? 'req' : null);
  }, []);

  const backToBuild = () => {
    if (phase !== 'build') setPhase('build');
  };

  const toggleEdge = (a: string, b: string) => {
    const k = edgeKey(a, b);
    if (userKeys.has(k)) {
      setEdges((es) => es.filter((e) => edgeKey(e.a, e.b) !== k));
      flash(`연결 해제: ${name(a)} ↔ ${name(b)}`);
    } else {
      setEdges((es) => [...es, { a, b }]);
      setHintEdges((h) => h.filter((e) => edgeKey(e.a, e.b) !== k));
    }
    backToBuild();
  };

  const onNodeTap = (id: string) => {
    setSelEdge(null);
    if (phase === 'revealed') {
      setInfoNode(id);
      setSheet('node');
      return;
    }
    if (!selNode) setSelNode(id);
    else if (selNode === id) setSelNode(null);
    else {
      toggleEdge(selNode, id);
      setSelNode(null);
    }
  };

  const onEdgeTap = (key: string) => {
    setSelNode(null);
    setSelEdge(key);
    if (phase !== 'build') setSheet('edge');
  };

  const deleteSelectedEdge = () => {
    if (!selEdge) return;
    setEdges((es) => es.filter((e) => edgeKey(e.a, e.b) !== selEdge));
    setSelEdge(null);
    setSheet(null);
    backToBuild();
  };

  const doGrade = () => {
    if (!edges.length) {
      flash('장비를 하나 탭한 뒤 연결할 장비를 탭하세요');
      return;
    }
    const r = grade(problem, edges);
    const mine = edges.map((e) => edgeKey(e.a, e.b));
    setResult(r);
    setPhase('graded');
    setSelNode(null);
    setSelEdge(null);
    setSheet('result');
    if (!attemptId) {
      const id = store.addAttempt({
        key: problem.key,
        ref,
        title: problem.title,
        total: r.total,
        firstScore: r.score,
        bestScore: r.score,
        hints,
        revealed: false,
        missingPairs: r.missing.map((e) => typePair(problem, e.a, e.b)),
        wrongPairs: r.wrong.map((e) => typePair(problem, e.a, e.b)),
        firstEdges: mine,
        lastEdges: mine,
      });
      setAttemptId(id);
    } else {
      store.updateAttempt(attemptId, { bestScore: r.score, hints, lastEdges: mine });
    }
  };

  const reveal = () => {
    const r = result ?? grade(problem, edges);
    setResult(r);
    setPhase('revealed');
    setSheet('result');
    const mine = edges.map((e) => edgeKey(e.a, e.b));
    if (attemptId) store.updateAttempt(attemptId, { revealed: true, hints, lastEdges: mine });
    else {
      const id = store.addAttempt({
        key: problem.key,
        ref,
        title: problem.title,
        total: r.total,
        firstScore: r.score,
        bestScore: r.score,
        hints,
        revealed: true,
        missingPairs: r.missing.map((e) => typePair(problem, e.a, e.b)),
        wrongPairs: r.wrong.map((e) => typePair(problem, e.a, e.b)),
        firstEdges: mine,
        lastEdges: mine,
      });
      setAttemptId(id);
    }
  };

  // ── hints ──
  const highlight = useMemo(
    () => (highlightOn && phase === 'build' ? new Set(nodesNeedingLinks(problem, edges)) : new Set<string>()),
    [highlightOn, phase, problem, edges],
  );

  const showFlowHint = () => {
    if (!flowShown) setHints((h) => h + 1);
    setFlowShown(true);
  };
  const showHighlight = () => {
    if (!highlightOn) setHints((h) => h + 1);
    setHighlightOn(true);
    setSheet(null);
  };
  const showEdgeHint = () => {
    const ex = new Set(hintEdges.map((e) => edgeKey(e.a, e.b)));
    const m = nextMissing(problem, edges, ex);
    if (!m) {
      flash('더 알려줄 연결이 없어요');
      return;
    }
    setHints((h) => h + 1);
    setHintEdges((h) => [...h, m]);
  };

  // ── board edges ──
  const boardEdges: BoardEdge[] = useMemo(() => {
    const out: BoardEdge[] = [];
    const showLabels = settings.showLabels && phase !== 'build';
    for (const e of edges) {
      const k = edgeKey(e.a, e.b);
      const ans = answerByKey.get(k);
      const status = phase === 'build' ? 'user' : ans ? 'correct' : 'wrong';
      out.push({ key: k, a: e.a, b: e.b, status, label: showLabels && ans ? ans.protocol : undefined });
    }
    if (phase === 'revealed') {
      for (const e of problem.edges) {
        const k = edgeKey(e.a, e.b);
        if (!userKeys.has(k)) out.push({ key: k, a: e.a, b: e.b, status: 'missing', label: settings.showLabels ? e.protocol : undefined });
      }
    } else {
      for (const e of hintEdges) {
        const k = edgeKey(e.a, e.b);
        if (!userKeys.has(k)) out.push({ key: k, a: e.a, b: e.b, status: 'hint' });
      }
    }
    return out;
  }, [edges, phase, problem, answerByKey, userKeys, hintEdges, settings.showLabels]);

  const selEdgeInfo = useMemo(() => {
    if (!selEdge) return null;
    const [a, b] = selEdge.split('~');
    const ans = answerByKey.get(selEdge);
    const wrong = result?.wrong.find((w) => edgeKey(w.a, w.b) === selEdge);
    return { a, b, ans, wrong, isUser: userKeys.has(selEdge) };
  }, [selEdge, answerByKey, result, userKeys]);

  const confirmExit = () => {
    if (phase === 'build' && edges.length > 0 && !window.confirm('진행 중인 문제를 그만둘까요?')) return;
    onExit();
  };

  const newProblem = () => resetSession(freshRef(ref.scenarioId, ref.difficulty, store.get().recent));

  const progress = `${edges.length} / ${problem.edges.length}`;

  return (
    <div className="play">
      <header className="play-top">
        {selNode ? (
          <div className="ctx">
            <div className="ctx-text">
              <b>{name(selNode)}</b> 선택됨
              <span>연결할 장비를 탭하세요</span>
            </div>
            <button className="chip-btn" onClick={() => { setInfoNode(selNode); setSheet('node'); }}>
              <Icon name="info" size={16} /> 역할
            </button>
            <button className="chip-btn" onClick={() => setSelNode(null)}>
              취소
            </button>
          </div>
        ) : selEdge && phase === 'build' && selEdgeInfo ? (
          <div className="ctx">
            <div className="ctx-text">
              <b>{name(selEdgeInfo.a)} ↔ {name(selEdgeInfo.b)}</b>
              <span>{selEdgeInfo.isUser ? '연결을 삭제할까요?' : '힌트로 알려준 연결입니다'}</span>
            </div>
            {selEdgeInfo.isUser ? (
              <button className="chip-btn danger" onClick={deleteSelectedEdge}>
                <Icon name="trash" size={16} /> 삭제
              </button>
            ) : (
              <button className="chip-btn primary" onClick={() => { toggleEdge(selEdgeInfo.a, selEdgeInfo.b); setSelEdge(null); }}>
                연결하기
              </button>
            )}
            <button className="chip-btn" onClick={() => setSelEdge(null)}>
              취소
            </button>
          </div>
        ) : (
          <>
            <button className="icon-btn" onClick={confirmExit} aria-label="뒤로">
              <Icon name="back" />
            </button>
            <div className="play-title" onClick={() => setSheet('req')}>
              <div className="t1">{problem.title}</div>
              <div className="t2">
                <span className={`diff d-${ref.difficulty}`}>{DIFF_LABEL[ref.difficulty]}</span>
                <span>연결 {progress}</span>
                {hints > 0 && <span>· 힌트 {hints}</span>}
              </div>
            </div>
            <button className="icon-btn" onClick={() => setSheet('req')} aria-label="요구사항">
              <Icon name="list" />
            </button>
            <button
              className={`icon-btn${settings.layout === 'shuffled' ? ' on' : ''}`}
              onClick={() => store.setSettings({ layout: settings.layout === 'layered' ? 'shuffled' : 'layered' })}
              aria-label="배치 전환"
              title="배치 전환"
            >
              <Icon name={settings.layout === 'layered' ? 'grid' : 'shuffle'} />
            </button>
          </>
        )}
      </header>

      <Board
        problem={problem}
        layout={layout}
        edges={boardEdges}
        selectedNode={selNode}
        selectedEdge={selEdge}
        highlight={highlight}
        onNodeTap={onNodeTap}
        onEdgeTap={onEdgeTap}
        onPaneTap={() => {
          setSelNode(null);
          setSelEdge(null);
        }}
      />

      {toast && <div className="toast">{toast}</div>}

      <div className="play-bottom">
        {phase === 'build' ? (
          <div className="actions">
            <button className="btn ghost" onClick={() => setSheet('hint')}>
              <Icon name="bulb" /> 힌트
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                if (edges.length && window.confirm('모든 연결을 지울까요?')) {
                  setEdges([]);
                  setSelEdge(null);
                }
              }}
            >
              <Icon name="reset" /> 초기화
            </button>
            <button className="btn primary grow" onClick={doGrade}>
              <Icon name="check" /> 채점하기
            </button>
          </div>
        ) : (
          <div className="actions">
            <button className="btn ghost" onClick={() => setSheet('result')}>
              결과
            </button>
            <button className="btn ghost" onClick={() => store.setSettings({ showLabels: !settings.showLabels })}>
              <Icon name="tag" /> {settings.showLabels ? '라벨 끄기' : '프로토콜'}
            </button>
            {phase === 'graded' ? (
              <button className="btn primary grow" onClick={reveal}>
                <Icon name="eye" /> 정답 보기
              </button>
            ) : (
              <button className="btn primary grow" onClick={newProblem}>
                새 문제 <Icon name="next" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 요구사항 */}
      <Sheet
        open={sheet === 'req'}
        onClose={() => setSheet(null)}
        title="요구사항"
        footer={
          <button className="btn primary block" onClick={() => setSheet(null)}>
            <Icon name="play" /> 연결 시작
          </button>
        }
      >
        <p className="lead">{problem.brief}</p>
        <ol className="req">
          {problem.requirements.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <div className="howto">
          <b>조작법</b> 장비 탭 → 다른 장비 탭 = 연결 · 같은 두 장비를 다시 탭하거나 선을 탭하면 삭제 · 장비는 끌어서 옮기고, 두 손가락으로 확대할 수 있습니다.
        </div>
        <div className="muted small">필요한 연결 수: {problem.edges.length}개</div>
      </Sheet>

      {/* 힌트 */}
      <Sheet open={sheet === 'hint'} onClose={() => setSheet(null)} title={`단계별 힌트 (사용 ${hints})`}>
        <div className="hint-step">
          <div className="hint-head">
            <span className="step">1</span> 흐름 원칙
          </div>
          {flowShown ? <p>{problem.flowHint}</p> : <button className="btn ghost block" onClick={showFlowHint}>원칙 보기</button>}
        </div>
        <div className="hint-step">
          <div className="hint-head">
            <span className="step">2</span> 연결이 부족한 장비 표시
          </div>
          {highlightOn ? (
            <p className="muted">보드에서 주황색으로 깜빡이는 장비에 아직 빠진 연결이 있습니다. ({highlight.size}개)</p>
          ) : (
            <button className="btn ghost block" onClick={showHighlight}>표시하기</button>
          )}
        </div>
        <div className="hint-step">
          <div className="hint-head">
            <span className="step">3</span> 빠진 연결 하나 알려주기
          </div>
          {hintEdges.map((e) => (
            <div className="hint-edge" key={edgeKey(e.a, e.b)}>
              <div className="he-top">
                <b>{name(e.a)}</b> ↔ <b>{name(e.b)}</b> <span className="rel-proto">{e.protocol}</span>
              </div>
              <div className="rel-reason">{e.reason}</div>
            </div>
          ))}
          <button className="btn ghost block" onClick={showEdgeHint}>
            {hintEdges.length ? '하나 더 알려주기' : '알려주기'}
          </button>
          {hintEdges.length > 0 && <p className="muted small">보드에 파란 점선으로 표시됩니다. 직접 탭해서 연결해 보세요.</p>}
        </div>
      </Sheet>

      {/* 결과 */}
      <Sheet open={sheet === 'result' && !!result} onClose={() => setSheet(null)} title={phase === 'revealed' ? '정답과 해설' : '채점 결과'}
        footer={
          phase === 'graded' ? (
            <div className="row-btns">
              <button className="btn ghost grow" onClick={() => setSheet(null)}>다시 수정</button>
              <button className="btn primary grow" onClick={reveal}>정답 보기</button>
            </div>
          ) : (
            <div className="row-btns">
              <button className="btn ghost grow" onClick={() => resetSession(ref)}>같은 문제 다시</button>
              <button className="btn primary grow" onClick={newProblem}>새 문제</button>
            </div>
          )
        }
      >
        {result && <ResultBody result={result} phase={phase} name={name} />}
      </Sheet>

      {/* 장비 정보 */}
      <Sheet open={sheet === 'node' && !!infoNode} onClose={() => setSheet(null)} title="장비 역할">
        {infoNode && (
          <>
            <ComponentDetail type={nodeById.get(infoNode)!.type} showRelations={false} />
            {phase === 'revealed' && (
              <>
                <h4>이 문제에서의 연결</h4>
                <div className="rel-list">
                  {problem.edges
                    .filter((e) => e.a === infoNode || e.b === infoNode)
                    .map((e) => (
                      <div className="rel" key={edgeKey(e.a, e.b)}>
                        <div className="rel-top">
                          <b>{name(e.a === infoNode ? e.b : e.a)}</b>
                          <span className="rel-proto">{e.protocol}</span>
                        </div>
                        <div className="rel-reason">{e.reason}</div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </>
        )}
      </Sheet>

      {/* 연결 해설 */}
      <Sheet open={sheet === 'edge' && !!selEdgeInfo} onClose={() => { setSheet(null); setSelEdge(null); }} title="연결 해설">
        {selEdgeInfo && (
          <div className="edge-explain">
            <div className="ee-pair">
              <b>{name(selEdgeInfo.a)}</b> ↔ <b>{name(selEdgeInfo.b)}</b>
            </div>
            {selEdgeInfo.ans ? (
              <>
                <div className={`verdict ${selEdgeInfo.isUser ? 'ok' : 'miss'}`}>{selEdgeInfo.isUser ? '정답 연결' : '빠진 연결'}</div>
                <div className="kv"><span>프로토콜</span><b>{selEdgeInfo.ans.protocol}</b></div>
                <p>{selEdgeInfo.ans.reason}</p>
              </>
            ) : (
              <>
                <div className="verdict bad">잘못된 연결</div>
                <p>{selEdgeInfo.wrong?.explain}</p>
              </>
            )}
            {phase === 'graded' && selEdgeInfo.isUser && (
              <button className="btn ghost block" onClick={deleteSelectedEdge}>
                <Icon name="trash" /> 이 연결 삭제하고 수정
              </button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

function ResultBody({ result, phase, name }: { result: GradeResult; phase: Phase; name(id: string): string }) {
  const msg = result.perfect ? '완벽해요! 모든 연결이 정확합니다.' : result.score >= 80 ? '거의 다 왔어요.' : result.score >= 50 ? '흐름은 잡았어요. 조금만 더!' : '다시 도전해 볼까요?';
  const deg = Math.round((result.score / 100) * 360);
  return (
    <div className="result">
      <div className="score-row">
        <div className="ring" style={{ background: `conic-gradient(var(--ring) ${deg}deg, var(--line) 0)` }}>
          <div className="ring-in">
            <b>{result.score}</b>
            <span>점</span>
          </div>
        </div>
        <div>
          <div className="score-msg">{msg}</div>
          <div className="counts">
            <span className="c ok">정답 {result.correct.length}</span>
            <span className="c bad">오답 {result.wrong.length}</span>
            <span className="c miss">누락 {result.missing.length}</span>
          </div>
        </div>
      </div>

      {result.wrong.length > 0 && (
        <section>
          <h4 className="bad">잘못된 연결</h4>
          {result.wrong.map((w) => (
            <div className="item bad" key={edgeKey(w.a, w.b)}>
              <div className="item-top">
                <b>{name(w.a)}</b> ↔ <b>{name(w.b)}</b>
              </div>
              <div className="item-body">{w.explain}</div>
            </div>
          ))}
        </section>
      )}

      {phase === 'graded' && result.missing.length > 0 && (
        <div className="tip">
          아직 빠진 연결이 <b>{result.missing.length}개</b> 있습니다. 보드로 돌아가 다시 생각해 보거나, 힌트를 써 보세요. 정답을 보면 빠진 연결과 이유가 공개됩니다.
        </div>
      )}

      {phase === 'revealed' && result.missing.length > 0 && (
        <section>
          <h4 className="miss">빠진 연결 (주황 점선)</h4>
          {result.missing.map((e) => (
            <div className="item miss" key={edgeKey(e.a, e.b)}>
              <div className="item-top">
                <b>{name(e.a)}</b> ↔ <b>{name(e.b)}</b> <span className="rel-proto">{e.protocol}</span>
              </div>
              <div className="item-body">{e.reason}</div>
            </div>
          ))}
        </section>
      )}

      {result.correct.length > 0 && (
        <details open={phase === 'revealed' && result.missing.length === 0}>
          <summary>
            <h4 className="ok">맞은 연결 {result.correct.length}개 · 해설 보기</h4>
          </summary>
          {result.correct.map((e) => (
            <div className="item ok" key={edgeKey(e.a, e.b)}>
              <div className="item-top">
                <b>{name(e.a)}</b> ↔ <b>{name(e.b)}</b> <span className="rel-proto">{e.protocol}</span>
              </div>
              <div className="item-body">{e.reason}</div>
            </div>
          ))}
        </details>
      )}
      <p className="muted small">보드의 선을 탭하면 연결별 해설을, 정답 공개 후 장비를 탭하면 역할을 볼 수 있습니다.</p>
    </div>
  );
}
