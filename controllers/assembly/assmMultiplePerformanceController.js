import { STATE, TABLE, PERFORMANCE_STATE, ASSEMBLY_BOM_MATERIAL_TYPE } from "../../constants/constants.js";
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

    // ========== 첫 번째 공정 시작 시 (order_state_code가 생산_지시등록일 때) 재고 확인 ==========
    const userId = req?.user?.id ?? "system";
    let productInfo = null;
    let bomMaterials = [];

    if (order.order_state_code === STATE.생산_지시등록) {
      // 제품의 현재 bom_rev 조회
      [[productInfo]] = await conn.query(`SELECT bom_rev FROM ${TABLE.TB_ASSM_PRODUCT} WHERE product_code = ?`, [
        order.product_code,
      ]);

      // BOM Rev가 설정되어 있는 경우에만 재고 확인 (트랜잭션 전)
      if (productInfo && productInfo.bom_rev) {
        // BOM 전체 자재 목록 조회 (bom_material_type 포함)
        [bomMaterials] = await conn.query(
          `SELECT bom_material_type, material_code, qty AS bom_qty
         FROM ${TABLE.TB_ASSM_BOM_MATERIAL}
         WHERE product_code = ? AND bom_rev = ?`,
          [order.product_code, productInfo.bom_rev]
        );

        // 각 자재별로 재고 확인 (먼저 전체 확인)
        for (const bom of bomMaterials) {
          const requiredQty = bom.bom_qty * order.qty;

          if (bom.bom_material_type === ASSEMBLY_BOM_MATERIAL_TYPE.제품재고) {
            // 제품재고 확인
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
          } else {
            // 자재 재고 확인
            const [[materialInfo]] = await conn.query(`SELECT qty FROM ${TABLE.TB_MATERIAL} WHERE material_code = ?`, [
              bom.material_code,
            ]);

            if (!materialInfo) {
              conn.release();
              return res.json({
                success: false,
                message: `자재(${bom.material_code})가 존재하지 않습니다.`,
              });
            }

            if (materialInfo.qty < requiredQty) {
              conn.release();
              return res.json({
                success: false,
                message: `자재(${bom.material_code}) 재고가 부족합니다. 현재 재고: ${materialInfo.qty}, 필요 수량: ${requiredQty}`,
              });
            }
          }
        }
      }
    }

    // 트랜잭션 시작 (항상)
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

    // ========== 첫 번째 공정 시작 시 재고 차감 및 상태 변경 ==========
    if (order.order_state_code === STATE.생산_지시등록) {
      // BOM Rev가 설정되어 있는 경우에만 재고 차감
      if (productInfo && productInfo.bom_rev) {
        for (const bom of bomMaterials) {
          const deductQty = bom.bom_qty * order.qty;

          if (bom.bom_material_type === ASSEMBLY_BOM_MATERIAL_TYPE.제품재고) {
            // 제품재고 FIFO 차감
            const [stockList] = await conn.query(
              `SELECT id, current_qty FROM ${TABLE.TB_PRODUCT_STOCK} WHERE product_code = ? AND current_qty > 0 ORDER BY in_dt ASC`,
              [bom.material_code]
            );

            let remainingDeduct = deductQty;
            for (const stock of stockList) {
              if (remainingDeduct <= 0) break;

              const deductFromStock = Math.min(stock.current_qty, remainingDeduct);
              remainingDeduct -= deductFromStock;

              await conn.query(
                `UPDATE ${TABLE.TB_PRODUCT_STOCK} SET current_qty = current_qty - ?, updated_at = NOW(), updated_user_id = ? WHERE id = ?`,
                [deductFromStock, userId, stock.id]
              );

              const remark = `[${order.product_code}] 조립 공정시작으로 인한 출고 / 조립오더ID: ${order_id} / 오더수량: ${order.qty} / 오더 1개당 필요 수량: ${bom.bom_qty}`;
              await conn.query(
                `INSERT INTO ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY} (stock_id, assm_order_id, out_qty, out_dt, remark, created_user_id) VALUES (?, ?, ?, NOW(), ?, ?)`,
                [stock.id, order_id, deductFromStock, remark, userId]
              );
            }
          } else {
            // 자재 재고 차감
            await conn.query(
              `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty - ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
              [deductQty, userId, bom.material_code]
            );

            const remark = `[${order.product_code}] 조립 공정시작으로 인한 출고 / 조립오더ID: ${order_id} / 오더수량: ${order.qty} / 오더 1개당 필요 수량: ${bom.bom_qty}`;
            await conn.query(
              `INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} (material_code, io_qty, io_dt, assm_order_id, remark, created_user_id) VALUES (?, ?, NOW(), ?, ?, ?)`,
              [bom.material_code, -deductQty, order_id, remark, userId]
            );
          }
        }
      }

      // 수주 상태 업데이트 (생산_지시등록 → 생산_공정시작)
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ${STATE.생산_공정시작},
             updated_at = NOW()
         WHERE id = ?`,
        [order_id]
      );
    }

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
        // 마지막 공정(routing_seq가 가장 큰)의 qty - defect_qty 조회
        const [[lastPerformance]] = await conn.query(
          `SELECT qty, defect_qty FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
           WHERE order_id = ? ORDER BY routing_seq DESC LIMIT 1`,
          [order_id]
        );
        const finalQty = lastPerformance ? (lastPerformance.qty || 0) - (lastPerformance.defect_qty || 0) : order.qty;

        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [order_id, order.product_code, finalQty, finalQty, req?.user?.id ?? "system"]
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

      if (activeCount.cnt === 0 && completedCount.cnt === 0 && order.order_state_code === STATE.생산_공정시작) {
        const userId = req?.user?.id ?? "system";

        // ========== 생산_공정시작 → 생산_지시등록 롤백 시 재고 원복 ==========
        // 1. 제품재고 원복 (tb_product_stock_out_history에서 해당 assm_order_id로 출고된 이력 조회)
        const [productOutHistories] = await conn.query(
          `SELECT id, stock_id, out_qty FROM ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY} WHERE assm_order_id = ?`,
          [order_id]
        );

        for (const history of productOutHistories) {
          await conn.query(
            `UPDATE ${TABLE.TB_PRODUCT_STOCK} SET current_qty = current_qty + ?, updated_at = NOW(), updated_user_id = ? WHERE id = ?`,
            [history.out_qty, userId, history.stock_id]
          );
        }

        // 제품재고 출고 이력 삭제
        await conn.query(`DELETE FROM ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY} WHERE assm_order_id = ?`, [order_id]);

        // 2. 자재 재고 원복 (tb_material_in_out_history에서 해당 assm_order_id로 출고된 이력 조회)
        const [materialOutHistories] = await conn.query(
          `SELECT id, material_code, io_qty FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} WHERE assm_order_id = ?`,
          [order_id]
        );

        for (const history of materialOutHistories) {
          await conn.query(
            `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty + ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
            [-history.io_qty, userId, history.material_code] // io_qty는 음수이므로 빼면 더함
          );
        }

        // 자재 출고 이력 삭제
        await conn.query(`DELETE FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} WHERE assm_order_id = ?`, [order_id]);

        // 수주 상태를 지시등록으로 변경
        await conn.query(
          `UPDATE ${TABLE.TB_ASSM_ORDER}
           SET order_state_code = ${STATE.생산_지시등록},
               updated_at = NOW(),
               updated_user_id = ?
           WHERE id = ?`,
          [userId, order_id]
        );

        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
            (order_id, order_state_code, remark, created_user_id)
           VALUES (?, ?, ?, ?)`,
          [order_id, STATE.생산_지시등록, `공정 ${routing_seq} 롤백으로 생산지시 상태로 복귀 (재고 원복)`, userId]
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
