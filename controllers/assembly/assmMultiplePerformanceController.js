import { STATE, TABLE, PERFORMANCE_STATE, ASSEMBLY_BOM_MATERIAL_TYPE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

let assmInspectionColumnsReady = false;

const ensureAssmInspectionColumns = async (conn) => {
  if (assmInspectionColumnsReady) {
    return;
  }

  const requiredColumns = [
    { name: "conductivity_test", ddl: "VARCHAR(255) DEFAULT NULL COMMENT '전도도검사'" },
    { name: "hardness_test", ddl: "VARCHAR(255) DEFAULT NULL COMMENT '경도검사'" },
  ];

  for (const column of requiredColumns) {
    const [[row]] = await conn.query(
      `
      SELECT COUNT(*) AS cnt
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
        AND COLUMN_NAME = ?
      `,
      [TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE, column.name]
    );

    if (Number(row.cnt || 0) === 0) {
      await conn.query(
        `ALTER TABLE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} ADD COLUMN ${column.name} ${column.ddl}`
      );
    }
  }

  assmInspectionColumnsReady = true;
};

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
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} rt ON o.product_code = rt.product_code AND pp.routing_seq = rt.routing_seq AND rt.rev_used = 1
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

    // 현재 공정 실적 정보 조회
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ? AND routing_seq = ?`,
      [order_id, routing_seq]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    const userId = req?.user?.id ?? "system";
    let productInfo = null;
    let bomMaterials = [];

    // ========== 현재 공정이 "자재불출"인 경우 재고 확인 ==========
    if (performance.process_code === "자재불출") {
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
       WHERE product_code = ? AND routing_seq = ? AND rev_used = 1`,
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

    // ========== 현재 공정이 "자재불출"인 경우 재고 차감 ==========
    if (performance.process_code === "자재불출") {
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

              const remark = `[${order.product_code}] 자재불출 공정으로 인한 출고 / 조립오더ID: ${order_id} / 오더수량: ${order.qty} / 오더 1개당 필요 수량: ${bom.bom_qty}`;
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

            const remark = `[${order.product_code}] 자재불출 공정으로 인한 출고 / 조립오더ID: ${order_id} / 오더수량: ${order.qty} / 오더 1개당 필요 수량: ${bom.bom_qty}`;
            await conn.query(
              `INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} (material_code, io_qty, io_dt, order_id, remark, created_user_id) VALUES (?, ?, NOW(), ?, ?, ?)`,
              [bom.material_code, -deductQty, order_id, remark, userId]
            );
          }
        }
      }
    }

    // ========== 첫 번째 공정 시작 시 수주 상태 변경 ==========
    if (order.order_state_code === STATE.생산_지시등록) {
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
    const { order_id, routing_seq, conductivity_test, hardness_test } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "order_id, routing_seq가 필요합니다." });
    }

    await ensureAssmInspectionColumns(conn);

    const conductivityTest = String(conductivity_test || "").trim() || null;
    const hardnessTest = String(hardness_test || "").trim() || null;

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
           conductivity_test = ?,
           hardness_test = ?,
           updated_at = NOW()
       WHERE order_id = ?
         AND routing_seq = ?`,
      [conductivityTest, hardnessTest, order_id, routing_seq]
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
      if (order && order.customer_code && order.customer_code.toUpperCase() !== "001") {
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

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // 현재 공정 상태 조회 (id 포함)
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "해당 공정을 찾을 수 없습니다." });
    }

    // 수주 정보 조회 (상태 범위 체크: 생산_지시등록 ~ 출하_등록 전까지만 롤백 가능)
    const [[order]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?
        AND order_state_code >= ? AND order_state_code < ?`,
      [orderIdStr, STATE.생산_지시등록, STATE.출하_등록]
    );

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 롤백할 수 없는 상태입니다." });
    }

    const currentState = performance.state_code;

    // 작업_대기 상태인 경우 아무 일도 하지 않음
    if (currentState === PERFORMANCE_STATE.작업_대기 || currentState === PERFORMANCE_STATE.작업_대기_외주) {
      conn.release();
      return res.json({ success: false, message: "이미 작업 대기 상태입니다." });
    }

    // routing 정보 조회 (work_type 확인)
    const [[routing]] = await conn.query(
      `SELECT work_type FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING}
       WHERE product_code = ? AND routing_seq = ? AND rev_used = 1`,
      [order.product_code, routingSeqNum]
    );
    const isOutsourcing = routing && routing.work_type === "out";

    let newState;
    let message;

    // 작업_완료(90), 작업_완료_외주반입(91), 작업_강제완료(92) → 작업_시작(20) 또는 작업_시작_외주반출(21)
    if (currentState >= PERFORMANCE_STATE.작업_완료) {
      newState = isOutsourcing ? PERFORMANCE_STATE.작업_시작_외주반출 : PERFORMANCE_STATE.작업_시작;
      message = "작업 완료 → 작업 시작 상태로 롤백되었습니다.";
    }
    // 작업_시작(20), 작업_시작_외주반출(21), 작업_일시정지(50) → 작업_대기(10) 또는 작업_대기_외주(11)
    else if (
      currentState === PERFORMANCE_STATE.작업_시작 ||
      currentState === PERFORMANCE_STATE.작업_시작_외주반출 ||
      currentState === PERFORMANCE_STATE.작업_일시정지
    ) {
      newState = isOutsourcing ? PERFORMANCE_STATE.작업_대기_외주 : PERFORMANCE_STATE.작업_대기;
      message = "작업 시작/일시정지 → 작업 대기 상태로 롤백되었습니다.";
    } else {
      conn.release();
      return res.json({ success: false, message: "롤백할 수 없는 상태입니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 1. 선택된 항목보다 routing_seq가 높은 공정들 중 대기 상태가 아닌 항목들을 모두 대기 상태로 초기화
    const [nextPerformances] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq > ? AND state_code NOT IN (?, ?)`,
      [orderIdStr, routingSeqNum, PERFORMANCE_STATE.작업_대기, PERFORMANCE_STATE.작업_대기_외주]
    );

    if (nextPerformances.length > 0) {
      // 각 후속 공정별로 routing의 work_type 확인 후 대기 상태 설정
      for (const nextPerf of nextPerformances) {
        const [[nextRouting]] = await conn.query(
          `SELECT work_type FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING}
           WHERE product_code = ? AND routing_seq = ? AND rev_used = 1`,
          [order.product_code, nextPerf.routing_seq]
        );
        const nextIsOutsourcing = nextRouting && nextRouting.work_type === "out";
        const nextWaitState = nextIsOutsourcing ? PERFORMANCE_STATE.작업_대기_외주 : PERFORMANCE_STATE.작업_대기;

        const nextQty =
          newState === PERFORMANCE_STATE.작업_대기 || newState === PERFORMANCE_STATE.작업_대기_외주
            ? performance.qty
            : performance.qty - performance.defect_qty;

        await conn.query(
          `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
           SET state_code = ?, start_dt = NULL, end_dt = NULL, qty = ?, defect_qty = 0, 
               worker_user_id_1 = NULL, worker_user_id_2 = NULL, worker_user_id_3 = NULL, 
               updated_at = NOW(), updated_user_id = ?
           WHERE order_id = ? AND routing_seq = ?`,
          [nextWaitState, nextQty, req?.user?.id ?? "system", orderIdStr, nextPerf.routing_seq]
        );

        // 불량 이력 제거
        await conn.query(
          `DELETE FROM ${TABLE.TB_ASSM_ORDER_DEFECT_HISTORY}
           WHERE production_performance_id = ?`,
          [nextPerf.id]
        );
      }

      const resetSeqs = nextPerformances.map((p) => p.routing_seq).join(", ");
      message += ` (후속 공정 ${resetSeqs}도 작업 대기로 초기화)`;
    }

    // 2. 생산_공정완료 상태에서 롤백 시 조립 제품 재고 삭제
    if (order.order_state_code === STATE.생산_공정완료) {
      await conn.query(
        `DELETE FROM ${TABLE.TB_ASSM_PRODUCT_STOCK}
         WHERE order_id = ?`,
        [orderIdStr]
      );

      // 수주 상태를 생산_공정시작으로 변경
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", orderIdStr]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [orderIdStr, STATE.생산_공정시작, `공정 ${routingSeqNum} 롤백 (다중)`, req?.user?.id ?? "system"]
      );
    }

    // 3. 선택된 항목의 상태 변경
    if (newState === PERFORMANCE_STATE.작업_대기 || newState === PERFORMANCE_STATE.작업_대기_외주) {
      // 작업_대기로 롤백 시 start_dt, end_dt, worker_user_id 초기화, defect_qty = 0
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
         SET state_code = ?, start_dt = NULL, end_dt = NULL, defect_qty = 0,
             worker_user_id_1 = NULL, worker_user_id_2 = NULL, worker_user_id_3 = NULL,
             updated_at = NOW(), updated_user_id = ?
         WHERE order_id = ? AND routing_seq = ?`,
        [newState, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
      );

      // 선택된 항목의 불량 이력 제거
      await conn.query(
        `DELETE FROM ${TABLE.TB_ASSM_ORDER_DEFECT_HISTORY}
         WHERE production_performance_id = ?`,
        [performance.id]
      );

      // ========== "자재불출" 공정이 롤백될 때 재고 원복 ==========
      if (performance.process_code === "자재불출") {
        const userId = req?.user?.id ?? "system";

        // 1. 제품재고 원복 (tb_product_stock_out_history에서 해당 assm_order_id로 출고된 이력 조회)
        const [productOutHistories] = await conn.query(
          `SELECT id, stock_id, out_qty FROM ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY} WHERE assm_order_id = ?`,
          [orderIdStr]
        );

        for (const history of productOutHistories) {
          await conn.query(
            `UPDATE ${TABLE.TB_PRODUCT_STOCK} SET current_qty = current_qty + ?, updated_at = NOW(), updated_user_id = ? WHERE id = ?`,
            [history.out_qty, userId, history.stock_id]
          );
        }

        // 제품재고 출고 이력 삭제
        await conn.query(`DELETE FROM ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY} WHERE assm_order_id = ?`, [orderIdStr]);

        // 2. 자재 재고 원복 (tb_material_in_out_history에서 해당 order_id로 출고된 이력 조회)
        const [materialOutHistories] = await conn.query(
          `SELECT id, material_code, io_qty FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} WHERE order_id = ?`,
          [orderIdStr]
        );

        for (const history of materialOutHistories) {
          await conn.query(
            `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty + ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
            [-history.io_qty, userId, history.material_code] // io_qty는 음수이므로 빼면 더함
          );
        }

        // 자재 출고 이력 삭제
        await conn.query(`DELETE FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} WHERE order_id = ?`, [orderIdStr]);
      }

      // ========== 첫 공정 롤백 시 생산_지시등록으로 변경 ==========
      // 모든 공정이 작업_대기 상태인지 확인
      if (order.order_state_code === STATE.생산_공정시작) {
        const [[activeCount]] = await conn.query(
          `SELECT COUNT(*) as cnt
           FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
           WHERE order_id = ?
             AND state_code NOT IN (?, ?)`,
          [orderIdStr, PERFORMANCE_STATE.작업_대기, PERFORMANCE_STATE.작업_대기_외주]
        );

        if (activeCount.cnt === 0) {
          const userId = req?.user?.id ?? "system";

          // 수주 상태를 지시등록으로 변경
          await conn.query(
            `UPDATE ${TABLE.TB_ASSM_ORDER}
             SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
             WHERE id = ?`,
            [STATE.생산_지시등록, userId, orderIdStr]
          );

          await conn.query(
            `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
              (order_id, order_state_code, remark, created_user_id)
             VALUES (?, ?, ?, ?)`,
            [orderIdStr, STATE.생산_지시등록, `공정 ${routingSeqNum} 롤백으로 생산지시 상태로 복귀`, userId]
          );

          message = "모든 공정이 작업 대기 상태로 롤백되었습니다.";
        }
      }
    } else {
      // 작업_시작으로 롤백 시 end_dt만 초기화
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
         SET state_code = ?, end_dt = NULL, updated_at = NOW(), updated_user_id = ?
         WHERE order_id = ? AND routing_seq = ?`,
        [newState, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
      );
    }

    await conn.commit();
    conn.release();

    return res.json({ success: true, message });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 작업 롤백 오류:", err);
    return res.json({ success: false, message: err.message });
  }
};
