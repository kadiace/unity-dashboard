# Unity Dashboard 설계 문서

## 1. 개요

`unity-dashboard`("Unity Test Hub")는 로컬 `unity-collector`(`http://localhost:8080`)에 저장된 Unity 게임 빌드 아티팩트, 플레이테스트 세션, 텔레메트리 로그를 조회·관리하기 위한 **로컬 전용 React/Vite/TypeScript SPA**입니다.

- **운영 모델**: 인증이 없는 내부 플레이테스트 운영 콘솔로, `127.0.0.1:5000`에만 바인딩되며 Vite 서버의 `/api` 프록시와 동일 출처 보안 게이트를 통해 Collector의 Loopback 관리 API와 통신합니다.

---

## 2. 기술 스택 및 의존성

- **런타임 & 빌드**: Node `>=20.19.0`, `pnpm@12.15.0`, **Vite 8.3.5**, **TypeScript 7.0.2** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`)
- **UI & 스타일**: **React 19.3.1**, 순수 커스텀 CSS (`src/styles.css`, 프레임워크/차트 라이브러리 없음), **@phosphor-icons/react 2.1.10**, 셀프 호스팅 가변 폰트(`@fontsource-variable/rubik`, `@fontsource-variable/jetbrains-mono`)
- **HTTP & 스키마 검증**: **ky 2.2.0**, **Zod 4.6.7** (런타임 응답 검증 및 Branded ID 타입)
- **상태 관리**: 외부 라이브러리 없이 React 기본 훅(`useState`, `useEffect`, `useRef`)과 커스텀 `useLoad<T>` 훅 사용
- **품질 도구**: **Biome 2.6.2** (`noDefaultExport`, `noExplicitAny`, `noNonNullAssertion`), **Vitest 5.0.5** (설정됨, 현재 테스트 파일 없음), 개발용 `react-grab` / `react-scan` (`VITE_DISABLE_REACT_DEVTOOLS=1`로 비활성화 가능)

---

## 3. 디렉터리 및 모듈 구조

```text
unity-dashboard/
├── index.html                  # HTML 셸 (#root 마운트, 다크 테마 #120d1c)
├── package.json                # 의존성 및 pnpm 스크립트
├── vite.config.ts              # 127.0.0.1:5000 바인딩, localApiGate 미들웨어, /api 프록시
├── tsconfig.json               # 엄격한 TypeScript 설정
├── biome.json                  # Biome 린터/포매터 규칙
└── src/
    ├── main.tsx                # 진입점: 폰트·스타일 로드, 개발 도구 초기화, <App /> 마운트
    ├── App.tsx                 # 전체 앱 상태, useLoad 훅, Builds/Logs 뷰, LogRow
    ├── Showcase.tsx            # 디자인 시스템 프리뷰(PrimitiveShowcase, 현재 미연결)
    ├── styles.css              # 디자인 토큰 및 레이아웃·컴포넌트 스타일
    ├── api/
    │   ├── schemas.ts          # Collector API 계약용 Zod 4 스키마 및 Branded 타입
    │   └── client.ts           # Ky 기반 CollectorApi 클라이언트, 오류 클래스, 다운로드/내보내기 URL 빌더
    └── components/
        └── ui.tsx              # 재사용 UI 프리미티브 (Button, Field, StatusTag, RecordButton, StatePanel, Pagination, DetailPanel)
```

---

## 4. 주요 기능 및 화면 구성 (`src/App.tsx`)

별도 라우터 없이 클라이언트 상태(`tab: "builds" | "logs"`)로 전환하며, 상단 툴바에서 **Project** 스코프 선택과 **Refresh**(수동 새로고침)를 제공합니다.

### 4.1 Builds 뷰 (`tab === "builds"`)
- **빌드 히스토리 (List-Detail)**: 전체 또는 선택된 프로젝트의 빌드 목록을 표시합니다 (`version · build_id`, `project_id / git_commit_sha(12자)`, 업로드 시각).
- **빌드 상세 (`DetailPanel`)**: 프로젝트, 버전, 전체 커밋 SHA, 파일명·크기(MB), SHA-256 해시를 표시하며 **Download ZIP** 링크와 해당 빌드로 필터링된 **View sessions** 이동 버튼을 제공합니다.
- **빌드 업로드 폼**: Project ID, Version, Build ID, Git commit SHA, 비어 있지 않은 `.zip` 파일을 `multipart/form-data`로 업로드하고 중복 빌드 안내 및 오류를 표시합니다.

### 4.2 Logs 뷰 (`tab === "logs"`)
- **세션 목록 및 상세**: 선택된 프로젝트(및 선택적 빌드)의 플레이 세션을 나열하고, 레코드 수와 오류 수 배지(`error_count > 0`이면 오류 톤 `StatusTag`)를 표시합니다. 세션 선택 시 `DetailPanel`에서 클라이언트/빌드 ID 목록과 **Download JSONL** 내보내기 링크를 제공합니다.
- **세션 로그 탐색기**: 서버 측 페이지네이션(`PAGE_SIZE = 50`)과 필터(**Level**: `info`/`warning`/`error`, **Keyword**, **Category**, **Event name**, **From/To** 로컬 시간 -> UTC ISO 변환)를 제공합니다.
- **확장형 로그 행 (`LogRow`)**: 네이티브 `<details>/<summary>`로 타임스탬프, 레벨 태그, 카테고리, 이벤트명/메시지, `#seq`를 요약 표시하고, 펼치면 전체 메시지, `stack_trace`, 포맷된 `data_json`, `kind · scene · client_id`를 표시합니다.

---

## 5. 내부 아키텍처 및 데이터 흐름

```mermaid
flowchart LR
    UI["React SPA<br/>(App.tsx + useLoad)"]
    Client["CollectorApi (ky + Zod 4)<br/>/api/v1/*"]
    Gate["Vite localApiGate<br/>Host/Origin/Sec-Fetch-Site Check"]
    Proxy["Vite collectorProxy<br/>Strip origin & sec-fetch-site"]
    Collector["unity-collector<br/>http://localhost:8080"]

    UI --> Client --> Gate --> Proxy --> Collector
```

### 5.1 로컬 보안 게이트 및 프록시 (`vite.config.ts`)
- 브라우저 요청은 모두 상대 경로 `/api/v1/*`로 전송됩니다.
- **`localApiGate()`**: `dev`와 `preview` 서버 모두에서 `Host`가 `127.0.0.1:5000` 또는 `localhost:5000`이고, `Origin`과 `Sec-Fetch-Site`가 동일 출처(`same-origin`/`none`)인 요청만 통과시키며 그 외는 `403 forbidden_origin`으로 차단합니다.
- **`collectorProxy()`**: `/api` 요청을 `http://localhost:8080`으로 전달하면서 `origin`과 `sec-fetch-site` 헤더를 제거해 Collector의 Anti-CORS 정책을 안전하게 통과시킵니다.

### 5.2 API 클라이언트 및 상태 관리 (`src/api/client.ts`, `src/App.tsx`)
- `createCollectorApi()`가 `listProjects`, `listBuilds`, `getBuild`, `uploadBuild`, `listSessions`, `listLogs` 및 다운로드/내보내기 URL 빌더를 제공합니다 (`timeout: 15s`, GET 1회 재시도, 업로드 재시도 비활성화).
- 모든 응답은 `src/api/schemas.ts`의 Zod 스키마로 검증되며, HTTP/네트워크 오류는 `CollectorApiError`, 계약 불일치는 `CollectorContractError`로 정규화됩니다.
- `useLoad<T>` 훅은 의존성 배열을 `JSON.stringify`로 추적하고 취소 플래그(`current`)로 이전 요청의 스테일 응답을 무시합니다. 캐싱이나 실시간 폴링/WebSocket은 없으며, `revision` 카운터 증가(새로고침/업로드 성공)로 데이터를 갱신합니다.

---

## 6. UI/UX 디자인 시스템

Unity Dashboard는 릴리스 엔지니어와 QA를 위한 **다크 전용(Night-shift control room)** 운영 콘솔로 설계되었습니다.

- **컬러 시스템**: 따뜻한 바이올렛 기반 다크 표면(`--surface-canvas: #120d1c`, `--surface-primary: #181225`, `--surface-secondary: #21182f`, `--surface-elevated: #2a203b`)과 단일 차트뢰즈 강조색(`--accent-primary: #c6f06b`, 주요 액션 및 선택 표시 전용)을 사용합니다. 상태는 항상 색상과 아이콘/텍스트를 함께 제공합니다.
- **타이포그래피**: UI 본문은 `Rubik Variable`, ID·타임스탬프·해시·로그는 `JetBrains Mono Variable`과 `tabular-nums`를 사용합니다.
- **레이아웃 및 밀도**:
  - 4px 기본 단위, 데스크톱(`>= 900px`) 232px 고정 사이드바 + 유동 메인 영역(`.app-main`이 유일한 세로 스크롤 소유자), 좁은 화면(`< 900px`) 상단 바 + 단일 컬럼 리플로우.
  - `list-detail` 패턴으로 목록과 상세 패널을 나란히 배치하며, 컨트롤 최소 높이는 데스크톱 40px / 터치 44px입니다.
- **모션 및 접근성**: `transform`/`opacity` 중심의 짧은 전환(`120ms`/`180ms`), `prefers-reduced-motion` 존중, WCAG 2.2 AA 대비, 키보드 포커스 링(`--focus-ring`), `aria-pressed`/`aria-busy`/`role="alert"` 등 네이티브 시맨틱을 준수합니다.

---

## 7. 설정 및 실행 스크립트

- `pnpm run dev`: `127.0.0.1:5000` 개발 서버 실행 (`strictPort: true`)
- `pnpm run build`: `tsc --noEmit && vite build` (`dist/` 생성)
- `pnpm run preview`: `dist/`를 동일한 `localApiGate` + `/api` 프록시와 함께 `127.0.0.1:5000`에서 서빙
- `pnpm run typecheck` / `pnpm run lint` / `pnpm run format` / `pnpm run test`
- **환경 변수**: `VITE_DISABLE_REACT_DEVTOOLS=1` (개발 도구 비활성화). Collector URL(`http://localhost:8080`)과 포트(`5000`)는 `vite.config.ts`에 고정되어 있습니다.

---

## 8. 주요 설계 결정 및 제약 사항

- **로컬 전용 보안 경계**: 인증 없이 `127.0.0.1` 바인딩과 `localApiGate`에 의존하므로 외부 네트워크 노출용으로 설계되지 않았습니다.
- **디바운스 없는 로그 필터**: Keyword, Category, Event Name 입력 시 키 입력마다 `listLogs` 요청이 발생합니다.
- **실시간 갱신 미지원**: 신규 세션·로그 확인은 수동 **Refresh** 버튼으로 수행합니다.
- **Level 필터의 `fatal` 미포함**: Collector의 오류 집계는 `error`/`fatal`을 포함하지만, 대시보드 Level 선택지에는 `info`, `warning`, `error`만 제공됩니다.
- **테스트 및 쇼케이스 상태**: Vitest는 설정되어 있으나 테스트 파일이 아직 없으며, `Showcase.tsx`는 구현되어 있으나 현재 `main.tsx`/`App.tsx`에 연결되어 있지 않습니다.
