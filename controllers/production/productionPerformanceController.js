import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

export const renderPerformancePage = async (req, res) => {
  try {
    // 사용자 목록 조회
    const [users] = await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`);

    res.render("pages/현장단말기/생산실적등록", {
      title: "현장단말기 - 생산실적등록",
      users,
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
              u2.user_name AS sub_worker_user_name
       FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} r ON pp.order_id = ? AND r.product_code = ? AND r.routing_seq = pp.routing_seq
       LEFT JOIN ${TABLE.TB_FACILITY} f ON r.facility_code = f.facility_code
       LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id = u1.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.sub_worker_user_id = u2.user_id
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
        qty: p.qty || 0,
        defect_qty: p.defect_qty || 0,
        performance_id: p.id || null,
        worker_user_name: p.worker_user_name || "",
        sub_worker_user_name: p.sub_worker_user_name || "",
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
              u2.user_name AS sub_worker_user_name
       FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} r ON pp.order_id = ? AND r.product_code = ? AND r.routing_seq = pp.routing_seq
       LEFT JOIN ${TABLE.TB_FACILITY} f ON r.facility_code = f.facility_code
       LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON pp.worker_user_id = u1.user_id
       LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON pp.sub_worker_user_id = u2.user_id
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
      qty: p.qty || 0,
      defect_qty: p.defect_qty || 0,
      performance_id: p.id || null,
      worker_user_name: p.worker_user_name || "",
      sub_worker_user_name: p.sub_worker_user_name || "",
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
    const { order_id, routing_seq, is_force } = req.body;
    const isForce = is_force ? true : false;
    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }
    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // isForce가 false일 때만 이전 공정 완료 여부 체크
    if (!isForce) {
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
    }

    let order;

    // 0. 수주 정보 확인
    if (isForce) {
      [[order]] = await conn.query(
        `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?
        AND order_state_code >= ? AND order_state_code < ?
      `,
        [order_id, STATE.생산_지시등록, STATE.출하_등록]
      );
    } else {
      [[order]] = await conn.query(
        `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?
        AND order_state_code = ?
      `,
        [order_id, STATE.생산_공정시작]
      );
    }

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 작업을 시작할 수 없는 상태입니다." });
    }

    let performance;
    if (isForce) {
      // 강제 생산 작업 처리
      [[performance]] = await conn.query(
        `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
      WHERE order_id = ?
        AND routing_seq = ?
        `,
        [order_id, routing_seq]
      );
    } else {
      [[performance]] = await conn.query(
        `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
      WHERE order_id = ?
        AND routing_seq = ?
        AND state_code >= ${PERFORMANCE_STATE.작업_시작}
        AND state_code < ${PERFORMANCE_STATE.작업_완료}
        `,
        [order_id, routing_seq]
      );
    }
    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "작업 중인 실적이 없습니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 1. 해당 실적의 상태를 작업_완료로 변경

    if (isForce) {
      // 3. tb_order 상태 확인 및 업데이트 (첫 공정 작업 시작 시)
      if (order && order.order_state_code === STATE.생산_지시등록) {
        // tb_order 상태를 "생산_공정시작"으로 변경
        await conn.query(
          `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?,
             updated_at = NOW(),
             updated_user_id = ?
         WHERE id = ?`,
          [STATE.생산_공정시작, "system", order.id]
        );
        // tb_order_state_history에 이력 추가
        await conn.query(
          `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
          [order_id, STATE.생산_공정시작, `공정 ${routing_seq} 작업 (강제)시작`, "system"]
        );
      }

      await conn.query(
        `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?, start_dt = NOW(), end_dt = NOW(), updated_at = NOW()
       , worker_user_id = ?, sub_worker_user_id = ?, updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
        [PERFORMANCE_STATE.작업_강제완료, "system", "system", "system", orderIdStr, routingSeqNum]
      );
    } else {
      await conn.query(
        `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?, end_dt = NOW(), updated_at = NOW(), updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
        [PERFORMANCE_STATE.작업_완료, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
      );
    }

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
        [STATE.생산_공정완료, req?.user?.id ?? "system", orderIdStr]
      );
      await conn.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
           (order_id, order_state_code, created_at, created_user_id)
         VALUES (?, ?, NOW(), ?)`,
        [orderIdStr, STATE.생산_공정완료, req?.user?.id ?? "system"]
      );
    }

    await conn.commit();
    conn.release();
    return res.json({ success: true, message: "작업이 종료되었습니다." });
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
    const { order_id, routing_seq, worker_user_id, sub_worker_user_id } = req.body;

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
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
      [
        PERFORMANCE_STATE.작업_시작,
        worker_user_id,
        sub_worker_user_id || null,
        req?.user?.id ?? "system",
        order_id,
        routing_seq,
      ]
    );

    // 3. tb_order 상태 확인 및 업데이트 (첫 공정 작업 시작 시)
    if (order && order.order_state_code === STATE.생산_지시등록) {
      // tb_order 상태를 "생산_공정시작"으로 변경
      await conn.query(
        `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?,
             updated_at = NOW(),
             updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", order.id]
      );

      // tb_order_state_history에 이력 추가
      await conn.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [order_id, STATE.생산_공정시작, `공정 ${routing_seq} 작업 시작`, req?.user?.id ?? "system"]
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
    const { order_id, routing_seq, defect_qty, defect_reason } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    if (!defect_qty || Number(defect_qty) <= 0) {
      conn.release();
      return res.json({ success: false, message: "불량수량을 입력해주세요." });
    }

    if (!defect_reason || !defect_reason.trim()) {
      conn.release();
      return res.json({ success: false, message: "불량사유를 입력해주세요." });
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
      return res.json({ success: false, message: "작업 대기 상태에서는 불량등록을 할 수 없습니다." });
    }

    // 요청수량 초과 불가 체크
    const requestQty = Number(performance.request_qty ?? performance.qty ?? 0);
    const currentDefectQty = Number(performance.defect_qty ?? 0);
    if (defectQtyNum + currentDefectQty > requestQty) {
      conn.release();
      return res.json({ success: false, message: `불량수량 합계가 요청수량(${requestQty})을 초과할 수 없습니다.` });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 2. tb_order_defect_history에 불량 이력 추가
    await conn.query(
      `INSERT INTO ${TABLE.TB_ORDER_DEFECT_HISTORY}
        (order_id, production_performance_id, defect_qty, defect_reason, created_user_id)
       VALUES (?, ?, ?, ?, ?)`,
      [orderIdStr, performance.id, defectQtyNum, defect_reason.trim(), req?.user?.id ?? "system"]
    );

    // 3. tb_order_production_performance의 defect_qty 증가
    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET defect_qty = defect_qty + ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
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

    console.error("불량등록 오류:", err);
    return res.json({ success: false, message: "불량등록 중 오류가 발생했습니다." });
  }
};
