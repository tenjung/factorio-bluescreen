## 작업일지 기록과 푸시

- 작업을 시작할 때 먼저 `docs/worklogs/`의 오늘(한국 시간) 일지와 가장 최근 이전 일지를 읽는다. 남은 작업·미확인 사항·자동 기록(새벽 지도 갱신 등)의 실패나 건너뜀을 확인하고, 관련이 있으면 사용자에게 알린 뒤 작업에 반영한다.
- 모든 작업은 조사·운영 변경·구현·검증을 포함해 `docs/worklogs/YYYY-MM-DD.md`에 기록한다. 날짜는 한국 시간 기준으로 하며, 같은 날짜의 기존 기록에 이어 쓴다.
- 요청과 목적, 확인한 경로와 근거, 변경 내용, 실제 검증 결과, 미확인 사항과 남은 작업을 간결하게 남긴다. 잘못된 판단을 정정한 경우 이전 결론과 정정 근거도 기록한다.
- 운영 파일의 위치를 옮기거나 설정·자동화를 변경하면 이전·새 경로, 복구에 필요한 정보와 검증 결과를 기록한다. 비밀값, 원본 세이브, 대용량 생성 이미지는 일지나 Git에 포함하지 않는다.
- 커밋·푸시할 때 해당 작업일지를 함께 포함하고, 누락 여부를 확인한다. 푸시 후에는 실제 커밋·배포 결과와 남은 문제도 기록해 함께 반영한다. 웹 배포 후에는 운영 주소 https://factorio-bluescreen.vercel.app 와 확인한 경로(예: `/map`)를 사용자에게 링크로 제시한다. 기록 규칙 자체가 요청하지 않은 푸시나 배포를 허용하는 것은 아니다.

## 공장 지도 새벽 갱신

- 매일 한국 시간 03:00 지도 갱신은 macOS LaunchAgent `com.factorio.maprenderer-nightly`(`~/Library/LaunchAgents/com.factorio.maprenderer-nightly.plist`)가 `/Volumes/External2TB/factorio-maprenderer/nightly.mjs`를 실행한다. Codex 자동화 `automation`은 2026-12-04에 일시정지했으므로 다시 켜지 않는다(중복 실행 방지).
- 실행 결과는 스크립트가 이 저장소 `docs/worklogs/YYYY-MM-DD.md`에 "새벽 지도 자동 갱신 (launchd 자동 기록)" 절로 자동 추가한다. 실행 로그는 `~/Library/Logs/factorio-maprenderer-nightly.log`. 에이전트는 작업 시작 시 이 기록을 확인하고, 실패·건너뜀이 있으면 사용자에게 알린다. 자동 기록을 근거로 스크립트·지도를 임의 수정하지 않는다.
- 저장소 `scripts/factorio-maprenderer/`와 운영 경로 스크립트는 같은 내용으로 유지한다.

## 서버 로그와 실시간 상태 갱신 규칙

- 서버 로그는 운영 서버 루트(`FACTORIO_SERVER_DIR`)의 `logs/factorio-server.log`를 기준으로 읽고 감시한다. 현재 운영 루트는 `/Volumes/External2TB/factorio-server`이다.
- 로그 변경은 실제 로그 파일의 파일시스템 이벤트로 감지한다. 유저 접속·퇴장, 채팅, 저장, 서버 시작·종료 등 해당 화면에 필요한 이벤트가 달라졌을 때만 상태를 다시 조회하고 전달한다.
- 일정 간격의 로그 읽기, 파일 상태 확인(`watchFile`, `stat` 폴링), RCON 조회 등 주기 확인 방식은 추가하지 않는다. 연결 유지용 SSE heartbeat는 데이터 조회 없이 전송한다.
- 최초 화면 연결 시 초기 상태 조회는 허용한다. 이후 관련 이벤트가 없으면 반복 조회하지 않는다. 여러 접속자의 파일 감시는 공유한다.
- 외장 드라이브에서는 폴더 감시만으로 내용 변경이 감지되지 않을 수 있으므로 실제 파일을 감시한다. 서버 재시작에 따른 로그 파일 교체 시 새 파일을 다시 감시한다.
- 변경 후 실제 외장 드라이브의 로그 이벤트가 외부 관리 API의 실시간 응답까지 전달되는지 확인한다. 검증용 이벤트와 실제 유저 접속·퇴장 확인 결과를 구분한다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
