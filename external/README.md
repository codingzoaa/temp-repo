# Bitget UTA USDT 선물 전용 외부 수집

운영 전환 전까지 기존 사이트와 5분 Cron을 유지합니다. 조회 전용 HMAC 키 하나를 사용하세요. 키를 바꾸면 D1에서 계정별 데이터 구분에 쓰는 값도 바뀌므로 이전 내역이 자동으로 합쳐지지 않습니다. 계정 정보를 공개 저장소, 채팅, 명령줄에 적지 마세요.

## 1. 연결 가능 여부 확인

- [Bitget connectivity](https://github.com/codingzoaa/temp-repo/actions/workflows/bitget-probe.yml)에서 Run workflow를 실행합니다. API 키를 사용하지 않습니다. 성공은 해당 시점의 러너에서 공개 시각 조회가 가능했다는 의미입니다. 다음 실행과 인증 API 성공은 보장되지 않습니다.
- Linux 후보에서는 curl -fsS https://api.bitget.com/api/v2/public/time 으로 공개 시각을 확인합니다. 403이면 설치를 중단하고 비트겟의 접근 허용 여부를 먼저 확인하세요. 지역 제한이나 서비스 정책을 우회하지 마세요.
- 이 수집기는 USDT 통합 선물 체결과 USDT 수수료만 처리합니다. BGB 등 다른 통화 수수료는 FORMAT 오류로 중단합니다. 펀딩비는 제외합니다.

## 2. 새 수신 Worker 만들기

Cloudflare의 kby0991 계정에서 별도 Worker bitget-ledger-ingest를 생성한 뒤 [ingest.mjs](ingest.mjs) 원문을 붙여넣고 배포합니다. 주소는 https://bitget-ledger-ingest.kby0991.workers.dev/v1 로 고정되어 있습니다. 이 주소를 소유한 경우에만 사용하세요. 기존 사이트의 Access는 유지합니다. 새 수신 Worker는 브라우저 로그인 대신 자체 토큰을 확인하며 인증된 POST만 허용합니다. 거래내역 조회나 임의 SQL 실행 기능은 없습니다.

- 기존 bitget-ledger-db를 DB라는 D1 바인딩으로 연결합니다.
- Text 변수 BITGET_MODE는 uf, SOURCE는 actions 또는 linux 중 하나만 설정합니다.
- Secret BITGET_API_KEY에는 기존과 동일한 API Key를 설정합니다. 수신 Worker에는 Secret Key와 Passphrase를 넣지 마세요.
- Secret INGEST_TOKEN에는 비밀번호 관리자로 새로 만든 무작위 영숫자 64자를 설정합니다. 수집기와 같은 값이어야 합니다. 이 값은 쓰기 권한이 있으므로 공유하지 마세요.

## 3A. GitHub Actions 방식

1. [저장소 환경 설정](https://github.com/codingzoaa/temp-repo/settings/environments)에서 bitget-collector 환경을 만듭니다. Deployment branches and tags는 main 브랜치만 허용하세요. 승인 필수로 설정하면 무인 실행이 대기합니다.
2. Environment secrets에 BITGET_API_KEY, BITGET_SECRET_KEY, BITGET_PASSPHRASE, INGEST_TOKEN을 등록합니다. 공개 저장소이므로 main 변경 권한과 workflow 변경 내역을 관리하세요.
3. [Actions 변수](https://github.com/codingzoaa/temp-repo/settings/variables/actions)에 저장소 변수 BITGET_COLLECTOR를 actions로 지정합니다. 환경 변수가 아닌 Repository variable입니다.
4. [Bitget UTA to D1](https://github.com/codingzoaa/temp-repo/actions/workflows/bitget-uta.yml)에서 main으로 Run workflow를 실행하세요. 매시 02분부터 5분 간격으로 예약됩니다. 대기 또는 잠금 때문에 건너뛴 실행도 초록색일 수 있습니다. 반드시 D1에서 actions 성공 기록을 확인하세요.
5. 중지하려면 BITGET_COLLECTOR를 삭제합니다. 다른 수집기로 전환하기 전에 진행 중인 실행을 끝내고 SOURCE를 변경하세요.

## 3B. Linux 방식

Oracle Cloud 콘솔에서 본인 홈 리전의 Always Free eligible VM.Standard.E2.1.Micro와 무료 범위의 Ubuntu 부팅 디스크를 선택합니다. 예상 요금 및 잔여 한도를 확인하고 SSH는 본인 IP에서만 허용하세요. 기존 Linux를 사용할 경우 VM 생성은 생략합니다. Ubuntu에 systemd, git, curl, 시스템 전체에 설치된 Node.js 22 이상이 필요합니다. 사용자 홈의 nvm 경로는 서비스에서 사용할 수 없습니다. 공개 시각 조회를 먼저 확인하세요.

```bash
git clone --depth 1 https://github.com/codingzoaa/temp-repo.git bitget-src
cd bitget-src/external
sudo node --version
sudo bash install.sh
sudo systemctl list-timers bitget-ledger.timer
sudo journalctl -u bitget-ledger.service -n 10 --no-pager
```

처음 실행하면 숨김 입력으로 네 가지 값을 받습니다. 작은따옴표가 포함된 값은 설치 도구에서 지원하지 않습니다. /etc/bitget-ledger.env 파일은 root 전용 평문이므로 디스크 및 백업 권한 관리가 필요합니다. 설치 후 PC를 꺼도 VM이 실행 중이면 5분 간격으로 수집합니다. 중지 명령은 sudo systemctl disable --now bitget-ledger.timer 입니다.

## 4. 수집 성공 확인 후 전환

두 수집기는 기존 D1의 잠금과 재시도 시각을 공유합니다. 기존 Worker의 403 대기 시간이 남았다면 대기 종료 후 확인하세요. 기존 Worker가 계속 먼저 잠금을 얻는 경우 기존 Cron 식을 기록하고 잠시 중지한 뒤 기존 사이트 탭을 닫고 확인하세요. 실패하면 기존 Cron을 복구합니다.

D1 콘솔에서 아래 읽기 전용 SQL로 결과를 확인합니다.

```sql
SELECT datetime(ts/1000,'unixepoch','+9 hours') AS kst,msg
FROM ledger_events ORDER BY ts DESC LIMIT 10;
```

actions 또는 linux 완료가 확인되면 기존 bitget-ledger-manual Worker의 코드 백업을 보관하고, 기존 Cron을 제거한 뒤 [viewer.mjs](viewer.mjs)로 교체합니다. 기존 DB, BITGET_MODE, BITGET_API_KEY, ACCESS_TEAM_DOMAIN, ACCESS_AUD, OWNER_EMAIL과 Access 정책은 유지합니다. viewer는 자동 수집을 하지 않으며 화면 갱신은 D1을 다시 읽습니다. 정상 동작 확인 후 기존 Worker의 BITGET_SECRET_KEY와 BITGET_PASSPHRASE는 제거 가능합니다. 기존 코드로 복구할 때는 두 값과 Cron을 다시 등록하세요.

초기 조회는 최근 7일, 이후 마지막 성공 기준 10분 중첩으로 최대 7일씩 복구합니다. 89일 초과 공백은 HISTORY로 중단합니다. D1에는 체결 식별자별로 한 번만 저장됩니다. 최근 1만 건만 표시합니다. 수집 실패 시 5~60분 대기합니다. API 자체 접근 거부가 계속되면 해당 수집기를 중단하세요.
