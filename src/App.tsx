import { useEffect, useState } from 'react';
import { Icon } from './components/ui';
import type { ProblemRef } from './engine/types';
import { HomeScreen } from './screens/HomeScreen';
import { LearnScreen } from './screens/LearnScreen';
import { PlayScreen } from './screens/PlayScreen';
import { AttemptScreen } from './screens/AttemptScreen';
import type { Attempt } from './store/storage';
import { RecordsScreen } from './screens/RecordsScreen';

type Tab = 'home' | 'learn' | 'records';

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [play, setPlay] = useState<{ ref: ProblemRef; n: number } | null>(null);
  const [focusReview, setFocusReview] = useState(false);
  const [replay, setReplay] = useState<Attempt | null>(null);
  // the page scrolls as a whole now: start each tab at the top
  useEffect(() => {
    if (!focusReview) window.scrollTo(0, 0);
  }, [tab, play, replay, focusReview]);

  const start = (ref: ProblemRef) => {
    setReplay(null);
    setPlay({ ref, n: Date.now() });
  };

  if (play) return <PlayScreen key={play.n} initial={play.ref} onExit={() => setPlay(null)} />;
  if (replay) return <AttemptScreen attempt={replay} onExit={() => setReplay(null)} onRetry={start} />;

  return (
    <div className="app">
      <main className="main">
        {tab === 'home' && (
          <HomeScreen
            onStart={start}
            onReview={() => {
              setFocusReview(true);
              setTab('records');
            }}
          />
        )}
        {tab === 'learn' && <LearnScreen />}
        {tab === 'records' && <RecordsScreen onRetry={start} onView={setReplay} focusReview={focusReview} />}
      </main>
      <nav className="tabbar">
        {(
          [
            ['home', 'play', '문제'],
            ['learn', 'book', '학습'],
            ['records', 'chart', '기록'],
          ] as const
        ).map(([id, icon, label]) => (
          <button
            key={id}
            className={tab === id ? 'on' : ''}
            onClick={() => {
              setFocusReview(false);
              setTab(id);
            }}
          >
            <Icon name={icon} size={22} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
