# Unity Dashboard

React/Vite/TypeScript 기반 로컬 플레이테스트 대시보드. Node 20.19+가 필요합니다. Collector의 로컬 API를 `/api` 프록시로 사용합니다.

```powershell
cd unity-dashboard
corepack pnpm install
corepack pnpm run dev
```

`http://localhost:5000` 또는 `http://127.0.0.1:5000`에서 Builds와 Logs를 탐색합니다. 빌드 업로드에는 ZIP 파일, 프로젝트 ID, 버전, 빌드 ID, Git commit 문자열이 필요합니다. Logs에서 프로젝트·빌드·세션을 선택하고 레벨, 메시지/스택 검색, 카테고리, 이벤트명 및 UTC 시간 범위를 필터링할 수 있습니다. 각 세션의 JSONL과 빌드 ZIP은 로컬 API를 통해 내려받습니다.

Collector를 `http://localhost:8080`에서 먼저 실행하세요. Vite dev 및 preview 서버는 `127.0.0.1:5000`에만 바인딩됩니다. 프록시는 먼저 localhost Host 및 동일 출처 브라우저 요청만 허용하고, 그 뒤 출처 헤더를 제거하여 Collector의 localhost 전용 관리 API 정책을 지킵니다. 브라우저가 Collector 8080에 직접 접근하도록 설정하지 마세요. 이 서버는 인증을 제공하지 않으므로 공용 인터페이스에 노출하지 마세요.

```powershell
corepack pnpm run build
corepack pnpm run preview
corepack pnpm run lint
```

UI 계약은 `src/api/schemas.ts`에서 검사합니다. 다운로드와 ZIP 업로드는 Collector의 프로젝트 범위 검증을 사용합니다. 키워드 필터는 서버의 메시지와 스택 검색 기능을 사용하고, 시간 입력은 브라우저 로컬 시간을 UTC로 변환해 전송합니다. 에러 수는 로그 레벨 `error`/`fatal` 기준이며 크래시 판정이 아닙니다.
