// GitHub Actions에서 실행: 방금 push된 brief.json 을 읽어 카카오 '나에게 보내기'.
// Vercel 배포 타이밍과 무관하게, 체크아웃된 그 파일을 그대로 보냄(경합 없음).
// 필요한 시크릿(env): KAKAO_REST_API_KEY, KAKAO_REFRESH_TOKEN, DASHBOARD_URL
import fs from "node:fs";

const brief = JSON.parse(fs.readFileSync("brief.json", "utf8"));
const t = brief.today || {};
const fallback = `[${brief.date || ""} ${brief.slot || ""}] ADR $${t.adr} · 환율 ${t.fx}원 · OI ${t.oiToday}조`;
const text = String(brief.kakao || fallback).slice(0, 195);

const tok = await fetch("https://kauth.kakao.com/oauth/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
  body: new URLSearchParams({
    grant_type: "refresh_token",
    client_id: process.env.KAKAO_REST_API_KEY,
    refresh_token: process.env.KAKAO_REFRESH_TOKEN,
  }),
}).then((r) => r.json());

if (!tok || !tok.access_token) {
  console.error("token refresh failed:", tok);
  process.exit(1);
}
// refresh_token이 새로 오면(만료 임박) 로그로 남긴다 → 그때 시크릿 수동 갱신
if (tok.refresh_token) console.log("NOTE: new refresh_token issued — update the secret.");

const base = process.env.DASHBOARD_URL || "";
const template = JSON.stringify({
  object_type: "text",
  text,
  link: { web_url: base, mobile_web_url: base },
  button_title: "대시보드 열기",
});

const r = await fetch("https://kapi.kakao.com/v2/api/talk/memo/default/send", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${tok.access_token}`,
    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
  },
  body: new URLSearchParams({ template_object: template }),
});

console.log("kakao send:", r.status, "| slot:", brief.slot, "| date:", brief.date);
if (!r.ok) { console.error(await r.text()); process.exit(1); }
