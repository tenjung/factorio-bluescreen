# FactorioMapRenderer 운영

운영 세이브 복사본을 별도 Factorio의 one-tick benchmark에서 읽고 정적 웹 지도를 발행한다. 지도 열람 시 Factorio는 실행하지 않는다. 운영 서버 모드·설정·세이브는 수정하지 않으며 RCON은 최초 접속자 확인에만 사용한다.

실제 작업 경로는 `/Volumes/External2TB/factorio-maprenderer`이다. upstream v0.1.3 commit `4134bee9aa9fef8b7b9e5e42a20448442f9988d9`에 `macos-trial.patch`를 적용했다. `.NET 10`으로 빌드한 DLL은 `build/FactorioMapRenderer.dll`, SDK는 `dotnet/`, Steam 설치의 `factorio.app/Contents`는 읽기 원본으로 사용한다. 추출 로그와 해시 명세는 작업 경로에만 보관한다.

- `nightly.mjs`: 한국 시간 하루 한 번 성공, 최초 접속자 확인, 실제 운영 로그 파일 이벤트로 접속 감지 시 추출 프로세스 그룹 중단. 주기적 로그·RCON 확인은 하지 않는다.
- `refresh.py`: 최신 ZIP의 안정된 읽기 전용 복사본으로 추출한다. 원본 모드·설정과 복사본 불변, 출력 데이터를 검증한 뒤 published 링크를 교체한다. 성공 후 이전 관리 대상 생성물만 정리한다.
- `prepare.py`: 버전별 `d-<32자리 hex>/` 아래에 정적 파일을 배치하고 서버 관리·RCON·업데이트·렌더 상태 조회 스크립트를 제외한다. 원본 세이브와 운영 경로 메타데이터는 제공하지 않는다.
- `serve.py`: localhost 8090, published 정적 파일만 제공한다. 버전 경로는 immutable, 진입 HTML과 오류는 no-store이며 디렉터리 목록은 제공하지 않는다.

LaunchAgent `com.factorio.maprenderer`가 정적 서버를 실행한다. Tailscale Funnel 8443은 8090을 전달하고 Vercel `/factory-map/:path*` 재작성으로 BLUESCREEN 지도 화면에 연결한다. 새벽 03:00 갱신은 LaunchAgent `com.factorio.maprenderer-nightly`(StartCalendarInterval)가 `nightly.mjs`를 실행한다. 결과는 저장소 일지에 자동 추가되고 로그는 `~/Library/Logs/factorio-maprenderer-nightly.log`에 남는다. 이전 Codex 자동화는 일시정지했다. 다른 갱신이 실행 중이면 `refresh.py`가 종료 코드 75로 건너뛴다. 원본에 추출용 모드를 설치하거나 추출 복사본을 운영 세이브로 다시 넣지 않는다.

업적 검증은 원본 파일 불변까지 확인한다. 기존 세이브가 애초에 업적 획득 가능한 상태인지와 실제 Steam 업적 획득은 별도 검증 범위다. 2.1.25는 upstream 공식 테스트 범위(2.1.24) 밖이므로 Untested version 표시는 유지한다.

서버 이전 시 작업 경로, 게임 설치 위치, 두 LaunchAgent, Funnel, 일지 경로(`FACTORIO_WORKLOG_DIR`)를 함께 수정한다. 추출 실패·사용자 접속 시 마지막 게시 지도를 유지한다. 첫 전환에서 보존한 이전 Mapshot은 `/Volumes/External2TB/factorio-mapshot`이며 필요하면 Funnel 8443 대상을 localhost 8088로 되돌릴 수 있다.

수동 지도 생성은 관리자/로컬 `/map`의 **지금 지도 생성** 버튼에서 설정 비밀번호로 실행한다. 공개 운영 웹은 기존 읽기 전용 정책을 유지한다. `nightly.mjs --manual`은 당일 성공 여부와 무관하게 접속자를 확인하고 `/save web-map-...` 완료를 실제 서버 로그 이벤트로 확인한 다음 그 저장본 복사본을 렌더링한다. 수동 실행은 새벽 일정의 성공 기록을 바꾸지 않는다. 진행 상태는 Mac 관리 에이전트의 SSE로 전달하며, 렌더러의 `refresh.lock`과 관리 API 작업 잠금으로 중복 작업을 막는다.

변경 후 `npm run build:agent`로 만든 `.agent-build/server.mjs`를 `~/Library/Application Support/FactorioBluescreen/server.mjs`에 반영하고 관리 에이전트를 재시작해야 한다. 수동 생성 오류 로그는 `/Volumes/External2TB/factorio-maprenderer/manual.log`, 렌더링 상세 로그는 `refresh-render.log`에 남는다. 게임 서버 재시작은 필요 없다.
