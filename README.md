# 선물 브리핑 — 완전 무료 구성 (Vercel Hobby + GitHub Actions)

로컬 폴더·PowerShell·작업 스케줄러 없음. **Pro도 유료 스케줄러도 안 씀.**
- 생성: Claude 데스크톱(각 틱마다 `brief.json` 갱신·push)
- 카톡: **GitHub Actions '푸시 시 실행'** → 카카오 '나에게 보내기'
- 대시보드: Vercel Hobby 정적 호스팅(푸시마다 자동 재배포)

```
[Claude 데스크톱 15틱]  → brief.json  git push
        │
        ├─▶ GitHub Actions(push 감지) → 카카오 나에게 보내기   (무료)
        └─▶ Vercel Hobby 자동 배포 → 대시보드 /brief.json 렌더 (무료)
```
> 시계로 안 쏘고 **데이터가 갱신될 때 쏜다** → UTC 변환·외부 스케줄러·Pro 전부 불필요.
> 타이밍은 Claude 예약 스케줄이 정하고 Action은 반응만 함.

## 레포 구성
```
index.html            대시보드(브라우저)
brief.json            최신 데이터 — 예약작업이 갱신·push (시드값 포함)
.github/workflows/kakao.yml  push 시 카톡 전송 (무료 트리거)
scripts/send_kakao.mjs       카카오 전송 스크립트
api/kakao.js                 (선택) 수동/Pro-크론용 엔드포인트 — 무료 구성에선 안 써도 됨
vercel.json                  크론 없음(무료 Hobby)
```

## 하루 15틱 (평일 KST) — Claude 예약작업이 이 시각에 push
07:30 · 08:00 · 08:30 · 09:00 · 09:30 · 10:00 · 11:00 · 12:00 · 13:00 · 14:00 · 15:00 · 16:00 · 17:00 · 18:00 · 23:00
> 08:00부터 개장가·실시간값을 최신으로 갱신. push 시각이 곧 카톡 시각.

---

## 설치 순서

### 1. GitHub 레포 + Vercel 연결 (대시보드)
1. 이 폴더를 GitHub 레포로 push.
2. vercel.com → Add New → Project → 이 레포 Import → 그대로 배포(정적+함수).
3. 프로덕션 URL 확인(예 `https://brief-xxxx.vercel.app`).

### 2. 카카오 1회 설정 (무료)
`카카오알림_설정가이드.md` 1~2단계 그대로:
- 카카오 개발자 앱 생성 → **REST API 키**
- 카카오 로그인 ON, Redirect URI `https://localhost`, **동의항목 talk_message 사용**
- refresh_token 발급(브라우저 인가 → 토큰 교환)
> 개인 계정 '나에게 보내기'는 **검수 없이 무료**.

### 3. GitHub Secrets (레포 → Settings → Secrets and variables → Actions)
| 이름 | 값 |
|---|---|
| `KAKAO_REST_API_KEY` | 2번의 REST API 키 |
| `KAKAO_REFRESH_TOKEN` | 2번의 refresh_token |
| `DASHBOARD_URL` | 1번의 프로덕션 URL (카톡 버튼 링크) |
> 카톡 시크릿은 Vercel이 아니라 **GitHub Secrets**에 넣습니다(전송이 Actions에서 도니까).

### 4. 전송 테스트
레포 → **Actions → kakao-notify → Run workflow**(workflow_dispatch) →
시드 brief.json의 kakao 문구가 카톡 '나와의 채팅'에 오면 성공.

### 5. Claude 데스크톱 예약작업 (생성) — 15틱
각 틱에 실행되게 만들고, 매 실행에서 **`brief.json` 을 아래처럼 덮어쓰고 `git push`**:
- 최상위 `date`, `slot`(그 틱 **"HH:MM"**, 예 `"08:30"`), `kakao`(3줄 ≤195자),
  기존 `today`/`history`/`checklist`/`quote`.
- 08:00부터 개장가·실시간 지수/선물/ADR 최신값을 today에 반영.
- 커밋 메시지 예: `brief: 08:30 2026-07-17`.
> push 트랜스포트: 예약작업 샌드박스에서 레포를 clone해 PAT로 push(github.com 접근 가능).

---

## 한계·주의
- **하루 15번 카톡**(장중 잦음). 과하면 특정 틱을 빼세요.
- **실시간 개장가·시세는 웹검색만으론 부정확**할 수 있음 → 정확한 값이 필요하면
  예약작업이 증권사/데이터 API를 함께 물리는 게 맞음(별도 작업).
- refresh_token 약 2개월 유효·사용 시 연장. 새 값이 발급되면(로그에 표시) GitHub Secret 수동 갱신.
- Claude push가 늦으면 그 틱은 건너뜀(다음 틱에 갱신).
- 교육용 자동화이며 투자자문 아님. 정밀 매매 전 실시간 재확인 전제.

## (참고) 유료로 갈 때
정확한 분 단위를 Vercel 자체 크론으로 원하면 Pro($20/월) + `vercel.json`에 크론 15개 +
`api/kakao.js` 사용. 무료 구성에선 필요 없음.
