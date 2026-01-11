import { PERFORMANCE_STATE, STATE, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ============================================================
   📌 가공생산지시 목록 조회
============================================================ */
export const renderPlanPage = async (req, res) => {
  try {
    const { filter_type, filter_keyword, date_type, date_from, date_to } = req.query;

    let whereClause = `WHERE o.order_state_code != ${STATE.삭제}`;
    const params = [];

    // 검색 필터 적용
    if (filter_keyword && filter_keyword.trim()) {
      const keyword = filter_keyword.trim();

      if (filter_type === "order_no") {
        // order_no: 공백 제거 후 9자리씩 끊어서 IN 검색
        const cleaned = keyword.replace(/\s+/g, "");
        const orderNos = [];
        for (let i = 0; i < cleaned.length; i += 9) {
          const chunk = cleaned.substring(i, i + 9);
          if (chunk.length > 0) {
            orderNos.push(chunk);
          }
        }
        if (orderNos.length > 0) {
          whereClause += ` AND o.id IN (${orderNos.map(() => "?").join(", ")})`;
          params.push(...orderNos);
        }
      } else if (filter_type === "product_code") {
        whereClause += ` AND o.product_code LIKE ?`;
        params.push(`%${keyword}%`);
      } else if (filter_type === "product_name") {
        whereClause += ` AND p.product_name LIKE ?`;
        params.push(`%${keyword}%`);
      } else if (filter_type === "customer_name") {
        whereClause += ` AND c.customer_name LIKE ?`;
        params.push(`%${keyword}%`);
      }
    }

    // 날짜 필터 적용
    if (date_type && (date_from || date_to)) {
      let dateColumn = "";
      if (date_type === "order") {
        dateColumn = "o.instruction_dt"; // 지시일
      } else if (date_type === "delivery") {
        dateColumn = "o.closing_dt"; // 납기일
      }

      if (dateColumn) {
        if (date_from) {
          whereClause += ` AND ${dateColumn} >= ?`;
          params.push(date_from);
        }
        if (date_to) {
          whereClause += ` AND ${dateColumn} <= ?`;
          params.push(date_to);
        }
      }
    }

    const [items] = await db_query(
      `
      SELECT 
        o.*,
        p.product_name,
        c.customer_name,
        u.user_name AS issue_user_name
      FROM ${TABLE.TB_ORDER} o
      LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
      LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
      ${whereClause}
      ORDER BY o.created_at DESC
    `,
      params
    );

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

/* ============================================================
   생산지시 등록
============================================================ */
export const registerMachiningPlans = async (req, res) => {
  try {
    const { order_ids } = req.body;

    if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
      return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
    }

    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD

    for (const order_id of order_ids) {
      const [[check]] = await db_query(
        `SELECT order_state_code FROM ${TABLE.TB_ORDER} WHERE id = ? AND order_state_code != ${STATE.삭제}`,
        [order_id]
      );

      if (!check || check.order_state_code >= STATE.생산_지시등록) {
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
      const params = [STATE.생산_지시등록, today, req?.user?.id ?? "system", req?.user?.id ?? "system", order_id];
      await db_query(query, params);

      // 2) 히스토리 저장 (tb_order_state_history)
      await db_query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY} 
          (order_id,  order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [order_id, STATE.생산_지시등록, "생산지시 등록", req.user?.user_id ?? req.user?.id ?? "system"]
      );

      // 3. 생산 실적(tb_order_production_performance) 초기 데이터 생성
      await db_query(
        `INSERT INTO ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
          (order_id, routing_seq, process_code, state_code, created_user_id, qty)
        SELECT 
          o.id AS order_id,
          pr.routing_seq,
          pr.process_code,
          ${PERFORMANCE_STATE.작업_대기} AS state_code,
          ? AS created_user_id,
          o.qty AS qty
        FROM ${TABLE.TB_PRODUCT_ROUTING} pr
        JOIN ${TABLE.TB_ORDER} o ON pr.product_code = o.product_code
        WHERE o.id = ?
        ORDER BY pr.routing_seq ASC
      `,
        [req?.user?.id ?? "system", order_id]
      );
    }

    return res.json({ success: true, message: "생산지시 등록이 완료되었습니다." });
  } catch (err) {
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
