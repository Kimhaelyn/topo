import type { Category, ComponentInfo } from '../engine/types';

export const CATEGORY_LABEL: Record<Category, string> = {
  network: '네트워크',
  security: '보안',
  server: '서버',
  client: '사용자',
  cloud: '클라우드',
};

export const COMPONENTS: ComponentInfo[] = [
  // ───────── 사용자 ─────────
  {
    id: 'user', name: '외부 사용자', short: 'USER', category: 'client',
    summary: '인터넷을 통해 서비스에 접속하는 고객·사용자',
    roles: ['브라우저나 앱으로 서비스를 요청하는 출발점', '트래픽 흐름의 가장 바깥쪽'],
    protocols: [
      { name: 'HTTPS', port: '443/TCP', desc: '암호화된 웹 요청' },
      { name: 'DNS', port: '53/UDP', desc: '도메인 → IP 주소 조회' },
    ],
    placement: '구성도 최상단(외부망)',
    tips: ['사용자는 항상 인터넷(또는 CDN/DNS)을 거쳐 들어오며, 내부 장비와 직접 연결되지 않습니다.'],
  },
  {
    id: 'remote', name: '원격 근무자', short: 'RMT', category: 'client',
    summary: '사외에서 VPN으로 사내망에 접속하는 임직원',
    roles: ['VPN 클라이언트로 터널을 맺고 사내 자원에 접근', 'MFA 등 추가 인증 대상'],
    protocols: [
      { name: 'SSL VPN', port: '443/TCP', desc: 'TLS 기반 원격 접속' },
      { name: 'IPsec', port: '500·4500/UDP', desc: 'IKE 키 교환 + ESP 암호화' },
    ],
    placement: '외부망(인터넷 바깥쪽)',
    tips: ['원격 근무자는 인터넷 → 방화벽 → VPN 게이트웨이를 거쳐야만 내부에 들어올 수 있습니다.'],
  },
  {
    id: 'pc', name: '사내 PC', short: 'PC', category: 'client',
    summary: '사내망에 연결된 임직원 업무용 단말',
    roles: ['업무 시스템·파일서버 사용', '보안 정책(NAC, 백신, DLP) 적용 대상'],
    protocols: [
      { name: 'Ethernet', desc: 'L2 스위치 액세스 포트에 연결' },
      { name: 'DHCP', port: '67·68/UDP', desc: 'IP 자동 할당' },
      { name: 'SMB / HTTPS', port: '445·443/TCP', desc: '파일서버·업무시스템 접근' },
    ],
    placement: '내부망 최하단(액세스 계층)',
    tips: ['PC는 L2(액세스) 스위치에 붙고, L2 → L3(코어) 스위치로 집선됩니다.'],
  },
  {
    id: 'admin', name: '관리자', short: 'ADM', category: 'client',
    summary: '서버·장비를 관리하는 운영자',
    roles: ['Bastion(점프 호스트)을 통해서만 서버에 접속', '접근 이력이 기록되어야 함'],
    protocols: [
      { name: 'SSH', port: '22/TCP', desc: '리눅스 서버 원격 관리' },
      { name: 'RDP', port: '3389/TCP', desc: '윈도우 서버 원격 관리' },
    ],
    placement: '외부망 또는 관리망',
    tips: ['서버에 직접 SSH를 열지 말고, Bastion Host 한 곳만 허용하는 것이 원칙입니다.'],
  },

  // ───────── 네트워크 ─────────
  {
    id: 'internet', name: '인터넷', short: 'NET', category: 'network',
    summary: 'ISP들이 연결된 공용 네트워크',
    roles: ['외부 사용자와 회사 네트워크를 이어 주는 공용망', '신뢰할 수 없는 영역(Untrust)'],
    protocols: [
      { name: 'BGP', port: '179/TCP', desc: 'ISP 간 경로 교환' },
      { name: 'IP', desc: '패킷 전달' },
    ],
    placement: '외부망(최상단)',
    tips: ['인터넷 쪽은 항상 Untrust 구역입니다. 회사로 들어오는 첫 관문은 경계 라우터입니다.'],
  },
  {
    id: 'router', name: '라우터', short: 'RT', category: 'network',
    summary: '서로 다른 네트워크 사이에서 경로를 결정하는 L3 장비',
    roles: ['ISP 회선을 수용하는 경계(Edge) 라우터', '라우팅 테이블에 따라 패킷 전달', '기본 ACL로 1차 필터링'],
    protocols: [
      { name: 'BGP', port: '179/TCP', desc: 'ISP와 경로 교환(멀티호밍)' },
      { name: 'OSPF', desc: '내부 동적 라우팅(IP 프로토콜 89)' },
      { name: 'Static Route', desc: '정적 경로' },
    ],
    placement: '인터넷 바로 아래, 방화벽 앞',
    tips: ['라우터는 "길 찾기", 방화벽은 "출입 통제"입니다. 순서는 인터넷 → 라우터 → 방화벽.'],
  },
  {
    id: 'l3', name: 'L3 코어 스위치', short: 'L3', category: 'network',
    summary: '내부망의 중심에서 VLAN 간 라우팅과 집선을 담당',
    roles: ['여러 L2 스위치·서버를 모으는 코어/백본', 'VLAN 간 라우팅(Inter-VLAN Routing)', '내부망 트래픽의 허브'],
    protocols: [
      { name: '802.1Q', desc: 'VLAN 태깅(트렁크)' },
      { name: 'OSPF / Static', desc: '내부 라우팅' },
      { name: 'VRRP / HSRP', desc: '게이트웨이 이중화' },
    ],
    placement: '내부 방화벽 아래, 내부망 중심',
    tips: ['내부 서버팜과 L2 스위치는 L3 코어에 모입니다.', '서로 다른 VLAN(부서)끼리의 통신은 L3가 라우팅합니다.'],
  },
  {
    id: 'l2', name: 'L2 스위치', short: 'L2', category: 'network',
    summary: 'MAC 주소로 같은 네트워크 내 프레임을 전달하는 액세스 스위치',
    roles: ['PC·서버 같은 단말을 여러 포트로 수용', 'VLAN으로 브로드캐스트 영역 분리', '상위 L3 스위치로 업링크'],
    protocols: [
      { name: 'Ethernet', desc: 'MAC 기반 프레임 전달' },
      { name: '802.1Q', desc: 'VLAN 트렁크' },
      { name: 'STP', desc: '루프 방지' },
    ],
    placement: '액세스 계층(단말 바로 위) 또는 DMZ 서버 집선',
    tips: ['L2 스위치는 라우팅을 하지 않습니다. 다른 대역과 통신하려면 L3 스위치·라우터·방화벽을 거쳐야 합니다.'],
  },
  {
    id: 'lb', name: 'L4 스위치 (로드밸런서)', short: 'L4', category: 'network',
    summary: 'IP·포트 기준으로 여러 서버에 트래픽을 분산',
    roles: ['서버 여러 대에 요청을 분산(Round Robin, Least Connection 등)', '헬스체크로 장애 서버 자동 제외', 'VIP(가상 IP) 하나로 서비스 제공'],
    protocols: [
      { name: 'TCP/UDP', desc: 'L4 포트 기반 분산' },
      { name: 'Health Check', desc: 'TCP·HTTP 주기적 상태 확인' },
      { name: 'VRRP', desc: 'L4 장비 이중화' },
    ],
    placement: 'WAF 뒤, 분산 대상 서버(Web/WAS) 바로 앞',
    tips: ['L4는 "분산 대상 서버들 바로 앞"에 둡니다.', 'Web과 WAS가 둘 다 여러 대라면 그 사이에도 내부 L4를 둘 수 있습니다.'],
  },

  // ───────── 보안 ─────────
  {
    id: 'ddos', name: 'Anti-DDoS', short: 'DDoS', category: 'security',
    summary: '대량 트래픽 공격(DDoS)을 탐지·완화하는 장비',
    roles: ['SYN Flood, UDP Flood 같은 볼류메트릭 공격 차단', '정상 트래픽만 방화벽으로 전달해 방화벽 세션 고갈 방지'],
    protocols: [
      { name: 'Inline (L3/L4)', desc: '트래픽 경로에 직접 설치' },
      { name: 'NetFlow', desc: '트래픽 이상 징후 분석' },
    ],
    placement: '라우터와 방화벽 사이(가장 바깥쪽 보안 장비)',
    tips: ['DDoS 트래픽은 방화벽이 처리하기 전에 막아야 합니다. 그래서 방화벽보다 바깥에 둡니다.'],
  },
  {
    id: 'fw', name: '방화벽', short: 'FW', category: 'security',
    summary: 'IP·포트·프로토콜 정책으로 트래픽을 허용/차단하는 접근 통제 장비',
    roles: ['외부/DMZ/내부 구역(Zone) 간 접근 통제', '상태 기반(Stateful) 세션 검사', 'NAT로 내부 IP 은닉'],
    protocols: [
      { name: 'ACL 정책', desc: '출발지·목적지 IP, 포트 기준 허용/차단' },
      { name: 'NAT/PAT', desc: '사설 ↔ 공인 IP 변환' },
      { name: 'HA Sync', desc: '이중화 시 세션 동기화' },
    ],
    placement: '라우터(또는 Anti-DDoS) 바로 뒤, 구역 경계마다',
    tips: ['"기본 차단(Default Deny), 필요한 것만 허용"이 원칙입니다.', '방화벽은 포트까지만 봅니다. 허용된 443 안의 공격은 IPS/WAF가 봅니다.'],
  },
  {
    id: 'ips', name: 'IPS', short: 'IPS', category: 'security',
    summary: '패킷 내용을 검사해 침입을 실시간 탐지·차단',
    roles: ['시그니처·이상행위 기반 공격 탐지', '인라인으로 공격 패킷 즉시 차단', '취약점 공격·웜·스캔 방어'],
    protocols: [
      { name: 'Inline / DPI', desc: '패킷 페이로드 심층 검사' },
      { name: 'Syslog', port: '514/UDP', desc: '탐지 로그를 SIEM으로 전송' },
    ],
    placement: '방화벽 뒤, WAF 앞',
    tips: ['방화벽이 1차로 걸러 검사량을 줄인 뒤 IPS가 정밀 검사합니다.', 'IDS는 탐지만(미러링), IPS는 차단까지(인라인)입니다.'],
  },
  {
    id: 'waf', name: 'WAF', short: 'WAF', category: 'security',
    summary: '웹 애플리케이션 공격을 막는 L7 방화벽',
    roles: ['SQL Injection, XSS, 파일 업로드 공격 차단', 'HTTP 요청·응답 검사(개인정보 유출 방지)', 'OWASP Top 10 대응'],
    protocols: [
      { name: 'HTTP/HTTPS', port: '80·443/TCP', desc: 'L7 요청 내용 검사' },
      { name: 'SSL Offload', desc: '암호화 해제 후 검사' },
    ],
    placement: 'IPS(또는 방화벽) 뒤, L4/웹 서버 앞',
    tips: ['WAF는 웹 트래픽 전용입니다. 그래서 웹 서버 바로 앞(또는 L4 앞)에 둡니다.'],
  },
  {
    id: 'vpn', name: 'VPN 게이트웨이', short: 'VPN', category: 'security',
    summary: '암호화 터널로 외부에서 내부망에 안전하게 접속하게 해 주는 장비',
    roles: ['원격 근무자 SSL VPN 접속 종단', '지사·클라우드와 Site-to-Site IPsec 터널', '사용자 인증(AD/RADIUS) 연동'],
    protocols: [
      { name: 'SSL VPN', port: '443/TCP', desc: '원격 사용자 접속' },
      { name: 'IPsec (IKE/ESP)', port: '500·4500/UDP', desc: '거점 간 터널' },
      { name: 'RADIUS / LDAP', port: '1812/UDP · 389/TCP', desc: '인증 서버 연동' },
    ],
    placement: '방화벽에 연결된 DMZ(또는 방화벽 뒤)',
    tips: ['VPN 장비도 공격 대상이므로 방화벽 뒤 DMZ에 두고, 인증은 내부 AD와 연동합니다.'],
  },
  {
    id: 'nac', name: 'NAC', short: 'NAC', category: 'security',
    summary: '내부망에 접속하는 단말을 인증·검사하는 네트워크 접근 제어',
    roles: ['미인가 단말 차단', '백신·패치 여부(무결성) 검사 후 접속 허용', '단말 IP/MAC 관리'],
    protocols: [
      { name: '802.1X', desc: '포트 기반 인증' },
      { name: 'RADIUS', port: '1812/UDP', desc: '인증 서버 통신' },
      { name: 'SNMP / ARP', desc: '스위치 연동·단말 탐지' },
    ],
    placement: '내부망 코어 스위치에 연결(Out-of-band)',
    tips: ['NAC는 트래픽 경로 한가운데가 아니라 코어 스위치 옆에서 스위치를 제어합니다.'],
  },
  {
    id: 'siem', name: 'SIEM (로그 분석)', short: 'SIEM', category: 'security',
    summary: '여러 장비의 로그를 모아 상관 분석하는 보안 관제 시스템',
    roles: ['방화벽·IPS·서버 로그 통합 수집', '상관 분석으로 공격 징후 탐지', '보안 관제·감사 증적'],
    protocols: [
      { name: 'Syslog', port: '514/UDP·TCP', desc: '장비 로그 수신' },
      { name: 'SNMP Trap', port: '162/UDP', desc: '장비 이벤트 수신' },
    ],
    placement: '내부망 서버팜(코어 스위치에 연결)',
    tips: ['로그만 받으면 되므로 서비스 경로가 아니라 코어 스위치에 붙입니다.'],
  },

  // ───────── 서버 ─────────
  {
    id: 'web', name: '웹 서버', short: 'WEB', category: 'server',
    summary: '정적 콘텐츠를 제공하고 동적 요청을 WAS로 넘기는 서버',
    roles: ['HTML·이미지 등 정적 파일 응답', '동적 요청을 WAS로 프록시', 'SSL 종단 처리'],
    protocols: [
      { name: 'HTTP/HTTPS', port: '80·443/TCP', desc: '클라이언트 요청 수신' },
      { name: 'AJP / HTTP', port: '8009·8080/TCP', desc: 'WAS로 요청 전달' },
    ],
    placement: 'DMZ(외부 공개 영역)',
    tips: ['예: Apache, Nginx', '웹 서버는 DB에 직접 붙지 않습니다(3-Tier 원칙).'],
  },
  {
    id: 'was', name: 'WAS', short: 'WAS', category: 'server',
    summary: '비즈니스 로직을 실행하는 애플리케이션 서버',
    roles: ['로그인·주문 같은 동적 로직 처리', 'DB 조회·저장', '세션 관리'],
    protocols: [
      { name: 'AJP / HTTP', port: '8009·8080/TCP', desc: '웹 서버로부터 요청 수신' },
      { name: 'JDBC / SQL', port: '3306·1521/TCP', desc: 'DB 접속' },
    ],
    placement: '내부망(웹 서버 뒤, DB 앞)',
    tips: ['예: Tomcat, JEUS, WebLogic', 'DB에 접근하는 유일한 계층이어야 보안이 단순해집니다.'],
  },
  {
    id: 'db', name: 'DB 서버', short: 'DB', category: 'server',
    summary: '데이터를 저장·조회하는 데이터베이스 서버',
    roles: ['고객·주문 등 핵심 데이터 저장', '트랜잭션 처리', '복제(Replication)로 이중화'],
    protocols: [
      { name: 'MySQL', port: '3306/TCP', desc: '' },
      { name: 'Oracle', port: '1521/TCP', desc: '' },
      { name: 'MSSQL', port: '1433/TCP', desc: '' },
      { name: 'PostgreSQL', port: '5432/TCP', desc: '' },
    ],
    placement: '가장 안쪽 내부망(WAS 뒤)',
    tips: ['DB는 절대 외부에 노출하지 않습니다. WAS만 접근을 허용합니다.'],
  },
  {
    id: 'dns', name: 'DNS 서버', short: 'DNS', category: 'server',
    summary: '도메인 이름을 IP 주소로 변환',
    roles: ['외부용: 회사 도메인 질의 응답', '내부용: 사내 도메인 해석'],
    protocols: [
      { name: 'DNS', port: '53/UDP·TCP', desc: '질의(UDP), 영역 전송(TCP)' },
    ],
    placement: '외부 공개용은 DMZ',
    tips: ['외부에서 질의를 받아야 하므로 공개 DNS는 DMZ에 둡니다.'],
  },
  {
    id: 'mail', name: '메일 서버', short: 'MAIL', category: 'server',
    summary: '이메일 송수신 서버',
    roles: ['외부 메일 수신·발송(MTA)', '스팸·악성 첨부 필터링 연동'],
    protocols: [
      { name: 'SMTP', port: '25·587/TCP', desc: '메일 전송' },
      { name: 'IMAP / POP3', port: '993·995/TCP', desc: '메일 조회' },
    ],
    placement: 'DMZ',
    tips: ['외부 메일을 받아야 하므로 DMZ에 위치합니다.'],
  },
  {
    id: 'file', name: '파일 서버 / NAS', short: 'NAS', category: 'server',
    summary: '사내 문서를 공유·저장하는 서버',
    roles: ['부서별 공유 폴더', '접근 권한(ACL) 관리'],
    protocols: [
      { name: 'SMB/CIFS', port: '445/TCP', desc: '윈도우 파일 공유' },
      { name: 'NFS', port: '2049/TCP', desc: '리눅스 파일 공유' },
    ],
    placement: '내부망 서버팜',
    tips: ['외부에 공개하지 않는 내부 전용 자원입니다.'],
  },
  {
    id: 'ad', name: 'AD / 인증 서버', short: 'AD', category: 'server',
    summary: '사용자 계정과 인증을 중앙에서 관리',
    roles: ['계정·그룹 관리, 로그인 인증', 'VPN·NAC 인증 백엔드', '그룹 정책(GPO) 배포'],
    protocols: [
      { name: 'LDAP / LDAPS', port: '389·636/TCP', desc: '디렉터리 조회' },
      { name: 'Kerberos', port: '88/TCP·UDP', desc: '윈도우 인증' },
      { name: 'RADIUS', port: '1812/UDP', desc: 'VPN·무선 인증' },
    ],
    placement: '내부망 서버팜',
    tips: ['인증 서버는 가장 중요한 자산 중 하나로 내부망에 둡니다.'],
  },
  {
    id: 'backup', name: '백업 서버', short: 'BAK', category: 'server',
    summary: 'DB·서버 데이터를 주기적으로 백업',
    roles: ['정기 백업(Full/Incremental)', '랜섬웨어·장애 시 복구'],
    protocols: [
      { name: 'Backup Agent', desc: '백업 SW 전용 포트' },
      { name: 'NFS / iSCSI', desc: '스토리지 전송' },
    ],
    placement: '내부망, DB 옆(별도 백업망 권장)',
    tips: ['3-2-1 원칙: 사본 3개, 매체 2종, 1개는 외부 보관.'],
  },
  {
    id: 'jump', name: '점프 서버 (접근제어)', short: 'JMP', category: 'security',
    summary: '서버 관리 접속을 한 곳으로 모아 통제하고 기록하는 경유 서버',
    roles: ['관리자 SSH/RDP 접속의 단일 관문', '사용자별 접속 권한·명령어 통제, 세션 녹화', '서버로 가는 직접 관리 경로를 없애 공격 면을 줄임'],
    protocols: [
      { name: 'SSH', port: '22/TCP', desc: '리눅스 서버 관리' },
      { name: 'RDP', port: '3389/TCP', desc: '윈도우 서버 관리' },
    ],
    placement: '관리망',
    tips: ['서버의 관리 포트(22·3389)는 점프 서버 IP에서 오는 접속만 허용합니다.', '클라우드에서는 Bastion Host가 같은 역할입니다.'],
  },
  {
    id: 'api', name: 'API 서버', short: 'API', category: 'server',
    summary: '웹·앱이 호출하는 기능을 HTTP API로 제공',
    roles: ['REST/JSON 요청 처리, 비즈니스 로직 수행', 'DB·스토리지 접근을 대신 수행', '인증 토큰 검증'],
    protocols: [
      { name: 'HTTPS (REST)', port: '443/TCP', desc: '웹·앱 → API' },
      { name: 'DB 접속', port: '3306·5432/TCP', desc: 'API → DB' },
    ],
    placement: '업무망 서버팜 또는 클라우드 VPC',
    tips: ['화면(웹)과 데이터(DB) 사이에서 규칙을 지키는 문지기입니다. 웹이 DB에 직접 붙지 않게 합니다.'],
  },
  {
    id: 'cicd', name: 'CI/CD 서버', short: 'CI/CD', category: 'server',
    summary: '코드 빌드·테스트·배포를 자동으로 처리하는 파이프라인',
    roles: ['코드 push 시 빌드·테스트 자동 실행', '검증된 결과물을 서버에 자동 배포'],
    protocols: [
      { name: 'Git', port: '22·443/TCP', desc: '저장소에서 코드 가져오기' },
      { name: 'SSH / 배포 API', desc: '대상 서버에 배포' },
    ],
    placement: '클라우드 VPC 또는 관리망',
    tips: ['배포 권한이 크므로 접근 통제와 비밀값(Secrets) 관리가 중요합니다.'],
  },

  // ───────── 클라우드 (AWS) ─────────
  {
    id: 'r53', name: 'Route 53', short: 'R53', category: 'cloud',
    summary: 'AWS 관리형 DNS 서비스',
    roles: ['도메인 질의 응답', '헬스체크 기반 장애 조치 라우팅', '지연 시간·지역 기반 라우팅'],
    protocols: [{ name: 'DNS', port: '53/UDP', desc: '도메인 질의' }],
    placement: 'VPC 바깥(글로벌 서비스)',
    tips: ['사용자는 먼저 DNS로 주소를 알아낸 다음 CloudFront/ALB로 접속합니다.'],
  },
  {
    id: 'cf', name: 'CloudFront (CDN)', short: 'CDN', category: 'cloud',
    summary: '전 세계 엣지에서 콘텐츠를 캐싱해 전달하는 CDN',
    roles: ['정적 콘텐츠 캐싱으로 지연 감소', '오리진(S3, ALB) 보호', 'AWS WAF·Shield 연동'],
    protocols: [{ name: 'HTTPS', port: '443/TCP', desc: '사용자 ↔ 엣지 ↔ 오리진' }],
    placement: 'VPC 바깥(엣지 로케이션)',
    tips: ['정적 파일은 S3 오리진, 동적 요청은 ALB 오리진으로 보냅니다.'],
  },
  {
    id: 'awswaf', name: 'AWS WAF', short: 'WAF', category: 'cloud',
    summary: 'CloudFront·ALB에 붙이는 관리형 웹 방화벽',
    roles: ['SQLi·XSS 차단(관리형 규칙)', 'IP·국가 차단, 요청 빈도 제한'],
    protocols: [{ name: 'Web ACL', desc: 'CloudFront/ALB에 연결(Association)' }],
    placement: 'CloudFront 또는 ALB에 연동',
    tips: ['온프레미스 WAF처럼 인라인 장비가 아니라 CloudFront·ALB에 "붙이는" 서비스입니다.'],
  },
  {
    id: 'igw', name: '인터넷 게이트웨이', short: 'IGW', category: 'cloud',
    summary: 'VPC와 인터넷을 연결하는 관문',
    roles: ['퍼블릭 서브넷의 인바운드/아웃바운드 인터넷 통신', '퍼블릭 IP ↔ 프라이빗 IP 변환'],
    protocols: [{ name: 'Route Table', desc: '0.0.0.0/0 → IGW' }],
    placement: 'VPC 경계',
    tips: ['라우팅 테이블에 IGW 경로가 있는 서브넷이 "퍼블릭 서브넷"입니다.'],
  },
  {
    id: 'alb', name: 'ALB (로드밸런서)', short: 'ALB', category: 'cloud',
    summary: 'L7 기반 AWS 관리형 로드밸런서',
    roles: ['EC2 여러 대에 HTTP 요청 분산', '경로·호스트 기반 라우팅', 'SSL 종료, 헬스체크'],
    protocols: [
      { name: 'HTTP/HTTPS', port: '80·443/TCP', desc: '리스너' },
      { name: 'Target Group', desc: 'EC2로 전달' },
    ],
    placement: '퍼블릭 서브넷',
    tips: ['ALB는 퍼블릭 서브넷, 서버(EC2)는 프라이빗 서브넷에 두는 것이 정석입니다.'],
  },
  {
    id: 'ec2', name: 'EC2 (서버)', short: 'EC2', category: 'cloud',
    summary: 'AWS 가상 서버',
    roles: ['웹/WAS 애플리케이션 실행', 'Auto Scaling으로 대수 자동 조절'],
    protocols: [
      { name: 'HTTP', port: '80·8080/TCP', desc: 'ALB로부터 요청 수신' },
      { name: 'SSH', port: '22/TCP', desc: 'Bastion을 통한 관리' },
    ],
    placement: '프라이빗 서브넷',
    tips: ['보안 그룹에서 ALB 보안 그룹만 인바운드로 허용합니다.'],
  },
  {
    id: 'rds', name: 'RDS (DB)', short: 'RDS', category: 'cloud',
    summary: 'AWS 관리형 관계형 데이터베이스',
    roles: ['MySQL·PostgreSQL 등 관리형 DB', 'Multi-AZ 대기 인스턴스로 자동 장애 조치', '자동 백업'],
    protocols: [{ name: 'MySQL / PostgreSQL', port: '3306·5432/TCP', desc: 'EC2에서 접속' }],
    placement: '프라이빗(DB) 서브넷',
    tips: ['Multi-AZ = 다른 가용 영역에 동기 복제 대기본을 두어 장애 시 자동 전환.'],
  },
  {
    id: 's3', name: 'S3 (스토리지)', short: 'S3', category: 'cloud',
    summary: '객체 스토리지(정적 파일, 백업, 로그)',
    roles: ['이미지·JS 등 정적 콘텐츠 저장', 'CloudFront 오리진', '로그·백업 보관'],
    protocols: [{ name: 'HTTPS (REST API)', port: '443/TCP', desc: '객체 업로드/다운로드' }],
    placement: 'VPC 바깥(리전 서비스)',
    tips: ['버킷은 비공개로 두고 CloudFront(OAC)로만 접근하게 하는 것이 안전합니다.'],
  },
  {
    id: 'natgw', name: 'NAT 게이트웨이', short: 'NAT', category: 'cloud',
    summary: '프라이빗 서브넷의 아웃바운드 인터넷 통신용',
    roles: ['프라이빗 EC2의 패치·외부 API 호출 허용', '외부에서 들어오는 연결은 차단'],
    protocols: [{ name: 'SNAT', desc: '사설 IP → NAT GW 퍼블릭 IP' }],
    placement: '퍼블릭 서브넷(IGW와 연결)',
    tips: ['나가는 것만 되고 들어오는 것은 안 됩니다. NAT GW 자체는 퍼블릭 서브넷에 둡니다.'],
  },
  {
    id: 'bastion', name: 'Bastion Host', short: 'BST', category: 'cloud',
    summary: '프라이빗 서버 관리용 점프 서버',
    roles: ['관리자 SSH 접속의 단일 진입점', '접속 로그 기록'],
    protocols: [{ name: 'SSH', port: '22/TCP', desc: '관리자 → Bastion → EC2' }],
    placement: '퍼블릭 서브넷',
    tips: ['요즘은 SSM Session Manager로 Bastion 없이 관리하기도 합니다.'],
  },
  {
    id: 'cache', name: 'ElastiCache', short: 'REDIS', category: 'cloud',
    summary: '관리형 인메모리 캐시(Redis/Memcached)',
    roles: ['세션 저장소', '자주 조회하는 데이터 캐싱으로 DB 부하 감소'],
    protocols: [{ name: 'Redis', port: '6379/TCP', desc: 'EC2에서 접속' }],
    placement: '프라이빗 서브넷',
    tips: ['조회 전에 캐시를 먼저 확인하고, 없을 때만 DB를 조회합니다(Cache-Aside).'],
  },
  {
    id: 'vpce', name: 'VPC 엔드포인트', short: 'VPCE', category: 'cloud',
    summary: '인터넷을 거치지 않고 AWS 서비스(S3 등)에 사설 연결',
    roles: ['프라이빗 EC2 → S3 통신을 AWS 내부망으로', 'NAT 비용 절감, 보안 강화'],
    protocols: [{ name: 'Gateway / Interface Endpoint', desc: '라우팅 테이블 또는 ENI' }],
    placement: 'VPC 내부',
    tips: ['S3·DynamoDB는 Gateway 엔드포인트(무료)를 쓸 수 있습니다.'],
  },
  {
    id: 'vgw', name: '가상 프라이빗 게이트웨이', short: 'VGW', category: 'cloud',
    summary: 'VPC 쪽 VPN·Direct Connect 종단점',
    roles: ['온프레미스와 VPC 간 IPsec VPN 종단', 'Direct Connect 연결 수용'],
    protocols: [
      { name: 'IPsec', port: '500·4500/UDP', desc: 'Site-to-Site VPN' },
      { name: 'BGP', port: '179/TCP', desc: '동적 경로 교환' },
    ],
    placement: 'VPC 경계(온프레미스 방향)',
    tips: ['온프레미스 쪽 장비는 고객 게이트웨이(CGW, 보통 라우터·방화벽)라고 부릅니다.'],
  },
  {
    id: 'dx', name: 'Direct Connect', short: 'DX', category: 'cloud',
    summary: '온프레미스와 AWS를 잇는 전용선',
    roles: ['인터넷을 거치지 않는 안정적·저지연 연결', '대용량 전송'],
    protocols: [
      { name: '802.1Q VLAN', desc: '가상 인터페이스(VIF)' },
      { name: 'BGP', port: '179/TCP', desc: '경로 교환' },
    ],
    placement: '온프레미스 라우터 ↔ VGW 사이',
    tips: ['전용선 장애에 대비해 IPsec VPN을 백업 경로로 함께 구성하는 경우가 많습니다.'],
  },
];

const BY_ID = new Map(COMPONENTS.map((c) => [c.id, c]));

export function getComponent(id: string): ComponentInfo {
  const c = BY_ID.get(id);
  if (!c) throw new Error(`unknown component ${id}`);
  return c;
}
