/* ==========================================================
   작업 종료 API
========================================================== */
export const endWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;
    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }
    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 1. 해당 실적의 상태를 작업_완료로 변경
    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?, end_dt = NOW(), updated_at = NOW(), updated_user_id = ?
       WHERE order_id = ? AND routing_seq = ?`,
      [PERFORMANCE_STATE.작업_완료, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
    );

    // 2. 해당 order_id의 모든 실적이 작업_완료 상태인지 확인
    const [allRows] = await conn.query(
      `SELECT COUNT(*) AS total, SUM(state_code = ?) AS done
         FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
         WHERE order_id = ?`,
      [PERFORMANCE_STATE.작업_완료, orderIdStr]
    );
    const total = allRows[0]?.total ?? 0;
    const done = allRows[0]?.done ?? 0;

    // 3. 모두 완료면 tb_order 상태 변경 및 이력 기록
    if (total > 0 && total === done) {
      await conn.query(
        `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정완료, req?.user?.id ?? "system", orderIdStr]
      );
      await conn.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
           (order_id, state_code, created_at, created_user_id)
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
import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ==========================================================
   📌 다중 생산실적등록 페이지 렌더링
========================================================== */
export const renderMultiplePerformancePage = async (req, res) => {
  try {
    const rows = [];
    //     const [rows] = await pool.query(`
    //   SELECT
    //     p.prod_id,
    //     p.main_id,
    //     m.product_code,
    //     m.order_no,
    //     m.qty,
    //     m.state,
    //     p.priority,
    //     p.priority_reason,
    //     p.production_order_date,
    //     p.created_at,
    //     m.delivery_date
    //   FROM tb_production_info p
    //   JOIN tb_main m ON p.main_id = m.main_id
    //   WHERE m.state >= 200ㅅ
    //     AND m.state < 600
    //   ORDER BY p.prod_id DESC
    // `);

    res.render("pages/가공생산관리/생산실적등록(다중)", {
      title: "생산관리 - 생산실적등록",
      items: rows,
      STATE,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};

/* ==========================================================
   📌 리스트 조회 API (검색 필터)
========================================================== */
export const fetchMultiplePerformanceList = async (req, res) => {
  try {
    const { filter_type, filter_keyword, status, date_type, date_from, date_to } = req.query;

    let where = "WHERE 1=1";
    const params = [];

    /* 검색유형 */
    if (filter_keyword && filter_keyword.trim()) {
      if (filter_type === "part_no") {
        where += " AND m.product_code LIKE ?";
      } else if (filter_type === "order_no") {
        where += " AND m.order_no LIKE ?";
      }
      // product_name은 컬럼 자체가 없으므로 제거
      params.push(`%${filter_keyword}%`);
    }

    /* 상태 필터 */
    if (status) {
      if (status === "waiting") {
        where += " AND m.state < ?";
        params.push(STATE.생산_공정시작);
      } else if (status === "run") {
        where += " AND m.state >= ? AND m.state < ?";
        params.push(STATE.생산_공정시작, STATE.생산_공정완료);
      } else if (status === "done") {
        where += " AND m.state >= ?";
        params.push(STATE.생산_공정완료);
      }
    }

    /* 날짜 필터 */
    if (date_type === "start") {
      if (date_from) {
        where += " AND p.production_order_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND p.production_order_date <= ?";
        params.push(date_to);
      }
    } else if (date_type === "end") {
      if (date_from) {
        where += " AND m.delivery_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND m.delivery_date <= ?";
        params.push(date_to);
      }
    }

    const sql = `
      SELECT 
        p.prod_id,
        p.main_id,
        m.product_code,
        m.order_no,
        m.qty,
        m.state,
        p.priority,
        p.priority_reason,
        p.production_order_date,
        p.created_at,
        m.delivery_date
      FROM tb_production_info p
      JOIN tb_main m ON p.main_id = m.main_id
      ${where}
       AND m.state >= 200 
       AND m.state < 600
      ORDER BY p.prod_id DESC
    `;

    const [rows] = await pool.query(sql, params);

    res.json({ success: true, items: rows });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "조회 중 오류 발생" });
  }
};

/* ==========================================================
   📌 다중 작업완료 → state = 510
========================================================== */
export const completeMultiplePerformances = async (req, res) => {
  try {
    const { main_ids } = req.body;

    if (!Array.isArray(main_ids) || main_ids.length === 0) {
      return res.json({ success: false, message: "선택된 항목이 없습니다." });
    }

    const sqlMain = `
      UPDATE tb_main
      SET state = ?
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;
    await pool.query(sqlMain, [STATE.생산_강제공정완료, ...main_ids]);

    const sqlProd = `
      UPDATE tb_production_info
      SET created_at = NOW()
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;
    await pool.query(sqlProd, [...main_ids]);

    for (const id of main_ids) {
      await insertMainHistory(id, STATE.생산_강제공정완료);
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "강제실적처리 중 오류 발생" });
  }
};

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
   QR코드 검색 API - 수주 및 라우팅 정보 조회
========================================================== */
export const searchByQrCode = async (req, res) => {
  try {
    const { qr_code } = req.query;

    if (!qr_code || !qr_code.trim()) {
      return res.json({ success: false, message: "QR코드를 입력해주세요." });
    }

    // QR코드에서 order_id 추출 (order_id-XXX 형식인 경우 하이픈 앞만 사용)
    const orderId = qr_code.trim().split("-").slice(0, -1).join("-") || qr_code.trim();

    // order_id가 숫자로만 이루어진 경우 (L3000000001 또는 202500001 형식)
    // 하이픈이 없으면 전체가 order_id
    const finalOrderId = qr_code.includes("-")
      ? qr_code.split("-").slice(0, -1).join("-") || qr_code.split("-")[0]
      : qr_code.trim();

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
      return res.json({ success: false, message: "올바르지 않은 QR코드입니다. 유효한 수주 정보가 없습니다." });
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
    console.error("QR코드 검색 오류:", err);
    return res.json({ success: false, message: "QR코드 검색 중 오류가 발생했습니다." });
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
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ? AND routing_seq = ?`,
      [order_id, routing_seq]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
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
