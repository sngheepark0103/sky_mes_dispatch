import { STATE, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ============================================================
   📌 가공생산지시 목록 조회
============================================================ */
export const renderPlanPage = async (req, res) => {
  try {
    const [items] = await db_query(`
      SELECT 
        o.*,
        p.product_name,
        c.customer_name,
        u.user_name AS issue_user_name
      FROM ${TABLE.TB_ORDER} o
      LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
      LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
      ORDER BY o.created_at DESC
    `);

    return res.render("pages/가공생산관리/가공생산지시", {
      items: items,
      state_map: STATE,
      filters: req.query || {},
    });
  } catch (err) {
    console.error("가공생산지시 목록 조회 오류:", err);
    return res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

export const renderOperationSheet = async (req, res) => {
  let queryText = "";
  try {
    const { order_no } = req.query;

    let query = `
      SELECT 
        t1.*
      FROM ${TABLE.TB_MAIN} AS t1
      WHERE 
        t1.deleted_at IS NULL
        AND t1.order_no = ?
    `;

    const params = [order_no];
    const [rows] = await pool.query(query, params);
    const item = rows[0];
    console.log(item);

    /**
     * - 고객사가 KAI이면 제조작업 확인표 KAI 그외는 전부 DAHER
     */
    if (item.client_code === "KAI") {
      res.render("pages/가공생산관리/지시서_KAI", {
        cur_date: new Date().toISOString().slice(0, 10),
        item: item,
      });
    } else {
      res.render("pages/가공생산관리/지시서_DAHER", {
        cur_date: new Date().toISOString().slice(0, 10),
        item: item,
      });
    }
  } catch (err) {
    await logError({
      message: "가공생산지시 지시서 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/* ============================================================
   📌 생산지시 등록 (order_state_code → 200)
============================================================ */
export const registerMachiningPlans = async (req, res) => {
  let queryText = "";
  try {
    const { order_ids } = req.body;

    if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
      return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
    }

    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD

    for (const order_id of order_ids) {
      // 🚫 이미 생산지시 등록이 되어있으면 패스 (200 이상부터는 지시됨)
      const [[check]] = await db_query(
        `SELECT order_state_code FROM ${TABLE.TB_ORDER} WHERE id = ?`,
        [order_id]
      );
      

      if (!check || check.order_state_code >= STATE.생산지시_등록) {
        continue;
      }

      // 1) TB_ORDER 상태 변경 + 지시일/지시자 업데이트
      const query = `
        UPDATE ${TABLE.TB_ORDER}
        SET 
          order_state_code = ?,
          instruction_dt = ?,
          instruction_user_id = ?,
          updated_at = NOW(),
          updated_user_id = ?
        WHERE id = ?
      `;
      const params = [
        STATE.생산지시_등록,
        today,
        req.user?.user_id ?? req.user?.id ?? "system",
        req.user?.user_id ?? req.user?.id ?? "system",
        order_id
      ];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await db_query(query, params);

      // 2) 히스토리 저장 (tb_order_state_history)
      await db_query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY} 
          (order_id, prev_order_state_code, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?, ?)`,
        [
          order_id,
          STATE.일반수주_등록,
          STATE.생산지시_등록,
          "생산지시 등록",
          req.user?.user_id ?? req.user?.id ?? "system"
        ]
      );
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

/* ============================================================
   📌 긴급도 업데이트
============================================================ */
export const updatePriority = async (req, res) => {
  let queryText = "";
  try {
    const { order_id, priority, priority_reason } = req.body;
console.log(order_id+'/'+priority_reason)
    // order_id는 필수, urgency는 0 포함 숫자 OK
    if (!order_id || priority_reason === undefined) {
      return res.status(400).json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const query = `
      UPDATE ${TABLE.TB_ORDER}
      SET urgency = ?, urgency_reason = ?, updated_at = NOW()
      WHERE id = ?
    `;

    const params = [priority || null, priority_reason || null, order_id];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await db_query(query, params);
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
