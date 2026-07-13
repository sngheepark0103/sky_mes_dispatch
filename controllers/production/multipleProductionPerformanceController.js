import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";

let productionInspectionColumnsReady = false;

const ensureProductionInspectionColumns = async (conn) => {
  if (productionInspectionColumnsReady) {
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
      [TABLE.TB_ORDER_PRODUCTION_PERFORMANCE, column.name]
    );

    if (Number(row.cnt || 0) === 0) {
      await conn.query(
        `ALTER TABLE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} ADD COLUMN ${column.name} ${column.ddl}`
      );
    }
  }

  productionInspectionColumnsReady = true;
};

/* ==========================================================
   📌 다중 생산실적등록 페이지 렌더링
========================================================== */
const renderMultiplePerformanceView = async (req, res, viewPath, title) => {
  try {
    // 검색 파라미터 추출
    const { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to } = req.query;
    let where = `WHERE order_state_code >= ? AND order_state_code < ?`;
    const params = [STATE.생산_지시등록, STATE.출하_등록];

    // Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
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
        dateColumn = "instruction_dt"; // 지시일(작업시작일)
      } else if (date_type === "end") {
        dateColumn = "closing_dt"; // 마감일(작업종료일)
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

    const [rows] = await db_query(
        `SELECT * FROM ${TABLE.TB_ORDER} ${where}
        ORDER BY instruction_dt DESC, id DESC`,
        params
    );

    res.render(viewPath, {
      title,
      items: rows,
      STATE,
      PERFORMANCE_STATE,
      filters: req.query || {},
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

export const renderMultiplePerformancePage = async (req, res) => {
  return renderMultiplePerformanceView(
    req,
    res,
    "pages/가공생산관리/생산실적등록(다중)",
    "생산관리 - 생산실적등록(다중)"
  );
};

export const renderHeatTreatmentMultiplePerformancePage = async (req, res) => {
  return renderMultiplePerformanceView(
    req,
    res,
    "pages/현장단말기/열처리실적등록",
    "현장단말기 - 열처리실적등록"
  );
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
   📌 다중 작업시작 API
   - 선택된 항목을 작업_시작 상태로 변경
   - 선택된 항목보다 routing_seq가 낮은 항목들은 모두 작업_강제완료 처리 (기존 작업_완료 상태이면 유지)
========================================================== */
export const startMultipleWork = async (req, res, options = {}) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // 0. 수주 정보 확인
    const [[order]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?
        AND order_state_code >= ? AND order_state_code < ?
      `,
      [orderIdStr, STATE.생산_지시등록, STATE.출하_등록]
    );

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 작업을 시작할 수 없는 상태입니다." });
    }

    // 1. 현재 선택된 실적 상태 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    // 이미 작업 완료 상태인 경우 처리 불가
    if (performance.state_code >= PERFORMANCE_STATE.작업_완료) {
      conn.release();
      return res.json({ success: false, message: "이미 완료된 공정입니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 2. 선택된 항목보다 routing_seq가 낮은 항목들 중 완료 안 된 것들을 강제완료 처리
    const [prevPerformances] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [orderIdStr, routingSeqNum]
    );

    for (const prev of prevPerformances) {
      // 이미 작업_완료(90) 또는 작업_강제완료(92) 상태이면 유지
      if (prev.state_code >= PERFORMANCE_STATE.작업_완료) {
        continue;
      }
      // 그 외의 상태는 작업_강제완료로 변경
      await conn.query(
          `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
          SET state_code = ?, start_dt = IFNULL(start_dt, NOW()), end_dt = NOW(), updated_at = NOW(),
              worker_user_id = IFNULL(worker_user_id, 'system'),
              sub_worker_user_id = IFNULL(sub_worker_user_id, 'system'),
              sub_worker_user_id2 = IFNULL(sub_worker_user_id2, 'system'),
              sub_worker_user_id3 = IFNULL(sub_worker_user_id3, 'system'),
              updated_user_id = ?
          WHERE order_id = ? AND routing_seq = ?`,
          [PERFORMANCE_STATE.작업_강제완료, req?.user?.id ?? "system", orderIdStr, prev.routing_seq]
      );
    }

    // 3. 선택된 항목을 작업_시작 상태로 변경 (routing의 work_type 확인)
    // routing 정보 조회
    const [[routing]] = await conn.query(
      `SELECT work_type FROM ${TABLE.TB_PRODUCT_ROUTING}
       WHERE product_code = ? AND routing_seq = ? AND rev_used = 1`,
      [order.product_code, routingSeqNum]
    );
    const isOutsourcing = routing && routing.work_type === "out";
    const startState = isOutsourcing ? PERFORMANCE_STATE.작업_시작_외주반출 : PERFORMANCE_STATE.작업_시작;

    const loginUserId = options.primaryWorkerUserId || req.session?.user?.id || req?.user?.id || "system";

    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?, start_dt = NOW(), updated_at = NOW(), updated_user_id = ?
           ${options.setPrimaryWorker ? ", worker_user_id = ?" : ""}
       WHERE order_id = ? AND routing_seq = ?`,
      [
        startState,
        loginUserId,
        ...(options.setPrimaryWorker ? [loginUserId] : []),
        orderIdStr,
        routingSeqNum,
      ]
    );

    const userId = loginUserId;

    // 4. 현재 공정이 "자재불출"인 경우 자재 재고 차감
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
            const remark = `[${order.product_code}] 자재불출 공정으로 인한 출고 / 오더ID: ${orderIdStr} / 오더수량: ${order.qty} / 오더 1개당 필요 수량: ${bomMaterial.qty}`;
            await conn.query(
              `INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} (material_code, io_qty, io_dt, order_id, remark, created_user_id) VALUES (?, ?, NOW(), ?, ?, ?)`,
              [bomMaterial.material_code, -deductQty, orderIdStr, remark, userId]
            );
          }
        }
      } // BOM Rev 체크 블록 종료
    }

    // 5. 첫 공정 시작 시 tb_order 상태 변경
    if (order.order_state_code === STATE.생산_지시등록) {
      await conn.query(
        `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, userId, orderIdStr]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [orderIdStr, STATE.생산_공정시작, `공정 ${routingSeqNum} 작업 시작 (다중)`, userId]
      );
    }

    await conn.commit();
    conn.release();
    return res.json({ success: true, message: "작업이 시작되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("다중 작업 시작 오류:", err);
    return res.json({ success: false, message: "작업 시작 중 오류가 발생했습니다." });
  }
};

export const startHeatTreatmentMultipleWork = async (req, res) => {
  return startMultipleWork(req, res, {
    setPrimaryWorker: true,
    primaryWorkerUserId: req.session?.user?.id || null,
  });
};

/* ==========================================================
   📌 다중 작업종료 API
   - 선택된 항목을 작업_강제완료 상태로 변경
   - 선택된 항목보다 routing_seq가 낮은 항목들은 모두 작업_강제완료 처리 (기존 작업_완료 상태이면 유지)
========================================================== */
export const endMultipleWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq, conductivity_test, hardness_test } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    await ensureProductionInspectionColumns(conn);

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);
    const conductivityTest = String(conductivity_test || "").trim() || null;
    const hardnessTest = String(hardness_test || "").trim() || null;

    // 0. 수주 정보 확인
    const [[order]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?
        AND order_state_code >= ? AND order_state_code < ?
      `,
      [orderIdStr, STATE.생산_지시등록, STATE.출하_등록]
    );

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 작업을 종료할 수 없는 상태입니다." });
    }

    // 1. 현재 선택된 실적 상태 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 2. 선택된 항목보다 routing_seq가 낮은 항목들 중 완료 안 된 것들을 강제완료 처리
    const [prevPerformances] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [orderIdStr, routingSeqNum]
    );

    for (const prev of prevPerformances) {
      // 이미 작업_완료(90) 또는 작업_강제완료(92) 상태이면 유지
      if (prev.state_code >= PERFORMANCE_STATE.작업_완료) {
        continue;
      }
      // 그 외의 상태는 작업_강제완료로 변경
      await conn.query(
          `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
          SET state_code = ?,
              start_dt = IFNULL(start_dt, NOW()),
              end_dt = NOW(),
              start_qty = qty,
              good_qty = GREATEST( qty - defect_qty, 0 ),
              worker_user_id = IFNULL(worker_user_id, 'system'),
              sub_worker_user_id = IFNULL(sub_worker_user_id, 'system'),
              sub_worker_user_id2 = IFNULL(sub_worker_user_id2, 'system'),
              sub_worker_user_id3 = IFNULL(sub_worker_user_id3, 'system'),
              updated_at = NOW(),
              updated_user_id = ?
          WHERE order_id = ? AND routing_seq = ?`,
          [PERFORMANCE_STATE.작업_강제완료, req?.session?.user?.id ?? "system", orderIdStr, prev.routing_seq]
      );
    }

    // 3. tb_order 상태 확인 및 업데이트 (아직 공정시작 전인 경우)
    if (order.order_state_code === STATE.생산_지시등록) {
      await conn.query(
        `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", orderIdStr]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [orderIdStr, STATE.생산_공정시작, `공정 ${routingSeqNum} 강제 작업 종료 (다중)`, req?.user?.id ?? "system"]
      );
    }

    // 4. 선택된 항목을 작업_강제완료 상태로 변경
    await conn.query(
        `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
        SET state_code = ?,
            start_dt = IFNULL(start_dt, NOW()),
            end_dt = NOW(),
            start_qty = qty,
            good_qty = GREATEST( qty - defect_qty, 0 ),
            conductivity_test = ?,
            hardness_test = ?,
            worker_user_id = IFNULL(worker_user_id, 'system'),
            sub_worker_user_id = IFNULL(sub_worker_user_id, 'system'),
            sub_worker_user_id2 = IFNULL(sub_worker_user_id2, 'system'),
            sub_worker_user_id3 = IFNULL(sub_worker_user_id3, 'system'),
            updated_at = NOW(),
            updated_user_id = ?
        WHERE order_id = ? AND routing_seq = ?`,
        [
          PERFORMANCE_STATE.작업_강제완료,
          conductivityTest,
          hardnessTest,
          req?.session?.user?.id ?? "system",
          orderIdStr,
          routingSeqNum,
        ]
    );

    // 5. 해당 order_id의 모든 실적 state_code를 확인하여 전체 완료 여부 판단
    const [allPerformances] = await conn.query(
      `SELECT state_code FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ?`,
      [orderIdStr]
    );
    const allDone =
      allPerformances.length > 0 && allPerformances.every((r) => r.state_code >= PERFORMANCE_STATE.작업_완료);

    // 6. 모두 완료면 tb_order 상태 변경 및 이력 기록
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

      // customer_code가 KAI가 아니면 제품 재고 등록
      if (order.customer_code && order.customer_code.toUpperCase() !== "001") {
        // 마지막 공정(routing_seq가 가장 큰)의 qty - defect_qty 조회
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
    console.error("다중 작업 종료 오류:", err);
    return res.json({ success: false, message: "작업 종료 중 오류가 발생했습니다." });
  }
};

/* ==========================================================
   📌 작업취소(롤백) API
   - 작업_완료(90), 작업_강제완료(92) → 작업_시작(20)으로 롤백
   - 작업_시작(20), 작업_일시정지(50) → 작업_대기(10)로 롤백
   - 작업_대기(10) → 아무 일도 하지 않음
   - 선택된 항목보다 routing_seq가 높은 공정들 중 대기 상태가 아닌 항목은 모두 대기 상태로 초기화
========================================================== */
export const rollbackWork = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { order_id, routing_seq } = req.body;

    if (!order_id || !routing_seq) {
      conn.release();
      return res.json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const orderIdStr = String(order_id);
    const routingSeqNum = Number(routing_seq);

    // 0. 수주 정보 확인
    const [[order]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?
        AND order_state_code >= ? AND order_state_code < ?
      `,
      [orderIdStr, STATE.생산_지시등록, STATE.출하_등록]
    );

    if (!order) {
      conn.release();
      return res.json({ success: false, message: "수주 정보가 올바르지 않거나 롤백할 수 없는 상태입니다." });
    }

    // 1. 현재 선택된 실적 상태 확인
    const [[performance]] = await conn.query(
      `SELECT * FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq = ?`,
      [orderIdStr, routingSeqNum]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    const currentState = performance.state_code;
    const rollback_base_qty = Number( performance.qty || 0 );

    // 작업_대기 상태인 경우 아무 일도 하지 않음
    if (currentState === PERFORMANCE_STATE.작업_대기 || currentState === PERFORMANCE_STATE.작업_대기_외주) {
      conn.release();
      return res.json({ success: false, message: "이미 작업 대기 상태입니다." });
    }

    // routing 정보 조회 (work_type 확인)
    const [[routing]] = await conn.query(
      `SELECT work_type FROM ${TABLE.TB_PRODUCT_ROUTING}
       WHERE product_code = ? AND routing_seq = ? AND rev_used = 1`,
      [order.product_code, routingSeqNum]
    );
    const isOutsourcing = routing && routing.work_type === "out";

    let newState;
    let message;

    // 작업_완료(90), 작업_완료_외주반입(91), 작업_강제완료(92) → 작업_시작(20) 또는 작업_시작_외주반출(21)
    if ( currentState >= PERFORMANCE_STATE.작업_완료 ) {
        newState = isOutsourcing ? PERFORMANCE_STATE.작업_대기_외주 : PERFORMANCE_STATE.작업_대기;
        message = "작업 완료 → 작업 대기 상태로 롤백되었습니다.";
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

    // 2. 선택된 항목보다 routing_seq가 높은 공정들 중 대기 상태가 아닌 항목들을 모두 대기 상태로 초기화
    const [nextPerformances] = await conn.query(
        `SELECT *
        FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
        WHERE order_id = ?
          AND routing_seq > ?`,
        [orderIdStr, routingSeqNum]
    );

    if (nextPerformances.length > 0) {
      // 각 후속 공정별로 routing의 work_type 확인 후 대기 상태 설정
      for (const nextPerf of nextPerformances) {
        const [[nextRouting]] = await conn.query(
          `SELECT work_type FROM ${TABLE.TB_PRODUCT_ROUTING}
           WHERE product_code = ? AND routing_seq = ? AND rev_used = 1`,
          [order.product_code, nextPerf.routing_seq]
        );
        const nextIsOutsourcing = nextRouting && nextRouting.work_type === "out";
        const nextWaitState = nextIsOutsourcing ? PERFORMANCE_STATE.작업_대기_외주 : PERFORMANCE_STATE.작업_대기;

        await conn.query(
            `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
            SET state_code = ?,
                start_dt = NULL,
                end_dt = NULL,
                qty = ?,
                start_qty = 0,
                good_qty = 0,
                defect_qty = 0,
                worker_user_id = NULL,
                sub_worker_user_id = NULL,
                sub_worker_user_id2 = NULL,
                sub_worker_user_id3 = NULL,
                updated_at = NOW(),
                updated_user_id = ?
            WHERE order_id = ? AND routing_seq = ?`,
            [nextWaitState, rollback_base_qty, req?.user?.id ?? "system", orderIdStr, nextPerf.routing_seq]
        );

        // 불량 이력 제거
        await conn.query(
          `DELETE FROM ${TABLE.TB_ORDER_DEFECT_HISTORY}
           WHERE production_performance_id =  ?`,
          [nextPerf.id]
        );
      }

      const resetSeqs = nextPerformances.map((p) => p.routing_seq).join(", ");
      message += ` (후속 공정 ${resetSeqs}도 작업 대기로 초기화)`;
    }

    // 3. 선택된 항목의 상태 변경
    if (newState === PERFORMANCE_STATE.작업_대기 || newState === PERFORMANCE_STATE.작업_대기_외주) {
      // 작업_대기로 롤백 시 start_dt, end_dt, worker_user_id, sub_worker_user_id 초기화
      await conn.query(
          `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
          SET state_code = ?,
              start_dt = NULL,
              end_dt = NULL,
              start_qty = 0,
              good_qty = 0,
              defect_qty = 0,
              worker_user_id = NULL,
              sub_worker_user_id = NULL,
              sub_worker_user_id2 = NULL,
              sub_worker_user_id3 = NULL,
              updated_at = NOW(),
              updated_user_id = ?
          WHERE order_id = ? AND routing_seq = ?`,
          [newState, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
      );

      // 선택된 항목의 불량 이력 제거
      await conn.query(
        `DELETE FROM ${TABLE.TB_ORDER_DEFECT_HISTORY}
         WHERE production_performance_id =  ?`,
        [performance.id]
      );

      // ========== "자재불출" 공정이 롤백될 때 재고 원복 ==========
      if (performance.process_code === "자재불출") {
        const userId = req?.user?.id ?? "system";

        // tb_material_in_out_history에서 해당 order_id로 출고된 이력 조회
        const [outHistories] = await conn.query(
          `SELECT id, material_code, io_qty FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} WHERE order_id = ?`,
          [orderIdStr]
        );

        // KAI 수주는 재고 원복 제외 > 애초에 차감을 안함
        if (order.customer_code.toUpperCase() !== "001") {
          // 재고 원복
          for (const history of outHistories) {
            await conn.query(
              `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty + ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
              [-history.io_qty, userId, history.material_code] // io_qty는 음수이므로 빼면 더함
            );
          }
        }
        // 이력 삭제
        await conn.query(`DELETE FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} WHERE order_id = ?`, [orderIdStr]);
      }

      // ========== 첫 공정 롤백 시 생산_지시등록으로 변경 ==========
      // 모든 공정이 작업_대기 상태인지 확인
      if (order.order_state_code === STATE.생산_공정시작) {
        const [[activeCount]] = await conn.query(
          `SELECT COUNT(*) as cnt
           FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
           WHERE order_id = ?
             AND state_code NOT IN (?, ?)`,
          [orderIdStr, PERFORMANCE_STATE.작업_대기, PERFORMANCE_STATE.작업_대기_외주]
        );

        if (activeCount.cnt === 0) {
          const userId = req?.user?.id ?? "system";

          // tb_order 상태를 생산_지시등록으로 변경
          await conn.query(
            `UPDATE ${TABLE.TB_ORDER}
             SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
             WHERE id = ?`,
            [STATE.생산_지시등록, userId, orderIdStr]
          );

          await conn.query(
            `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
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
        `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
         SET state_code = ?, end_dt = NULL, updated_at = NOW(), updated_user_id = ?
         WHERE order_id = ? AND routing_seq = ?`,
        [newState, req?.user?.id ?? "system", orderIdStr, routingSeqNum]
      );
    }

    // 4. tb_order 상태 재확인 (모든 공정이 완료 상태가 아니면 생산_공정시작으로 변경)
    if (order.order_state_code === STATE.생산_공정완료) {
      await conn.query(
        `UPDATE ${TABLE.TB_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", orderIdStr]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [orderIdStr, STATE.생산_공정시작, `공정 ${routingSeqNum} 롤백 (다중)`, req?.user?.id ?? "system"]
      );

      // 5. 생산_공정완료 → 생산_공정시작 롤백 시 tb_product_stock 삭제
      await conn.query(
        `DELETE FROM ${TABLE.TB_PRODUCT_STOCK}
         WHERE order_id = ?`,
        [orderIdStr]
      );
    }

    await conn.commit();
    conn.release();
    return res.json({ success: true, message });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("작업 롤백 오류:", err);
    return res.json({ success: false, message: "작업 롤백 중 오류가 발생했습니다." });
  }
};
