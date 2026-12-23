import { getComponent } from '../data/components';
import { relationFor, type Relation } from '../data/relations';
import { createRng, randomSeed, type Rng } from './rng';
import type { Difficulty, Problem, ProblemEdge, ProblemNode, ProblemRef, Zone, ZoneTone } from './types';

class Builder {
  nodes: ProblemNode[] = [];
  edges: ProblemEdge[] = [];
  zones: Zone[] = [];
  req: string[] = [];
  private count: Record<string, number> = {};
  private types = new Map<string, string>();

  add(type: string, x: number, y: number, label?: string): string {
    getComponent(type); // validate
    const n = (this.count[type] = (this.count[type] ?? 0) + 1);
    const id = `${type}-${n}`;
    this.types.set(id, type);
    this.nodes.push({ id, type, label: label ?? getComponent(type).name, x, y });
    return id;
  }

  /** place several of the same type evenly around cx */
  row(type: string, n: number, cx: number, y: number, labelFn?: (i: number) => string, gap = 1.1): string[] {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * gap;
      ids.push(this.add(type, x, y, labelFn ? labelFn(i) : undefined));
    }
    return ids;
  }

  link(a: string, b: string, override?: Partial<Relation>) {
    const rel = relationFor(this.types.get(a)!, this.types.get(b)!);
    this.edges.push({ a, b, protocol: override?.protocol ?? rel.protocol, reason: override?.reason ?? rel.reason });
  }

  /** connect every prev to every next; returns next */
  chain(prev: string[], next: string[], override?: Partial<Relation>): string[] {
    for (const p of prev) for (const n of next) this.link(p, n, override);
    return next;
  }

  zone(label: string, tone: ZoneTone, ids: string[]) {
    this.zones.push({ id: `zone-${this.zones.length}`, label, tone, nodeIds: ids });
  }

  need(text: string) {
    this.req.push(text);
  }
}

const num = (base: string) => (i: number) => `${base} #${i + 1}`;

interface BuildOut {
  brief: string;
  flowHint: string;
}

export interface Scenario {
  id: string;
  title: string;
  icon: string;
  desc: string;
  build(r: Rng, d: Difficulty, b: Builder): BuildOut;
}

// ───────────────────────── 1. 웹 서비스 ─────────────────────────
const web: Scenario = {
  id: 'web',
  title: '웹 서비스 구성',
  icon: 'WEB',
  desc: '보안 장비 체인과 Web-WAS-DB 3-Tier',
  build(r, d, b) {
    const easy = d === 'easy';
    const hard = d === 'hard';
    const o = {
      ddos: hard && r.chance(0.6),
      fwHA: hard && r.chance(0.5),
      ips: false,
      waf: easy ? r.chance(0.5) : hard ? true : r.chance(0.8),
      lb: easy ? r.chance(0.5) : true,
      lbHA: false,
      webN: 1,
      wasN: 1,
      dbHA: false,
      backup: false,
    };
    o.ips = easy ? !o.waf && r.chance(0.4) : hard ? true : r.chance(0.6);
    o.ddos = hard ? r.chance(0.6) : d === 'normal' && r.chance(0.3);
    o.lbHA = hard && !o.fwHA;
    if (o.lb) o.webN = hard && !o.lbHA ? r.pick([2, 3]) : 2;
    o.wasN = o.webN >= 2 && !easy ? (hard ? 2 : r.pick([1, 2])) : 1;
    o.dbHA = hard ? r.chance(0.7) : !easy && r.chance(0.4);
    o.backup = hard ? !o.dbHA || r.chance(0.5) : r.chance(0.3);

    let y = 0;
    const user = b.add('user', 0, y++);
    const inet = b.add('internet', 0, y++);
    b.link(user, inet);
    const rt = b.add('router', 0, y++);
    b.link(inet, rt);
    b.need('외부 사용자는 인터넷을 거쳐 회사 웹 서비스에 접속합니다.');
    let prev = [rt];

    if (o.ddos) {
      prev = b.chain(prev, [b.add('ddos', 0, y++)]);
      b.need('대규모 DDoS 트래픽은 방화벽에 도달하기 전에 완화해야 합니다.');
    }
    if (o.fwHA) {
      const fws = b.row('fw', 2, 0, y++, num('방화벽'), 1.5);
      prev = b.chain(prev, fws);
      b.link(fws[0], fws[1]);
      b.need('방화벽은 2대로 Active-Standby 이중화합니다. 두 장비 모두 앞뒤 장비와 연결하고, 두 방화벽끼리는 HA(세션 동기화) 링크로 연결합니다.');
    } else {
      prev = b.chain(prev, [b.add('fw', 0, y++)]);
      b.need('방화벽으로 외부에서 들어오는 포트를 통제합니다.');
    }
    if (o.ips) {
      prev = b.chain(prev, [b.add('ips', 0, y++)]);
      b.need('허용된 트래픽 안의 침입 시도를 인라인으로 탐지·차단합니다.');
    }
    if (o.waf) {
      prev = b.chain(prev, [b.add('waf', 0, y++)]);
      b.need('웹 서버 앞단에서 SQL Injection·XSS 같은 웹 공격을 차단합니다.');
    }
    const dmz: string[] = [];
    if (o.lb) {
      if (o.lbHA) {
        const lbs = b.row('lb', 2, 0, y++, num('L4'), 1.5);
        prev = b.chain(prev, lbs);
        b.link(lbs[0], lbs[1]);
        dmz.push(...lbs);
        b.need('L4 스위치도 2대로 이중화합니다(두 L4는 서로 동기화 링크, 각각 모든 웹 서버와 연결).');
      } else {
        const lb = b.add('lb', 0, y++);
        prev = b.chain(prev, [lb]);
        dmz.push(lb);
      }
      b.need(`웹 서버 ${o.webN}대로 부하를 분산합니다.`);
    }
    const webs = b.row('web', o.webN, 0, y++, o.webN > 1 ? num('Web') : undefined, 1.25);
    prev = b.chain(prev, webs);
    dmz.push(...webs);

    const inner: string[] = [];
    if (!easy) {
      const ifw = b.add('fw', 0, y++, '내부 방화벽');
      prev = b.chain(prev, [ifw], { protocol: 'HTTP/AJP (8080·8009)', reason: 'DMZ의 웹 서버가 서버팜의 WAS를 호출하는 트래픽은 내부 방화벽을 거칩니다. 웹 서버가 해킹당해도 내부 방화벽이 허용한 포트로만 안쪽에 닿을 수 있습니다.' });
      b.need('DMZ(웹)와 서버팜(WAS·DB) 사이에는 내부 방화벽을 둡니다. 구역이 다르면 방화벽을 거칩니다.');
    }
    if (o.wasN > 1) {
      const ilb = b.add('lb', 0, y++, '내부 L4');
      prev = b.chain(prev, [ilb], easy ? undefined : { reason: '내부 방화벽을 통과한 요청을 내부 L4가 WAS들로 나눠 보냅니다.' });
      inner.push(ilb);
      b.need('WAS도 2대이며, 웹 서버와 WAS 사이에도 부하 분산 장비를 둡니다.');
    }
    const wass = b.row('was', o.wasN, 0, y++, o.wasN > 1 ? num('WAS') : undefined, 1.25);
    prev = b.chain(prev, wass, !easy && o.wasN === 1 ? { protocol: 'HTTP/AJP (8080·8009)', reason: '내부 방화벽은 DMZ에서 들어오는 요청 중 WAS 서비스 포트만 허용해 서버팜으로 전달합니다.' } : undefined);
    inner.push(...wass);
    b.need('동적 요청(로그인·주문)은 WAS가 처리합니다.');

    if (o.dbHA) {
      const p = b.add('db', -0.75, y, 'DB (Primary)');
      const s = b.add('db', 0.75, y++, 'DB (Standby)');
      b.chain(prev, [p]);
      b.link(p, s);
      inner.push(p, s);
      b.need('DB는 WAS에서만 접근하며, Primary-Standby로 복제 구성합니다(WAS는 Primary에 연결).');
      if (o.backup) {
        const bk = b.add('backup', -0.75, y++);
        b.link(p, bk);
        inner.push(bk);
      }
    } else {
      const db = b.add('db', 0, y);
      b.chain(prev, [db]);
      inner.push(db);
      b.need('DB는 WAS에서만 접근할 수 있도록 가장 안쪽에 둡니다.');
      if (o.backup) {
        const bk = b.add('backup', 1.3, y);
        b.link(db, bk);
        inner.push(bk);
      }
      y++;
    }
    if (o.backup) b.need('DB 데이터는 백업 서버로 정기 백업합니다.');

    b.zone('외부망', 'external', [user, inet]);
    b.zone(o.lb ? 'DMZ (웹 영역)' : 'DMZ', 'dmz', dmz);
    b.zone('내부망 (서버팜)', 'internal', inner);
    return {
      brief: '외부 고객에게 웹 서비스를 제공하는 구성도를 완성하세요.',
      flowHint:
        `트래픽은 바깥 → 안쪽으로 흐릅니다. 보안 장비는 "넓고 빠르게 거르는 장비 → 정밀하게 보는 장비" 순서(Anti-DDoS → 방화벽 → IPS → WAF)로, 분산 장비(L4)는 분산 대상 서버 바로 앞에, 서버는 Web → WAS → DB(3-Tier) 순서로 연결합니다.${easy ? ' (쉬움 단계는 Web → WAS를 바로 잇지만, 실무에서는 DMZ와 서버팜 사이에 방화벽이 한 번 더 있습니다. 보통 단계부터 내부 방화벽이 나옵니다.)' : ' DMZ(Web)와 서버팜(WAS) 사이는 내부 방화벽을 거칩니다.'}`,
    };
  },
};

// ───────────────────────── 2. DMZ ─────────────────────────
const dmz: Scenario = {
  id: 'dmz',
  title: 'DMZ와 내부망 분리',
  icon: 'DMZ',
  desc: '공개 서버와 내부 자원을 구역으로 분리',
  build(r, d, b) {
    let y = 0;
    const user = b.add('user', 0, y++);
    const inet = b.add('internet', 0, y++);
    b.link(user, inet);
    const rt = b.add('router', 0, y++);
    b.link(inet, rt);
    let prev = [rt];
    const pubTypes = ['web', 'dns', 'mail'] as const;
    const dmzRel = { reason: '방화벽의 DMZ 인터페이스를 DMZ 스위치에 연결합니다. 외부 공개 서버는 이 스위치에 모입니다.' };
    const inRel = { reason: '방화벽의 내부(Inside) 인터페이스를 내부망 스위치에 연결합니다. DMZ와 내부망은 방화벽을 경유해서만 통신합니다.' };

    if (d === 'easy') {
      const fw = b.add('fw', 0, y++);
      b.chain(prev, [fw]);
      const pub = r.sample(pubTypes, r.pick([1, 2]));
      const dz: string[] = [];
      if (pub.length === 1) {
        const s = b.add(pub[0], -1.1, y);
        b.link(fw, s);
        dz.push(s);
      } else {
        const sw = b.add('l2', -1.1, y, 'DMZ 스위치');
        b.link(fw, sw, dmzRel);
        dz.push(sw, ...pub.map((t, i) => b.add(t, -1.6 + i, y + 1)));
        dz.slice(1).forEach((s) => b.link(sw, s));
      }
      const isw = b.add('l2', 1.1, y, '내부 스위치');
      b.link(fw, isw, inRel);
      const pcN = r.pick([1, 2]);
      const pcs = b.row('pc', pcN, 1.1, y + 1, pcN > 1 ? num('PC') : undefined, 1.0);
      b.chain([isw], pcs);
      b.need(`외부에 공개할 서버(${pub.map((t) => getComponent(t).name).join(', ')})는 DMZ에 둡니다.`);
      b.need('사내 PC는 내부망 스위치에 연결합니다.');
      b.need('방화벽 1대가 외부·DMZ·내부 3개 구역을 나눕니다(3-Leg 구조).');
      b.zone('외부망', 'external', [user, inet]);
      b.zone('DMZ', 'dmz', dz);
      b.zone('내부망', 'internal', [isw, ...pcs]);
    } else if (d === 'normal') {
      if (r.chance(0.4)) {
        prev = b.chain(prev, [b.add('ddos', 0, y++)]);
        b.need('대규모 DDoS 트래픽은 방화벽에 도달하기 전에 완화합니다.');
      }
      const fw = b.add('fw', 0, y++);
      b.chain(prev, [fw]);
      const pub = r.sample(pubTypes, r.pick([2, 3]));
      const sw = b.add('l2', -1.4, y, 'DMZ 스위치');
      b.link(fw, sw, dmzRel);
      const pubIds = pub.map((t, i) => b.add(t, -1.4 + (i - (pub.length - 1) / 2) * 1.0, y + 1));
      b.chain([sw], pubIds);
      const core = b.add('l3', 1.7, y, '코어 스위치');
      b.link(fw, core);
      const internalTypes = r.sample(['db', 'ad', 'file', 'backup'] as const, r.pick([1, 2, 3]));
      const isw = b.add('l2', 1.2, y + 1, '사무실 스위치');
      const srv = internalTypes.map((t, i) => b.add(t, 2.2 + i, y + 1));
      b.link(core, isw);
      b.chain([core], srv);
      const pcN = r.pick([1, 2]);
      const pcs = b.row('pc', pcN, 1.2, y + 2, pcN > 1 ? num('PC') : undefined, 1.0);
      b.chain([isw], pcs);
      b.need(`외부 공개 서버(${pub.map((t) => getComponent(t).name).join(', ')})는 DMZ 스위치에 모읍니다.`);
      b.need(`내부 서버(${internalTypes.map((t) => getComponent(t).name).join(', ')})와 사무실 스위치는 내부망 코어 스위치에 연결합니다.`);
      b.need('DMZ 서버가 내부 서버와 통신할 때도 반드시 방화벽을 거칩니다(직접 연결 금지).');
      b.zone('외부망', 'external', [user, inet]);
      b.zone('DMZ', 'dmz', [sw, ...pubIds]);
      b.zone('내부망', 'internal', [core, isw, ...srv, ...pcs]);
    } else {
      // dual firewall
      if (r.chance(0.5)) {
        prev = b.chain(prev, [b.add('ddos', 0, y++)]);
        b.need('DDoS 트래픽은 외부 방화벽 앞에서 완화합니다.');
      }
      const efw = b.add('fw', 0, y++, '외부 방화벽');
      b.chain(prev, [efw]);
      const sw = b.add('l2', 0, y++, 'DMZ 스위치');
      b.link(efw, sw, { reason: '외부 방화벽의 내부 쪽이 곧 DMZ입니다. DMZ 스위치에 공개 서버를 모읍니다.' });
      const pub = r.sample(pubTypes, r.pick([2, 3]));
      const pubIds = pub.map((t, i) => b.add(t, -2.1 + i * 1.0, y));
      b.chain([sw], pubIds);
      const ifw = b.add('fw', 1.5, y++, '내부 방화벽');
      b.link(sw, ifw, {
        protocol: 'Ethernet (구역 인터페이스)',
        reason: '이중 방화벽 구조에서는 DMZ 스위치 뒤에 내부 방화벽을 한 번 더 둡니다. DMZ가 뚫려도 내부망은 두 번째 방화벽이 지킵니다.',
      });
      const core = b.add('l3', 1.5, y++, '코어 스위치');
      b.link(ifw, core);
      const internalTypes = [...r.sample(['db', 'ad', 'file', 'backup'] as const, r.pick([1, 2])), ...r.sample(['nac', 'siem'] as const, r.pick([1, 2]))];
      const isw = b.add('l2', 0.3, y, '사무실 스위치');
      const srv = internalTypes.map((t, i) => b.add(t, 1.3 + i, y));
      b.link(core, isw);
      b.chain([core], srv);
      y++;
      const pcs = b.row('pc', 2, 0.3, y, num('PC'), 1.0);
      b.chain([isw], pcs);
      b.need('외부 방화벽과 내부 방화벽 2단 구조로 DMZ를 둡니다.');
      b.need(`DMZ에는 ${pub.map((t) => getComponent(t).name).join(', ')}를 둡니다.`);
      b.need(`내부망 코어 스위치에는 ${internalTypes.map((t) => getComponent(t).name).join(', ')}와 사무실 스위치를 연결합니다.`);
      if (internalTypes.includes('nac')) b.need('미인가 단말 접속을 막기 위해 NAC를 둡니다.');
      if (internalTypes.includes('siem')) b.need('보안 장비·서버의 로그를 SIEM으로 수집합니다.');
      b.zone('외부망', 'external', [user, inet]);
      b.zone('DMZ', 'dmz', [sw, ...pubIds]);
      b.zone('내부망', 'internal', [core, isw, ...srv, ...pcs]);
    }
    return {
      brief: '외부 공개 서버와 사내 자원을 구역(Zone)으로 분리하세요.',
      flowHint:
        'DMZ는 "외부에 공개해야 하지만 내부망과는 분리할 서버"를 두는 완충 구역입니다. 방화벽이 구역 사이를 통제하므로, 서로 다른 구역의 장비는 직접 연결하지 않고 항상 방화벽을 거칩니다. 단말·서버는 스위치에 모이고, 스위치가 상위 장비에 연결됩니다.',
    };
  },
};

// ───────────────────────── 3. VPN ─────────────────────────
const vpn: Scenario = {
  id: 'vpn',
  title: '원격 근무 VPN',
  icon: 'VPN',
  desc: 'SSL VPN, 인증 연동, 지사 IPsec',
  build(r, d, b) {
    const hard = d === 'hard';
    let y = 0;
    const remote = b.add('remote', hard ? 1.3 : 0, y++);
    const inet = b.add('internet', 0, y++);
    b.link(remote, inet);
    const rt = b.add('router', 0, y++);
    b.link(inet, rt);
    let prev = [rt];
    if (d !== 'easy' && r.chance(0.4)) {
      prev = b.chain(prev, [b.add('ddos', 0, y++)]);
      b.need('VPN 장비를 노리는 DDoS 트래픽을 방화벽 앞에서 완화합니다.');
    }
    const fw = b.add('fw', 0, y++);
    b.chain(prev, [fw]);
    const vpnId = b.add('vpn', -1.2, y, 'SSL VPN');
    b.link(fw, vpnId);
    const core = b.add('l3', 1.2, y++, '코어 스위치');
    b.link(fw, core);
    b.need('원격 근무자는 SSL VPN으로 접속합니다. VPN 장비는 방화벽에 연결된 DMZ에 둡니다.');
    b.need('VPN을 통과한 트래픽은 방화벽을 거쳐 내부망 코어 스위치로 들어갑니다.');
    const inner: string[] = [core];

    if (d === 'easy') {
      const ts = r.sample(['file', 'was', 'ad', 'db'] as const, r.pick([1, 2]));
      const srv = ts.map((t, i) => b.add(t, 1.2 + (i - (ts.length - 1) / 2) * 1.1, y, t === 'was' ? '사내 업무시스템' : undefined));
      b.chain([core], srv);
      inner.push(...srv);
      b.need(`원격 근무자가 사용할 내부 서버(${srv.map((id) => b.nodes.find((n) => n.id === id)!.label).join(', ')})는 코어 스위치에 연결합니다.`);
    } else {
      const ad = b.add('ad', 0.3, y);
      const t = r.pick(['file', 'was', 'db'] as const);
      const s = b.add(t, 1.3, y, t === 'was' ? '사내 업무시스템' : undefined);
      const extraN = hard ? r.pick([1, 2]) : r.chance(0.35) ? 1 : 0;
      const extra = r.sample(['nac', 'siem'] as const, extraN).map((et, i) => b.add(et, 2.3 + i, y));
      const swX = 2.0 + extraN * 0.5;
      const isw = b.add('l2', swX, y + 1, '사무실 스위치');
      b.chain([core], [ad, s, ...extra, isw]);
      const pcN = hard ? 2 : r.pick([1, 2, 3]);
      const pcs = b.row('pc', pcN, swX, y + 2, pcN > 1 ? num('PC') : undefined, 1.0);
      b.chain([isw], pcs);
      inner.push(ad, s, ...extra, isw, ...pcs);
      b.need('VPN 사용자 인증은 내부 AD(LDAP/RADIUS)와 연동합니다. AD는 내부망 코어 스위치에 연결합니다.');
      b.need('사무실 PC는 사무실 스위치를 통해 코어 스위치에 연결합니다.');
      for (const id of extra) {
        const t2 = b.nodes.find((n) => n.id === id)!.type;
        b.need(t2 === 'nac' ? '사내망 단말 접속을 NAC로 통제합니다.' : 'VPN·방화벽 로그를 SIEM으로 수집합니다.');
      }
    }

    b.zone('외부망', 'external', [remote, inet]);
    b.zone('DMZ', 'dmz', [vpnId]);
    b.zone('내부망 (본사)', 'internal', inner);

    if (hard) {
      const brt = b.add('router', -2.3, 0.8, '지사 라우터');
      b.link(inet, brt, {
        protocol: 'IPsec Site-to-Site (인터넷 경유)',
        reason: '지사 라우터도 인터넷 회선에 연결되고, 그 위로 본사 VPN과 IPsec 터널을 맺습니다. 터널은 논리 연결이라 물리 선은 인터넷에 연결합니다.',
      });
      const bsw = b.add('l2', -2.3, 1.8, '지사 스위치');
      b.link(brt, bsw);
      const bpcs = b.row('pc', 2, -2.3, 2.8, (i) => `지사 PC #${i + 1}`, 1.0);
      b.chain([bsw], bpcs);
      b.zone('지사', 'branch', [brt, bsw, ...bpcs]);
      b.need('지사는 지사 라우터에서 본사 VPN과 IPsec Site-to-Site 터널을 맺습니다(물리적으로는 인터넷 회선에 연결).');
    }
    return {
      brief: '사외에서도 사내 자원을 안전하게 쓸 수 있도록 VPN 구성을 완성하세요.',
      flowHint:
        'VPN은 "인터넷 위의 암호화 터널"입니다. 물리 연결은 인터넷 → 라우터 → 방화벽을 그대로 따르고, VPN 장비는 방화벽의 DMZ 쪽에 붙습니다. 터널에서 풀린 트래픽은 방화벽 정책을 다시 거쳐 내부망으로 들어갑니다.',
    };
  },
};

// ───────────────────────── 4. AWS ─────────────────────────
const cloud: Scenario = {
  id: 'cloud',
  title: 'AWS 클라우드 웹 서비스',
  icon: 'AWS',
  desc: 'VPC, 퍼블릭/프라이빗 서브넷, 관리형 서비스',
  build(r, d, b) {
    const pub: string[] = [];
    const priv: string[] = [];
    const vpcExtra: string[] = [];
    let user: string;
    let igw: string;
    if (d === 'easy') {
      user = b.add('user', 0, 0);
      const inet = b.add('internet', 0, 1);
      b.link(user, inet);
      igw = b.add('igw', 0, 2);
      b.link(inet, igw);
      const alb = b.add('alb', 0, 3);
      b.link(igw, alb);
      pub.push(alb);
      const n = r.pick([1, 2, 3]);
      const ec2s = b.row('ec2', n, 0, 4, n > 1 ? num('EC2') : undefined, 1.3);
      b.chain([alb], ec2s);
      const rds = b.add('rds', 0, 5);
      b.chain(ec2s, [rds]);
      priv.push(...ec2s, rds);
      if (n < 3 && r.chance(0.3)) {
        const c = b.add('cache', -1.6, 5);
        b.chain(ec2s, [c]);
        priv.push(c);
        b.need('자주 조회하는 데이터는 ElastiCache에 캐싱해 DB 부하를 줄입니다.');
      }
      if (n < 3 && r.chance(0.4)) {
        const nat = b.add('natgw', 1.5, 3);
        b.chain(ec2s, [nat]);
        b.link(nat, igw);
        pub.push(nat);
        b.need('프라이빗 서브넷의 EC2가 OS 업데이트를 받을 수 있도록 아웃바운드 인터넷 경로를 만듭니다.');
      }
      b.need('사용자는 인터넷을 거쳐 VPC로 들어옵니다.');
      b.need('로드밸런서는 퍼블릭 서브넷, 서버와 DB는 프라이빗 서브넷에 둡니다.');
      b.zone('VPC', 'cloud', [igw, ...pub, ...priv]);
    } else {
      const hard = d === 'hard';
      user = b.add('user', 0, 0);
      const r53 = b.add('r53', -1.4, 0);
      b.link(user, r53);
      const cf = b.add('cf', 0, 1);
      b.link(user, cf);
      const s3 = b.add('s3', 1.4, 1);
      b.link(cf, s3);
      igw = b.add('igw', 0, 2);
      b.link(cf, igw);
      const alb = b.add('alb', 0, 3);
      b.link(igw, alb);
      const nat = b.add('natgw', 1.4, 3);
      pub.push(alb, nat);
      const ec2N = hard ? 2 : r.pick([2, 3]);
      const ec2s = b.row('ec2', ec2N, 0, 4, num('EC2'), ec2N === 3 ? 1.1 : 1.4);
      b.chain([alb], ec2s);
      b.chain(ec2s, [nat]);
      b.link(nat, igw);
      const rdsHA = hard || r.chance(0.6);
      const rds = b.add('rds', rdsHA ? -0.7 : 0, 5, rdsHA ? 'RDS (Primary)' : undefined);
      b.chain(ec2s, [rds]);
      priv.push(...ec2s, rds);
      b.need('사용자는 Route 53으로 주소를 조회하고, CloudFront(CDN)로 접속합니다.');
      b.need('정적 파일은 S3, 동적 요청은 ALB가 오리진입니다(VPC 진입은 IGW).');
      b.need(`EC2 ${ec2N}대는 프라이빗 서브넷에 두고 ALB로 분산하며, 아웃바운드 통신은 NAT 게이트웨이를 사용합니다.`);
      if (rdsHA) {
        const sb = b.add('rds', 0.7, 5, 'RDS (Standby)');
        b.link(rds, sb);
        priv.push(sb);
        b.need('RDS는 Multi-AZ로 구성합니다(EC2는 Primary에 연결).');
      }
      const extraN = hard ? r.pick([2, 3]) : r.chance(0.55) ? 1 : 0;
      {
        const extras = r.sample(['awswaf', 'bastion', 'cache', 'vpce'] as const, extraN);
        for (const t of extras) {
          if (t === 'awswaf') {
            const w = b.add('awswaf', -1.4, 1);
            b.link(cf, w);
            b.need('CloudFront에 AWS WAF를 연동해 엣지에서 웹 공격을 차단합니다.');
          } else if (t === 'bastion') {
            const adm = b.add('admin', -2.6, 0.6);
            const bs = b.add('bastion', -1.4, 3);
            b.link(adm, igw);
            b.link(igw, bs);
            b.chain([bs], ec2s);
            pub.push(bs);
            b.need('관리자는 퍼블릭 서브넷의 Bastion Host를 거쳐서만 EC2에 SSH 접속합니다.');
          } else if (t === 'cache') {
            const c = b.add('cache', -2.1, 4);
            b.chain(ec2s, [c]);
            priv.push(c);
            b.need('세션과 자주 조회하는 데이터는 ElastiCache에 캐싱합니다.');
          } else {
            const e = b.add('vpce', 2.1, 4);
            b.chain(ec2s, [e]);
            b.link(e, s3);
            vpcExtra.push(e);
            b.need('EC2가 업로드 파일을 S3에 저장할 때 인터넷을 거치지 않도록 VPC 엔드포인트를 사용합니다.');
          }
        }
      }
      b.zone('VPC', 'cloud', [igw, ...pub, ...priv, ...vpcExtra]);
    }
    b.zone('퍼블릭 서브넷', 'public', pub);
    b.zone('프라이빗 서브넷', 'private', priv);
    return {
      brief: 'AWS에서 웹 서비스를 운영하는 구성도를 완성하세요.',
      flowHint:
        'VPC의 관문은 인터넷 게이트웨이(IGW)입니다. 외부와 맞닿는 리소스(ALB, NAT GW, Bastion)는 퍼블릭 서브넷에, 서버·DB는 프라이빗 서브넷에 둡니다. 프라이빗 리소스는 외부로 나갈 때 NAT GW를 거칩니다. AWS WAF처럼 서비스에 "붙이는" 리소스도 있습니다.',
    };
  },
};

// ───────────────────────── 5. 하이브리드 ─────────────────────────
const hybrid: Scenario = {
  id: 'hybrid',
  title: '하이브리드 클라우드',
  icon: 'HYB',
  desc: '온프레미스와 VPC를 VPN·전용선으로 연결',
  build(r, d, b) {
    const onprem: string[] = [];
    const vpc: string[] = [];
    let y = 0;
    const pcN = d === 'easy' ? r.pick([1, 2, 3]) : 2;
    const pcs = b.row('pc', pcN, 0, y++, pcN > 1 ? num('PC') : undefined, 1.0);
    const sw = b.add('l2', 0, y++, '사무실 스위치');
    b.chain(pcs, [sw]);
    onprem.push(...pcs, sw);
    let upper = sw;
    if (d !== 'easy') {
      const core = b.add('l3', 0, y, '코어 스위치');
      b.link(sw, core);
      const n = d === 'hard' ? r.pick([2, 3]) : r.pick([1, 2]);
      const srvTypes = r.sample(['ad', 'file', 'db'] as const, n);
      const srv = srvTypes.map((t, i) => b.add(t, 1.2 + i, y));
      b.chain([core], srv);
      onprem.push(core, ...srv);
      upper = core;
      y++;
      b.need(`온프레미스 내부 서버(${srvTypes.map((t) => getComponent(t).name).join(', ')})는 코어 스위치에 연결합니다.`);
    }
    const fw = b.add('fw', 0, y++);
    b.link(upper, fw, upper === sw ? { reason: '사무실 스위치에서 나가는 트래픽은 방화벽 정책을 거칩니다.' } : undefined);
    const rt = b.add('router', 0, y++, '고객 게이트웨이(라우터)');
    b.link(fw, rt, { reason: '사내에서 클라우드로 나가는 트래픽은 방화벽 정책을 거친 뒤, VPN·전용선의 종단점인 고객 게이트웨이(라우터)로 전달됩니다.' });
    onprem.push(fw, rt);
    if (d !== 'hard') y += 0.45; // breathing room between the on-prem and VPC zones (label + zone title)

    const vgw = b.add('vgw', 0, y + (d === 'hard' ? 1 : 0));
    if (d === 'hard') {
      const dx = b.add('dx', -2, y + 0.5); // left of both zones, between them
      b.link(rt, dx);
      b.link(dx, vgw);
      b.link(rt, vgw, {
        protocol: 'IPsec VPN (백업 경로)',
        reason: 'Direct Connect 장애에 대비해 인터넷 위의 IPsec VPN을 백업 경로로 함께 구성합니다. BGP로 주/백업 경로를 자동 전환합니다.',
      });
      b.need('주 경로는 Direct Connect 전용선, 백업 경로는 IPsec VPN으로 이중화합니다.');
      y += 2;
    } else {
      b.link(rt, vgw);
      b.need('온프레미스 라우터와 AWS 사이를 IPsec Site-to-Site VPN으로 연결합니다.');
      y++;
    }
    vpc.push(vgw);
    const n = r.pick([1, 2]);
    const ec2s = b.row('ec2', n, 0, y++, n > 1 ? num('EC2') : undefined, 1.3);
    b.chain([vgw], ec2s);
    vpc.push(...ec2s);
    if (d !== 'easy' && r.chance(0.4)) {
      const ep = b.add('vpce', 1.7, y - 1);
      const s3 = b.add('s3', 2.9, y - 1);
      b.chain(ec2s, [ep]);
      b.link(ep, s3);
      vpc.push(ep);
      b.need('EC2가 S3에 데이터를 저장할 때는 인터넷을 거치지 않도록 VPC 엔드포인트를 사용합니다.');
    }
    const withRds = d !== 'easy' || r.chance(0.5);
    if (withRds) {
      const ha = d === 'hard';
      const rds = b.add('rds', ha ? -0.7 : 0, y, ha ? 'RDS (Primary)' : undefined);
      b.chain(ec2s, [rds]);
      vpc.push(rds);
      if (ha) {
        const sb = b.add('rds', 0.7, y, 'RDS (Standby)');
        b.link(rds, sb);
        vpc.push(sb);
        b.need('RDS는 Multi-AZ로 이중화합니다(EC2는 Primary에 연결).');
      }
      b.need('클라우드 업무 서버(EC2)는 RDS에 데이터를 저장합니다.');
    }
    b.need('사내 PC에서 사설 IP로 클라우드 서버(EC2)에 접속합니다.');
    b.zone('온프레미스 (본사)', 'onprem', onprem);
    b.zone('AWS VPC', 'cloud', vpc);
    return {
      brief: '본사 네트워크와 AWS VPC를 사설망처럼 연결하세요.',
      flowHint:
        '온프레미스 쪽은 PC → 스위치 → (코어) → 방화벽 → 라우터 순서로 바깥으로 나갑니다. 라우터(고객 게이트웨이)와 AWS의 가상 프라이빗 게이트웨이(VGW)가 VPN 터널이나 전용선(Direct Connect)의 양 끝점입니다. VGW로 들어온 트래픽은 VPC 라우팅으로 EC2에 도달합니다.',
    };
  },
};

// ───────────────────────── 6. 사내 네트워크 ─────────────────────────
const lan: Scenario = {
  id: 'lan',
  title: '사내 네트워크 (LAN)',
  icon: 'LAN',
  desc: '층별 액세스 스위치, 코어 스위치, 사내 서버',
  build(r, d, b) {
    const hard = d === 'hard';
    const inet = b.add('internet', 0, 0);
    const rt = b.add('router', 0, 1);
    b.link(inet, rt);
    const fw = b.add('fw', 0, 2);
    b.link(rt, fw);
    b.need('사내망은 라우터와 방화벽을 거쳐 인터넷에 연결됩니다.');

    const cores = hard ? b.row('l3', 2, 0, 3, num('코어 스위치'), 1.5) : [b.add('l3', 0, 3, '코어 스위치')];
    b.chain([fw], cores);
    if (hard) {
      b.link(cores[0], cores[1]);
      b.need('코어 스위치는 2대로 이중화하고 두 코어끼리 직접 연결합니다. 방화벽과 모든 층 스위치는 두 코어에 각각 연결합니다.');
    } else {
      b.need('코어 스위치가 사내망의 중심입니다. 층 스위치와 사내 서버는 코어에 연결합니다.');
    }

    // servers
    const base = d === 'easy' ? ['ad', 'dns', 'file'] : d === 'normal' ? ['ad', 'dns', 'file', 'db'] : ['ad', 'dns', 'file', 'db', 'backup'];
    const srvTypes: string[] = r.sample(base, d === 'easy' ? r.pick([1, 2]) : 2);
    if (d === 'normal' && r.chance(0.4)) srvTypes.push('nac');
    if (hard) srvTypes.push(...r.sample(['nac', 'siem'], r.pick([1, 2])));
    const farm: string[] = [];
    if (hard) {
      // portrait layout: floors at rows 4-5 leave the centre free; the server farm hangs below them
      const fsw = b.add('l2', 0, 6, '서버팜 스위치');
      b.chain(cores, [fsw], { reason: '서버팜 스위치도 두 코어 스위치에 모두 업링크해서, 코어 한 대가 고장 나도 서버에 계속 접근할 수 있게 합니다.' });
      farm.push(fsw);
      srvTypes.forEach((t, i) => {
        const s = b.add(t, (i - (srvTypes.length - 1) / 2) * 1.05, 7);
        const rel = relationFor('l3', t);
        b.link(fsw, s, { protocol: rel.protocol, reason: rel.reason.replace('코어 스위치', '서버팜 스위치') });
        farm.push(s);
      });
      b.need('사내 서버는 서버팜 스위치에 모읍니다.');
    } else {
      srvTypes.forEach((t, i) => {
        const s = b.add(t, 1.4 + i * 1.05, 3);
        b.link(cores[0], s);
        farm.push(s);
      });
    }
    b.need(`사내 서버: ${srvTypes.map((t) => getComponent(t).name).join(', ')}`);
    if (srvTypes.includes('nac')) b.need('NAC로 허가받지 않은 단말이 사내망에 접속하지 못하게 합니다.');
    if (srvTypes.includes('siem')) b.need('보안 장비와 서버의 로그를 SIEM으로 모아 분석합니다.');

    // floors
    const floors = d === 'easy' ? r.pick([1, 2]) : hard ? r.pick([2, 3]) : 2;
    const perFloor = d === 'easy' ? (floors === 1 ? 2 : 1) : hard && floors === 3 ? 1 : r.pick([1, 2]);
    const spacing = perFloor === 1 ? 1.1 : 2.1;
    for (let i = 0; i < floors; i++) {
      const hardX = floors === 3 ? [-2.2, -1.1, 1.3] : perFloor === 1 ? [-1.3, 1.3] : [-1.8, 1.8];
      const cx = hard ? hardX[i] : (i - (floors - 1) / 2) * spacing;
      const sw = b.add('l2', cx, 4, `${i + 1}층 스위치`);
      b.chain(cores, [sw]);
      const pcs = b.row('pc', perFloor, cx, 5, (j) => (perFloor > 1 ? `${i + 1}층 PC #${j + 1}` : `${i + 1}층 PC`), 1.0);
      b.chain([sw], pcs);
    }
    b.need(`${floors}개 층에 액세스 스위치를 하나씩 두고, 각 층 PC는 그 층 스위치에 연결합니다.`);

    b.zone('서버팜', 'internal', farm);
    return {
      brief: '본사 사옥의 사내 네트워크를 계층형으로 구성하세요.',
      flowHint:
        '사내망은 "코어 - 액세스" 계층 구조입니다. PC는 가까운 층의 L2 스위치(액세스)에 꽂히고, 층 스위치는 L3 코어 스위치로 모입니다. 서버도 코어(또는 서버팜 스위치)에 붙고, 코어는 방화벽 → 라우터를 거쳐 인터넷으로 나갑니다. 이중화하면 아래 장비가 두 코어에 모두 연결됩니다.',
    };
  },
};

// ───────────────────────── 7. 기업 종합 ─────────────────────────
const enterprise: Scenario = {
  id: 'enterprise',
  title: '기업 종합 네트워크',
  icon: 'ENT',
  desc: '웹 서비스·사내망·VPN·지사·클라우드를 한 장에 (대형)',
  build(r, d, b) {
    const easy = d === 'easy';
    const hard = d === 'hard';
    const o = {
      vpn: easy ? r.chance(0.5) : true,
      branch: hard ? r.chance(0.7) : d === 'normal' && r.chance(0.4),
      cloud: false,
      ddos: hard && r.chance(0.6),
      ips: hard || (d === 'normal' && r.chance(0.5)),
    };
    o.cloud = hard ? !o.branch || r.chance(0.5) : d === 'normal' && !o.branch && r.chance(0.6);

    // ── outside
    const ext: string[] = [];
    const user = b.add('user', 1.2, 0, '외부 고객');
    const inet = b.add('internet', 0, 1);
    b.link(user, inet);
    ext.push(user, inet);
    let remote: string | null = null;
    if (o.vpn) {
      remote = b.add('remote', -1.3, 0);
      b.link(remote, inet);
      ext.push(remote);
    }
    const rt = b.add('router', 0, 2);
    b.link(inet, rt);
    b.need('본사는 인터넷 회선 → 라우터 → 방화벽 순서로 바깥과 연결됩니다.');

    if (o.branch) {
      const brt = b.add('router', -3.0, 1, '지사 라우터');
      b.link(inet, brt, {
        protocol: 'IPsec Site-to-Site (인터넷 경유)',
        reason: '지사 라우터도 인터넷 회선에 연결되고, 그 위로 본사와 IPsec 터널을 맺습니다. 터널은 논리 연결이라 물리 선은 인터넷에 연결합니다.',
      });
      const bsw = b.add('l2', -3.0, 2, '지사 스위치');
      b.link(brt, bsw);
      const n = r.pick([1, 2]);
      const bpcs = b.row('pc', n, -3.0, 3, (i) => (n > 1 ? `지사 PC #${i + 1}` : '지사 PC'), 1.0);
      b.chain([bsw], bpcs);
      b.zone('지사', 'branch', [brt, bsw, ...bpcs]);
      b.need('지사는 지사 라우터에서 본사와 IPsec Site-to-Site VPN으로 연결합니다(물리적으로는 인터넷 회선).');
    }

    let y = 3;
    if (o.cloud) {
      const vgw = b.add('vgw', 1.6, 3);
      b.link(rt, vgw, {
        protocol: 'IPsec Site-to-Site VPN',
        reason: '본사 라우터가 고객 게이트웨이 역할을 하며, AWS의 VGW와 IPsec VPN 터널을 맺어 VPC를 사내망처럼 연결합니다.',
      });
      const ec2 = b.add('ec2', 2.9, 3, 'EC2 (업무 서버)');
      b.link(vgw, ec2);
      const rds = b.add('rds', 4.2, 3);
      b.link(ec2, rds);
      b.zone('AWS VPC', 'cloud', [vgw, ec2, rds]);
      b.need('사내 업무 일부는 AWS VPC에서 운영합니다. 본사 라우터와 VPC(VGW)를 IPsec VPN으로 연결하고, EC2는 RDS를 사용합니다.');
    }
    let prev = [rt];
    if (o.ddos) {
      prev = b.chain(prev, [b.add('ddos', 0, y++)]);
      b.need('DDoS 트래픽은 방화벽 앞에서 완화합니다.');
    }
    if (o.cloud) y = Math.max(y, 4.3); // keep the VPC zone clear of the row below

    // ── perimeter firewall
    const Y = y;
    const fw = b.add('fw', 0, Y);
    b.chain(prev, [fw]);
    b.need('방화벽 1대가 외부·웹 DMZ·VPN DMZ·내부망을 나누는 중심입니다.');

    // ── right: customer web service
    const RX = 3.0;
    const dmz: string[] = [];
    const farm: string[] = [];
    if (easy) {
      const web = b.add('web', RX, Y);
      b.link(fw, web);
      dmz.push(web);
      const ifw = b.add('fw', RX, Y + 1, '내부 방화벽');
      b.link(web, ifw, { protocol: 'HTTP/AJP (8080·8009)', reason: 'DMZ의 웹 서버가 서버팜의 WAS를 호출하는 트래픽은 내부 방화벽을 거칩니다. 웹 서버가 해킹당해도 내부 방화벽이 허용한 포트로만 안쪽에 닿을 수 있습니다.' });
      const was = b.add('was', RX, Y + 2);
      b.link(ifw, was, { protocol: 'HTTP/AJP (8080·8009)', reason: '내부 방화벽은 DMZ에서 들어오는 요청 중 WAS 서비스 포트만 허용해 서버팜으로 전달합니다.' });
      const db = b.add('db', RX, Y + 3);
      b.link(was, db);
      farm.push(was, db);
      b.need('외부 고객용 웹 서비스: 웹 서버는 DMZ에, WAS와 DB는 서비스 서버팜에 두고 그 사이에 내부 방화벽을 둡니다.');
    } else {
      let p2 = [fw];
      if (o.ips) p2 = b.chain(p2, [b.add('ips', 1.5, Y)]);
      const waf = b.add('waf', RX, Y);
      b.chain(p2, [waf]);
      const lb = b.add('lb', RX, Y + 1);
      b.link(waf, lb);
      const webs = b.row('web', 2, RX, Y + 2, num('Web'), 1.2);
      b.chain([lb], webs);
      const ifw = b.add('fw', RX, Y + 3, '내부 방화벽');
      b.chain(webs, [ifw], { protocol: 'HTTP/AJP (8080·8009)', reason: 'DMZ의 웹 서버가 서버팜의 WAS를 호출하는 트래픽은 내부 방화벽을 거칩니다. 웹 서버가 해킹당해도 내부 방화벽이 허용한 포트로만 안쪽에 닿을 수 있습니다.' });
      const was = b.add('was', RX, Y + 4);
      b.link(ifw, was, { protocol: 'HTTP/AJP (8080·8009)', reason: '내부 방화벽은 DMZ에서 들어오는 요청 중 WAS 서비스 포트만 허용해 서버팜으로 전달합니다.' });
      dmz.push(lb, ...webs);
      farm.push(was);
      const dbHA = hard && r.chance(0.6);
      const db = b.add('db', RX, Y + 5, dbHA ? 'DB (Primary)' : undefined);
      b.link(was, db);
      farm.push(db);
      if (dbHA) {
        const sb = b.add('db', RX + 1.2, Y + 5, 'DB (Standby)');
        b.link(db, sb);
        farm.push(sb);
      }
      if (hard && (!dbHA || r.chance(0.5))) {
        const bk = b.add('backup', RX, Y + 6);
        b.link(db, bk);
        farm.push(bk);
        b.need('서비스 DB는 백업 서버로 정기 백업합니다.');
      }
      b.need(
        `외부 고객용 웹 서비스: 방화벽 → ${o.ips ? 'IPS → ' : ''}WAF → L4 → 웹 서버 2대 → 내부 방화벽 → WAS → DB${dbHA ? '(Primary-Standby)' : ''} 순서로 둡니다.`,
      );
    }
    b.zone(easy ? 'DMZ (웹)' : 'DMZ (웹 서비스)', 'dmz', dmz);
    b.zone('서비스 서버팜', 'internal', farm);

    // ── left: remote access VPN
    if (o.vpn) {
      const v = b.add('vpn', -1.4, Y, 'SSL VPN');
      b.link(fw, v);
      b.zone('VPN', 'dmz', [v]);
      b.need('재택 근무자는 SSL VPN으로 접속합니다. VPN 장비는 방화벽에 연결된 별도 DMZ에 둡니다.');
    }

    // ── centre: internal LAN
    const core = b.add('l3', 0, Y + 1, '코어 스위치');
    b.link(fw, core);
    const base = r.sample(['ad', 'dns', 'file'], easy ? r.pick([1, 2]) : hard ? r.pick([1, 2]) : 2);
    const sec = easy ? [] : hard ? r.sample(['nac', 'siem'], r.pick([1, 2])) : r.chance(0.4) ? ['nac'] : [];
    const srvTypes = [...base, ...sec].slice(0, 3);
    const srv = srvTypes.map((t, i) => b.add(t, -1.5 - i * 1.05, Y + 2));
    b.chain([core], srv);
    b.zone('사내 서버팜', 'internal', srv);
    b.need(`사내 서버(${srvTypes.map((t) => getComponent(t).name).join(', ')})는 코어 스위치에 연결합니다.`);

    const floors = hard ? r.pick([2, 3]) : 2;
    const perFloor = hard && floors === 3 ? 1 : easy ? 1 : r.pick([1, 2]);
    const xs = floors === 3 ? [-1.1, 0, 1.1] : perFloor === 1 ? [-0.6, 0.6] : [-1.0, 1.0];
    xs.forEach((cx, i) => {
      const sw = b.add('l2', cx, Y + 3, `${i + 1}층 스위치`);
      b.link(core, sw);
      const pcs = b.row('pc', perFloor, cx, Y + 4, (j) => (perFloor > 1 ? `${i + 1}층 PC #${j + 1}` : `${i + 1}층 PC`), 1.0);
      b.chain([sw], pcs);
    });
    b.need(`사무실은 ${floors}개 층이며, 층마다 스위치를 두고 코어 스위치로 모읍니다.`);
    b.zone('외부망', 'external', ext);

    return {
      brief: '본사 전체 네트워크를 한 장의 구성도로 완성하세요. 장비가 많으니 확대해서 진행하세요.',
      flowHint:
        '방화벽을 중심으로 구역을 나눠 생각하세요. 바깥(인터넷·라우터) → 방화벽, 그리고 방화벽에서 ① 웹 DMZ(보안 장비 → L4 → Web) → 내부 방화벽 → 서비스 서버팜(WAS → DB), ② VPN DMZ, ③ 내부망(코어 스위치 → 층 스위치 → PC, 코어 → 사내 서버)으로 갈라집니다. 지사와 클라우드는 각자의 관문(지사 라우터, VGW)을 통해 본사와 연결됩니다.',
    };
  },
};

// ───────────────────────── 8. 망 분리 (업무망·관리망) ─────────────────────────
const segment: Scenario = {
  id: 'segment',
  title: '업무망·관리망 분리',
  icon: 'SEG',
  desc: 'DMZ·업무망·관리망(점프 서버·SIEM·백업)·Cloud VPC',
  build(r, d, b) {
    const easy = d === 'easy';
    const hard = d === 'hard';
    const o = {
      waf: !easy || r.chance(0.5),
      ips: hard && r.chance(0.5),
      lb: !easy,
      vpn: hard || (d === 'normal' && r.chance(0.5)),
      cloud: hard ? r.chance(0.75) : d === 'normal' && r.chance(0.4),
      dbHA: hard && r.chance(0.5),
    };

    // outside
    const user = b.add('user', -0.9, 0);
    const inet = b.add('internet', 0, 1);
    b.link(user, inet);
    const ext = [user, inet];
    const rt = b.add('router', 0, 2);
    b.link(inet, rt);
    const fw = b.add('fw', 0, 3, '외부 방화벽');
    b.link(rt, fw);
    b.need('외부 방화벽이 외부·DMZ·업무망·관리망을 서로 다른 인터페이스로 나눕니다. 구역끼리는 반드시 방화벽을 거칩니다.');

    // DMZ (right)
    const dmz: string[] = [];
    let p2 = [fw];
    if (o.ips) {
      p2 = b.chain(p2, [b.add('ips', 1.5, 3)]);
      b.need('DMZ로 들어가는 트래픽은 IPS로 침입 시도를 걸러냅니다.');
    }
    if (o.waf) {
      const w = b.add('waf', 3.0, 3, 'WAF');
      p2 = b.chain(p2, [w]);
      dmz.push(w);
    }
    let webs: string[];
    if (o.lb) {
      const lb = b.add('lb', 3.0, 4, 'L4 (로드밸런서)');
      b.chain(p2, [lb]);
      webs = b.row('web', 2, 3.0, 5, (i) => `web0${i + 1}`, 1.2);
      b.chain([lb], webs);
      dmz.push(lb, ...webs);
      b.need('웹 서버 web01·web02는 DMZ에 두고 L4로 부하를 나눕니다.');
    } else {
      webs = [b.add('web', 3.0, 4.5, 'web01')];
      b.chain(p2, webs);
      dmz.push(...webs);
      b.need('웹 서버 web01은 DMZ에 둡니다.');
    }
    if (o.waf) b.need('웹 서버 앞에 WAF를 두어 웹 공격을 막습니다.');
    if (o.vpn) {
      const v = b.add('vpn', 1.4, 2, 'VPN');
      b.link(fw, v);
      b.zone('DMZ (VPN)', 'dmz', [v]);
      const rm = b.add('remote', -1.9, 0);
      b.link(rm, inet);
      ext.push(rm);
      b.need('재택 근무자는 DMZ의 VPN으로 접속합니다.');
    }
    b.zone('DMZ', 'dmz', dmz);

    // 업무망: office under the firewall, business servers under the DMZ (two boxes, same network)
    const work: string[] = [];
    const farm: string[] = [];
    const core = b.add('l3', 0, 4.3, '업무망 스위치');
    b.link(fw, core, { reason: '방화벽의 업무망 인터페이스를 업무망 코어 스위치에 연결합니다.' });
    const ifw = b.add('fw', 3.0, 6.0, '내부 방화벽');
    b.chain(webs, [ifw], { protocol: 'HTTPS / REST (443)', reason: 'DMZ의 웹 서버가 업무망 API를 호출할 때는 내부 방화벽을 거칩니다. 웹 서버가 뚫려도 허용된 API 포트로만 업무망에 닿습니다.' });
    const api = b.add('api', 3.0, 7.3);
    b.link(ifw, api, { protocol: 'HTTPS / REST (443)', reason: '내부 방화벽은 DMZ → 업무망 방향으로 API 포트(443)만 허용해 API 서버로 전달합니다.' });
    const db = b.add('db', 3.0, 8.3, o.dbHA ? 'DB (Primary)' : 'DB server');
    b.link(api, db);
    work.push(core);
    farm.push(api, db);
    if (o.dbHA) {
      const sb = b.add('db', 4.2, 8.3, 'DB (Standby)');
      b.link(db, sb);
      farm.push(sb);
      b.need('DB는 Primary-Standby로 이중화합니다.');
    }
    b.need('웹 서버는 내부 방화벽을 거쳐 업무망의 API 서버를 호출하고, DB에는 API 서버만 접근합니다.');
    const pcN = r.pick([1, 2]);
    if (easy) {
      const pcs = b.row('pc', pcN, 0, 5.3, (i) => `PC0${i + 1}`, 1.0);
      b.chain([core], pcs, { protocol: 'Ethernet (Access 포트)', reason: '업무용 PC는 업무망 스위치에 연결됩니다.' });
      work.push(...pcs);
    } else {
      const osw = b.add('l2', 0, 5.3, '사무실 스위치');
      b.link(core, osw);
      const pcs = b.row('pc', pcN, 0, 6.3, (i) => `PC0${i + 1}`, 1.0);
      b.chain([osw], pcs);
      work.push(osw, ...pcs);
      if (hard || r.chance(0.7)) {
        const file = b.add('file', 0.9, 4.3, 'File server');
        b.link(core, file);
        work.push(file);
        b.need('업무망에는 사무실 PC와 File server를 둡니다.');
      } else b.need('업무망에는 사무실 스위치와 PC를 둡니다.');
    }
    b.zone('업무망', 'internal', work);
    b.zone('업무망 (서버)', 'internal', farm);

    // 관리망 (left)
    const pool = r.sample(['siem', 'backup', 'ad'] as const, easy ? 1 : hard ? r.pick([2, 3]) : r.pick([1, 2]));
    const members = ['jump', ...pool];
    const msw = b.add('l2', -1.7 - ((members.length - 1) / 2) * 1.05, 3, '관리망 스위치');
    b.link(fw, msw, { reason: '방화벽의 관리망 인터페이스를 관리망 스위치에 연결합니다. 업무망·DMZ와 관리망 사이도 방화벽 정책으로만 오갑니다.' });
    const label: Record<string, string> = { jump: 'Jump server', siem: 'SIEM', backup: 'Backup server', ad: 'DC01 (AD)' };
    const mids = members.map((t, i) => b.add(t, -1.7 - (members.length - 1 - i) * 1.05, 4, label[t]));
    b.chain([msw], mids);
    const adm = b.add('admin', mids[0] ? b.nodes.find((n) => n.id === mids[0])!.x : -3, 5.2, '관리자 PC');
    b.link(adm, mids[0]);
    b.zone('관리망', 'mgmt', [msw, ...mids]);
    b.need('서버 관리 접속은 관리망의 Jump server를 거쳐서만 합니다(관리자 PC → Jump server).');
    if (pool.includes('siem')) b.need('방화벽·서버 로그는 관리망의 SIEM으로 모읍니다.');
    if (pool.includes('backup')) b.need('백업 서버는 업무망이 아닌 관리망에 두어 백업 트래픽과 업무 트래픽을 분리합니다.');
    if (pool.includes('ad')) b.need('도메인 컨트롤러 DC01(AD)은 관리망에 둡니다.');
    b.zone('외부망', 'external', ext);

    // Cloud VPC (far right)
    if (o.cloud) {
      const CX = 5.0;
      const igw = b.add('igw', CX, 1);
      b.link(inet, igw);
      const clb = b.add('alb', CX, 2, 'CLB');
      b.link(igw, clb);
      const capi = b.add('api', CX, 3, 'API (클라우드)');
      b.link(clb, capi);
      const st = b.add('s3', CX, 4, 'Storage');
      b.link(capi, st);
      const vpcIds = [igw, clb, capi, st];
      b.need('일부 API는 Cloud VPC에서 운영합니다. 인터넷 → IGW → CLB → API로 들어오고, API는 Storage에 파일을 저장합니다.');
      if (!easy && r.chance(0.7)) {
        const ci = b.add('cicd', CX + 1.2, 3, 'CI/CD');
        b.link(ci, capi);
        vpcIds.push(ci);
        b.need('CI/CD 서버가 클라우드 API를 자동 배포합니다.');
      }
      b.zone('Cloud VPC', 'cloud', vpcIds);
    }

    return {
      brief: '서비스(DMZ), 직원 업무(업무망), 운영 관리(관리망)를 분리한 구성도를 완성하세요.',
      flowHint:
        '구역마다 역할이 다릅니다. DMZ는 외부 공개(WAF·웹·VPN), 업무망은 직원 PC와 업무 서버(API·DB·파일), 관리망은 운영 도구(Jump server·SIEM·백업·DC)입니다. 각 구역은 자기 스위치로 모이고, 스위치는 방화벽의 서로 다른 인터페이스에 연결됩니다. DMZ의 웹 서버가 업무망 API를 부를 때도 내부 방화벽을 거칩니다. 서버 관리는 반드시 Jump server를 거칩니다.',
    };
  },
};

// learning order: inside the office → zones → services → remote → management → cloud → everything
export const SCENARIOS: Scenario[] = [lan, dmz, web, vpn, segment, cloud, hybrid, enterprise];

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? web;
}

export function problemKey(ref: ProblemRef): string {
  return `${ref.scenarioId}:${ref.difficulty}:${ref.seed}`;
}

export function generateProblem(ref: ProblemRef): Problem {
  const sc = getScenario(ref.scenarioId);
  const rng = createRng(ref.seed);
  const b = new Builder();
  const out = sc.build(rng, ref.difficulty, b);
  return {
    ...ref,
    key: problemKey(ref),
    title: sc.title,
    brief: out.brief,
    flowHint: out.flowHint,
    requirements: b.req,
    nodes: b.nodes,
    edges: b.edges,
    zones: b.zones.filter((z) => z.nodeIds.length > 0),
  };
}

/**
 * Structural fingerprint of a problem: which devices appear and which device types are wired together.
 * Two seeds that produce the same picture (only positions/ids differ) share a signature.
 */
export function problemSignature(p: Problem): string {
  const type = new Map(p.nodes.map((n) => [n.id, n.type]));
  const nodes = p.nodes.map((n) => n.type).sort().join(',');
  const edges = p.edges.map((e) => [type.get(e.a), type.get(e.b)].sort().join('-')).sort().join(',');
  let h = 2166136261;
  for (const ch of `${nodes}/${edges}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `${p.scenarioId}|${p.difficulty}|${(h >>> 0).toString(36)}`;
}

/**
 * A new problem for the scenario/difficulty whose structure was not seen recently.
 * `recent` is newest-first; when every candidate was seen, the one seen longest ago wins.
 */
export function freshRef(scenarioId: string, difficulty: Difficulty, recent: string[]): ProblemRef {
  let best: ProblemRef | null = null;
  let bestAge = -1;
  for (let i = 0; i < 60; i++) {
    const ref = { scenarioId, difficulty, seed: randomSeed() };
    const age = recent.indexOf(problemSignature(generateProblem(ref)));
    if (age < 0) return ref;
    if (age > bestAge) [best, bestAge] = [ref, age];
  }
  return best!;
}

/** random scenario, avoiding the one played last */
export function randomScenarioId(recent: string[]): string {
  const last = recent[0]?.split('|')[0];
  const pool = SCENARIOS.filter((s) => s.id !== last);
  return pool[Math.floor(Math.random() * pool.length)].id;
}
