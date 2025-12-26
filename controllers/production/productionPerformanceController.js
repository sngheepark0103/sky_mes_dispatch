import { STATE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ==========================================================
   📌 다중 생산실적등록 페이지 렌더링
========================================================== */
export const renderMultiplePerformancePage = async (req, res) => {
  try {
    const [rows] = await pool.query(`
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
      WHERE m.state >= 200 
        AND m.state < 600
      ORDER BY p.prod_id DESC
    `);

    res.render("pages/가공생산관리/생산실적등록(다중)", {
      title: "생산관리 - 생산실적등록",
      items: rows,
      STATE,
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
        params.push(STATE.첫공정작업시작);
      } else if (status === "run") {
        where += " AND m.state >= ? AND m.state < ?";
        params.push(STATE.첫공정작업시작, STATE.마지막공정작업완료);
      } else if (status === "done") {
        where += " AND m.state >= ?";
        params.push(STATE.마지막공정작업완료);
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

/* ==========================================================
   📌 다중 작업완료 → state = 510
========================================================== */
export const completeMultiplePerformances = async (req, res) => {
  try {
    const { main_ids } = req.body;

    if (!Array.isArray(main_ids) || main_ids.length === 0) {
      return res.json({ success: false, message: "선택된 항목이 없습니다." });
    }

    const sqlMain = `
      UPDATE tb_main
      SET state = ?
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;
    await pool.query(sqlMain, [STATE.생산_강제실적처리, ...main_ids]);

    const sqlProd = `
      UPDATE tb_production_info
      SET created_at = NOW()
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;
    await pool.query(sqlProd, [...main_ids]);

    for (const id of main_ids) {
      await insertMainHistory(id, STATE.생산_강제실적처리);
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "강제실적처리 중 오류 발생" });
  }
};

export const renderPerformancePage = async (req, res) => {
  try {
    res.render("pages/현장단말기/생산실적등록", {
      title: "현장단말기 - 생산실적등록",
      // items: rows,
      STATE,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};
