import { ASSEMBLY_BOM_MATERIAL_TYPE, PERFORMANCE_STATE, STATE, TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/* ============================================================
   📌 조립생산지시 목록 조회
============================================================ */
export const renderAssmPlanPage = async (req, res) => {
  try {
    const { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to } = req.query;

    let whereClause = `WHERE o.order_state_code != ${STATE.삭제}`;
    const params = [];

    /* ------------------------------------------------------
       📌 Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
      ------------------------------------------------------ */
    if (order_no_list && order_no_list.trim()) {
      const orderNos = order_no_list
        .trim()
        .split(/\s+/)
        .filter((v) => v.length > 0);
      if (orderNos.length > 0) {
        whereClause += ` AND o.id IN (${orderNos.map(() => "?").join(", ")})`;
        params.push(...orderNos);
      }
    }

    // 검색 필터 적용
    if (filter_keyword && filter_keyword.trim()) {
      const keyword = filter_keyword.trim();
      if (filter_type === "product_code") {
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
      FROM ${TABLE.TB_ASSM_ORDER} o
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
      LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
      ${whereClause}
      ORDER BY o.created_at DESC
    `,
      params
    );

    return res.render("pages/조립생산관리/조립생산지시", {
      items: items,
      state_map: STATE,
      filters: req.query || {},
    });
  } catch (err) {
    console.error("조립생산지시 목록 조회 오류:", err);
    await logError({
            message: "조립 생산지시 목록 조회 오류: " + (err?.message ?? String(err)),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            queryText: queryText,
            stack: err.stack,
    });
    return res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/* ============================================================
   조립 생산지시 등록
============================================================ */
export const registerAssmMachiningPlans = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { order_ids } = req.body;

    if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
      connection.release();
      return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
    }

    await connection.beginTransaction();

    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const userId = req?.user?.id ?? "system";

    for (const order_id of order_ids) {
      // 수주 정보 조회 (product_code, qty 포함)
      const [[orderInfo]] = await connection.query(
        `SELECT id, order_state_code, product_code, qty FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ? AND order_state_code != ${STATE.삭제}`,
        [order_id]
      );

      if (!orderInfo || orderInfo.order_state_code >= STATE.생산_지시등록) {
        continue;
      }

      // 1) TB_ASSM_ORDER 상태 변경 + 지시일/지시자 업데이트
      await connection.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
        SET 
          order_state_code = ?,
          instruction_dt = ?,
          instruction_user_id = ?,
          updated_at = NOW(),
          updated_user_id = ?
        WHERE id = ?`,
        [STATE.생산_지시등록, today, userId, userId, order_id]
      );

      // 2) 히스토리 저장 (tb_assm_order_state_history)
      await connection.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY} 
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [order_id, STATE.생산_지시등록, "조립 생산지시 등록", userId]
      );

      // 3. 조립 생산 실적(tb_assm_order_production_performance) 초기 데이터 생성
      // 외주(work_type='out') 라우팅은 작업_대기_외주(11), 그 외는 작업_대기(10)
      await connection.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
          (order_id, routing_seq, process_code, state_code, created_user_id, qty)
        SELECT 
          o.id AS order_id,
          pr.routing_seq,
          pr.process_code,
          CASE WHEN pr.work_type = 'out' THEN ${PERFORMANCE_STATE.작업_대기_외주} ELSE ${PERFORMANCE_STATE.작업_대기} END AS state_code,
          ? AS created_user_id,
          o.qty AS qty
        FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING} pr
        JOIN ${TABLE.TB_ASSM_ORDER} o ON pr.product_code = o.product_code
        WHERE o.id = ?
          AND pr.work_type != '페이지전환'
        ORDER BY pr.routing_seq ASC`,
        [userId, order_id]
      );
    }

    await connection.commit();
    connection.release();

    return res.json({ success: true, message: "조립 생산지시 등록이 완료되었습니다." });
  } catch (err) {
    await connection.rollback();
    connection.release();
    console.error("조립 생산지시 등록 오류:", err);
    await logError({
            message: "조립 생산지시 등록 오류: " + (err?.message ?? String(err)),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            queryText: queryText,
            stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "조립 생산지시 등록 중 오류가 발생했습니다." });
  }
};

/* ============================================================
   조립 생산지시 취소
============================================================ */
export const cancelAssmMachiningPlans = async (req, res) => {
    const connection = await pool.getConnection();
    let queryText = "";

    try {
        const { order_ids } = req.body;

        if ( !order_ids || !Array.isArray(order_ids) || order_ids.length === 0 ) {
            connection.release();
            return res.status(400).json({ success: false, message: "취소할 항목이 없습니다." });
        }

        await connection.beginTransaction();

        const user_id = req?.user?.id ?? "system";

        for ( const order_id of order_ids ) {
            queryText = `CANCEL ASSM order_id=${order_id}`;

            const [[order_info]] = await connection.query(
                `SELECT id, order_state_code
                 FROM ${TABLE.TB_ASSM_ORDER}
                 WHERE id = ?
                   AND order_state_code != ${STATE.삭제}`,
                [order_id]
            );

            if ( !order_info ) {
                continue;
            }

            if ( order_info.order_state_code !== STATE.생산_지시등록 ) {
                throw new Error("생산지시 상태(200)인 항목만 취소할 수 있습니다.");
            }

            await connection.query(
                `DELETE FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
                 WHERE order_id = ?`,
                [order_id]
            );

            await connection.query(
                `UPDATE ${TABLE.TB_ASSM_ORDER}
                 SET
                   order_state_code = ?,
                   instruction_dt = NULL,
                   instruction_user_id = NULL,
                   updated_at = NOW(),
                   updated_user_id = ?
                 WHERE id = ?`,
                [STATE.일반수주_등록, user_id, order_id]
            );

            await connection.query(
                `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
                   (order_id, order_state_code, remark, created_user_id)
                 VALUES (?, ?, ?, ?)`,
                [order_id, STATE.일반수주_등록, "조립 생산지시 취소", user_id]
            );
        }

        await connection.commit();
        connection.release();

        return res.json({ success: true, message: "조립 생산지시 취소가 완료되었습니다." });
    } catch (err) {
        await connection.rollback();
        connection.release();

        await logError({
            message: "조립 생산지시 취소 오류: " + (err?.message ?? String(err)),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            queryText: queryText,
            stack: err.stack,
        });

        return res.status(500).json({
            success: false,
            message: err?.message || "조립 생산지시 취소 중 오류가 발생했습니다."
        });
    }
};


/* ============================================================
   📌 조립 긴급도 업데이트
============================================================ */
export const updateAssmPriority = async (req, res) => {
  let queryText = "";
  try {
    const { order_id, priority, priority_reason } = req.body;

    if (!order_id || priority_reason === undefined) {
      return res.status(400).json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const query = `
      UPDATE ${TABLE.TB_ASSM_ORDER}
      SET urgency = ?, urgency_reason = ?, updated_at = NOW()
      WHERE id = ?
    `;

    const params = [priority || null, priority_reason || null, order_id];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await db_query(query, params);
    return res.json({ success: true, message: "긴급도가 성공적으로 업데이트되었습니다." });
  } catch (err) {
    await logError({
      message: "조립 긴급도 업데이트 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });

    return res.status(500).json({ success: false, message: "긴급도 업데이트 중 오류가 발생했습니다." });
  }
};
