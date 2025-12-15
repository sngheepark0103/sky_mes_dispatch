import { TABLE } from "../constants/constants.js";
import pool from "../database/connection.js";

/**
 * IP 정규화: 문자열 형태의 IP를 안전하게 추출/검증하여 반환
 * 잘못된 결과(":", "") 등은 null로 처리
 */
function normalizeIpString(ip) {
  if (!ip) return null;
  ip = String(ip).trim();
  if (ip === "") return null;

  // X-Forwarded-For 등이 들어온 경우 첫 항목 사용
  if (ip.includes(",")) ip = ip.split(",")[0].trim();

  // scope id 제거 (예: fe80::1%lo0)
  ip = ip.replace(/\%.*$/, "");
  // 대괄호 제거 ([::1])
  ip = ip.replace(/^\[|]$/g, "");

  // 포트 제거: IPv4:port 또는 단일 콜론(IPv4:port) 형태만 제거
  if (ip.match(/:\d+$/) && (ip.indexOf(":") === ip.lastIndexOf(":") || ip.includes("."))) {
    ip = ip.replace(/:\d+$/, "");
  }

  // IPv6 루프백 -> IPv4 루프백
  if (ip === "::1" || ip === "0:0:0:0:0:0:0:1") return "127.0.0.1";

  // IPv4-mapped IPv6 (::ffff:192.168.0.1) 처리
  const m = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (m) return m[1];

  // 문자열 내부에 IPv4가 있으면 추출
  const v4 = ip.match(/(\d+\.\d+\.\d+\.\d+)/);
  if (v4) return v4[1];

  // IPv6 유효성 검사: hex 및 콜론으로 이루어져 있고, 의미 있는 세그먼트가 있는지 확인
  const segs = ip.split(":").filter(Boolean);
  if (segs.length > 0 && /^[0-9a-fA-F:]+$/.test(ip) && segs.some((s) => /[0-9a-fA-F]/.test(s))) {
    return ip;
  }

  // 위 조건에 해당하지 않으면 유효하지 않은 값으로 간주
  return null;
}

export function resolveIp(input) {
  if (!input) return null;
  // req 객체가 넘어온 경우 헤더/req.ip/connection/socket 우선순위로 추출
  if (typeof input === "object") {
    const req = input;
    const xff = req.headers?.["x-forwarded-for"] || req.headers?.["X-Forwarded-For"];
    if (xff) return normalizeIpString(xff.split(",")[0].trim());
    const addr =
      req.ip ||
      req.connection?.remoteAddress ||
      req.socket?.remoteAddress ||
      req.connection?.socket?.remoteAddress ||
      null;
    return normalizeIpString(addr);
  }
  // 문자열인 경우 직접 정규화
  return normalizeIpString(input);
}

/**
 * 에러를 DB에 기록
 * params: { message, url, userName, ip, queryText, stack }
 * ip 파라미터는 문자열 또는 req 객체 모두 허용
 */
export async function logError({ message, url, userName, ip, queryText, stack }) {
  try {
    const sql = `
      INSERT INTO ${TABLE.TB_ERROR_LOGS}
        (error_message, url_path, user_name, ip_address, occurred_at, query_text, stack_trace)
      VALUES (?, ?, ?, ?, NOW(), ?, ?)
    `;
    const msg = message ? String(message) : null;
    const qtxt = queryText ? (typeof queryText === "string" ? queryText : JSON.stringify(queryText)) : null;
    const stk = stack ? String(stack) : null;
    const ipAddr = resolveIp(ip) || null;

    await pool.execute(sql, [msg, url || null, userName || null, ipAddr, qtxt, stk]);
  } catch (dbErr) {
    console.error("errorLogger: DB insert failed", dbErr);
  } finally {
    // 원본 에러는 항상 콘솔에 남김 (디버깅 용도)
    if (stack) console.error(stack);
    else if (message) console.error(message);
  }
}

export function expressHandler(err, req, res, next) {
  // req 객체 자체를 ip 파라미터로 넘겨서 resolveIp에서 정규화 처리
  logError({
    message: err?.message ?? String(err),
    url: req?.originalUrl ?? req?.url ?? null,
    userName: req?.user ? req.user.name || req.user.username : null,
    ip: req, // <-- req 객체 전달
    queryText: err?.queryText ?? "",
    stack: err?.stack ?? null,
  }).catch(() => {});
  if (res.headersSent) return next(err);
  return res.status(500).send(`<script>alert('오류가 발생했습니다.'); history.back();</script>`);
}
