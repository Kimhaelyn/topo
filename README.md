# Infra Lab

아이폰에서 인프라 구성도를 반복 연습하는 개인용 학습 PWA입니다. 장비를 직접 연결하면 자동 채점되고, 각 연결의 프로토콜과 이유를 해설로 보여 줍니다.

- 기획: [docs/기획서.md](docs/기획서.md)
- 서버·유료 API 없음. 모든 데이터는 기기(localStorage)에만 저장되고 오프라인에서도 동작합니다.

## 로컬 실행

```bash
npm install
npm run dev        # http://localhost:5173 (같은 Wi-Fi의 아이폰에서는 표시되는 Network 주소로 접속)
npm run check      # 문제 생성기 검증 (시나리오 8종 × 난이도 3종 × 시드 1000개: 연결·겹침·구역 배치 검사)
npm run build      # dist/ 에 배포용 파일 생성
npm run preview    # 빌드 결과 미리보기
```

> 아이폰에서 `npm run dev`의 Network 주소(http)로 접속하면 화면 확인은 됩니다. 다만 http 주소에서는 오프라인 기능(서비스 워커)이 동작하지 않습니다. 홈 화면 설치용으로는 아래 HTTPS 배포를 이용하세요.

## 무료 배포 (GitHub Pages)

1. GitHub에서 **Public** 저장소를 만듭니다. Pages는 공개 저장소일 때만 무료입니다.
2. 이 폴더를 push합니다.
   ```bash
   git remote add origin https://github.com/<계정>/infra-lab.git
   git push -u origin main
   ```
3. 저장소 **Settings → Pages → Source: GitHub Actions**를 선택합니다.
4. Actions 탭에서 배포가 끝나면 `https://<계정>.github.io/infra-lab/` 주소가 생깁니다.

이후에는 `main`에 push할 때마다 자동으로 다시 배포됩니다. 설치된 앱은 다음에 열 때 자동으로 업데이트됩니다.

비공개로 두고 싶다면 Cloudflare Pages(무료)에 `dist` 폴더를 직접 업로드하는 방법도 있습니다.

## 아이폰에 설치

1. **Safari**로 배포 주소를 엽니다. Chrome 앱에서는 설치가 제한될 수 있습니다.
2. 하단 **공유 버튼(□↑)** → **홈 화면에 추가** → 추가
3. 홈 화면의 Infra Lab 아이콘으로 실행합니다. 전체 화면으로 열리고 오프라인에서도 사용할 수 있습니다.

> 학습 기록은 기기에만 저장됩니다. 기록 탭 → **백업**으로 가끔 JSON 파일을 저장해 두면 기기를 바꿔도 **복원**할 수 있습니다.

## 구조

| 경로 | 내용 |
|---|---|
| `src/data/components.ts` | 장비 사전(역할, 프로토콜·포트, 배치 위치, 팁) |
| `src/data/relations.ts` | 장비 쌍별 연결 프로토콜·이유 |
| `src/engine/generator.ts` | 시나리오별 문제 생성기(시드 기반) |
| `src/engine/grader.ts` | 채점, 오답 해설(규칙 + 최단경로), 힌트 |
| `src/store/storage.ts` | 학습 기록, 취약 연결 통계, 백업/복원 |
| `src/screens/*` | 홈 · 풀이 · 학습(사전/원리/퀴즈) · 기록 |

시나리오를 추가하려면 `generator.ts`에 `Scenario`를 하나 더 만들고 `SCENARIOS`에 등록한 뒤 `npm run check`로 검증하세요.
