import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

/* ==========================================================
   📌 조립 다중 생산실적등록 페이지 렌더링
========================================================== */
export const renderAssmMultiplePerformancePage = async (req, res) => {
  try {
    // 검색 파라미터 추출
    const { filter_type, filter_keyword, date_type, date_from, date_to } = req.query;
    let where = `WHERE order_state_code >= ? AND order_state_code < ?`;
    const params = [STATE.생산_지시등록, STATE.출하_등록];

    // 검색유형
    if (filter_keyword && filter_keyword.trim()) {
      const keyword = filter_keyword.trim();

      if (filter_type === "order_no") {
        const cleaned = keyword.replace(/\s+/g, "");
        const orderNos = [];
        for (let i = 0; i < cleaned.length; i += 9) {
          const chunk = cleaned.substring(i, i + 9);
          if (chunk.length > 0) {
            orderNos.push(chunk);
          }
        }
        if (orderNos.length > 0) {
          where += ` AND id IN (${orderNos.map(() => "?").join(", ")})`;
          params.push(...orderNos);
        }
      } else if (filter_type === "part_no") {
        where += " AND product_code LIKE ?";
        params.push(`%${keyword}%`);
      }
    }

    // 날짜 필터
    if (date_type && (date_from || date_to)) {
      let dateColumn = "";
      if (date_type === "start") {
        dateColumn = "instruction_dt";
      } else if (date_type === "end") {
        dateColumn = "closing_dt";
      }

      if (dateColumn) {
        if (date_from) {
          where += ` AND ${dateColumn} >= ?`;
          params.push(date_from);
        }
        if (date_to) {
          where += ` AND ${dateColumn} <= ?`;
          params.push(date_to);
        }
      }
    }

    const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_ASSM_ORDER} ${where} ORDER BY created_at DESC`, params);

    res.render("pages/조립생산관리/조립생산실적등록(다중)", {
      title: "조립 생산관리 - 생산실적등록",
      items: rows,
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
   📌 조립 세부공정 조회 API
========================================================== */
export const searchAssmPerformanceByOrderId = async (req, res) => {
  try {
    const { order_id } = req.query;

    if (!order_id) {
      return res.json({ success: false, message: "order_id가 필요합니다." });
    }

    const [rows] = await db_query(
      `
      SELECT 
        pp.*,
        pr.process_name,
        u1.user_name AS worker_name_1,
        u2.user_name AS worker_name_2,
        u3.user_name AS worker_name_3,
        o.product_code,
        rt.tool_code,
        rt.labor AS std_time,
        t.tool_number
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
      LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id_1 = u1.user_id
      LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.worker_user_id_2 = u2.user_id
      LEFT JOIN ${TABLE.TB_USER_INFO} u3 ON pp.worker_user_id_3 = u3.user_id
      LEFT JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} rt ON o.product_code = rt.product_code AND pp.routing_seq = rt.routing_seq
      LEFT JOIN ${TABLE.TB_TOOL} t ON rt.tool_code = t.tool_code
      WHERE pp.order_id = ?
      ORDER BY pp.routing_seq ASC
    `,
      [order_id]
    );

    return res.json({ success: true, performances: rows });
  } catch (err) {
    console.error("조립 세부공정 조회 오류:", err);
    return res.json({ success: false, message: err.message });
  }
};

/* ==========================================================
   📌 조립 작업시작 API
========================================================== */
export const startAssmMultipleWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "order_id, routing_seq가 필요합니다." });
    }

    await conn.beginTransaction();

    // 이전 공정들 강제완료 처리
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ${PERFORMANCE_STATE.작업_강제완료},
           end_dt = NOW(),
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq < ?
         AND state_code < ${PERFORMANCE_STATE.작업_완료}`,
      [order_id, routing_seq]
    );

    // 현재 공정 작업시작 처리
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ${PERFORMANCE_STATE.작업_시작},
           start_dt = NOW(),
           worker_user_id_1 = ?,
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq = ?`,
      [req?.user?.id ?? "system", order_id, routing_seq]
    );

    // 수주 상태 업데이트
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER}
       SET order_state_code = ${STATE.생산_공정시작},
           updated_at = NOW()
       WHERE id = ?
         AND order_state_code < ${STATE.생산_공정시작}`,
      [order_id]
    );

    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "작업이 시작되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 작업시작 오류:", err);
    return res.json({ success: false, message: err.message });
  }
};

/* ==========================================================
   📌 조립 작업종료 API
========================================================== */
export const endAssmMultipleWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "order_id, routing_seq가 필요합니다." });
    }

    await conn.beginTransaction();

    // 이전 공정들 강제완료 처리
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ${PERFORMANCE_STATE.작업_강제완료},
           end_dt = NOW(),
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq < ?
         AND state_code < ${PERFORMANCE_STATE.작업_완료}`,
      [order_id, routing_seq]
    );

    // 현재 공정 작업완료 처리
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ${PERFORMANCE_STATE.작업_완료},
           end_dt = NOW(),
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq = ?`,
      [order_id, routing_seq]
    );

    // 모든 공정 완료 여부 확인
    const [[countResult]] = await conn.query(
      `SELECT COUNT(*) as cnt
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       WHERE order_id = ?
         AND state_code < ${PERFORMANCE_STATE.작업_완료}`,
      [order_id]
    );

    // 모든 공정 완료시 수주 상태 업데이트
    if (countResult.cnt === 0) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ${STATE.생산_공정완료},
             updated_at = NOW()
         WHERE id = ?`,
        [order_id]
      );
    }

    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "작업이 완료되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 작업종료 오류:", err);
    return res.json({ success: false, message: err.message });
  }
};

/* ==========================================================
   📌 조립 작업 롤백 API
========================================================== */
export const rollbackAssmWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "order_id, routing_seq가 필요합니다." });
    }

    await conn.beginTransaction();

    // 현재 공정 상태 조회
    const [[current]] = await conn.query(
      `SELECT state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       WHERE order_id = ? AND routing_seq = ?`,
      [order_id, routing_seq]
    );

    if (!current) {
      await conn.rollback();
      conn.release();
      return res.json({ success: false, message: "해당 공정을 찾을 수 없습니다." });
    }

    let newState;
    if (current.state_code === PERFORMANCE_STATE.작업_완료 || current.state_code === PERFORMANCE_STATE.작업_강제완료) {
      newState = PERFORMANCE_STATE.작업_시작;
    } else if (
      current.state_code === PERFORMANCE_STATE.작업_시작 ||
      current.state_code === PERFORMANCE_STATE.작업_일시정지
    ) {
      newState = PERFORMANCE_STATE.작업_대기;
    } else {
      await conn.rollback();
      conn.release();
      return res.json({ success: false, message: "롤백할 수 없는 상태입니다." });
    }

    // 상태 롤백
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           ${
             newState === PERFORMANCE_STATE.작업_대기
               ? "start_dt = NULL, worker_user_id_1 = NULL, worker_user_id_2 = NULL, worker_user_id_3 = NULL,"
               : ""
           }
           ${newState === PERFORMANCE_STATE.작업_시작 ? "end_dt = NULL," : ""}
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq = ?`,
      [newState, order_id, routing_seq]
    );

    // 수주 상태도 조정 필요시 처리
    if (newState === PERFORMANCE_STATE.작업_대기) {
      // 다른 진행중인 공정이 없으면 수주 상태를 지시등록으로
      const [[activeCount]] = await conn.query(
        `SELECT COUNT(*) as cnt
         FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
         WHERE order_id = ?
           AND state_code >= ${PERFORMANCE_STATE.작업_시작}
           AND state_code < ${PERFORMANCE_STATE.작업_완료}`,
        [order_id]
      );

      if (activeCount.cnt === 0) {
        await conn.query(
          `UPDATE ${TABLE.TB_ASSM_ORDER}
           SET order_state_code = ${STATE.생산_지시등록},
               updated_at = NOW()
           WHERE id = ?`,
          [order_id]
        );
      }
    }

    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "작업이 롤백되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 작업 롤백 오류:", err);
    return res.json({ success: false, message: err.message });
  }
};
