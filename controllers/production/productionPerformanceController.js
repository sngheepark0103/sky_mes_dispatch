import { STATE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ==========================================================
   📌 생산실적등록 페이지 렌더링
========================================================== */
export const renderPerformancePage = async (req, res) => {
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
        p.production_order_date
      FROM tb_production_info p
      JOIN tb_main m ON p.main_id = m.main_id
      WHERE m.state >= 200 
        AND m.state < 600
      ORDER BY p.prod_id DESC;

    `);

    res.render("pages/가공생산관리/생산실적등록(다중)", {
      title: "생산관리 - 생산실적등록",
      items: rows,
      STATE
    });

  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};


/* ==========================================================
   📌 리스트 조회 API (필터 적용)
========================================================== */
export const fetchPerformanceList = async (req, res) => {
  try {
    const {
      filter_type,
      filter_keyword,
      status,
      date_type,
      date_from,
      date_to
    } = req.query;

    let where = "WHERE 1=1";
    const params = [];

    // 🔎 검색 (Part No / Order No)
    if (filter_keyword && filter_keyword.trim()) {
      if (filter_type === "part_no") {
        where += " AND m.product_code LIKE ?";
      } else if (filter_type === "order_no") {
        where += " AND m.order_no LIKE ?";
      }
      params.push(`%${filter_keyword}%`);
    }

    // 🔎 상태 필터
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

    // 🔎 날짜 (지시일 기준)
    if (date_type === "start" && (date_from || date_to)) {
      if (date_from) {
        where += " AND p.production_order_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND p.production_order_date <= ?";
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
        p.production_order_date
      FROM tb_production_info p
      JOIN tb_main m ON p.main_id = m.main_id
      ${where}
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
   📌 다중 생산강제실적처리 → state 510
========================================================== */
export const completePerformances = async (req, res) => {
  try {
    const { main_ids } = req.body;

    if (!Array.isArray(main_ids) || main_ids.length === 0) {
      return res.json({ success: false, message: "선택된 항목이 없습니다." });
    }

    // tb_main 상태 업데이트
    const sqlMain = `
      UPDATE tb_main
      SET state = ?
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;

    await pool.query(sqlMain, [STATE.생산_강제실적처리, ...main_ids]);

    // tb_production_info → 강제실적 일시 기록
    const sqlProd = `
      UPDATE tb_production_info
      SET production_order_date = NOW()
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;

    await pool.query(sqlProd, [...main_ids]);

    // 히스토리 기록
    for (const id of main_ids) {
      await insertMainHistory(id, STATE.생산_강제실적처리);
    }

    res.json({ success: true });

  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "강제실적처리 중 오류 발생" });
  }
};
