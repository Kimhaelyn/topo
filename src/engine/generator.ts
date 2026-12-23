import { getComponent } from '../data/components';
import { relationFor, type Relation } from '../data/relations';
import { createRng, type Rng } from './rng';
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
      ips: easy ? false : hard ? true : r.chance(0.6),
      waf: easy ? r.chance(0.5) : hard ? true : r.chance(0.8),
      lb: easy ? r.chance(0.5) : true,
      lbHA: false,
      webN: 1,
      wasN: 1,
      dbHA: false,
      backup: false,
    };
    o.lbHA = hard && !o.fwHA;
    if (o.lb) o.webN = hard && !o.lbHA ? r.pick([2, 3]) : 2;
    o.wasN = o.webN >= 2 && !easy ? (hard ? 2 : r.pick([1, 2])) : 1;
    o.dbHA = hard ? r.chance(0.7) : !easy && r.chance(0.4);
    o.backup = hard && (!o.dbHA || r.chance(0.5));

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
    if (o.wasN > 1) {
      const ilb = b.add('lb', 0, y++, '내부 L4');
      prev = b.chain(prev, [ilb]);
      inner.push(ilb);
      b.need('WAS도 2대이며, 웹 서버와 WAS 사이에도 부하 분산 장비를 둡니다.');
    }
    const wass = b.row('was', o.wasN, 0, y++, o.wasN > 1 ? num('WAS') : undefined, 1.25);
    prev = b.chain(prev, wass);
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
        '트래픽은 바깥 → 안쪽으로 흐릅니다. 보안 장비는 "넓고 빠르게 거르는 장비 → 정밀하게 보는 장비" 순서(Anti-DDoS → 방화벽 → IPS → WAF)로, 분산 장비(L4)는 분산 대상 서버 바로 앞에, 서버는 Web → WAS → DB(3-Tier) 순서로 연결합니다.',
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
      const pcs = b.row('pc', 2, 1.1, y + 1, num('PC'), 1.0);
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
      const core = b.add('l3', 1.4, y, '코어 스위치');
      b.link(fw, core);
      const internalTypes = r.sample(['db', 'ad', 'file'] as const, 2);
      const isw = b.add('l2', 0.9, y + 1, '사무실 스위치');
      const srv = internalTypes.map((t, i) => b.add(t, 1.9 + i, y + 1));
      b.link(core, isw);
      b.chain([core], srv);
      const pcs = b.row('pc', 2, 0.9, y + 2, num('PC'), 1.0);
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
      const pub = r.sample(pubTypes, 3);
      const pubIds = pub.map((t, i) => b.add(t, -2.1 + i * 1.0, y));
      b.chain([sw], pubIds);
      const ifw = b.add('fw', 1.5, y++, '내부 방화벽');
      b.link(sw, ifw, {
        protocol: 'Ethernet (구역 인터페이스)',
        reason: '이중 방화벽 구조에서는 DMZ 스위치 뒤에 내부 방화벽을 한 번 더 둡니다. DMZ가 뚫려도 내부망은 두 번째 방화벽이 지킵니다.',
      });
      const core = b.add('l3', 1.5, y++, '코어 스위치');
      b.link(ifw, core);
      const internalTypes = [...r.sample(['db', 'ad', 'file'] as const, 2), r.pick(['nac', 'siem'] as const)];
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
      const ts = r.sample(['file', 'was', 'ad'] as const, r.pick([1, 2]));
      const srv = ts.map((t, i) => b.add(t, 1.2 + (i - (ts.length - 1) / 2) * 1.1, y, t === 'was' ? '사내 업무시스템' : undefined));
      b.chain([core], srv);
      inner.push(...srv);
      b.need(`원격 근무자가 사용할 내부 서버(${srv.map((id) => b.nodes.find((n) => n.id === id)!.label).join(', ')})는 코어 스위치에 연결합니다.`);
    } else {
      const ad = b.add('ad', 0.3, y);
      const t = r.pick(['file', 'was'] as const);
      const s = b.add(t, 1.3, y, t === 'was' ? '사내 업무시스템' : undefined);
      const extra = hard ? [b.add(r.pick(['nac', 'siem'] as const), 2.3, y)] : [];
      const swX = hard ? 3.0 : 2.0;
      const isw = b.add('l2', swX, y + 1, '사무실 스위치');
      b.chain([core], [ad, s, ...extra, isw]);
      const pcs = b.row('pc', 2, swX, y + 2, num('PC'), 1.0);
      b.chain([isw], pcs);
      inner.push(ad, s, ...extra, isw, ...pcs);
      b.need('VPN 사용자 인증은 내부 AD(LDAP/RADIUS)와 연동합니다. AD는 내부망 코어 스위치에 연결합니다.');
      b.need('사무실 PC는 사무실 스위치를 통해 코어 스위치에 연결합니다.');
      if (extra.length) {
        const t2 = b.nodes.find((n) => n.id === extra[0])!.type;
        b.need(t2 === 'nac' ? '사내망 단말 접속을 NAC로 통제합니다.' : 'VPN·방화벽 로그를 SIEM으로 수집합니다.');
      }
    }

    b.zone('외부망', 'external', [remote, inet]);
    b.zone('DMZ', 'dmz', [vpnId]);
    b.zone('내부망 (본사)', 'internal', inner);

    if (hard) {
      const brt = b.add('router', -2.3, 1, '지사 라우터');
      b.link(inet, brt, {
        protocol: 'IPsec Site-to-Site (인터넷 경유)',
        reason: '지사 라우터도 인터넷 회선에 연결되고, 그 위로 본사 VPN과 IPsec 터널을 맺습니다. 터널은 논리 연결이라 물리 선은 인터넷에 연결합니다.',
      });
      const bsw = b.add('l2', -2.3, 2, '지사 스위치');
      b.link(brt, bsw);
      const bpcs = b.row('pc', 2, -2.3, 3, (i) => `지사 PC #${i + 1}`, 1.0);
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
      const n = r.pick([1, 2]);
      const ec2s = b.row('ec2', n, 0, 4, n > 1 ? num('EC2') : undefined, 1.3);
      b.chain([alb], ec2s);
      const rds = b.add('rds', 0, 5);
      b.chain(ec2s, [rds]);
      priv.push(...ec2s, rds);
      if (r.chance(0.4)) {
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
      if (hard) {
        const extras = r.sample(['awswaf', 'bastion', 'cache', 'vpce'] as const, 2);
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
      const n = d === 'hard' ? 2 : 1;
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
    const n = d === 'easy' ? 1 : r.pick([1, 2]);
    const ec2s = b.row('ec2', n, 0, y++, n > 1 ? num('EC2') : undefined, 1.3);
    b.chain([vgw], ec2s);
    vpc.push(...ec2s);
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

export const SCENARIOS: Scenario[] = [web, dmz, vpn, cloud, hybrid];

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
