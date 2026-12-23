import { useMemo, useState } from 'react';
import { ComponentDetail } from '../components/ComponentDetail';
import { Icon, Segmented, Sheet } from '../components/ui';
import { CATEGORY_LABEL, COMPONENTS, getComponent } from '../data/components';
import type { Category, ComponentInfo } from '../engine/types';
import { store, useStore } from '../store/storage';

type Tab = 'dict' | 'principle' | 'quiz';

export function LearnScreen() {
  const [tab, setTab] = useState<Tab>('dict');
  return (
    <div className="screen">
      <header className="page-head">
        <h2>학습</h2>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'dict', label: '장비 사전' },
            { value: 'principle', label: '연결 원리' },
            { value: 'quiz', label: '퀴즈' },
          ]}
        />
      </header>
      {tab === 'dict' && <Dictionary />}
      {tab === 'principle' && <Principles />}
      {tab === 'quiz' && <Quiz />}
    </div>
  );
}

function Dictionary() {
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = COMPONENTS.filter(
    (c) => (cat === 'all' || c.category === cat) && (!q || `${c.name}${c.short}${c.summary}${c.protocols.map((p) => p.name + p.port).join()}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <>
      <input className="search" placeholder="장비·프로토콜·포트 검색 (예: 443, LDAP)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        {(['all', 'network', 'security', 'server', 'client', 'cloud'] as const).map((c) => (
          <button key={c} className={`chip-filter${cat === c ? ' on' : ''}`} onClick={() => setCat(c)}>
            {c === 'all' ? '전체' : CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      <div className="dict">
        {list.map((c) => (
          <button key={c.id} className="dict-item" onClick={() => setOpen(c.id)}>
            <div className={`badge cat-${c.category}`}>{c.short}</div>
            <div className="di-body">
              <div className="di-name">{c.name}</div>
              <div className="di-sum">{c.summary}</div>
            </div>
            <Icon name="next" size={16} />
          </button>
        ))}
        {!list.length && <p className="muted center">검색 결과가 없습니다.</p>}
      </div>
      <Sheet open={!!open} onClose={() => setOpen(null)} title="장비 상세">
        {open && <ComponentDetail type={open} />}
      </Sheet>
    </>
  );
}

const FLOWS: { title: string; chain: string[]; note: string }[] = [
  {
    title: '온프레미스 웹 서비스 표준 흐름',
    chain: ['user', 'internet', 'router', 'ddos', 'fw', 'ips', 'waf', 'lb', 'web', 'was', 'db'],
    note: '바깥 → 안쪽. 보안 장비는 "넓고 빠르게 거르는 것 → 정밀하게 보는 것" 순서입니다.',
  },
  {
    title: 'AWS 웹 서비스 흐름',
    chain: ['user', 'cf', 'igw', 'alb', 'ec2', 'rds'],
    note: '외부와 맞닿는 리소스(ALB, NAT, Bastion)는 퍼블릭 서브넷에, 서버·DB는 프라이빗 서브넷에 둡니다.',
  },
  {
    title: '사내망 액세스 계층',
    chain: ['pc', 'l2', 'l3', 'fw', 'router', 'internet'],
    note: '단말 → 액세스 스위치 → 코어 스위치 → 방화벽 → 라우터 순서로 바깥으로 나갑니다.',
  },
];

const PRINCIPLES: { t: string; d: string }[] = [
  { t: '심층 방어 (Defense in Depth)', d: '한 장비가 뚫려도 다음 장비가 막도록 보안 장비를 여러 겹으로 둡니다. 방화벽은 포트, IPS는 패킷 내용, WAF는 웹 요청을 봅니다.' },
  { t: '3-Tier 아키텍처', d: 'Web(표현) → WAS(로직) → DB(데이터). 각 계층은 바로 옆 계층과만 통신해, 웹 서버가 뚫려도 DB에는 바로 닿지 않게 합니다. Web(DMZ)과 WAS(서버팜)처럼 구역이 다르면 그 사이에 내부 방화벽을 둡니다.' },
  { t: 'DMZ (완충 구역)', d: '외부에 공개해야 하는 서버(Web·DNS·Mail·VPN)를 내부망과 분리한 구역입니다. DMZ ↔ 내부망 통신도 반드시 방화벽을 거칩니다.' },
  { t: '분산 장비는 대상 바로 앞', d: 'L4/ALB는 부하를 나눌 서버들 바로 앞에 둡니다. Web과 WAS가 모두 여러 대라면 그 사이에도 L4를 둡니다.' },
  { t: '이중화 (HA)', d: '같은 장비 2대를 두고 앞뒤 장비와 각각 연결합니다. 두 장비끼리는 상태 동기화 링크(Heartbeat)로 연결해, 한 대가 죽어도 서비스가 이어지게 합니다.' },
  { t: 'Out-of-band 장비', d: 'NAC·SIEM처럼 감시·수집만 하는 장비는 트래픽 경로 한가운데가 아니라 코어 스위치 옆에 붙입니다.' },
  { t: '물리 연결 vs 논리 연결', d: 'VPN 터널은 논리 연결입니다. 물리 선은 인터넷 → 라우터 → 방화벽을 그대로 따르고, 그 위에 암호화 터널이 만들어집니다.' },
  { t: '기본 차단, 필요한 것만 허용', d: '방화벽·보안 그룹은 모두 막은 상태에서 필요한 포트만 엽니다. 예: DB 보안 그룹은 WAS/EC2 보안 그룹의 3306만 허용.' },
];

function Principles() {
  return (
    <>
      {FLOWS.map((f) => (
        <section className="card" key={f.title}>
          <div className="card-label">{f.title}</div>
          <div className="flow">
            {f.chain.map((t, i) => {
              const c = getComponent(t);
              return (
                <span className="flow-item" key={t}>
                  <span className={`chip cat-${c.category}`}>{c.short}</span>
                  {i < f.chain.length - 1 && <span className="flow-arrow">→</span>}
                </span>
              );
            })}
          </div>
          <p className="muted small">{f.note}</p>
        </section>
      ))}
      {PRINCIPLES.map((p) => (
        <section className="card" key={p.t}>
          <div className="pr-title">{p.t}</div>
          <p className="pr-body">{p.d}</p>
        </section>
      ))}
    </>
  );
}

interface Q {
  prompt: string;
  sub?: string;
  options: string[];
  answer: number;
  explain: string;
}

function makeQuestion(): Q {
  const pool = COMPONENTS;
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const kind = pick(['role', 'port', 'placement'] as const);
  const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const distract = (c: ComponentInfo, n = 3) => {
    const same = shuffle(pool.filter((x) => x.id !== c.id && x.category === c.category));
    const other = shuffle(pool.filter((x) => x.id !== c.id && x.category !== c.category));
    return [...same, ...other].slice(0, n);
  };
  if (kind === 'port') {
    const withPort = pool.filter((c) => c.protocols.some((p) => p.port));
    const c = pick(withPort);
    const p = pick(c.protocols.filter((x) => x.port));
    const opts = shuffle([c, ...distract(c)]);
    return {
      prompt: `${p.name} (${p.port})를 주로 사용하는 장비는?`,
      sub: p.desc || undefined,
      options: opts.map((o) => o.name),
      answer: opts.indexOf(c),
      explain: `${c.name}: ${c.summary}`,
    };
  }
  const c = pick(pool);
  const opts = shuffle([c, ...distract(c)]);
  if (kind === 'placement')
    return {
      prompt: '다음 위치에 배치하는 장비는?',
      sub: c.placement + ' — ' + c.roles[0],
      options: opts.map((o) => o.name),
      answer: opts.indexOf(c),
      explain: `${c.name}: ${c.tips[0] ?? c.summary}`,
    };
  return {
    prompt: '다음 역할을 하는 장비는?',
    sub: c.summary,
    options: opts.map((o) => o.name),
    answer: opts.indexOf(c),
    explain: `${c.name}의 주요 역할: ${c.roles.join(' / ')}`,
  };
}

function Quiz() {
  const { quiz } = useStore();
  const [q, setQ] = useState<Q>(() => makeQuestion());
  const [chosen, setChosen] = useState<number | null>(null);
  const [session, setSession] = useState({ ok: 0, n: 0 });
  const rate = useMemo(() => (quiz.total ? Math.round((quiz.correct / quiz.total) * 100) : 0), [quiz]);

  const choose = (i: number) => {
    if (chosen !== null) return;
    setChosen(i);
    const ok = i === q.answer;
    store.addQuiz(ok);
    setSession((s) => ({ ok: s.ok + (ok ? 1 : 0), n: s.n + 1 }));
  };
  const next = () => {
    setQ(makeQuestion());
    setChosen(null);
  };
  return (
    <section className="card quiz">
      <div className="quiz-meta muted small">
        이번 세션 {session.ok}/{session.n} · 누적 정답률 {rate}% ({quiz.total}문제)
      </div>
      <div className="quiz-q">{q.prompt}</div>
      {q.sub && <div className="quiz-sub">{q.sub}</div>}
      <div className="quiz-opts">
        {q.options.map((o, i) => (
          <button
            key={o}
            className={`quiz-opt${chosen !== null && i === q.answer ? ' right' : ''}${chosen === i && i !== q.answer ? ' wrong' : ''}`}
            onClick={() => choose(i)}
          >
            {o}
          </button>
        ))}
      </div>
      {chosen !== null && (
        <>
          <div className={`tip ${chosen === q.answer ? '' : 'warn'}`}>
            <b>{chosen === q.answer ? '정답!' : '오답'}</b> {q.explain}
          </div>
          <button className="btn primary block" onClick={next}>
            다음 문제 <Icon name="next" />
          </button>
        </>
      )}
    </section>
  );
}
