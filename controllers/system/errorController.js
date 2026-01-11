import { ACTION_NAME, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/**
 * 📋 에러로그 페이지 렌더링
 * - 최근 500건 조회
 */
export const renderErrorLogPage = async (req, res) => {
  try {
    const { filter_message, filter_url, filter_user, date_from, date_to } = req.query;

    let query = `
      SELECT 
        id,
        error_message,
        url_path,
        user_name,
        ip_address,
        DATE_FORMAT(occurred_at, '%Y-%m-%d %H:%i:%s') AS occurred_at_fmt,
        query_text
      FROM ${TABLE.TB_ERROR_LOGS}
      WHERE 1=1
    `;

    const params = [];

    // 에러메세지 필터
    if (filter_message?.trim()) {
      query += " AND error_message LIKE ?";
      params.push(`%${filter_message.trim()}%`);
    }

    // 발생 URL 경로 필터
    if (filter_url?.trim()) {
      query += " AND url_path LIKE ?";
      params.push(`%${filter_url.trim()}%`);
    }

    // 작업자 필터
    if (filter_user?.trim()) {
      query += " AND user_name LIKE ?";
      params.push(`%${filter_user.trim()}%`);
    }

    // 기간 필터
    if (date_from && date_to) {
      query += " AND DATE(occurred_at) BETWEEN ? AND ?";
      params.push(date_from, date_to);
    }

    query += `
      ORDER BY occurred_at DESC
      LIMIT 500
    `;

    const [rows] = await pool.query(query, params);

    res.render("pages/시스템관리/에러코드관리", {
      title: "시스템관리 - 에러코드관리",
      errorLogs: rows || [],
      filters: req.query,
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

export const renderLoginLogPage = async (req, res) => {
  let queryText = "";
  try {
    const { filter_id, filter_name } = req.query;

    let query = `SELECT t1.*, t2.user_name
        FROM ${TABLE.TB_USER_HISTORY} AS t1
        LEFT JOIN ${TABLE.TB_USER_INFO} AS t2 ON t1.user_id = t2.user_id
        WHERE 1=1`;

    const params = [];

    // 검색 필터
    if (filter_id) {
      query += " AND t1.user_id LIKE ? ";
      params.push(`%${filter_id.trim()}%`);
    }
    if (filter_name) {
      query += " AND t2.user_name LIKE ? ";
      params.push(`%${filter_name.trim()}%`);
    }

    query += `
      ORDER BY t1.created_at DESC
      LIMIT 500
    `;
    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    const items = rows.map((row) => {
      return {
        ...row,
        action_name: ACTION_NAME[row.action],
      };
    });

    res.render("pages/시스템관리/로그인로그", {
      title: "시스템관리 - 로그인로그",
      items: items,
      filters: req.query,
    });
  } catch (err) {
    await logError({
      message: "로그인로그 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
