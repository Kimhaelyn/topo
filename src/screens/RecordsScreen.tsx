import { useEffect, useRef, useState } from 'react';
import { DIFF_LABEL, Icon, Sheet } from '../components/ui';
import { getComponent } from '../data/components';
import { relationFor } from '../data/relations';
import { SCENARIOS } from '../engine/generator';
import type { ProblemRef } from '../engine/types';
import { store, streakDays, useStore, type Attempt } from '../store/storage';

function fmt(ts: number) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function RecordsScreen({ onRetry, onView, focusReview }: { onRetry(ref: ProblemRef): void; onView(a: Attempt): void; focusReview?: boolean }) {
  const data = useStore();
  const { attempts, weak } = data;
  const [pair, setPair] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  const avg = attempts.length ? Math.round(attempts.reduce((x, a) => x + a.firstScore, 0) / attempts.length) : 0;
  const perfect = attempts.filter((a) => a.firstScore === 100).length;

  // latest unresolved attempt per problem key
  const reviewMap = new Map<string, Attempt>();
  for (const a of attempts) if (!a.resolved && !reviewMap.has(a.key)) reviewMap.set(a.key, a);
  const review = [...reviewMap.values()];

  const weakList = Object.entries(weak)
    .map(([k, v]) => ({ k, n: v.miss + v.wrong, ...v }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);

  const byScenario = SCENARIOS.map((s) => {
    const m = attempts.filter((a) => a.ref.scenarioId === s.id);
    return { s, n: m.length, avg: m.length ? Math.round(m.reduce((x, a) => x + a.firstScore, 0) / m.length) : 0 };
  });

  const exportData = async () => {
    const json = store.exportJSON();
    const file = new File([json], `infra-lab-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?(d: unknown): boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Infra Lab 백업' });
        return;
      } catch {
        /* cancelled */
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = async (f: File) => {
    try {
      store.importJSON(await f.text());
      alert('복원했습니다.');
    } catch (e) {
      alert(`복원 실패: ${(e as Error).message}`);
    }
  };

  useEffect(() => {
    if (focusReview) reviewRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [focusReview]);

  const [pa, pb] = pair ? pair.split('|') : ['', ''];

  return (
    <div className="screen">
      <header className="page-head">
        <h2>학습 기록</h2>
      </header>

      <div className="stat-grid">
        <div className="stat"><b>{attempts.length}</b><span>총 풀이</span></div>
        <div className="stat"><b>{avg}</b><span>평균(첫 채점)</span></div>
        <div className="stat"><b>{perfect}</b><span>한 번에 만점</span></div>
        <div className="stat"><b>{streakDays(attempts)}</b><span>연속 학습일</span></div>
      </div>

      <section className="card">
        <div className="card-label">시나리오별 평균 점수</div>
        {byScenario.map(({ s, n, avg }) => (
          <div className="bar-row" key={s.id}>
            <div className="bar-name">{s.title}</div>
            <div className="bar"><div className="bar-fill" style={{ width: `${avg}%` }} /></div>
            <div className="bar-val">{n ? avg : '–'}</div>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="card-label">취약한 연결 Top</div>
        {weakList.length === 0 && <p className="muted small">아직 데이터가 없습니다. 문제를 풀면 자주 틀리는 연결이 여기 쌓입니다.</p>}
        {weakList.map((w) => {
          const [a, b] = w.k.split('|');
          return (
            <button className="weak" key={w.k} onClick={() => setPair(w.k)}>
              <span className={`chip cat-${getComponent(a).category}`}>{getComponent(a).short}</span>
              <span className="muted">↔</span>
              <span className={`chip cat-${getComponent(b).category}`}>{getComponent(b).short}</span>
              <span className="weak-name">{getComponent(a).name} – {getComponent(b).name}</span>
              <span className="weak-n">누락 {w.miss} · 오답 {w.wrong}</span>
            </button>
          );
        })}
      </section>

      <section className="card" ref={reviewRef}>
        <div className="card-label">오답 노트 ({review.length})</div>
        {review.length === 0 && <p className="muted small">복습할 문제가 없습니다. 만점을 받으면 오답 노트에서 빠집니다.</p>}
        {review.map((a) => (
          <div className="att" key={a.id}>
            <div className="att-body">
              <div className="att-title">{a.title} <span className={`diff d-${a.ref.difficulty}`}>{DIFF_LABEL[a.ref.difficulty]}</span></div>
              <div className="muted small">{fmt(a.date)} · 첫 채점 {a.firstScore}점{a.revealed ? ' · 정답 확인함' : ''}</div>
            </div>
            <button className="chip-btn primary" onClick={() => onRetry(a.ref)}>다시 풀기</button>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="card-label">최근 풀이</div>
        {attempts.length > 0 && <p className="muted small">항목을 누르면 내가 연결한 구성도를 다시 볼 수 있습니다.</p>}
        {attempts.slice(0, showAll ? 100 : 15).map((a) => (
          <button className="att att-btn" key={a.id} onClick={() => a.firstEdges && onView(a)} disabled={!a.firstEdges}>
            <div className="att-body">
              <div className="att-title">{a.title} <span className={`diff d-${a.ref.difficulty}`}>{DIFF_LABEL[a.ref.difficulty]}</span></div>
              <div className="muted small">{fmt(a.date)} · 힌트 {a.hints}{a.revealed ? ' · 정답 확인' : ''}</div>
            </div>
            <div className={`score-pill ${a.firstScore === 100 ? 'ok' : a.firstScore >= 70 ? 'mid' : 'low'}`}>{a.firstScore}</div>
            {a.firstEdges && <Icon name="next" size={18} />}
          </button>
        ))}
        {attempts.length > 15 && !showAll && (
          <button className="btn ghost block" onClick={() => setShowAll(true)}>더 보기 ({Math.min(attempts.length, 100) - 15}개)</button>
        )}
        {!attempts.length && <p className="muted small">아직 풀이 기록이 없습니다.</p>}
      </section>

      <section className="card">
        <div className="card-label">데이터</div>
        <p className="muted small">기록은 이 기기에만 저장됩니다. 가끔 백업해 두세요.</p>
        <div className="row-btns">
          <button className="btn ghost grow" onClick={exportData}><Icon name="download" /> 백업</button>
          <button className="btn ghost grow" onClick={() => fileRef.current?.click()}><Icon name="upload" /> 복원</button>
          <button className="btn ghost grow danger" onClick={() => window.confirm('모든 기록을 지울까요?') && store.reset()}><Icon name="trash" /> 초기화</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
      </section>

      <Sheet open={!!pair} onClose={() => setPair(null)} title="연결 해설">
        {pair && (
          <div className="edge-explain">
            <div className="ee-pair"><b>{getComponent(pa).name}</b> ↔ <b>{getComponent(pb).name}</b></div>
            <div className="kv"><span>프로토콜</span><b>{relationFor(pa, pb).protocol}</b></div>
            <p>{relationFor(pa, pb).reason}</p>
          </div>
        )}
      </Sheet>
    </div>
  );
}
