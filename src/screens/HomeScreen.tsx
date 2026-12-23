import { useState, type CSSProperties } from 'react';
import { DIFF_LABEL, Icon, Segmented } from '../components/ui';
import { freshRef, randomScenarioId, SCENARIOS } from '../engine/generator';
import type { Difficulty, ProblemRef } from '../engine/types';
import { store, streakDays, THEMES, useStore } from '../store/storage';

export function HomeScreen({ onStart, onReview }: { onStart(ref: ProblemRef): void; onReview(): void }) {
  const { settings, attempts } = useStore();
  const d = settings.difficulty;
  const today = attempts.filter((a) => new Date(a.date).toDateString() === new Date().toDateString()).length;
  const review = new Set(attempts.filter((a) => !a.resolved).map((a) => a.key)).size;
  const streak = streakDays(attempts);
  const [themeOpen, setThemeOpen] = useState(false);

  const start = (scenarioId: string) => onStart(freshRef(scenarioId, d, store.get().recent));
  const random = () => start(randomScenarioId(store.get().recent));

  return (
    <div className="screen">
      <header className="hero">
        <div className="brand">
          <div className="logo">
            <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden>
              <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M16 7v8M16 15L8 23M16 15l8 8" />
              </g>
              <g fill="currentColor">
                <circle cx="16" cy="6" r="3.4" />
                <circle cx="8" cy="24" r="3.4" />
                <circle cx="24" cy="24" r="3.4" />
              </g>
            </svg>
          </div>
          <div>
            <h1>Infra Lab</h1>
            <p className="muted">연결하며 이해하는 인프라 구성도</p>
          </div>
          <div className="theme-pick">
            <button className={`icon-btn${themeOpen ? ' on' : ''}`} onClick={() => setThemeOpen((v) => !v)} aria-label="테마 색상">
              <Icon name="palette" />
            </button>
            {themeOpen && (
              <>
                <div className="theme-backdrop" onClick={() => setThemeOpen(false)} />
                <div className="theme-pop">
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      className={`theme-dot${settings.theme === t.id ? ' on' : ''}`}
                      style={{ '--sw': t.color } as CSSProperties}
                      onClick={() => {
                        store.setSettings({ theme: t.id });
                        setThemeOpen(false);
                      }}
                      aria-label={`${t.label} 테마`}
                    >
                      <i />
                      {t.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="stats-mini">
          <div><b>{today}</b><span>오늘</span></div>
          <div><b>{streak}</b><span>연속일</span></div>
          <button onClick={onReview}><b>{review}</b><span>복습</span></button>
        </div>
      </header>

      <section className="card">
        <div className="card-label">난이도</div>
        <Segmented<Difficulty>
          value={d}
          onChange={(v) => store.setSettings({ difficulty: v })}
          options={(['easy', 'normal', 'hard'] as const).map((v) => ({ value: v, label: DIFF_LABEL[v] }))}
        />
        <div className="card-label mt">장비 배치</div>
        <Segmented
          value={settings.layout}
          onChange={(v) => store.setSettings({ layout: v })}
          options={[
            { value: 'layered', label: '계층형 (구역 표시)' },
            { value: 'shuffled', label: '섞기 (실전)' },
          ]}
        />
      </section>

      <button className="btn primary block big" onClick={random}>
        <Icon name="shuffle" /> 랜덤 문제 시작
      </button>

      <div className="section-title">시나리오 선택</div>
      <div className="scenario-list">
        {SCENARIOS.map((s) => {
          const mine = attempts.filter((a) => a.ref.scenarioId === s.id);
          const avg = mine.length ? Math.round(mine.reduce((x, a) => x + a.firstScore, 0) / mine.length) : null;
          return (
            <button key={s.id} className="scenario" onClick={() => start(s.id)}>
              <div className={`sc-icon sc-${s.id}`}>{s.icon}</div>
              <div className="sc-body">
                <div className="sc-title">{s.title}</div>
                <div className="sc-desc">{s.desc}</div>
              </div>
              <div className="sc-meta">{avg !== null ? <><b>{avg}</b><span>평균</span></> : <span className="muted">새로움</span>}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
