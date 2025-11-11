import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/* ────────────────────────────────
 📦 전역 테이블명 상수
──────────────────────────────── */
const TB_ERROR_LOG = "tb_error_logs";

/**
 * 📋 에러로그 페이지 렌더링
 * - 최근 500건 조회
 */
export const renderErrorLogPage = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `
      SELECT 
        id,
        error_message,
        url_path,
        user_name,
        ip_address,
        DATE_FORMAT(occurred_at, '%Y-%m-%d %H:%i:%s') AS occurred_at_fmt,
        query_text
      FROM ${TB_ERROR_LOG}
      ORDER BY occurred_at DESC
      LIMIT 500
      `
    );

    res.render("pages/시스템관리/에러코드관리", {
      title: "시스템관리 - 에러코드관리",
      errorLogs: rows || [],
    });
  } catch (err) {
    await logError({
      message: "에러로그 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });

    return res.status(500).send(`
      <script>
        alert('에러 로그 조회 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};
