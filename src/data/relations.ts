import { josa } from '../engine/josa';
import { getComponent } from './components';

export interface Relation {
  protocol: string;
  reason: string;
}

type Row = [string, string, string, string];

/** [typeA, typeB, protocol, reason] — order independent */
const ROWS: Row[] = [
  // 외부 진입
  ['user', 'internet', 'HTTPS (443)', '외부 사용자는 ISP를 통해 인터넷에 접속하고, 인터넷을 거쳐 회사 서비스에 도달합니다.'],
  ['remote', 'internet', 'SSL VPN (443) / IPsec', '원격 근무자도 먼저 인터넷에 접속한 뒤, 인터넷 위에 암호화 터널을 만들어 회사로 들어옵니다.'],
  ['internet', 'router', 'BGP / 정적 라우팅', '인터넷 회선은 경계(Edge) 라우터로 들어옵니다. 라우터가 외부망과 회사망 사이의 경로를 결정합니다.'],

  // 인라인 보안 체인
  ['router', 'ddos', 'Inline (L3/L4)', '대량 트래픽 공격은 방화벽에 닿기 전에 걸러야 합니다. Anti-DDoS는 라우터 바로 뒤, 가장 바깥에 둡니다.'],
  ['ddos', 'fw', 'Inline', 'DDoS 트래픽을 걸러 낸 정상 트래픽만 방화벽으로 보내 방화벽의 세션 테이블이 고갈되지 않게 합니다.'],
  ['router', 'fw', 'IP 라우팅 (Inline)', '라우터를 지난 트래픽은 방화벽에서 IP·포트 정책(ACL)으로 접근 통제를 받습니다. 라우터는 길 찾기, 방화벽은 출입 통제입니다.'],
  ['fw', 'ips', 'Inline', '방화벽이 허용한 포트(예: 443) 안에 숨은 공격 패턴을 IPS가 심층 검사(DPI)합니다. 방화벽이 먼저 걸러 IPS의 검사량을 줄입니다.'],
  ['fw', 'waf', 'HTTP/HTTPS (80/443)', '방화벽이 허용한 웹 트래픽을 WAF가 L7 수준에서 검사해 SQL Injection·XSS를 차단합니다.'],
  ['ips', 'waf', 'HTTP/HTTPS (80/443)', 'IPS가 네트워크 공격을 막고, 남은 웹 트래픽은 WAF가 애플리케이션 공격(SQLi, XSS) 관점에서 다시 검사합니다.'],
  ['fw', 'lb', 'VIP (80/443)', '방화벽은 L4의 VIP(가상 IP)로 가는 서비스 포트만 허용합니다. L4가 뒤쪽 서버들로 분산합니다.'],
  ['ips', 'lb', 'VIP (80/443)', '검사를 통과한 트래픽이 L4 스위치의 VIP로 들어가 서버들로 분산됩니다.'],
  ['waf', 'lb', 'HTTP/HTTPS → VIP', 'WAF가 검사한 깨끗한 웹 요청을 L4가 웹 서버 여러 대로 분산합니다.'],
  ['fw', 'web', 'HTTP/HTTPS (80/443)', '방화벽이 외부에서 웹 서버로 가는 80/443 포트만 허용합니다.'],
  ['ips', 'web', 'HTTP/HTTPS (80/443)', 'IPS 검사를 통과한 웹 요청이 웹 서버로 전달됩니다.'],
  ['waf', 'web', 'HTTP/HTTPS (80/443)', 'WAF가 웹 공격을 걸러 낸 요청만 웹 서버로 전달합니다.'],
  ['lb', 'web', 'HTTP (80) + Health Check', 'L4가 웹 서버들에 요청을 나누고, 헬스체크로 장애 서버를 자동 제외합니다.'],

  // 서버 계층
  ['web', 'was', 'AJP (8009) / HTTP (8080)', '웹 서버는 정적 파일을 직접 처리하고, 로그인·주문 같은 동적 요청은 WAS로 넘깁니다(3-Tier).'],
  ['lb', 'was', 'HTTP (8080) + Health Check', '내부 L4가 웹 서버에서 온 요청을 WAS 여러 대로 분산합니다.'],
  ['was', 'db', 'JDBC / SQL (3306·1521)', '업무 로직을 수행하는 WAS만 DB에 접근합니다. DB는 가장 안쪽에 두고 WAS 외에는 막습니다.'],
  ['db', 'db', 'Replication (동기/비동기 복제)', 'Primary DB의 변경 내용을 Standby로 복제해 두고, 장애가 나면 Standby로 전환합니다.'],
  ['db', 'backup', 'Backup Agent / NFS', 'DB 데이터를 주기적으로 백업 서버에 저장해 장애·랜섬웨어 상황에서 복구할 수 있게 합니다.'],
  ['fw', 'fw', 'HA Heartbeat / 세션 동기화', '두 방화벽이 상태(세션)를 동기화하는 전용 링크입니다. Active 장비가 죽어도 Standby가 끊김 없이 이어받습니다.'],
  ['lb', 'lb', 'VRRP / 세션 동기화', 'L4 두 대가 VIP를 공유하며 상태를 동기화합니다. 한 대가 장애 나면 다른 한 대가 VIP를 가져갑니다.'],

  // DMZ / 내부망
  ['fw', 'l2', 'Ethernet (구역 인터페이스)', '방화벽의 구역 인터페이스를 L2 스위치에 연결하고, 그 스위치에 해당 구역의 장비들을 모읍니다.'],
  ['fw', 'l3', 'IP 라우팅 (Inside)', '방화벽의 내부(Inside) 인터페이스는 내부망의 중심인 L3 코어 스위치로 연결됩니다.'],
  ['fw', 'mail', 'SMTP (25)', '방화벽이 외부에서 메일 서버로 가는 SMTP만 허용합니다.'],
  ['fw', 'dns', 'DNS (53)', '방화벽이 외부에서 DNS 서버로 가는 53 포트만 허용합니다.'],
  ['l2', 'web', 'Ethernet', 'DMZ 스위치에 공개 웹 서버를 연결합니다.'],
  ['l2', 'dns', 'Ethernet', 'DMZ 스위치에 외부 공개 DNS 서버를 연결합니다.'],
  ['l2', 'mail', 'Ethernet', 'DMZ 스위치에 메일 서버를 연결합니다.'],
  ['l2', 'vpn', 'Ethernet', 'DMZ 스위치에 VPN 게이트웨이를 연결합니다.'],
  ['l2', 'pc', 'Ethernet (Access 포트)', 'PC는 액세스 계층의 L2 스위치 포트에 연결됩니다.'],
  ['l3', 'l2', '802.1Q Trunk (업링크)', 'L2 액세스 스위치는 VLAN 트렁크로 L3 코어 스위치에 업링크합니다. 부서(VLAN) 간 통신은 L3가 라우팅합니다.'],
  ['l3', 'db', 'Ethernet (서버팜 VLAN)', '내부 서버는 코어 스위치의 서버팜 VLAN에 연결됩니다.'],
  ['l3', 'was', 'Ethernet (서버팜 VLAN)', '내부 업무 서버(WAS)는 코어 스위치의 서버팜 VLAN에 연결됩니다.'],
  ['l3', 'ad', 'LDAP (389) / Kerberos (88)', '인증 서버는 코어 스위치에 연결되어 사내 PC·서버·VPN의 인증 요청을 처리합니다.'],
  ['l3', 'file', 'SMB (445)', '파일 서버는 코어 스위치에 연결되어 사내 PC가 공유 폴더에 접근합니다.'],
  ['l3', 'nac', '802.1X / RADIUS / SNMP', 'NAC는 코어 스위치에 붙어 단말 접속을 감시하고, 미인가 단말은 스위치 포트를 차단하도록 제어합니다(Out-of-band).'],
  ['l3', 'siem', 'Syslog (514)', 'SIEM은 서비스 경로가 아니므로 코어 스위치에 붙어 각 장비의 로그를 수집합니다.'],
  ['l2', 'jump', 'Ethernet (관리망)', '점프 서버는 관리망 스위치에 연결됩니다. 관리망은 방화벽의 별도 인터페이스로 분리되어 업무망과 섞이지 않습니다.'],
  ['l2', 'siem', 'Syslog (514)', 'SIEM은 관리망에 두고 방화벽·서버·보안 장비의 로그를 모읍니다. 로그 수집 경로가 업무 트래픽과 분리됩니다.'],
  ['l2', 'backup', 'Backup Agent / NFS', '백업 서버는 관리망에 둡니다. 백업 트래픽이 업무망 대역폭을 잡아먹지 않고, 랜섬웨어가 업무망에서 백업까지 번지기 어렵습니다.'],
  ['l2', 'ad', 'LDAP (389) / Kerberos (88)', '도메인 컨트롤러(AD)는 관리망 스위치에 연결되어 계정·인증을 담당합니다.'],
  ['admin', 'jump', 'SSH (22) / RDP (3389)', '관리자는 서버에 직접 접속하지 않고 먼저 점프 서버에 로그인합니다. 점프 서버가 권한을 확인하고 접속을 기록한 뒤 서버로 중계합니다.'],
  ['web', 'api', 'HTTPS / REST (443)', '웹 서버는 화면을 만들고, 데이터가 필요한 기능은 API 서버를 호출해 처리합니다.'],
  ['api', 'db', 'DB 접속 (3306·5432)', 'DB에는 API 서버만 접속합니다. 웹이나 사용자가 DB에 직접 닿지 않게 하는 3-Tier 원칙입니다.'],
  ['alb', 'api', 'HTTP/HTTPS (80·443)', '클라우드 로드밸런서(CLB)가 요청을 API 서버들로 나눠 보냅니다.'],
  ['api', 's3', 'HTTPS (S3 API)', 'API 서버는 업로드 파일·이미지 같은 큰 데이터를 오브젝트 스토리지에 저장합니다.'],
  ['cicd', 'api', 'SSH / 배포 API', 'CI/CD 서버가 새 버전을 빌드·테스트한 뒤 API 서버에 자동 배포합니다.'],
  ['l3', 'l3', 'Ethernet (이중화 링크 / VRRP·HSRP)', '코어 스위치 2대는 서로 직접 연결해 상태를 주고받고, VRRP·HSRP로 게이트웨이 IP를 공유합니다. 한 대가 고장 나도 다른 한 대가 즉시 역할을 이어받습니다.'],
  ['l3', 'dns', 'DNS (53)', '사내 DNS 서버는 코어 스위치의 서버팜에 연결되어 사내 PC의 도메인 조회를 처리합니다.'],
  ['l3', 'backup', 'Backup Agent', '백업 서버는 서버팜에 연결되어 내부 서버 데이터를 수집합니다.'],
  ['fw', 'vpn', 'SSL VPN (443) / IPsec (500·4500)', 'VPN 게이트웨이는 방화벽에 연결된 DMZ에 둡니다. 방화벽은 VPN 포트만 허용하고, 터널을 해제한 트래픽은 다시 방화벽 정책을 거쳐 내부로 들어갑니다.'],
  ['router', 'l2', 'Ethernet (LAN)', '지사 라우터의 LAN 포트에 지사 스위치를 연결합니다. 소규모 지사는 라우터가 VPN과 방화벽 역할을 겸하기도 합니다.'],
  ['router', 'router', 'IPsec Site-to-Site', '두 거점의 라우터가 암호화 터널로 연결됩니다.'],

  // AWS
  ['user', 'r53', 'DNS (53)', '사용자는 먼저 Route 53에 도메인을 질의해 접속할 주소(CloudFront·ALB)를 알아냅니다.'],
  ['user', 'cf', 'HTTPS (443)', '사용자 요청은 가장 가까운 CloudFront 엣지로 들어갑니다. 캐시된 콘텐츠는 엣지에서 바로 응답합니다.'],
  ['cf', 's3', 'HTTPS (OAC)', '정적 콘텐츠(이미지·JS·CSS)는 S3를 오리진으로 사용합니다. OAC로 CloudFront만 버킷에 접근하게 합니다.'],
  ['cf', 'awswaf', 'Web ACL 연동', 'AWS WAF는 인라인 장비가 아니라 CloudFront에 Web ACL로 "연결"되어 엣지에서 웹 공격을 차단합니다.'],
  ['alb', 'awswaf', 'Web ACL 연동', 'AWS WAF를 ALB에 Web ACL로 연결해 웹 공격을 차단합니다.'],
  ['cf', 'igw', 'HTTPS (동적 오리진)', '캐시할 수 없는 동적 요청은 오리진인 ALB로 전달되며, VPC의 관문인 인터넷 게이트웨이를 통해 들어갑니다.'],
  ['internet', 'igw', 'IP 라우팅', '인터넷 트래픽이 VPC로 들어오는 유일한 관문이 인터넷 게이트웨이(IGW)입니다.'],
  ['igw', 'alb', 'HTTP/HTTPS (80/443)', 'IGW를 통과한 요청은 퍼블릭 서브넷의 ALB로 전달됩니다.'],
  ['alb', 'ec2', 'HTTP (Target Group)', 'ALB가 프라이빗 서브넷의 EC2 여러 대에 요청을 분산합니다. EC2는 외부에 직접 노출되지 않습니다.'],
  ['ec2', 'rds', 'MySQL (3306)', 'EC2의 애플리케이션이 프라이빗 서브넷의 RDS에 접속합니다. RDS 보안 그룹은 EC2 보안 그룹만 허용합니다.'],
  ['rds', 'rds', 'Multi-AZ 동기 복제', '다른 가용 영역(AZ)의 Standby로 동기 복제하고, 장애가 나면 자동으로 전환(Failover)합니다.'],
  ['ec2', 'natgw', 'Outbound (SNAT)', '프라이빗 EC2가 OS 패치나 외부 API를 호출할 때 NAT 게이트웨이를 통해 나갑니다. 외부에서 들어오는 연결은 불가합니다.'],
  ['igw', 'natgw', 'Outbound 라우팅', 'NAT 게이트웨이는 퍼블릭 서브넷에 있으며, IGW를 통해 인터넷으로 나갑니다.'],
  ['admin', 'igw', 'SSH (22)', '관리자는 인터넷 → IGW를 거쳐 퍼블릭 서브넷의 Bastion으로 접속합니다.'],
  ['admin', 'internet', 'SSH (22)', '관리자도 인터넷을 거쳐 접속합니다.'],
  ['igw', 'bastion', 'SSH (22)', 'Bastion은 퍼블릭 서브넷에 있어 IGW를 통해 관리자 접속을 받습니다(허용 IP만).'],
  ['bastion', 'ec2', 'SSH (22)', '관리자는 Bastion을 "점프"해서만 프라이빗 EC2에 SSH 접속합니다. EC2는 Bastion 보안 그룹만 22번을 허용합니다.'],
  ['ec2', 'cache', 'Redis (6379)', 'EC2가 세션·자주 쓰는 데이터를 ElastiCache에서 먼저 조회해 DB 부하를 줄입니다.'],
  ['ec2', 'vpce', 'HTTPS (사설 경로)', '프라이빗 EC2가 인터넷이나 NAT를 거치지 않고 VPC 엔드포인트로 S3에 접근합니다.'],
  ['vpce', 's3', 'AWS 내부망', 'VPC 엔드포인트가 AWS 내부 네트워크로 S3와 연결됩니다.'],

  // 하이브리드
  ['router', 'vgw', 'IPsec Site-to-Site VPN', '온프레미스 라우터(고객 게이트웨이)와 AWS VGW 사이에 인터넷 위로 IPsec 터널을 맺습니다.'],
  ['router', 'dx', 'Direct Connect (전용선, BGP)', '온프레미스 라우터를 Direct Connect 전용선에 연결합니다. 인터넷을 거치지 않아 안정적입니다.'],
  ['dx', 'vgw', 'Private VIF (BGP)', 'Direct Connect의 Private VIF가 VPC의 VGW에 연결되어 사설 IP로 통신합니다.'],
  ['vgw', 'ec2', 'VPC 라우팅 (Route Table)', 'VGW로 들어온 온프레미스 트래픽은 라우팅 테이블을 따라 프라이빗 서브넷의 EC2로 전달됩니다.'],
  ['user', 'igw', 'HTTPS (443)', '외부 사용자가 인터넷을 거쳐 VPC의 IGW로 들어옵니다.'],
];

const MAP = new Map<string, Relation>();
for (const [a, b, protocol, reason] of ROWS) {
  if (MAP.has(pairKey(a, b))) throw new Error(`duplicate relation ${a}|${b}`);
  MAP.set(pairKey(a, b), { protocol, reason });
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function relationFor(typeA: string, typeB: string): Relation {
  const r = MAP.get(pairKey(typeA, typeB));
  if (r) return r;
  const A = getComponent(typeA);
  const B = getComponent(typeB);
  const pa = A.protocols[0]?.name ?? '';
  const pb = B.protocols[0]?.name ?? '';
  return {
    protocol: pa === pb ? pa : `${pa} ↔ ${pb}`,
    reason: `${josa(A.name, '와/과')} ${josa(B.name, '이/가')} 직접 연결됩니다.`,
  };
}

export function relationsOf(type: string): (Relation & { other: string })[] {
  const seen = new Set<string>();
  const out: (Relation & { other: string })[] = [];
  for (const [a, b, protocol, reason] of ROWS) {
    if (a !== type && b !== type) continue;
    const other = a === type ? b : a;
    if (seen.has(other)) continue;
    seen.add(other);
    out.push({ other, protocol, reason });
  }
  return out;
}

export function hasRelation(typeA: string, typeB: string): boolean {
  return MAP.has(pairKey(typeA, typeB));
}
