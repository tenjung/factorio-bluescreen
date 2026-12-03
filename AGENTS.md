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
