// /api/kakao — Vercel Cron이 하루 3회 호출. brief.json이 해당 슬롯이면 카톡 '나에게 보내기'.
// 로컬 PowerShell + 작업 스케줄러를 이 함수 하나가 대체한다.
// 필요한 환경변수: KAKAO_REST_API_KEY, KAKAO_REFRESH_TOKEN, DASHBOARD_URL, CRON_SECRET

// 하루 15개 틱(평일 KST). Claude 예약작업이 각 틱마다 brief.slot을 이 라벨로 써 준다.
const TICKS = ["07:30","08:00","08:30","09:00","09:30","10:00","11:00","12:00",
               "13:00","14:00","15:00","16:00","17:00","18:00","23:00"];

function slotFromKST() {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);       // UTC → KST
  const nowMin = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  let best = null, diff = 1e9;
  for (const t of TICKS) {
    const [h, m] = t.split(":").map(Number);
    const d = Math.abs(h * 60 + m - nowMin);
    if (d < diff) { diff = d; best = t; }
  }
  return diff <= 20 ? best : null;   // 가장 가까운 틱(±20분). Pro의 분단위 실행 기준.
}

function defaultSummary(b) {
  const t = b.today || {};
  return `[${b.date || ""}·${b.slot || ""}] ADR $${t.adr} · 환율 ${t.fx}원 · OI ${t.oiToday}조`;
}

export default async function handler(req, res) {
  // 1) 크론/수동 호출 인증 (CRON_SECRET을 env에 넣으면 Vercel이 크론 호출 시 헤더로 실어줌)
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }

  // 2) 이번 호출이 어느 틱인지 (수동 테스트는 ?slot=08:30 로 강제 가능)
  const slot = req.query.slot || slotFromKST();
  if (!slot) return res.status(200).json({ skipped: "no tick window" });

  // 3) 최신 brief.json 로드 (배포된 정적 파일)
  const base = process.env.DASHBOARD_URL || "";
  let brief;
  try {
    const r = await fetch(`${base}/brief.json`, { cache: "no-store" });
    brief = await r.json();
  } catch (e) {
    return res.status(502).json({ error: "brief fetch failed", detail: String(e) });
  }

  // 4) 슬롯 가드 — brief가 이번 슬롯 것이 아니면 전송 안 함(자연 중복 방지)
  if (brief.slot !== slot) {
    return res.status(200).json({ skipped: "slot mismatch", want: slot, have: brief.slot });
  }

  const text = String(brief.kakao || defaultSummary(brief)).slice(0, 195);

  // 5) refresh_token → access_token
  let tok;
  try {
    tok = await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: process.env.KAKAO_REST_API_KEY,
        refresh_token: process.env.KAKAO_REFRESH_TOKEN,
      }),
    }).then((r) => r.json());
  } catch (e) {
    return res.status(502).json({ error: "token request failed", detail: String(e) });
  }
  if (!tok || !tok.access_token) {
    return res.status(502).json({ error: "no access_token", detail: tok });
  }
  // 참고: tok.refresh_token 이 새로 오면(만료 임박 시) 그 값을 env에 갱신해야 함. README 참고.

  // 6) 나에게 보내기
  const template = JSON.stringify({
    object_type: "text",
    text,
    link: { web_url: base, mobile_web_url: base },
    button_title: "대시보드 열기",
  });
  let sendRes;
  try {
    sendRes = await fetch("https://kapi.kakao.com/v2/api/talk/memo/default/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tok.access_token}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
      body: new URLSearchParams({ template_object: template }),
    });
  } catch (e) {
    return res.status(502).json({ error: "send failed", detail: String(e) });
  }

  const ok = sendRes.ok;
  return res.status(ok ? 200 : 502).json({ sent: ok, slot, date: brief.date });
}
