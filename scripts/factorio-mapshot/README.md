# Mapshot web map

운영 세이브는 변경하지 않는다. `/Volumes/External2TB/factorio-mapshot`의 별도 config, write-data, mods, work 디렉터리에서 사본만 렌더링한다. 운영 서버에는 Mapshot을 설치하지 않는다.

- CLI: upstream Palats/mapshot 0.0.28 darwin-arm64.
- `factorio-render`: CLI가 만든 work/mods/mapshot/info.json에만 Factorio 2.1 호환 버전을 선언한다. 운영 Steam 설치 파일은 수정하지 않는다.
- 렌더링 모드: `area=player` (제거된 엔티티 타입을 참조하는 upstream `entities` 모드를 사용하지 않는다).
- Steam 실행: `SteamAppId=427520 SteamGameId=427520` 환경변수를 해당 렌더링 프로세스에만 지정한다.
- `serve.py`: published 폴더만 localhost:8088에서 제공한다. 디렉터리 목록은 노출하지 않는다.
- 지도는 생성 시점의 스냅샷이다. 자동 갱신이나 운영 로그/RCON 폴링은 추가하지 않는다.
- source-manifest.json은 원본 세이브 경로와 SHA-256, 운영 mod-list.json의 SHA-256을 기록한다. 웹에는 지도 산출물만 게시한다.

수동 갱신: `/opt/homebrew/bin/python3 /Volumes/External2TB/factorio-mapshot/refresh.py`
사본 복사 중 원본 변경을 감지하면 중단한다. CLI 성공과 HTML/메타데이터/JPEG 및 사본 해시를 확인한 뒤 published 심볼릭 링크를 교체한다. 실행 중 Factorio 렌더링 창을 닫지 않는다. 그래픽 창은 완료 후 자동 종료된다.

웹 서비스: LaunchAgent `com.factorio.mapshot`, localhost `8088`, Tailscale Funnel HTTPS `8443`. 기존 Day7 및 factorio-status 경로는 변경하지 않는다. 외부 공개 대상은 `published`의 지도 이미지/HTML/JS뿐이며 세이브 ZIP·설정·로그는 웹 루트 밖에 둔다.

고해상도 설정: high 그래픽 프리셋, tilemin=16, resolution=1024, JPEG=90 (게임 한 칸당 64px). prepare.py는 뷰어의 원본 해상도 초과 확대를 제한하고, 확대 중간 타일 요청을 줄이며, 매 렌더링마다 고유한 데이터 경로를 부여한다. upstream의 동일 세이브 ID가 화질만 바꾸면 재사용되므로 CDN 경로를 그대로 사용하면 안 된다. 이전 데이터 경로도 보존한다.

블루스크린은 `/factory-map/index.html` iframe을 사용한다. vercel.json 외부 rewrite가 localhost에서 공개된 원본을 프록시하고 upstream 캐시 정책을 사용한다. HTML/오류는 no-store, 버전별 지도 타일/메타데이터/뷰어 JS는 브라우저 및 CDN 1년 캐시다. 최초 CDN 미스는 맥에 연결하며, CDN 적중 시 맥에 요청하지 않는다.

## 매일 새벽 운영

한국 시간 매일 03:00, 이 Mac의 Codex Scheduled 자동화 `팩토리오 지도 새벽 갱신`에서 `/opt/homebrew/bin/node /Volumes/External2TB/factorio-mapshot/nightly.mjs`를 실행한다. 03:00에 한 명이라도 접속 중이면 그날은 건너뛴다. 스크립트는 RCON `/players online`을 최초 한 번만 조회하고, 실행 중 실제 운영 로그 파일의 fs.watch 이벤트에서 접속을 감지하면 렌더링 프로세스 그룹을 종료한다. 주기적인 로그/RCON 폴링은 없다. 하루 성공 기록은 nightly-state.json에 한국 날짜로 저장한다.

새 지도 검증 및 게시 후 관리 대상 runs/<32자리 식별자> 중 이전 폴더와 최초 mapshot 출력만 정리한다. prepare.py의 이전 지도 보존은 제거했다. 기존 탭에서 삭제된 이전 타일을 요청하면 새로고침이 필요할 수 있다. CDN·브라우저 캐시는 만료까지 남을 수 있다. 자동화가 실행되려면 해당 Mac과 Codex 예약 실행 환경이 사용 가능해야 한다. 운영 서버는 중단하지 않는다.

검증: --check로 운영 접속자 0명 확인만 수행했으며 렌더링은 실행하지 않았다. 0/1/2명 파싱, 알 수 없는 응답의 거부, 외장 드라이브의 검증용 JOIN 파일 이벤트 감지를 확인했다. 실제 유저 재접속 중단과 새벽 3시 예약 실행은 아직 관찰하지 않았다.
