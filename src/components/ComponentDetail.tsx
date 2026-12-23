import { CATEGORY_LABEL, getComponent } from '../data/components';
import { relationsOf } from '../data/relations';

export function ComponentDetail({ type, showRelations = true }: { type: string; showRelations?: boolean }) {
  const c = getComponent(type);
  const rels = showRelations ? relationsOf(type) : [];
  return (
    <div className="cdetail">
      <div className="cdetail-head">
        <div className={`badge cat-${c.category}`}>{c.short}</div>
        <div>
          <div className="cdetail-name">{c.name}</div>
          <div className="muted small">{CATEGORY_LABEL[c.category]} · {c.placement}</div>
        </div>
      </div>
      <p className="lead">{c.summary}</p>

      <h4>주요 역할</h4>
      <ul className="dots">
        {c.roles.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>

      <h4>프로토콜 / 포트</h4>
      <div className="proto-table">
        {c.protocols.map((p) => (
          <div className="proto-row" key={p.name}>
            <div className="proto-name">{p.name}</div>
            {p.port && <div className="proto-port">{p.port}</div>}
            {p.desc && <div className="proto-desc">{p.desc}</div>}
          </div>
        ))}
      </div>

      {c.tips.length > 0 && (
        <>
          <h4>포인트</h4>
          {c.tips.map((t) => (
            <div className="tip" key={t}>
              {t}
            </div>
          ))}
        </>
      )}

      {rels.length > 0 && (
        <>
          <h4>자주 연결되는 장비</h4>
          <div className="rel-list">
            {rels.map((r) => (
              <div className="rel" key={r.other}>
                <div className="rel-top">
                  <span className={`chip cat-${getComponent(r.other).category}`}>{getComponent(r.other).name}</span>
                  <span className="rel-proto">{r.protocol}</span>
                </div>
                <div className="rel-reason">{r.reason}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
