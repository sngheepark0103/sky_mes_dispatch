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

      // 제품의 현재 bom_rev 조회
      const [[productInfo]] = await connection.query(
        `SELECT bom_rev FROM ${TABLE.TB_ASSM_PRODUCT} WHERE product_code = ?`,
        [orderInfo.product_code]
      );

      if (!productInfo || !productInfo.bom_rev) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `조립제품(${orderInfo.product_code})의 BOM Rev가 설정되어 있지 않습니다.`,
        });
      }

      // BOM 자재 목록 조회 (bom_material_type 포함)
      const [bomMaterials] = await connection.query(
        `SELECT bom_material_type, material_code, qty FROM ${TABLE.TB_ASSM_BOM_MATERIAL} WHERE product_code = ? AND bom_rev = ?`,
        [orderInfo.product_code, productInfo.bom_rev]
      );

      // 각 자재별 차감 처리
      for (const bomMaterial of bomMaterials) {
        const deductQty = orderInfo.qty * bomMaterial.qty; // 차감할 수량

        if (bomMaterial.bom_material_type === ASSEMBLY_BOM_MATERIAL_TYPE.제품재고) {
          // 제품재고(tb_product_stock) 차감 처리
          const productCode = bomMaterial.material_code; // material_code가 product_code

          // 유효한 재고 목록 조회 (current_qty > 0인 항목)
          const [stockList] = await connection.query(
            `SELECT id, current_qty FROM ${TABLE.TB_PRODUCT_STOCK} WHERE product_code = ? AND current_qty > 0 ORDER BY in_dt ASC`,
            [productCode]
          );

          // 총 가용 재고 계산
          const totalAvailableQty = stockList.reduce((sum, stock) => sum + stock.current_qty, 0);
          if (totalAvailableQty < deductQty) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({
              success: false,
              message: `제품재고(${productCode}) 재고가 부족합니다. 현재 재고: ${totalAvailableQty}, 필요 수량: ${deductQty}`,
            });
          }

          // FIFO 방식으로 재고 차감
          let remainingDeduct = deductQty;
          for (const stock of stockList) {
            if (remainingDeduct <= 0) break;

            const deductFromStock = Math.min(stock.current_qty, remainingDeduct);
            remainingDeduct -= deductFromStock;

            // 재고 차감
            await connection.query(
              `UPDATE ${TABLE.TB_PRODUCT_STOCK} SET current_qty = current_qty - ?, updated_at = NOW(), updated_user_id = ? WHERE id = ?`,
              [deductFromStock, userId, stock.id]
            );

            // 출고 이력 기록
            const remark = `[${orderInfo.product_code}] 조립 생산지시로 인한 출고 / 조립오더ID: ${order_id} / 오더수량: ${orderInfo.qty} / 오더 1개당 필요 수량: ${bomMaterial.qty}`;
            await connection.query(
              `INSERT INTO ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY} (stock_id, assm_order_id, out_qty, out_dt, remark, created_user_id) VALUES (?, ?, ?, NOW(), ?, ?)`,
              [stock.id, order_id, deductFromStock, remark, userId]
            );
          }
        } else {
          // 자재(tb_material) 차감 처리
          const [[materialInfo]] = await connection.query(
            `SELECT qty FROM ${TABLE.TB_MATERIAL} WHERE material_code = ?`,
            [bomMaterial.material_code]
          );

          if (!materialInfo) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({
              success: false,
              message: `자재(${bomMaterial.material_code})가 존재하지 않습니다.`,
            });
          }

          const newQty = materialInfo.qty - deductQty;
          if (newQty < 0) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({
              success: false,
              message: `자재(${bomMaterial.material_code}) 재고가 부족합니다. 현재 재고: ${materialInfo.qty}, 필요 수량: ${deductQty}`,
            });
          }

          // 자재 재고 차감
          await connection.query(
            `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty - ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
            [deductQty, userId, bomMaterial.material_code]
          );

          // 입출고 이력 기록
          const remark = `[${orderInfo.product_code}] 조립 생산지시로 인한 출고 / 조립오더ID: ${order_id} / 오더수량: ${orderInfo.qty} / 오더 1개당 필요 수량: ${bomMaterial.qty}`;
          await connection.query(
            `INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} (material_code, io_qty, io_dt, remark, created_user_id) VALUES (?, ?, NOW(), ?, ?)`,
            [bomMaterial.material_code, -deductQty, remark, userId]
          );
        }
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
    return res.status(500).json({ success: false, message: "조립 생산지시 등록 중 오류가 발생했습니다." });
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
