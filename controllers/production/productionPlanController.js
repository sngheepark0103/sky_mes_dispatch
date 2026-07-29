import { PERFORMANCE_STATE, STATE, TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ============================================================
   📌 가공생산지시 목록 조회
============================================================ */
export const renderPlanPage = async (req, res) => {
  try {
    const { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to } = req.query;

    let whereClause = `
      WHERE o.order_state_code != ${STATE.삭제}
        AND o.id NOT LIKE 'BB%'
    `;
    const params = [];

    // Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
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
    FROM ${TABLE.TB_ORDER} o
    LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
    LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
    LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
    ${whereClause}
    ORDER BY
      CASE
        WHEN o.order_state_code = ${STATE.일반수주_등록} THEN 1
        WHEN o.order_state_code = ${STATE.생산_지시등록} THEN 2
        WHEN o.order_state_code >= ${STATE.생산_공정시작}
        AND o.order_state_code < ${STATE.생산_공정완료} THEN 3
        WHEN o.order_state_code = ${STATE.생산_공정완료} THEN 4
        WHEN o.order_state_code = ${STATE.출하_등록} THEN 5
        WHEN o.order_state_code = ${STATE.출하_마감_등록} THEN 6
        ELSE 99
      END ASC,
      o.issue_dt DESC
  `,
    params
  );

    return res.render("pages/가공생산관리/가공생산지시", {
      items: items,
      state_map: STATE,
      filters: req.query || {},
    });
  } catch (err) {
    console.error("가공생산지시 목록 조회 오류:", err);
    await logError({
      message: "가공생산지시 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/* ============================================================
   생산지시 등록
============================================================ */
export const registerMachiningPlans = async (req, res) => {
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
        `SELECT id, order_state_code, product_code, qty FROM ${TABLE.TB_ORDER} WHERE id = ? AND order_state_code != ${STATE.삭제}`,
        [order_id]
      );

      if (!orderInfo || orderInfo.order_state_code >= STATE.생산_지시등록) {
        continue;
      }

      // 1) TB_ORDER 상태 변경 + 지시일/지시자 업데이트
      await connection.query(
        `UPDATE ${TABLE.TB_ORDER}
        SET 
          order_state_code = ?,
          instruction_dt = ?,
          instruction_user_id = ?,
          updated_at = NOW(),
          updated_user_id = ?
        WHERE id = ?`,
        [STATE.생산_지시등록, today, userId, userId, order_id]
      );

      // 2) 히스토리 저장 (tb_order_state_history)
      await connection.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY} 
          (order_id,  order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [order_id, STATE.생산_지시등록, "생산지시 등록", userId]
      );

      // 3. 생산 실적(tb_order_production_performance) 초기 데이터 생성
      // 외주(work_type='out') 라우팅은 작업_대기_외주(11), 그 외는 작업_대기(10)
      await connection.query(
        `INSERT INTO ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
          (order_id, routing_seq, process_code, state_code, created_user_id, qty)
        SELECT 
          o.id AS order_id,
          pr.routing_seq,
          pr.process_code,
          CASE WHEN pr.work_type = 'out' THEN ${PERFORMANCE_STATE.작업_대기_외주} ELSE ${PERFORMANCE_STATE.작업_대기} END AS state_code,
          ? AS created_user_id,
          o.qty AS qty
        FROM ${TABLE.TB_PRODUCT_ROUTING} pr
        JOIN ${TABLE.TB_ORDER} o ON pr.product_code = o.product_code
        WHERE o.id = ?
          AND pr.work_type != '페이지전환'
          AND pr.rev_used = 1
        ORDER BY pr.routing_seq ASC`,
        [userId, order_id]
      );
    }

    await connection.commit();
    connection.release();

    return res.json({ success: true, message: "생산지시 등록이 완료되었습니다." });
  } catch (err) {
    await connection.rollback();
    connection.release();
    console.error("생산지시 등록 오류:", err);
    await logError({
      message: "생산지시 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "생산지시 등록 중 오류가 발생했습니다." });
  }
};

/* ============================================================
   생산지시 취소
============================================================ */
export const cancelMachiningPlans = async (req, res) => {
  const connection = await pool.getConnection();

  try {
    const { order_ids } = req.body;

    if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
      connection.release();
      return res.status(400).json({ success: false, message: "취소할 항목이 없습니다." });
    }

    await connection.beginTransaction();

    const user_id = req?.user?.id ?? "system";

    for (const order_id of order_ids) {
      const [[order_info]] = await connection.query(
        `SELECT id, order_state_code
                 FROM ${TABLE.TB_ORDER}
                 WHERE id = ?
                   AND order_state_code != ${STATE.삭제}`,
        [order_id]
      );

      if (!order_info) {
        continue;
      }

      if (order_info.order_state_code !== STATE.생산_지시등록) {
        throw new Error("생산지시 상태(200)인 항목만 취소할 수 있습니다.");
      }

      await connection.query(
        `DELETE FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE}
                 WHERE order_id = ?`,
        [order_id]
      );

      await connection.query(
        `UPDATE ${TABLE.TB_ORDER}
                 SET
                   order_state_code = ?,
                   instruction_dt = NULL,
                   instruction_user_id = NULL,
                   updated_at = NOW(),
                   updated_user_id = ?
                 WHERE id = ?`,
        [STATE.일반수주_등록, user_id, order_id]
      );

      await connection.query(
        `INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
                   (order_id, order_state_code, remark, created_user_id)
                 VALUES (?, ?, ?, ?)`,
        [order_id, STATE.일반수주_등록, "생산지시 취소", user_id]
      );
    }

    await connection.commit();
    connection.release();

    return res.json({ success: true, message: "생산지시 취소가 완료되었습니다." });
  } catch (err) {
    await connection.rollback();
    connection.release();
    console.error("생산지시 취소 오류:", err);
    await logError({
      message: "생산지시 취소 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).json({
      success: false,
      message: err?.message || "생산지시 취소 중 오류가 발생했습니다.",
    });
  }
};

/* ============================================================
   📌 긴급도 업데이트
============================================================ */
export const updatePriority = async (req, res) => {
  let queryText = "";
  try {
    const { order_id, priority, priority_reason } = req.body;

    // order_id는 필수, urgency는 0 포함 숫자 OK
    if (!order_id || priority_reason === undefined) {
      return res.status(400).json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const query = `
      UPDATE ${TABLE.TB_ORDER}
      SET urgency = ?, urgency_reason = ?, updated_at = NOW()
      WHERE id = ?
    `;

    const params = [priority || null, priority_reason || null, order_id];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await db_query(query, params);
    return res.json({ success: true, message: "긴급도가 성공적으로 업데이트되었습니다." });
  } catch (err) {
    await logError({
      message: "긴급도 업데이트 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });

    return res.status(500).json({ success: false, message: "긴급도 업데이트 중 오류가 발생했습니다." });
  }
};

// 지시서 다중 조회
export const viewOrderSheetMulti = async (req, res) => {
  try {
    const ids = (req.query.ids || "")
      .split(",")
      .map(id => id.trim())
      .filter(id => id);

    if (ids.length === 0) {
      return res.status(400).send("주문 ID가 필요합니다.");
    }

    const items = [];

    for (const orderId of ids) {

      /* ===============================
         1️⃣ 주문 조회
      =============================== */
      const [orders] = await db_query(
        `SELECT o.*,
          (SELECT user_name FROM ${TABLE.TB_USER_INFO} 
           WHERE user_id = o.issue_user_id) AS issue_user_name
         FROM ${TABLE.TB_ORDER} o
         WHERE o.id = ?
           AND o.order_state_code != ${STATE.삭제}`,
        [orderId]
      );

      if (orders.length === 0) continue;

      const order = orders[0];

      /* ===============================
         변수 초기화
      =============================== */
      let bom = {};
      let bomMaterials = [];
      let routings = [];
      let basic_documents = [];
      let processDocuments = [];
      let processDocumentMap = {};

      /* ===============================
         2️⃣ 제품
      =============================== */
      const [products] = await db_query(
        `SELECT * FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`,
        [order.product_code]
      );
      const product = products[0] || {};

      /* ===============================
         3️⃣ 거래처
      =============================== */
      const [customers] = await db_query(
        `SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_code = ?`,
        [order.customer_code]
      );
      const customer = customers[0] || {};

      /* ===============================
         4️⃣ 창고
      =============================== */
      const [warehouses] = await db_query(
        `SELECT * FROM ${TABLE.TB_WAREHOUSE} WHERE warehouse_code = ?`,
        [order.warehouse_code]
      );
      const warehouse = warehouses[0] || {};

      /* ===============================
         5️⃣ BOM
      =============================== */
      const [boms] = await db_query(
        `SELECT *
         FROM ${TABLE.TB_BOM}
         WHERE product_code = ?
         ORDER BY bom_rev DESC
         LIMIT 1`,
        [order.product_code]
      );

      if (boms.length > 0) {
        bom = boms[0];

        [bomMaterials] = await db_query(
          `SELECT *
           FROM ${TABLE.TB_BOM_MATERIAL}
           JOIN ${TABLE.TB_MATERIAL}
             ON ${TABLE.TB_BOM_MATERIAL}.material_code = ${TABLE.TB_MATERIAL}.material_code
           WHERE product_code = ?
             AND bom_rev = ?
           ORDER BY bom_seq ASC`,
          [bom.product_code, bom.bom_rev]
        );
      }

      /* ===============================
         6️⃣ ROUTING (Instructions 핵심)
      =============================== */
      [routings] = await db_query(
        `
        SELECT *
        FROM (
          SELECT 
            r.*,
            p.process_name,
            p.description AS process_description,
            f.facility_name,
            f.facility_type,
            f.location,
            f.manufacturer,
            f.model,
            (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.app_by_user_id) AS app_by_user_name,
            (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.qa_app_by_user_id) AS qa_app_by_user_name
          FROM ${TABLE.TB_PRODUCT_ROUTING} r
          JOIN ${TABLE.TB_PROCESS} p 
            ON r.process_code = p.process_code
          LEFT JOIN ${TABLE.TB_FACILITY} f 
            ON r.facility_code = f.facility_code
          WHERE r.product_code = ?
            AND r.rev_used = 1

          UNION ALL

          SELECT
            r.*,
            '페이지전환' AS process_name,
            '-' AS process_description,
            '-' AS facility_name,
            '-' AS facility_type,
            '-' AS location,
            '-' AS manufacturer,
            '-' AS model,
            (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.app_by_user_id) AS app_by_user_name,
            (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.qa_app_by_user_id) AS qa_app_by_user_name
          FROM ${TABLE.TB_PRODUCT_ROUTING} r
          WHERE r.product_code = ?
            AND r.process_code = '페이지전환'
            AND r.rev_used = 1
        ) t
        ORDER BY routing_seq ASC
        `,
        [order.product_code, order.product_code]
      );

      /* ===============================
         7️⃣ 공정 문서
      =============================== */
      if (routings.length > 0) {
        [processDocuments] = await db_query(
          `
          SELECT pd.*, d.document_code, d.document_type, d.rev, 
                 d.adcn_rev, d.document_name, d.remark
          FROM ${TABLE.TB_PROCESS_DOCUMENT} pd
          JOIN ${TABLE.TB_DOCUMENT} d ON pd.document_id = d.id
          WHERE pd.process_code IN (?)
          `,
          [routings.map(r => r.process_code)]
        );

        processDocuments.forEach(doc => {
          if (!processDocumentMap[doc.process_code]) {
            processDocumentMap[doc.process_code] = [];
          }
          processDocumentMap[doc.process_code].push(doc);
        });
      }

      /* ===============================
         8️⃣ 기본 도면
      =============================== */
      [basic_documents] = await db_query(
        `
        SELECT
          d.drawing_code AS document_no,
          d.drawing_type AS type,
          d.rev,
          d.adcn_rev,
          d.zone,
          d.sheet
        FROM ${TABLE.TB_PRODUCT_DRAWING} pd
        JOIN ${TABLE.TB_DRAWINGS} d
          ON pd.drawing_id = d.id
        WHERE pd.product_code = ?
        ORDER BY d.drawing_code ASC, d.id ASC
        `,
        [order.product_code]
      );

      // 최상단 Document List 중복제거
      const process_document_list = [];
      const process_document_key_set = new Set();

      Object.values( processDocumentMap ).flat().forEach( ( doc ) => {
          const document_key = [
              String( doc.document_code ?? "" ).trim(),
              String( doc.document_type ?? "" ).trim(),
              String( doc.rev ?? "" ).trim()
          ].join( "|" );

          if ( process_document_key_set.has( document_key ) ) {
              return;
          }

          process_document_key_set.add( document_key );
          process_document_list.push( doc );
      });

      /* ===============================
         9️⃣ items push
      =============================== */
      const cur_date = new Date().toISOString().split("T")[0];
      
      items.push({
        id: order.id, 
        cur_date,
        order,
        product,
        customer,
        warehouse,
        bom,
        bom_materials: bomMaterials,
        routings,
        basic_documents,
        process_document_list: process_document_list,
        process_document_map: processDocumentMap,
      });
    }
    return res.render(
      "pages/가공생산관리/지시서다중출력레이아웃",
      { items }
    );

  } catch (err) {
    console.error(err);
    return res.status(500).send("지시서 조회 오류");
  }
};
