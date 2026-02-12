// controllers/assembly/assmPerformanceController.js
import { STATE, TABLE, PERFORMANCE_STATE, ASSEMBLY_BOM_MATERIAL_TYPE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

export const renderAssmPerformancePage = async (req, res) => {
  try {
    // 사용자 목록 조회
    const [users] = await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`);

    // 조립 공정 목록 조회 (작업예상현황 필터용)
    const [processList] = await db_query(
      `SELECT process_code, process_name FROM ${TABLE.TB_ASSM_PROCESS} ORDER BY process_name`
    );

    // 치공구 목록 조회 (작업예상현황 필터용)
    const [toolList] = await db_query(`SELECT tool_code, tool_number FROM ${TABLE.TB_TOOL} ORDER BY tool_number`);

    // 조립 불량유형 목록 조회
    const [defectTypes] = await db_query(
      `SELECT defect_type_code, defect_type_name FROM ${TABLE.TB_ASSM_DEFECT_TYPE} WHERE is_active = 1 ORDER BY defect_type_name`
    );

    // 일시정지 유형 목록 조회 (공통 테이블 사용)
    const [pauseTypes] = await db_query(
            `SELECT pause_type_code, pause_type_name
             FROM ${TABLE.TB_ASSM_PAUSE_TYPE}
             WHERE is_active = 1
             ORDER BY pause_type_name`
    );

    res.render("pages/현장단말기/조립생산실적등록", {
      title: "[조립] 현장단말기 - 생산실적등록",
      users,
      processList,
      toolList,
      defectTypes,
      pauseTypes,
      STATE,
      PERFORMANCE_STATE,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};

/* ==========================================================
   검색 API - 조립 수주 및 라우팅 정보 조회
========================================================== */
export const searchAssmByOrderId = async (req, res) => {
  try {
    const { order_id } = req.query;

    if (!order_id || !order_id.trim()) {
      return res.json({ success: false, message: "order_id 입력해주세요." });
    }

    // order_id가 숫자로만 이루어진 경우 (L3000000001 또는 202500001 형식)
    // 하이픈이 없으면 전체가 order_id
    const finalOrderId = order_id.includes("-")
      ? order_id.split("-").slice(0, -1).join("-") || order_id.split("-")[0]
      : order_id.trim();

    // tb_assm_order 테이블에서 유효성 검증
    const [orders] = await db_query(
      `SELECT o.*, p.product_name 
       FROM ${TABLE.TB_ASSM_ORDER} o
       LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
       WHERE o.id = ?
         AND o.order_state_code >= ${STATE.생산_지시등록}
         AND o.order_state_code < ${STATE.출하_등록}
         `,
      [finalOrderId]
    );

    if (orders.length === 0) {
      return res.json({ success: false, message: "올바르지 않은 order id입니다. 유효한 조립 수주 정보가 없습니다." });
    }

    const order = orders[0];

    // tb_assm_order_production_performance에서 실적 정보 조회 (라우팅 정보 포함)
    const [performances] = await db_query(
      `SELECT pp.*, 
              pr.process_name,
              t.tool_number,
              r.labor,
              u1.user_name AS worker_user_name_1,
              u2.user_name AS worker_user_name_2,
              u3.user_name AS worker_user_name_3
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON r.product_code = ? AND r.routing_seq = pp.routing_seq AND r.rev_used = 1
       LEFT JOIN ${TABLE.TB_TOOL} t ON r.tool_code = t.tool_code
       LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id_1 = u1.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.worker_user_id_2 = u2.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u3 ON pp.worker_user_id_3 = u3.user_id
       WHERE pp.order_id = ?
       ORDER BY pp.routing_seq ASC`,
      [order.product_code, finalOrderId]
    );

    // 결과 데이터 조합
    const resultList = performances.map((p) => {
      return {
        order_id: finalOrderId,
        product_code: order.product_code,
        product_name: order.product_name,
        routing_seq: p.routing_seq,
        process_code: p.process_code,
        process_name: p.process_name || "",
        tool_number: p.tool_number || "",
        labor: p.labor || 0,
        state_code: p.state_code ?? 0,
        start_dt: p.start_dt || null,
        end_dt: p.end_dt || null,
        qty: p.qty || 0,
        defect_qty: p.defect_qty || 0,
        performance_id: p.id || null,
        worker_user_name_1: p.worker_user_name_1 || "",
        worker_user_name_2: p.worker_user_name_2 || "",
        worker_user_name_3: p.worker_user_name_3 || "",
      };
    });

    return res.json({
      success: true,
      order: {
        id: order.id,
        product_code: order.product_code,
        product_name: order.product_name,
        qty: order.qty,
      },
      performances: resultList,
    });
  } catch (err) {
    console.log(err);
    return res.json({ success: false, message: "order id 검색 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   검색 API - order_id + routing_seq로 단건 조회
========================================================== */
export const searchAssmByOrderIdAndRoutingSeq = async (req, res) => {
  try {
    const { order_id, routing_seq } = req.query;

    if (!order_id || !order_id.trim()) {
      return res.json({ success: false, message: "order_id를 입력해주세요." });
    }

    if (!routing_seq) {
      return res.json({ success: false, message: "routing_seq를 입력해주세요." });
    }

    const finalOrderId = order_id.trim();
    const finalRoutingSeq = Number(routing_seq);

    // tb_assm_order 테이블에서 유효성 검증
    const [orders] = await db_query(
      `SELECT o.*, p.product_name 
       FROM ${TABLE.TB_ASSM_ORDER} o
       LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
       WHERE o.id = ?
         AND o.order_state_code >= ${STATE.생산_지시등록}
         AND o.order_state_code < ${STATE.출하_등록}
         `,
      [finalOrderId]
    );

    if (orders.length === 0) {
      return res.json({ success: false, message: "올바르지 않은 order id입니다. 유효한 조립 수주 정보가 없습니다." });
    }

    const order = orders[0];

    // tb_assm_order_production_performance에서 order_id + routing_seq로 단건 조회
    const [performances] = await db_query(
      `SELECT pp.*, 
              pr.process_name,
              t.tool_number,
              r.labor,
              u1.user_name AS worker_user_name_1,
              u2.user_name AS worker_user_name_2,
              u3.user_name AS worker_user_name_3
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON r.product_code = ? AND r.routing_seq = pp.routing_seq AND r.rev_used = 1
       LEFT JOIN ${TABLE.TB_TOOL} t ON r.tool_code = t.tool_code
       LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id_1 = u1.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.worker_user_id_2 = u2.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u3 ON pp.worker_user_id_3 = u3.user_id
       WHERE pp.order_id = ? AND pp.routing_seq = ?
       LIMIT 1`,
      [order.product_code, finalOrderId, finalRoutingSeq]
    );

    if (performances.length === 0) {
      return res.json({ success: false, message: "해당 공정 실적 정보를 찾을 수 없습니다." });
    }

    const p = performances[0];
    const result = {
      order_id: finalOrderId,
      product_code: order.product_code,
      product_name: order.product_name,
      routing_seq: p.routing_seq,
      process_code: p.process_code,
      process_name: p.process_name || "",
      tool_number: p.tool_number || "",
      labor: p.labor || 0,
      state_code: p.state_code ?? 0,
      start_dt: p.start_dt || null,
      end_dt: p.end_dt || null,
      order_qty: order.qty || 0, // 지시수량 (tb_assm_order.qty)
      qty: p.qty || 0, // 작업수량 (tb_assm_order_production_performance.qty)
      defect_qty: p.defect_qty || 0,
      performance_id: p.id || null,
      worker_user_name_1: p.worker_user_name_1 || "",
      worker_user_name_2: p.worker_user_name_2 || "",
      worker_user_name_3: p.worker_user_name_3 || "",
    };

    return res.json({
      success: true,
      order: {
        id: order.id,
        product_code: order.product_code,
        product_name: order.product_name,
        qty: order.qty,
      },
      performances: [result], // 배열로 반환 (프론트엔드 호환성)
    });
  } catch (err) {
    console.log(err);
    return res.json({ success: false, message: "order id + routing_seq 검색 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   조립 작업 종료 API
========================================================== */
export const endAssmWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;
    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }
    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // 이전 공정 완료 여부 체크
    const [prevPerformances] = await conn.query(
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [orderIdStr, routingSeqNum]
    );
    const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
    }

    // 0. 조립 수주 정보 확인
    const [[order]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?
      AND order_state_code = ?
    `,
      [order_id, STATE.생산_공정시작]
    );

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 작업을 시작할 수 없는 상태입니다." });
    }

    // 작업 중인 실적 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
      WHERE order_id = ?
        AND routing_seq = ?
        AND state_code >= ${PERFORMANCE_STATE.작업_시작}
        AND state_code < ${PERFORMANCE_STATE.작업_완료}
      `,
      [order_id, routing_seq]
    );
    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "작업 중인 실적이 없습니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 1. 해당 실적의 상태를 작업_완료로 변경
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?, end_dt = NOW(), updated_at = NOW(), updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
      [PERFORMANCE_STATE.작업_완료, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
    );

    // 2. 해당 order_id의 모든 실적 state_code를 받아서 반복문으로 작업완료 상태인지 판단
    const [rows] = await conn.query(
      `SELECT state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ?`,
      [orderIdStr]
    );
    const allDone = rows.length > 0 && rows.every((r) => r.state_code >= PERFORMANCE_STATE.작업_완료);

    // 3. 모두 완료면 tb_assm_order 상태 변경 및 재고 입고
    if (allDone) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정완료, req?.user?.id ?? "system", orderIdStr]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
           (order_id, order_state_code, created_at, created_user_id)
         VALUES (?, ?, NOW(), ?)`,
        [orderIdStr, STATE.생산_공정완료, req?.user?.id ?? "system"]
      );

      // customer_code가 KAI가 아니면 조립 제품 재고 입고
      if (order.customer_code && order.customer_code.toUpperCase() !== "001") {
        // 마지막 공정(routing_seq가 가장 큰)의 qty - defect_qty 조회
        const [[lastPerformance]] = await conn.query(
          `SELECT qty, defect_qty FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
           WHERE order_id = ? ORDER BY routing_seq DESC LIMIT 1`,
          [orderIdStr]
        );
        const finalQty = lastPerformance ? (lastPerformance.qty || 0) - (lastPerformance.defect_qty || 0) : order.qty;

        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [orderIdStr, order.product_code, finalQty, finalQty, req?.user?.id ?? "system"]
        );
      }
    }

    await conn.commit();
    conn.release();
    return res.json({ success: true, message: "작업이 종료되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 작업 종료 오류:", err);
    return res.json({ success: false, message: "작업 종료 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   조립 작업 시작 API
========================================================== */
export const startAssmWork = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { order_id, routing_seq, worker_user_id_1, worker_user_id_2, worker_user_id_3 } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    if (!worker_user_id_1) {
      conn.release();
      return res.json({ success: false, message: "작업자1을 선택해주세요." });
    }

    const routingSeqNum = Number(routing_seq);

    // 이전 공정 완료 여부 체크
    const [prevPerformances] = await conn.query(
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [order_id, routingSeqNum]
    );
    const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
    }

    // 0. 조립 수주 정보 확인
    const [[order]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ? 
        AND order_state_code >= ? AND order_state_code <= ?
      `,
      [order_id, STATE.생산_지시등록, STATE.생산_공정시작]
    );
    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 작업을 시작할 수 없는 상태입니다." });
    }

    // 1. 현재 실적 상태 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
      WHERE order_id = ? 
        AND routing_seq = ?
        AND state_code < ${PERFORMANCE_STATE.작업_시작}
        `,
      [order_id, routing_seq]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "작업가능한 실적 정보를 찾을 수 없습니다." });
    }

    if (performance.state_code !== PERFORMANCE_STATE.작업_대기) {
      conn.release();
      return res.json({ success: false, message: "작업 대기 상태가 아닙니다." });
    }

    const userId = req?.user?.id ?? "system";

    // ========== 현재 공정이 "자재불출"인 경우 재고 확인 ==========
    if (performance.process_code === "자재불출") {
      // 제품의 현재 bom_rev 조회
      const [[productInfo]] = await conn.query(`SELECT bom_rev FROM ${TABLE.TB_ASSM_PRODUCT} WHERE product_code = ?`, [
        order.product_code,
      ]);

      // BOM Rev가 설정되어 있는 경우에만 자재 재고 확인
      if (productInfo && productInfo.bom_rev) {
        // BOM 전체 자재 목록 조회 (bom_material_type 포함)
        const [bomMaterials] = await conn.query(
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

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 1. tb_assm_order_production_performance 업데이트 (항상 실행)
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           start_dt = NOW(),
           worker_user_id_1 = ?,
           worker_user_id_2 = ?,
           worker_user_id_3 = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
      [
        PERFORMANCE_STATE.작업_시작,
        worker_user_id_1,
        worker_user_id_2 || null,
        worker_user_id_3 || null,
        userId,
        order_id,
        routing_seq,
      ]
    );

    // 2. 현재 공정이 "자재불출"인 경우 재고 차감
    if (performance.process_code === "자재불출") {
      // 제품의 현재 bom_rev 조회
      const [[productInfo]] = await conn.query(`SELECT bom_rev FROM ${TABLE.TB_ASSM_PRODUCT} WHERE product_code = ?`, [
        order.product_code,
      ]);

      // BOM Rev가 설정되어 있는 경우에만 자재 차감 수행
      if (productInfo && productInfo.bom_rev) {
        // BOM 전체 자재 목록 조회 (bom_material_type 포함)
        const [bomMaterials] = await conn.query(
          `SELECT bom_material_type, material_code, qty AS bom_qty
           FROM ${TABLE.TB_ASSM_BOM_MATERIAL}
           WHERE product_code = ? AND bom_rev = ?`,
          [order.product_code, productInfo.bom_rev]
        );

        // 재고 차감 처리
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
              `INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} (material_code, io_qty, io_dt, assm_order_id, remark, created_user_id) VALUES (?, ?, NOW(), ?, ?, ?)`,
              [bom.material_code, -deductQty, order_id, remark, userId]
            );
          }
        }
      }
    }

    // 3. 첫 공정 시작 시 tb_assm_order 상태 변경
    if (order.order_state_code === STATE.생산_지시등록) {
      // tb_assm_order 상태를 "생산_공정시작"으로 변경
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?,
             updated_at = NOW(),
             updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, userId, order.id]
      );
    }

    // 트랜잭션 커밋
    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "작업이 시작되었습니다." });
  } catch (err) {
    // 트랜잭션 롤백
    await conn.rollback();
    conn.release();

    console.error("조립 작업 시작 오류:", err);
    return res.json({ success: false, message: "작업 시작 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   조립 작업 일시정지 API
========================================================== */
export const pauseAssmWork = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { order_id, routing_seq, pause_type_code } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    if (!pause_type_code || !String(pause_type_code).trim()) {
      conn.release();
      return res.json({ success: false, message: "일시정지 사유를 선택해주세요." });
    }

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);
    const pauseTypeCodeStr = String(pause_type_code).trim();

    /* ------------------------------------------------------
       📌 일시정지 유형 조회
    ------------------------------------------------------ */
    const [[pauseType]] = await conn.query(
      `
      SELECT pause_type_name
      FROM ${TABLE.TB_ASSM_PAUSE_TYPE}
      WHERE pause_type_code = ?
        AND is_active = 1
      LIMIT 1
      `,
      [pauseTypeCodeStr]
    );

    if (!pauseType) {
      conn.release();
      return res.json({ success: false, message: "존재하지 않거나 비활성화된 일시정지 유형입니다." });
    }

    const pauseReasonStr = String(pauseType.pause_type_name || "").trim();

    /* ------------------------------------------------------
       📌 이전 공정 완료 여부 체크
    ------------------------------------------------------ */
    const [prevPerformances] = await conn.query(
      `
      SELECT routing_seq, state_code
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
      WHERE order_id = ? AND routing_seq < ?
      `,
      [orderIdStr, routingSeqNum]
    );

    const hasIncompletePrev = prevPerformances.some(
      (p) => p.state_code < PERFORMANCE_STATE.작업_완료
    );

    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
    }

    /* ------------------------------------------------------
       📌 현재 실적 상태 확인
    ------------------------------------------------------ */
    const [[performance]] = await conn.query(
      `
      SELECT pp.*, o.product_code, p.product_name, pr.process_name
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      LEFT JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
      WHERE pp.order_id = ? AND pp.routing_seq = ?
      `,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    if (performance.state_code !== PERFORMANCE_STATE.작업_시작) {
      conn.release();
      return res.json({ success: false, message: "작업 중 상태에서만 일시정지할 수 있습니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 2. tb_assm_order_production_performance 업데이트
    await conn.query(
      `
      UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
      SET state_code = ?,
          updated_at = NOW(),
          updated_user_id = ?
      WHERE order_id = ? AND routing_seq = ?
      `,
      [
        PERFORMANCE_STATE.작업_일시정지,
        req?.user?.id ?? "system",
        orderIdStr,
        routingSeqNum,
      ]
    );

    // 3. tb_pause_history에 일시정지 이력 INSERT
    await conn.query(
      `
      INSERT INTO ${TABLE.TB_PAUSE_HISTORY}
        (work_type, order_no, product_code, product_name, process_code, process_name,
         pause_start_dt, pause_reason, worker_1, worker_2, worker_3)
      VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?)
      `,
      [
        "ASSEMBLY",
        orderIdStr,
        performance.product_code || "",
        performance.product_name || "",
        performance.process_code || "",
        performance.process_name || "",
        pauseReasonStr,
        performance.worker_user_id_1 || null,
        performance.worker_user_id_2 || null,
        performance.worker_user_id_3 || null,
      ]
    );

    // 트랜잭션 커밋
    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "작업이 일시정지되었습니다." });
  } catch (err) {
    // 트랜잭션 롤백
    await conn.rollback();
    conn.release();

    console.error("조립 작업 일시정지 오류:", err);
    return res.json({ success: false, message: "작업 일시정지 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   조립 작업 재시작 API
========================================================== */
export const resumeAssmWork = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { order_id, routing_seq } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // 이전 공정 완료 여부 체크
    const [prevPerformances] = await conn.query(
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [orderIdStr, routingSeqNum]
    );
    const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
    }

    // 1. 현재 실적 상태 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    if (performance.state_code !== PERFORMANCE_STATE.작업_일시정지) {
      conn.release();
      return res.json({ success: false, message: "일시정지 상태에서만 재시작할 수 있습니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 2. tb_assm_order_production_performance 업데이트
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
      [PERFORMANCE_STATE.작업_시작, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
    );

    // 3. tb_pause_history에서 가장 최근 일시정지 이력 UPDATE (종료시간, 일시정지 시간 기록)
    await conn.query(
      `UPDATE ${TABLE.TB_PAUSE_HISTORY}
       SET pause_end_dt = NOW(),
           pause_minutes = TIMESTAMPDIFF(MINUTE, pause_start_dt, NOW())
       WHERE work_type = 'ASSEMBLY'
         AND order_no = ?
         AND process_code = ?
         AND pause_end_dt IS NULL
       ORDER BY pause_id DESC
       LIMIT 1`,
      [orderIdStr, performance.process_code]
    );

    // 트랜잭션 커밋
    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "작업이 재시작되었습니다." });
  } catch (err) {
    // 트랜잭션 롤백
    await conn.rollback();
    conn.release();

    console.error("조립 작업 재시작 오류:", err);
    return res.json({ success: false, message: "작업 재시작 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   조립 불량등록 API
========================================================== */
export const registerAssmDefect = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { order_id, routing_seq, defect_qty, defect_type_code } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    if (!defect_qty || Number(defect_qty) <= 0) {
      conn.release();
      return res.json({ success: false, message: "불량수량을 입력해주세요." });
    }

    if (!defect_type_code || !defect_type_code.trim()) {
      conn.release();
      return res.json({ success: false, message: "불량유형을 선택해주세요." });
    }

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);
    const defectQtyNum = Number(defect_qty);

    // 이전 공정 완료 여부 체크
    const [prevPerformances] = await conn.query(
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [orderIdStr, routingSeqNum]
    );
    const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
    }

    // 1. 현재 실적 정보 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    if (performance.state_code === PERFORMANCE_STATE.작업_대기) {
      conn.release();
      return res.json({ success: false, message: "작업 대기 상태에서는 불량등록을 할 수 없습니다." });
    }

    // 요청수량 초과 불가 체크
    const requestQty = Number(performance.qty ?? 0);
    const currentDefectQty = Number(performance.defect_qty ?? 0);
    if (defectQtyNum + currentDefectQty > requestQty) {
      conn.release();
      return res.json({
        success: false,
        message: `불량수량 합계가 해당 공정 작업수량(${requestQty})을 초과할 수 없습니다.`,
      });
    }

    const created_user_id = performance.worker_user_id_1 || null;
    const created_user_id_2 = performance.worker_user_id_2 || null;
    const created_user_id_3 = performance.worker_user_id_3 || null;


    // 트랜잭션 시작
    await conn.beginTransaction();

    // 2. tb_assm_order_defect_history에 불량 이력 추가
    await conn.query(
      `INSERT INTO ${TABLE.TB_ASSM_ORDER_DEFECT_HISTORY}
        (order_id, production_performance_id, defect_qty, defect_type_code, created_user_id, created_user_id_2, created_user_id_3)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        orderIdStr,
        performance.id,
        defectQtyNum,
        defect_type_code.trim(),
        created_user_id,
        created_user_id_2,
        created_user_id_3,
      ]
    );

    // 3. tb_assm_order_production_performance의 defect_qty 증가
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET defect_qty = defect_qty + ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
      [defectQtyNum, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
    );

    // 4. 후속 공정(routing_seq가 더 큰) 항목들의 qty 차감
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET qty = qty - ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq > ?`,
      [defectQtyNum, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
    );

    // 트랜잭션 커밋
    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "불량이 등록되었습니다." });
  } catch (err) {
    // 트랜잭션 롤백
    await conn.rollback();
    conn.release();

    console.error("조립 불량등록 오류:", err);
    return res.json({ success: false, message: "불량등록 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   조립 작업 예상 현황 조회 API
   - state_code가 작업_대기(10), 작업_시작(20), 작업_일시정지(50) 상태인 항목들
   - 목표일 계산: 마지막 공정은 수주납기일 - 3일, 나머지는 리드타임 역산
   - 토요일, 일요일은 제외하고 영업일 기준으로 계산
========================================================== */

// 영업일 기준으로 날짜를 빼는 함수 (토,일 제외)
function subtractBusinessDays(date, days) {
  if (!date || days <= 0) return date;
  const result = new Date(date);
  let remaining = days;

  while (remaining > 0) {
    result.setDate(result.getDate() - 1);
    const dayOfWeek = result.getDay();
    // 토요일(6), 일요일(0)이 아니면 카운트
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      remaining--;
    }
  }

  return result;
}

export const getAssmWorkPlanStatus = async (req, res) => {
  try {
    const { dateType, dateFrom, dateTo, processName, toolCode } = req.query;

    // 작업 대기, 작업 시작, 작업 일시정지 상태인 항목 조회
    let where_conditions = `pp.state_code < ${PERFORMANCE_STATE.작업_완료}`;
    const params = [];
    
    const process_name = (processName || '').trim();

    // 공정 필터
     if (process_name) {
        where_conditions += ` AND pr.process_name LIKE ?`;
        params.push( `%${process_name}%` );
    }

    // 치공구 필터
    if (toolCode && toolCode !== "all") {
      where_conditions += ` AND r.tool_code = ?`;
      params.push(toolCode);
    }

    const sql = `
      SELECT 
        pp.id,
        pp.order_id,
        pp.routing_seq,
        pp.process_code,
        pp.state_code,
        pp.start_dt,
        pp.end_dt,
        pp.qty,
        o.product_code,
        o.closing_dt,
        o.instruction_dt,
        p.product_name,
        pr.process_name,
        r.tool_code,
        r.labor,
        t.tool_number,
        (SELECT MAX(r2.routing_seq) FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING} r2 WHERE r2.product_code = o.product_code AND r2.rev_used = 1) AS max_routing_seq
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON r.product_code = o.product_code AND r.routing_seq = pp.routing_seq AND r.rev_used = 1
      LEFT JOIN ${TABLE.TB_TOOL} t ON r.tool_code = t.tool_code
      WHERE ${where_conditions}
        AND o.order_state_code >= ${STATE.생산_지시등록}
        AND o.order_state_code < ${STATE.출하_등록}
      ORDER BY pp.order_id, pp.routing_seq
    `;

    const [rows] = await db_query(sql, params);

    // 목표일 계산을 위해 order별로 그룹화하여 각 공정의 목표일 계산
    const orderMap = new Map();

    // 먼저 order별로 모든 공정의 리드타임 정보 수집
    for (const row of rows) {
      if (!orderMap.has(row.order_id)) {
        orderMap.set(row.order_id, {
          closing_dt: row.closing_dt,
          instruction_dt: row.instruction_dt,
          max_routing_seq: row.max_routing_seq,
          performances: [],
        });
      }
      orderMap.get(row.order_id).performances.push(row);
    }

    // 목표일 계산 (각 order의 전체 라우팅 정보 조회 필요)
    const resultList = [];

    for (const [orderId, orderData] of orderMap) {
      // 해당 order의 전체 라우팅 정보 조회 (리드타임 계산용)
      const [allRoutings] = await db_query(
        `SELECT r.routing_seq, r.labor
         FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING} r
         INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON r.product_code = o.product_code
         WHERE o.id = ? AND r.rev_used = 1
         ORDER BY r.routing_seq DESC`,
        [orderId]
      );

      // 마지막 공정의 목표일 = 납기일 - 3영업일 (토,일 제외)
      const closingDate = orderData.closing_dt ? new Date(orderData.closing_dt) : null;
      let lastTargetDate = closingDate ? subtractBusinessDays(closingDate, 3) : null;

      // 각 공정별 목표일 계산 (역순으로 리드타임 누적, 영업일 기준)
      const targetDateMap = new Map();
      let cumulativeLeadTime = 0;

      for (const routing of allRoutings) {
        const leadTimeDays = Math.ceil((routing.labor || 0) / 480); // 표준공수(분)를 일로 환산 (8시간 = 480분)

        if (routing.routing_seq === orderData.max_routing_seq) {
          // 마지막 공정
          targetDateMap.set(routing.routing_seq, lastTargetDate);
        } else {
          // 이전 공정들: 마지막 목표일에서 리드타임만큼 역산 (영업일 기준)
          cumulativeLeadTime += leadTimeDays || 1; // 최소 1일
          if (lastTargetDate) {
            const targetDate = subtractBusinessDays(lastTargetDate, cumulativeLeadTime);
            targetDateMap.set(routing.routing_seq, targetDate);
          } else {
            targetDateMap.set(routing.routing_seq, null);
          }
        }
      }

      // 결과 데이터 생성
      for (const perf of orderData.performances) {
        const targetDate = targetDateMap.get(perf.routing_seq);
        const leadTimeDays = Math.ceil((perf.labor || 0) / 480) || 1;

        resultList.push({
          order_id: perf.order_id,
          product_code: perf.product_code,
          product_name: perf.product_name || "",
          routing_seq: perf.routing_seq,
          process_code: perf.process_code,
          process_name: perf.process_name || "",
          tool_code: perf.tool_code || "",
          tool_number: perf.tool_number || "",
          lead_time_days: leadTimeDays,
          state_code: perf.state_code,
          qty: perf.qty || 0,
          instruction_dt: orderData.instruction_dt,
          target_dt: targetDate ? targetDate.toISOString().split("T")[0] : null,
          end_dt: perf.end_dt,
        });
      }
    }

    // 날짜 필터 적용
    let filteredList = resultList;
    if (dateType && dateFrom) {
      const fromDate = new Date(dateFrom);
      if (dateType === "order" || dateType === "start") {
        // 지시일(instruction_dt) 기준
        filteredList = filteredList.filter((item) => {
          if (!item.instruction_dt) return true;
          return new Date(item.instruction_dt) >= fromDate;
        });
      } else if (dateType === "due" || dateType === "target") {
        // 목표일 기준
        filteredList = filteredList.filter((item) => {
          if (!item.target_dt) return true;
          return new Date(item.target_dt) >= fromDate;
        });
      }
    }
    if (dateType && dateTo) {
      const toDate = new Date(dateTo);
      toDate.setHours(23, 59, 59, 999);
      if (dateType === "order" || dateType === "start") {
        filteredList = filteredList.filter((item) => {
          if (!item.instruction_dt) return true;
          return new Date(item.instruction_dt) <= toDate;
        });
      } else if (dateType === "due" || dateType === "target") {
        filteredList = filteredList.filter((item) => {
          if (!item.target_dt) return true;
          return new Date(item.target_dt) <= toDate;
        });
      }
    }

    // 목표일 기준 오름차순 정렬
    filteredList.sort((a, b) => {
      if (!a.target_dt && !b.target_dt) return 0;
      if (!a.target_dt) return 1;
      if (!b.target_dt) return -1;
      return new Date(a.target_dt) - new Date(b.target_dt);
    });

    // 공정/치공구 목록도 함께 반환 (필터용)
    const [processes] = await db_query(`SELECT process_code, process_name FROM ${TABLE.TB_ASSM_PROCESS}`);
    const [tools] = await db_query(`SELECT tool_code, tool_number FROM ${TABLE.TB_TOOL}`);

    return res.json({
      success: true,
      data: filteredList,
      filters: {
        processes,
        tools,
      },
    });
  } catch (err) {
    console.error("조립 작업 예상 현황 조회 오류:", err);
    return res.json({ success: false, message: "조회 중 오류가 발생했습니다." });
  }
};
