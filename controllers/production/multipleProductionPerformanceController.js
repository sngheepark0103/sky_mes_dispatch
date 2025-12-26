import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/* ==========================================================
   📌 다중 생산실적등록 페이지 렌더링
========================================================== */
export const renderMultiplePerformancePage = async (req, res) => {
  try {
    // 검색 파라미터 추출
    const { filter_type, filter_keyword, date_type, date_from, date_to } = req.query;
    let where = `WHERE order_state_code >= ? AND order_state_code < ?`;
    const params = [STATE.생산_지시등록, STATE.출하_등록];

    // 검색유형
    if (filter_keyword && filter_keyword.trim()) {
      if (filter_type === "part_no") {
        where += " AND product_code LIKE ?";
      } else if (filter_type === "order_no") {
        where += " AND id LIKE ?";
      }
      params.push(`%${filter_keyword}%`);
    }

    // // 날짜 필터 (예시: created_at)
    // if (date_type === "start" && date_from) {
    //   where += " AND created_at >= ?";
    //   params.push(date_from);
    // }
    // if (date_type === "end" && date_to) {
    //   where += " AND created_at <= ?";
    //   params.push(date_to);
    // }

    const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_ORDER} ${where} ORDER BY created_at DESC`, params);

    // 사용자 목록 조회
    const [users] = await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`);

    res.render("pages/가공생산관리/생산실적등록(다중)", {
      title: "생산관리 - 생산실적등록(다중)",
      items: rows,
      users,
      STATE,
      PERFORMANCE_STATE,
      filter_type: filter_type || "",
      filter_keyword: filter_keyword || "",
      date_type: date_type || "",
      date_from: date_from || "",
      date_to: date_to || "",
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};

/* ==========================================================
   📌 리스트 조회 API (검색 필터)
========================================================== */
export const fetchMultiplePerformanceList = async (req, res) => {
  try {
    const { filter_type, filter_keyword, status, date_type, date_from, date_to } = req.query;

    let where = "WHERE 1=1";
    const params = [];

    /* 검색유형 */
    if (filter_keyword && filter_keyword.trim()) {
      if (filter_type === "part_no") {
        where += " AND m.product_code LIKE ?";
      } else if (filter_type === "order_no") {
        where += " AND m.order_no LIKE ?";
      }
      // product_name은 컬럼 자체가 없으므로 제거
      params.push(`%${filter_keyword}%`);
    }

    /* 상태 필터 */
    if (status) {
      if (status === "waiting") {
        where += " AND m.state < ?";
        params.push(STATE.생산_공정시작);
      } else if (status === "run") {
        where += " AND m.state >= ? AND m.state < ?";
        params.push(STATE.생산_공정시작, STATE.생산_공정완료);
      } else if (status === "done") {
        where += " AND m.state >= ?";
        params.push(STATE.생산_공정완료);
      }
    }

    /* 날짜 필터 */
    if (date_type === "start") {
      if (date_from) {
        where += " AND p.production_order_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND p.production_order_date <= ?";
        params.push(date_to);
      }
    } else if (date_type === "end") {
      if (date_from) {
        where += " AND m.delivery_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND m.delivery_date <= ?";
        params.push(date_to);
      }
    }

    const sql = `
      SELECT 
        p.prod_id,
        p.main_id,
        m.product_code,
        m.order_no,
        m.qty,
        m.state,
        p.priority,
        p.priority_reason,
        p.production_order_date,
        p.created_at,
        m.delivery_date
      FROM tb_production_info p
      JOIN tb_main m ON p.main_id = m.main_id
      ${where}
       AND m.state >= 200 
       AND m.state < 600
      ORDER BY p.prod_id DESC
    `;

    const [rows] = await pool.query(sql, params);

    res.json({ success: true, items: rows });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "조회 중 오류 발생" });
  }
};
