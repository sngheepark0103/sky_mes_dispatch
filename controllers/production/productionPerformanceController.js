import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

const ceilQty = (value) => {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.ceil((num - 1e-9) * 100) / 100;
};

const hasMaxTwoDecimals = (value) => /^\d+(\.\d{1,2})?$/.test(String(value ?? "").trim());

export const renderPerformancePage = async (req, res) => {
  try {
    // 사용자 목록 조회
    const [users] = await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`);

    // 공정 목록 조회 (작업예상현황 필터용)
    const [processList] = await db_query(
      `SELECT process_code, process_name FROM ${TABLE.TB_PROCESS} ORDER BY process_name`
    );

    // 설비 목록 조회 (작업예상현황 필터용)
    const [facilityList] = await db_query(
      `SELECT facility_code, facility_name FROM ${TABLE.TB_FACILITY} ORDER BY facility_name`
    );

    // 불량유형 목록 조회
    const [defectTypes] = await db_query(
      `SELECT defect_type_code, defect_type_name FROM ${TABLE.TB_DEFECT_TYPE} WHERE is_active = 1 ORDER BY defect_type_name`
    );

    // 일시정지 유형 조회
    const [pauseTypes] = await db_query(
      `
            SELECT pause_type_code, pause_type_name
            FROM ${TABLE.TB_PAUSE_TYPE}
            WHERE is_active = 1
            ORDER BY id ASC
            `
    );

    res.render("pages/현장단말기/생산실적등록", {
      title: "현장단말기 - 생산실적등록",
      users,
      processList,
      facilityList,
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
   검색 API - 수주 및 라우팅 정보 조회
========================================================== */
export const searchByOrderId = async (req, res) => {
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

    // tb_order 테이블에서 유효성 검증
    const [orders] = await db_query(
      `SELECT o.*, p.product_name 
       FROM ${TABLE.TB_ORDER} o
       LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
       WHERE o.id = ?
         AND o.order_state_code >= ${STATE.생산_지시등록}
         AND o.order_state_code < ${STATE.출하_등록}
         `,
      [finalOrderId]
    );

    if (orders.length === 0) {
      return res.json({ success: false, message: "올바르지 않은 order id입니다. 유효한 수주 정보가 없습니다." });
    }

    const order = orders[0];

    // tb_order_production_performance에서 실적 정보 조회 (라우팅 정보 포함)
    const [performances] = await db_query(
      `SELECT pp.*, 
              pr.process_name,
              f.facility_name,
              r.labor,
              u1.user_name AS worker_user_name,
              u2.user_name AS sub_worker_user_name,
              u3.user_name AS sub_worker_user_name2,
              u4.user_name AS sub_worker_user_name3
       FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} r ON pp.order_id = ? AND r.product_code = ? AND r.routing_seq = pp.routing_seq AND r.rev_used = 1
       LEFT JOIN ${TABLE.TB_FACILITY} f ON r.facility_code = f.facility_code
       LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id = u1.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.sub_worker_user_id = u2.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u3 ON pp.sub_worker_user_id2 = u3.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u4 ON pp.sub_worker_user_id3 = u4.user_id
       WHERE pp.order_id = ?
       ORDER BY pp.routing_seq ASC`,
      [finalOrderId, order.product_code, finalOrderId]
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
        facility_name: p.facility_name || "",
        labor: p.labor || 0,
        state_code: p.state_code ?? 0,
        start_dt: p.start_dt || null,
        end_dt: p.end_dt || null,
        order_qty: p.qty || 0,
        qty: p.qty || 0,
        start_qty: p.start_qty || 0,
        good_qty: p.good_qty || 0,
        defect_qty: p.defect_qty || 0,
        performance_id: p.id || null,
        worker_user_name: p.worker_user_name || "",
        sub_worker_user_name: p.sub_worker_user_name || "",
        sub_worker_user_name2: p.sub_worker_user_name2 || "",
        sub_worker_user_name3: p.sub_worker_user_name3 || "",
        worker_user_id: p.worker_user_id || "",
        sub_worker_user_id: p.sub_worker_user_id || "",
        sub_worker_user_id2: p.sub_worker_user_id2 || "",
        sub_worker_user_id3: p.sub_worker_user_id3 || "",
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
export const searchByOrderIdAndRoutingSeq = async (req, res) => {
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

    // tb_order 테이블에서 유효성 검증
    const [orders] = await db_query(
      `SELECT o.*, p.product_name 
       FROM ${TABLE.TB_ORDER} o
       LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
       WHERE o.id = ?
         AND o.order_state_code >= ${STATE.생산_지시등록}
         AND o.order_state_code < ${STATE.출하_등록}
         `,
      [finalOrderId]
    );

    if (orders.length === 0) {
      return res.json({ success: false, message: "올바르지 않은 order id입니다. 유효한 수주 정보가 없습니다." });
    }

    const order = orders[0];

    // tb_order_production_performance에서 order_id + routing_seq로 단건 조회
    const [performances] = await db_query(
      `SELECT pp.*, 
              pr.process_name,
              f.facility_name,
              r.labor,
              u1.user_name AS worker_user_name,
              u2.user_name AS sub_worker_user_name,
              u3.user_name AS sub_worker_user_name2,
              u4.user_name AS sub_worker_user_name3
       FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} r ON pp.order_id = ? AND r.product_code = ? AND r.routing_seq = pp.routing_seq AND r.rev_used = 1
       LEFT JOIN ${TABLE.TB_FACILITY} f ON r.facility_code = f.facility_code
       LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id = u1.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.sub_worker_user_id = u2.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u3 ON pp.sub_worker_user_id2 = u3.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u4 ON pp.sub_worker_user_id3 = u4.user_id
       WHERE pp.order_id = ? AND pp.routing_seq = ?
       LIMIT 1`,
      [finalOrderId, order.product_code, finalOrderId, finalRoutingSeq]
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
      facility_name: p.facility_name || "",
      labor: p.labor || 0,
      state_code: p.state_code ?? 0,
      start_dt: p.start_dt || null,
      end_dt: p.end_dt || null,
      order_qty: p.qty || 0,
      qty: p.qty || 0,
      start_qty: p.start_qty || 0,
      good_qty: p.good_qty || 0,
      defect_qty: p.defect_qty || 0,
      performance_id: p.id || null,
      worker_user_name: p.worker_user_name || "",
      sub_worker_user_name: p.sub_worker_user_name || "",
      sub_worker_user_name2: p.sub_worker_user_name2 || "",
      sub_worker_user_name3: p.sub_worker_user_name3 || "",
      worker_user_id: p.worker_user_id || "",
      sub_worker_user_id: p.sub_worker_user_id || "",
      sub_worker_user_id2: p.sub_worker_user_id2 || "",
      sub_worker_user_id3: p.sub_worker_user_id3 || "",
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
   작업 종료 API
========================================================== */
export const endWork = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { order_id, routing_seq, input_qty } = req.body;
        if (!order_id || !routing_seq) {
            conn.release();
            return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
        }

        if (!hasMaxTwoDecimals(input_qty)) {
            conn.release();
            return res.json({ success: false, message: "작업 수량은 소수점 둘째 자리까지만 입력 가능합니다." });
        }

        const input_qty_num = ceilQty(input_qty);
        if ( !input_qty_num || input_qty_num <= 0 ) {
            conn.release();
            return res.json({ success: false, message: "작업 수량을 입력해주세요." });
        }

        const orderIdStr = String(order_id);
        const routingSeqNum = Number(routing_seq);

        // 이전 공정 완료 여부 체크
        const [prevPerformances] = await conn.query(
            `SELECT routing_seq, state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
            [orderIdStr, routingSeqNum]
        );
        const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
        if (hasIncompletePrev) {
            conn.release();
            return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
        }

        // 0. 수주 정보 확인
        const [[order]] = await conn.query(
            `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?
      AND order_state_code = ?
    `,
            [orderIdStr, STATE.생산_공정시작]
        );

        if (!order) {
            conn.release();
            return res.json({ success: false, message: "수주 정보가 올바르지 않거나 작업을 시작할 수 없는 상태입니다." });
        }

        // 작업 중인 실적 확인
        const [[performance]] = await conn.query(
            `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
      WHERE order_id = ?
        AND routing_seq = ?
        AND state_code >= ${PERFORMANCE_STATE.작업_시작}
        AND state_code < ${PERFORMANCE_STATE.작업_완료}
      `,
            [orderIdStr, routingSeqNum]
        );
        if (!performance) {
            conn.release();
            return res.json({ success: false, message: "작업 중인 실적이 없습니다." });
        }

        const instruction_qty = ceilQty( performance.qty );
        const good_qty = ceilQty( performance.good_qty );
        const defect_qty = ceilQty( performance.defect_qty );
        const remain_qty = ceilQty(instruction_qty - good_qty - defect_qty);

        if ( remain_qty <= 0 ) {
            conn.release();
            return res.json({ success: false, message: "종료할 수량이 없습니다." });
        }

        if ( input_qty_num > remain_qty ) {
            conn.release();
            return res.json({ success: false, message: `남은 작업수량(${remain_qty}) 이하로 입력해주세요.` });
        }

        const updated_good_qty = ceilQty(good_qty + input_qty_num);
        const completed_qty = ceilQty(updated_good_qty + defect_qty);



        const nextStateCode =
            completed_qty >= instruction_qty
                ? PERFORMANCE_STATE.작업_완료
                : PERFORMANCE_STATE.작업_대기;

        // 트랜잭션 시작
        await conn.beginTransaction();

        // 1. 해당 실적의 상태를 작업_완료 또는 작업_대기로 변경
        await conn.query(
            `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?, end_dt = NOW(), good_qty = ?, updated_at = NOW(), updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
            [nextStateCode, updated_good_qty, req?.session?.user?.id ?? "system", orderIdStr, routingSeqNum]
        );

        // 2. 해당 order_id의 모든 실적 state_code를 받아서 반복문으로 작업완료 상태인지 판단
        const [rows] = await conn.query(
            `SELECT state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ?`,
            [orderIdStr]
        );
        const allDone = rows.length > 0 && rows.every((r) => r.state_code >= PERFORMANCE_STATE.작업_완료);

        // 3. 모두 완료면 tb_order 상태 변경 및 이력 기록
        if (allDone) {
            await conn.query(
                `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
                [STATE.생산_공정완료, req?.session?.user?.id ?? "system", orderIdStr]
            );
            await conn.query(
                `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
           (order_id, order_state_code, created_at, created_user_id)
         VALUES (?, ?, NOW(), ?)`,
                [orderIdStr, STATE.생산_공정완료, req?.session?.user?.id ?? "system"]
            );

            // customer_code가 KAI가 아니면 제품 재고 등록
            if (order.customer_code && order.customer_code.toUpperCase() !== "001") {
                // 마지막 공정(routing_seq가 가장 큰)의 good_qty 조회
                const [[lastPerformance]] = await conn.query(
                    `SELECT good_qty
                     FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
                     WHERE order_id = ?
                     ORDER BY routing_seq DESC
                     LIMIT 1`,
                    [orderIdStr]
                );
                const finalQty = lastPerformance
                    ? Math.max( 0, Number( lastPerformance.good_qty || 0 ) )
                    : 0;

                await conn.query(
                    `INSERT INTO ${TABLE.TB_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
                    [orderIdStr, order.product_code, finalQty, finalQty, req?.session?.user?.id ?? "system"]
                );
            }
        }

        await conn.commit();
        conn.release();

        if (nextStateCode === PERFORMANCE_STATE.작업_완료) {
            return res.json({ success: true, message: "작업이 종료되었고 현재 공정이 완료되었습니다." });
        }

        return res.json({ success: true, message: "작업이 종료되었습니다. 현재 공정은 미완료 상태이므로 다시 대기 상태로 전환되었습니다." });
    } catch (err) {
        await conn.rollback();
        conn.release();
        console.error("작업 종료 오류:", err);
        return res.json({ success: false, message: "작업 종료 중 오류가 발생했습니다." });
    }
};

/* ==========================================================
   작업 시작 API
========================================================== */
export const startWork = async (req, res) => {
    const conn = await pool.getConnection();

    try {
        const { order_id, routing_seq, worker_user_id, sub_worker_user_id, sub_worker_user_id2, sub_worker_user_id3 } = req.body;

        if (!order_id || !routing_seq) {
            conn.release();
            return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
        }

        if (!worker_user_id) {
            conn.release();
            return res.json({ success: false, message: "작업자를 선택해주세요." });
        }

        const routingSeqNum = Number(routing_seq);

        // 이전 공정 완료 여부 체크
        const [prevPerformances] = await conn.query(
            `SELECT routing_seq, state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
            [order_id, routingSeqNum]
        );
        const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
        if (hasIncompletePrev) {
            conn.release();
            return res.json({ success: false, message: "이전 공정을 완료해야 가능합니다." });
        }

        // 0. 수주 정보 확인
        const [[order]] = await conn.query(
            `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ? 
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
            `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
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

        // 트랜잭션 시작
        await conn.beginTransaction();

        // 2. tb_order_production_performance 업데이트
        await conn.query(
            `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           start_dt = NOW(),
           worker_user_id = ?,
           sub_worker_user_id = ?,
           sub_worker_user_id2 = ?,
           sub_worker_user_id3 = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
            [
                PERFORMANCE_STATE.작업_시작,
                worker_user_id,
                sub_worker_user_id || null,
                sub_worker_user_id2 || null,
                sub_worker_user_id3 || null,
                req?.session?.user?.id ?? "system",
                order_id,
                routing_seq,
            ]
        );

        const userId = req?.session?.user?.id ?? "system";

        // 3. 현재 공정이 "자재불출"인 경우 자재 재고 차감
        if (performance.process_code === "자재불출") {
            // 제품의 현재 bom_rev 조회
            const [[productInfo]] = await conn.query(`SELECT bom_rev FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`, [
                order.product_code,
            ]);

            // BOM Rev가 설정되어 있는 경우에만 자재 차감 수행
            if (productInfo && productInfo.bom_rev) {
                // BOM 자재 목록 조회
                const [bomMaterials] = await conn.query(
                    `SELECT material_code, qty FROM ${TABLE.TB_BOM_MATERIAL} WHERE product_code = ? AND bom_rev = ?`,
                    [order.product_code, productInfo.bom_rev]
                );

                // 각 자재별 재고 확인 (먼저 전체 확인 후 차감)
                for (const bomMaterial of bomMaterials) {
                    const deductQty = order.qty * bomMaterial.qty;

                    const [[materialInfo]] = await conn.query(`SELECT qty FROM ${TABLE.TB_MATERIAL} WHERE material_code = ?`, [
                        bomMaterial.material_code,
                    ]);

                    if (!materialInfo) {
                        await conn.rollback();
                        conn.release();
                        return res.json({
                            success: false,
                            message: `자재(${bomMaterial.material_code})가 존재하지 않습니다.`,
                        });
                    }

                    // KAI 수주가 아닌 오더만 재고 관리
                    if (order.customer_code.toUpperCase() !== "001") {
                        if (materialInfo.qty < deductQty) {
                            await conn.rollback();
                            conn.release();
                            return res.json({
                                success: false,
                                message: `자재(${bomMaterial.material_code}) 재고가 부족합니다. 현재 재고: ${materialInfo.qty}, 필요 수량: ${deductQty}`,
                            });
                        }
                    }
                }

                // KAI 수주가 아닌 오더만 재고 관리
                if (order.customer_code.toUpperCase() !== "001") {
                    // 모든 재고 확인 후 차감 처리
                    for (const bomMaterial of bomMaterials) {
                        const deductQty = order.qty * bomMaterial.qty;

                        // 자재 재고 차감
                        await conn.query(
                            `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty - ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
                            [deductQty, userId, bomMaterial.material_code]
                        );

                        // 입출고 이력 기록
                        const remark = `[${order.product_code}] 자재불출 공정으로 인한 출고 / 오더ID: ${order_id} / 오더수량: ${order.qty} / 오더 1개당 필요 수량: ${bomMaterial.qty}`;
                        await conn.query(
                            `INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} (material_code, io_qty, io_dt, order_id, remark, created_user_id) VALUES (?, ?, NOW(), ?, ?, ?)`,
                            [bomMaterial.material_code, -deductQty, order_id, remark, userId]
                        );
                    }
                }
            } // BOM Rev 체크 블록 종료
        }

        // 4. 첫 공정 시작 시 tb_order 상태 변경
        if (order && order.order_state_code === STATE.생산_지시등록) {
            // tb_order 상태를 "생산_공정시작"으로 변경
            await conn.query(
                `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?,
             updated_at = NOW(),
             updated_user_id = ?
         WHERE id = ?`,
                [STATE.생산_공정시작, userId, order.id]
            );

            // tb_order_state_history에 이력 추가
            await conn.query(
                `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
                [order_id, STATE.생산_공정시작, `공정 ${routing_seq} 작업 시작`, userId]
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

        console.error("작업 시작 오류:", err);
        return res.json({ success: false, message: "작업 시작 중 오류가 발생했습니다." });
    }
};

/* ==========================================================
   작업 일시정지 API
========================================================== */
export const pauseWork = async (req, res) => {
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

        const [[pause_type]] = await conn.query(
            `
            SELECT pause_type_name
            FROM ${TABLE.TB_PAUSE_TYPE}
            WHERE pause_type_code = ?
              AND is_active = 1
            LIMIT 1
            `,
            [pauseTypeCodeStr]
        );

        if (!pause_type) {
            conn.release();
            return res.json({ success: false, message: "존재하지 않거나 비활성화된 일시정지 유형입니다." });
        }

        const pause_reason_str = String(pause_type.pause_type_name || "").trim();

        // 이전 공정 완료 여부 체크
        const [prevPerformances] = await conn.query(
            `SELECT routing_seq, state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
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
            `SELECT pp.*, o.product_code, p.product_name, pr.process_name
       FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_ORDER} o ON pp.order_id = o.id
       LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
       LEFT JOIN ${TABLE.TB_PROCESS} pr ON pp.process_code = pr.process_code
       WHERE pp.order_id = ? AND pp.routing_seq = ?`,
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

        // 2. tb_order_production_performance 업데이트
        await conn.query(
            `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
            [PERFORMANCE_STATE.작업_일시정지, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
        );

        // 3. tb_pause_history에 일시정지 이력 INSERT
        await conn.query(
            `INSERT INTO ${TABLE.TB_PAUSE_HISTORY}
        (work_type, order_no, product_code, product_name, process_code, process_name,
         pause_start_dt, pause_reason, worker_1, worker_2)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?)`,
            [
                "PRODUCTION",
                orderIdStr,
                performance.product_code || "",
                performance.product_name || "",
                performance.process_code || "",
                performance.process_name || "",
                pause_reason_str,
                performance.worker_user_id || null,
                performance.sub_worker_user_id || null,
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

        console.error("작업 일시정지 오류:", err);
        return res.json({ success: false, message: "작업 일시정지 중 오류가 발생했습니다." });
    }
};

/* ==========================================================
   작업 재시작 API
========================================================== */
export const resumeWork = async (req, res) => {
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
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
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
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ? AND routing_seq = ?`,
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

    // 2. tb_order_production_performance 업데이트
    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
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
       WHERE work_type = 'PRODUCTION'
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

    console.error("작업 재시작 오류:", err);
    return res.json({ success: false, message: "작업 재시작 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   불량등록 API
========================================================== */
export const registerDefect = async (req, res) => {
    const conn = await pool.getConnection();

    try {
        const {
            order_id,
            routing_seq,
            defect_qty,
            defect_type_code,
            worker_user_id,
            sub_worker_user_id
        } = req.body;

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
            `SELECT routing_seq, state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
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
            `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
        );

    if (!performance) {
            conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
        }

    if (performance.state_code === PERFORMANCE_STATE.작업_대기) {
            conn.release();
            return res.json( { success: false, message: "작업 대기 상태에서는 불량등록을 할 수 없습니다." } );
        }

        if (
            performance.state_code !== PERFORMANCE_STATE.작업_시작 &&
            performance.state_code !== PERFORMANCE_STATE.작업_시작_외주반출 &&
            performance.state_code !== PERFORMANCE_STATE.작업_일시정지
        ) {
            conn.release();
            return res.json( { success: false, message: "작업중 또는 일시정지 상태에서만 불량등록이 가능합니다." } );
        }

        // 요청수량 초과 불가 체크
        const instruction_qty = Number( performance.qty || 0 );
        const good_qty = Number( performance.good_qty || 0 );
        const current_defect_qty = Number( performance.defect_qty || 0 );
        const remain_qty = instruction_qty - good_qty - current_defect_qty;

        if ( remain_qty <= 0 ) {
            conn.release();
            return res.json( {
                success: false,
                message: "등록 가능한 불량수량이 없습니다."
            } );
        }

        if ( defectQtyNum > remain_qty ) {
            conn.release();
            return res.json( {
                success: false,
                message: `불량수량은 남은 작업수량(${remain_qty})을 초과할 수 없습니다.`
            } );
        }

        // 트랜잭션 시작
        await conn.beginTransaction();

        const created_user_id =
            worker_user_id
        ? String(worker_user_id)
            : (performance.worker_user_id ? String(performance.worker_user_id) : null);

        const defect_sub_worker_user_id =
            sub_worker_user_id
          ? String(sub_worker_user_id)
            : (performance.sub_worker_user_id ? String(performance.sub_worker_user_id) : null);

        // 2. tb_order_defect_history에 불량 이력 추가
        await conn.query(
            `INSERT INTO ${TABLE.TB_ORDER_DEFECT_HISTORY}
        (order_id, production_performance_id, defect_qty, defect_type_code, created_user_id, sub_worker_user_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
            [
                orderIdStr,
                performance.id,
                defectQtyNum,
                defect_type_code.trim(),
                created_user_id,
                defect_sub_worker_user_id
            ]
        );

        // 3. tb_order_production_performance의 defect_qty 증가
        await conn.query(
            `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET defect_qty = defect_qty + ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
            [defectQtyNum, req?.session?.user?.id ?? "system", orderIdStr, routingSeqNum]
        );

        // 4. 후속 공정(routing_seq가 더 큰) 항목들의 qty 차감
        await conn.query(
            `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET qty = qty - ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq > ?`,
            [defectQtyNum, req?.session?.user?.id ?? "system", orderIdStr, routingSeqNum]
        );

        // 트랜잭션 커밋
        await conn.commit();
        conn.release();

    return res.json({ success: true, message: "불량이 등록되었습니다." });
  } catch (err) {
        // 트랜잭션 롤백
        await conn.rollback();
        conn.release();

    console.error("불량등록 오류:", err);
    return res.json({ success: false, message: "불량등록 중 오류가 발생했습니다." });
    }
};

/* ==========================================================
   작업 예상 현황 조회 API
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

// 예상작업현황
export const getWorkPlanStatus = async (req, res) => {
  try {
    const { dateType, dateFrom, dateTo, processName, facilityCode } = req.query;

    /* 1. 공휴일 로딩 */
    const [holidayRows] = await db_query(`
      SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date
      FROM ${TABLE.TB_HOLIDAY}
    `);

    const holidaySet = new Set(holidayRows.map((h) => h.holiday_date).filter(Boolean));

    const subtractBusinessDays = (date, days) => {
      let result = new Date(date);
      let count = 0;

      while (count < days) {
        result.setDate(result.getDate() - 1);

        const day = result.getDay();
        const ymd = `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}-${String(
          result.getDate()
        ).padStart(2, "0")}`;

        if (day === 0 || day === 6) continue;
        if (holidaySet.has(ymd)) continue;

        count++;
      }
      return result;
    };

    /* 2. 조회 */
    let where_conditions = `pp.state_code < ${PERFORMANCE_STATE.작업_완료}`;
    const params = [];

    const process_name = (processName || '').trim();
    const date_type = (dateType || '').trim();
    const date_from = (dateFrom || '').trim();
    const date_to = (dateTo || '').trim();

    if (process_name) {
        where_conditions += ` AND pr.process_name LIKE ?`;
        params.push(`%${process_name}%`);
    }

    if (facilityCode && facilityCode !== "all") {
      where_conditions  += ` AND r.facility_code = ?`;
      params.push(facilityCode);
    }

    // 지시일 기준 필터 (dateType === "start")
    if (date_type === "start") {
      if (date_from) {
        where_conditions += ` AND DATE(o.instruction_dt) >= ?`;
        params.push(date_from);
      }
      if (date_to) {
        where_conditions += ` AND DATE(o.instruction_dt) <= ?`;
        params.push(date_to);
      }
    }

    const [ rows ] = await db_query(
      `
      SELECT 
        pp.order_id,
        pp.routing_seq,
        pp.process_code,
        pp.state_code,
        pp.qty,
        pp.start_qty,
        pp.end_dt,
        o.product_code,
        o.closing_dt,
        o.instruction_dt,
        p.product_name,
        pr.process_name,
        pr.daily_capacity,
        r.facility_code,
        f.facility_name,
        COALESCE( dc.work_hours, f.daily_capacity, 0 ) AS facility_work_hours,
        COALESCE( r.labor, 0 ) AS process_standard_labor,
        (
          SELECT MAX( r2.routing_seq )
          FROM ${TABLE.TB_PRODUCT_ROUTING} r2
          WHERE r2.product_code = o.product_code
            AND r2.rev_used = 1
        ) AS max_routing_seq
      FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
      INNER JOIN ${TABLE.TB_ORDER} o
        ON pp.order_id = o.id
      LEFT JOIN ${TABLE.TB_PRODUCT} p
        ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_PROCESS} pr
        ON pp.process_code = pr.process_code
      LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} r 
        ON r.product_code = o.product_code
       AND r.routing_seq = pp.routing_seq
       AND r.rev_used = 1
      LEFT JOIN ${TABLE.TB_FACILITY} f
        ON r.facility_code = f.facility_code
      LEFT JOIN ${TABLE.TB_FACILITY_DAILY_CAPACITY} dc
        ON dc.facility_code = r.facility_code
       AND dc.work_date = CURDATE()
      WHERE ${where_conditions}
        AND o.order_state_code >= ${STATE.생산_지시등록}
        AND o.order_state_code < ${STATE.출하_등록}
      ORDER BY pp.order_id, pp.routing_seq
      `,
      params
    );

    /* 3. order 그룹화 */
    const orderMap = new Map();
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

    /* 3.5. 현공정 계산 */
    for (const [orderId, orderData] of orderMap) {
      const notDoneList = orderData.performances
        .filter((p) => Number(p.state_code) < PERFORMANCE_STATE.작업_완료)
        .sort((a, b) => Number(a.routing_seq) - Number(b.routing_seq));

      const currentPerf = notDoneList.length > 0 ? notDoneList[0] : null;

      orderData.current_state_code = currentPerf ? currentPerf.state_code : null;
      orderData.current_routing_seq = currentPerf ? currentPerf.routing_seq : null;
    }

    /* 4. 목표일 계산 */
    const resultList = [];

    for (const [orderId, orderData] of orderMap) {
      const [allRoutings] = await db_query(
        `
        SELECT r.routing_seq, pr.daily_capacity
        FROM ${TABLE.TB_PRODUCT_ROUTING} r
        INNER JOIN ${TABLE.TB_ORDER} o ON r.product_code = o.product_code
        INNER JOIN ${TABLE.TB_PROCESS} pr ON r.process_code = pr.process_code
        WHERE o.id = ? AND r.rev_used = 1
        ORDER BY r.routing_seq DESC
        `,
        [orderId]
      );

      const closingDate = orderData.closing_dt ? new Date(orderData.closing_dt) : null;

      // 목표일 -1 일 
      const lastTargetDate = closingDate ? subtractBusinessDays(closingDate, 3) : null;

      const targetDateMap = new Map();
      let prevTargetDate = lastTargetDate;

      for (const routing of allRoutings) {
        if (!prevTargetDate) {
          targetDateMap.set(routing.routing_seq, null);
          continue;
        }

        targetDateMap.set(routing.routing_seq, prevTargetDate);

        const leadTime = routing.daily_capacity && routing.daily_capacity > 0 ? routing.daily_capacity : 1;

        prevTargetDate = subtractBusinessDays(prevTargetDate, leadTime);
      }

      for (const perf of orderData.performances) {
        const targetDate = targetDateMap.get(perf.routing_seq);
        const facility_work_hours = Number( perf.facility_work_hours || 0 );
        const facility_standard_labor = facility_work_hours * 60;
        const process_standard_labor = Number( perf.process_standard_labor || 0 );

        resultList.push({
          order_id: perf.order_id,
          product_code: perf.product_code,
          product_name: perf.product_name || "",
          routing_seq: perf.routing_seq,
          process_code: perf.process_code,
          process_name: perf.process_name || "",
          facility_code: perf.facility_code || "",
          facility_name: perf.facility_name || "",
          facility_standard_labor: facility_standard_labor,
          process_standard_labor: process_standard_labor,
          lead_time_days: perf.daily_capacity || 1,
          state_code: perf.state_code,
          current_state_code: orderData.current_state_code,
          current_routing_seq: orderData.current_routing_seq,
          qty: perf.qty || 0,
          start_qty: perf.start_qty || 0,
          instruction_dt: orderData.instruction_dt,
          target_dt: targetDate ? targetDate.toISOString().split( "T" )[ 0 ] : null,
          end_dt: perf.end_dt || null,
          is_today_work: false
        });
      }
    }

    const is_single_facility_search = facilityCode && facilityCode !== "all";

    // 상태 정렬 우선순위 함수 추가
    const getStateSortPriority = ( row ) => {
      if (
        row.state_code === PERFORMANCE_STATE.작업_시작 ||
        row.state_code === PERFORMANCE_STATE.작업_시작_외주반출
      ) {
        return 1; // 작업중
      }

      if (
        row.current_routing_seq != null &&
        Number( row.routing_seq ) === Number( row.current_routing_seq )
      ) {
        return 2; // 준비
      }

      if (
        row.state_code === PERFORMANCE_STATE.작업_대기 ||
        row.state_code === PERFORMANCE_STATE.작업_대기_외주
      ) {
        return 3; // 대기
      }

      if ( row.state_code === PERFORMANCE_STATE.작업_일시정지 ) {
        return 4; // 일시정지
      }

      return 9;
    };

    if ( is_single_facility_search ) {
      resultList.sort(( a, b ) => {
        const a_target_dt = a.target_dt || "9999-12-31";
        const b_target_dt = b.target_dt || "9999-12-31";

        if ( a_target_dt !== b_target_dt ) {
          return a_target_dt.localeCompare( b_target_dt );
        }

        return Number( a.routing_seq ) - Number( b.routing_seq );
      });

      let remain_facility_labor = 0;

      for ( let i = 0; i < resultList.length; i++ ) {
        const row = resultList[ i ];
        const facility_standard_labor = Number( row.facility_standard_labor || 0 );
        const process_standard_labor = Number( row.process_standard_labor || 0 );

        if ( i === 0 ) {
          remain_facility_labor = facility_standard_labor;
        }

        if ( process_standard_labor > 0 && remain_facility_labor >= process_standard_labor ) {
          row.is_today_work = true;
          remain_facility_labor -= process_standard_labor;
        } else {
          row.is_today_work = false;
        }
      }
    } else {
      // 설비 미선택시 상태 기준 정렬
      resultList.sort(( a, b ) => {
        const a_priority = getStateSortPriority( a );
        const b_priority = getStateSortPriority( b );

        if ( a_priority !== b_priority ) {
          return a_priority - b_priority;
        }

        const a_order_id = String( a.order_id || "" );
        const b_order_id = String( b.order_id || "" );

        if ( a_order_id !== b_order_id ) {
          return a_order_id.localeCompare( b_order_id );
        }

        return Number( a.routing_seq || 0 ) - Number( b.routing_seq || 0 );
      });
    }

    // 목표일 기준 필터 (dateType === "target")
    if (date_type === "target") {
      const filteredList = resultList.filter((r) => {
        if (!r.target_dt) return false;
        if (date_from && r.target_dt < date_from) return false;
        if (date_to && r.target_dt > date_to) return false;
        return true;
      });

      if (is_single_facility_search) {
        filteredList.sort((a, b) => {
          const a_target_dt = a.target_dt || "9999-12-31";
          const b_target_dt = b.target_dt || "9999-12-31";

          if ( a_target_dt !== b_target_dt ) {
            return a_target_dt.localeCompare(b_target_dt);
          }

          return Number(a.routing_seq) - Number(b.routing_seq);
        });
      } else {
        // 목표일 필터시에도 설비 미선택이면 상태 기준 정렬 유지
        filteredList.sort(( a, b ) => {
          const a_priority = getStateSortPriority( a );
          const b_priority = getStateSortPriority( b );

          if ( a_priority !== b_priority ) {
            return a_priority - b_priority;
          }

          const a_order_id = String( a.order_id || "" );
          const b_order_id = String( b.order_id || "" );

          if ( a_order_id !== b_order_id ) {
            return a_order_id.localeCompare( b_order_id );
          }

          return Number( a.routing_seq || 0 ) - Number( b.routing_seq || 0 );
        });
      }

      return res.json({ success: true, data: filteredList });
    }

    return res.json({ success: true, data: resultList });
  } catch (err) {
    console.error("작업 예상 현황 조회 오류:", err);
    return res.json({ success: false, message: "조회 중 오류가 발생했습니다." });
  }
};
