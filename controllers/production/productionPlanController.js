import { STATE, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

export const renderPlanPage = async (req, res) => {
  let queryText = "";
  try {
    const { part_no, product_name, project_name, customer_name } = req.query;

    let query = `SELECT t1.*, t2.production_order_date, t2.priority, t2.priority_reason
        FROM ${TABLE.TB_MAIN} AS t1
        LEFT JOIN ${TABLE.TB_PRODUCTION_INFO} AS t2
        ON t1.main_id = t2.main_id
        WHERE t1.deleted_at IS NULL
          AND t1.state >= ${STATE.일반수주_등록} AND t1.state <= ${STATE.생산지시_완료}`;

    const params = [];

    // if (part_no?.trim()) {
    //   query += " AND part_no LIKE ?";
    //   params.push(`%${part_no.trim()}%`);
    // }
    // if (product_name?.trim()) {
    //   query += " AND product_name LIKE ?";
    //   params.push(`%${product_name.trim()}%`);
    // }
    // if (project_name?.trim()) {
    //   query += " AND project_name LIKE ?";
    //   params.push(`%${project_name.trim()}%`);
    // }
    // if (customer_name?.trim()) {
    //   query += " AND customer_name LIKE ?";
    //   params.push(`%${customer_name.trim()}%`);
    // }

    query += " ORDER BY t1.main_id DESC";

    queryText = `${query} || params :: ${params.join(", ")}`;
    const [rows] = await pool.query(query, params);

    res.render("pages/가공생산관리/가공생산지시", {
      title: "가공생산관리 - 생산지시",
      items: rows,
      filters: { part_no, product_name, project_name, customer_name },
      state_map: STATE,
    });
  } catch (err) {
    await logError({
      message: "가공생산지시 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

export const registerMachiningPlans = async (req, res) => {
  let queryText = "";
  try {
    const { main_ids } = req.body;

    if (!main_ids || !Array.isArray(main_ids) || main_ids.length === 0) {
      return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
    }

    for (const main_id of main_ids) {
      var query = `UPDATE ${TABLE.TB_MAIN}
        SET state = ?
        WHERE main_id = ?
    `;
      var params = [STATE.생산지시_등록, main_id];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      var query = `INSERT INTO ${TABLE.TB_PRODUCTION_INFO}
        (main_id, production_order_user_id)
        VALUES (?, ?)
    `;
      var params = [main_id, req.user?.user_id ?? null];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      await insertMainHistory(main_id, STATE.생산지시_등록);
    }

    return res.json({ success: true, message: "생산지시 등록이 완료되었습니다." });
  } catch (err) {
    await logError({
      message: "생산지시 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "생산지시 등록 중 오류가 발생했습니다." });
  }
};

export const updatePriority = async (req, res) => {
  let queryText = "";
  try {
    const { main_id, priority, priority_reason } = req.body;

    if (!main_id || !priority || !priority_reason) {
      return res.status(400).json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const query = `
      UPDATE ${TABLE.TB_PRODUCTION_INFO}
      SET priority = ?, priority_reason = ?
      WHERE main_id = ?
    `;
    const params = [priority, priority_reason, main_id];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await pool.query(query, params);

    return res.json({ success: true, message: "긴급도가 성공적으로 업데이트되었습니다." });
  } catch (err) {
    await logError({
      message: "긴급도 업데이트 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "긴급도 업데이트 중 오류가 발생했습니다." });
  }
};


