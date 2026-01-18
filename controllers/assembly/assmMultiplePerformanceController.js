import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

/* ==========================================================
   📌 조립 다중 생산실적등록 페이지 렌더링
========================================================== */
export const renderAssmMultiplePerformancePage = async (req, res) => {
  try {
    // 검색 파라미터 추출
    const { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to } = req.query;
    let where = `WHERE order_state_code >= ? AND order_state_code < ?`;
    const params = [STATE.생산_지시등록, STATE.출하_등록];

    /* ------------------------------------------------------
       📌 Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
      ------------------------------------------------------ */
    if (order_no_list && order_no_list.trim()) {
      const orderNos = order_no_list
        .trim()
        .split(/\s+/)
        .filter((v) => v.length > 0);
      if (orderNos.length > 0) {
        where += ` AND id IN (${orderNos.map(() => "?").join(", ")})`;
        params.push(...orderNos);
      }
    }

    // 검색유형
    if (filter_keyword && filter_keyword.trim()) {
      const keyword = filter_keyword.trim();
      if (filter_type === "part_no") {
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
      filters: { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to },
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

    // 수주 정보 조회
    const [[order]] = await conn.query(`SELECT * FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?`, [order_id]);

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보를 찾을 수 없습니다." });
    }

    // ========== 첫 번째 공정 시작 시 (order_state_code가 생산_지시등록일 때) 제품 재고 차감 ==========
    if (order.order_state_code === STATE.생산_지시등록) {
      // BOM에서 bom_material_type이 'product'인 자재 목록 조회 (tb_assm_product의 적용된 bom_rev 사용)
      const [bomMaterials] = await conn.query(
        `SELECT bm.material_code, bm.qty AS bom_qty
         FROM ${TABLE.TB_ASSM_BOM_MATERIAL} bm
         INNER JOIN ${TABLE.TB_ASSM_PRODUCT} ap ON bm.product_code = ap.product_code AND bm.bom_rev = ap.bom_rev
         WHERE bm.product_code = ? AND bm.bom_material_type = 'product'`,
        [order.product_code]
      );

      // 각 자재별로 재고 확인
      for (const bom of bomMaterials) {
        const requiredQty = bom.bom_qty * order.qty; // 필요 수량 = BOM 소요량 × 수주 수량

        // 해당 material_code의 총 가용 재고 확인
        const [[stockSum]] = await conn.query(
          `SELECT COALESCE(SUM(current_qty), 0) AS total_qty
           FROM ${TABLE.TB_PRODUCT_STOCK}
           WHERE product_code = ? AND current_qty > 0`,
          [bom.material_code]
        );

        if (stockSum.total_qty < requiredQty) {
          conn.release();
          return res.json({
            success: false,
            message: `제품 재고 부족: ${bom.material_code} (필요: ${requiredQty}, 가용: ${stockSum.total_qty})`,
          });
        }
      }

      await conn.beginTransaction();

      // 재고 차감 실행
      for (const bom of bomMaterials) {
        let remainingQty = bom.bom_qty * order.qty; // 차감해야 할 수량

        // 가장 오래된 재고부터 순차적으로 차감 (in_dt 기준 오름차순)
        const [stocks] = await conn.query(
          `SELECT id, current_qty
           FROM ${TABLE.TB_PRODUCT_STOCK}
           WHERE product_code = ? AND current_qty > 0
           ORDER BY in_dt ASC`,
          [bom.material_code]
        );

        for (const stock of stocks) {
          if (remainingQty <= 0) break;

          const deductQty = Math.min(stock.current_qty, remainingQty);

          // 재고 차감
          await conn.query(
            `UPDATE ${TABLE.TB_PRODUCT_STOCK}
             SET current_qty = current_qty - ?,
                 updated_at = NOW(),
                 updated_user_id = ?
             WHERE id = ?`,
            [deductQty, req?.user?.id ?? "system", stock.id]
          );

          // 출고 이력 기록
          await conn.query(
            `INSERT INTO ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY}
             (stock_id, assm_order_id, out_qty, out_dt, remark, created_user_id)
             VALUES (?, ?, ?, NOW(), ?, ?)`,
            [
              stock.id,
              order_id,
              deductQty,
              `조립 수주 ${order_id} 첫 공정 시작 시 자동 출고`,
              req?.user?.id ?? "system",
            ]
          );

          remainingQty -= deductQty;
        }
      }
    } else {
      await conn.beginTransaction();
    }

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

    // 현재 공정 작업시작 처리 (routing의 work_type 확인)
    const [[routing]] = await conn.query(
      `SELECT work_type FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING}
       WHERE product_code = ? AND routing_seq = ?`,
      [order.product_code, routing_seq]
    );
    const isOutsourcing = routing && routing.work_type === "out";
    const startState = isOutsourcing ? PERFORMANCE_STATE.작업_시작_외주반출 : PERFORMANCE_STATE.작업_시작;

    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           start_dt = NOW(),
           worker_user_id_1 = ?,
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq = ?`,
      [startState, req?.user?.id ?? "system", order_id, routing_seq]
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

    // 수주 정보 조회
    const [[order]] = await conn.query(`SELECT * FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?`, [order_id]);
    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보를 찾을 수 없습니다." });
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

    // 현재 공정 작업 강제완료 처리
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ${PERFORMANCE_STATE.작업_강제완료},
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

    // 모든 공정 완료시 수주 상태 업데이트 및 재고 입고
    if (countResult.cnt === 0) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ${STATE.생산_공정완료},
             updated_at = NOW()
         WHERE id = ?`,
        [order_id]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
           (order_id, order_state_code, created_at, created_user_id)
         VALUES (?, ?, NOW(), ?)`,
        [order_id, STATE.생산_공정완료, req?.user?.id ?? "system"]
      );

      // customer_code가 KAI가 아니면 조립 제품 재고 입고
      if (order && order.customer_code && order.customer_code.toUpperCase() !== "KAI") {
        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [order_id, order.product_code, order.qty, order.qty, req?.user?.id ?? "system"]
        );
      }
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

    // 수주 정보 조회 (생산_공정완료 상태인지 확인)
    const [[order]] = await conn.query(`SELECT * FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?`, [order_id]);

    // routing 정보 조회 (work_type 확인)
    const [[routing]] = await conn.query(
      `SELECT work_type FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING}
       WHERE product_code = ? AND routing_seq = ?`,
      [order.product_code, routing_seq]
    );
    const isOutsourcing = routing && routing.work_type === "out";

    let newState;
    if (
      current.state_code === PERFORMANCE_STATE.작업_완료 ||
      current.state_code === PERFORMANCE_STATE.작업_완료_외주반입 ||
      current.state_code === PERFORMANCE_STATE.작업_강제완료
    ) {
      newState = isOutsourcing ? PERFORMANCE_STATE.작업_시작_외주반출 : PERFORMANCE_STATE.작업_시작;
    } else if (
      current.state_code === PERFORMANCE_STATE.작업_시작 ||
      current.state_code === PERFORMANCE_STATE.작업_시작_외주반출 ||
      current.state_code === PERFORMANCE_STATE.작업_일시정지
    ) {
      newState = isOutsourcing ? PERFORMANCE_STATE.작업_대기_외주 : PERFORMANCE_STATE.작업_대기;
    } else if (
      current.state_code === PERFORMANCE_STATE.작업_대기 ||
      current.state_code === PERFORMANCE_STATE.작업_대기_외주
    ) {
      await conn.rollback();
      conn.release();
      return res.json({ success: false, message: "이미 작업 대기 상태입니다." });
    } else {
      await conn.rollback();
      conn.release();
      return res.json({ success: false, message: "롤백할 수 없는 상태입니다." });
    }

    // 생산_공정완료 상태에서 롤백 시 조립 제품 재고 삭제
    if (order && order.order_state_code === STATE.생산_공정완료) {
      await conn.query(
        `DELETE FROM ${TABLE.TB_ASSM_PRODUCT_STOCK}
         WHERE order_id = ?`,
        [order_id]
      );

      // 수주 상태를 생산_공정시작으로 변경
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", order_id]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [order_id, STATE.생산_공정시작, `공정 ${routing_seq} 롤백 (다중)`, req?.user?.id ?? "system"]
      );
    }

    // 상태 롤백
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           ${
             newState === PERFORMANCE_STATE.작업_대기 || newState === PERFORMANCE_STATE.작업_대기_외주
               ? "start_dt = NULL, worker_user_id_1 = NULL, worker_user_id_2 = NULL, worker_user_id_3 = NULL,"
               : ""
           }
           ${
             newState === PERFORMANCE_STATE.작업_시작 || newState === PERFORMANCE_STATE.작업_시작_외주반출
               ? "end_dt = NULL,"
               : ""
           }
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq = ?`,
      [newState, order_id, routing_seq]
    );

    // 수주 상태도 조정 필요시 처리
    if (newState === PERFORMANCE_STATE.작업_대기 || newState === PERFORMANCE_STATE.작업_대기_외주) {
      // 다른 진행중인 공정이 없으면 수주 상태를 지시등록으로
      const [[activeCount]] = await conn.query(
        `SELECT COUNT(*) as cnt
         FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
         WHERE order_id = ?
           AND state_code IN (${PERFORMANCE_STATE.작업_시작}, ${PERFORMANCE_STATE.작업_시작_외주반출}, ${PERFORMANCE_STATE.작업_일시정지})`,
        [order_id]
      );

      // 모든 공정이 작업_대기 상태로 롤백된 경우 (완료된 공정도 없어야 함)
      const [[completedCount]] = await conn.query(
        `SELECT COUNT(*) as cnt
         FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
         WHERE order_id = ?
           AND state_code >= ${PERFORMANCE_STATE.작업_완료}`,
        [order_id]
      );

      if (activeCount.cnt === 0 && completedCount.cnt === 0) {
        // ========== 재고 복원 로직 ==========
        // 해당 수주의 출고 이력 조회
        const [outHistories] = await conn.query(
          `SELECT id, stock_id, out_qty
           FROM ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY}
           WHERE assm_order_id = ?`,
          [order_id]
        );

        // 각 출고 이력에 대해 재고 복원
        for (const history of outHistories) {
          // tb_product_stock의 current_qty에 출고 수량 다시 합산
          await conn.query(
            `UPDATE ${TABLE.TB_PRODUCT_STOCK}
             SET current_qty = current_qty + ?,
                 updated_at = NOW(),
                 updated_user_id = ?
             WHERE id = ?`,
            [history.out_qty, req?.user?.id ?? "system", history.stock_id]
          );
        }

        // 출고 이력 삭제
        if (outHistories.length > 0) {
          await conn.query(
            `DELETE FROM ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY}
             WHERE assm_order_id = ?`,
            [order_id]
          );
        }

        // 수주 상태를 지시등록으로 변경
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
