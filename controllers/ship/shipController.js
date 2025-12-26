import { STATE, TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

export const renderShipPage = async (req, res) => {
  const { filter_type, filter_keyword, filter_state, date_type, date_from, date_to } = req.query;

  let query = `
    SELECT 
      o.*,
      p.product_name,
      c.customer_name,
      u.user_name AS issue_user_name
    FROM ${TABLE.TB_ORDER} o
    LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
    LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
    LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
    WHERE o.order_state_code >= ${STATE.생산_지시등록}
      AND o.order_state_code <= ${STATE.출하_마감_등록}
    ORDER BY o.created_at DESC
  `;

  const params = [];

  const [rows] = await db_query(query, params);

  return res.render("pages/출하관리/출하등록", {
    title: "출하관리 - 출하등록",
    items: rows,
    filters: req.query,
    state_map: STATE,
  });
};

export const registerShip = async (req, res) => {
  const { order_ids, shipment_date, is_force } = req.body;
  const isForce = is_force ? true : false;

  let message = "";

  if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
    return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
  }

  let successes_cnt = 0;
  let failures = [];

  for (const order_id of order_ids) {
    const order_id_str = String(order_id);
    let conn = await pool.getConnection();
    try {
      if (isForce) {
        // 강제 출하 등록
        const [[order]] = await conn.query(
          `SELECT * FROM ${TABLE.TB_ORDER}
      WHERE id = ?
        AND order_state_code >= ${STATE.생산_지시등록}
        AND order_state_code < ${STATE.출하_등록}
      `,
          [order_id]
        );
        if (!order) {
          conn.release();

          throw new Error("수주 정보가 올바르지 않거나 출하할 수 없는 상태입니다.");
        }
      } else {
        // 일반 출하 등록
        const [[order]] = await conn.query(
          `SELECT * FROM ${TABLE.TB_ORDER}
      WHERE id = ?
        AND order_state_code >= ${STATE.생산_공정완료}
        AND order_state_code < ${STATE.출하_등록}
      `,
          [order_id]
        );
        if (!order) {
          conn.release();

          throw new Error("수주 정보가 올바르지 않거나 출하할 수 없는 상태입니다.");
        }
      }
      await conn.beginTransaction();

      // 업데이트: 상태 코드 및 출하일자/출하 유저
      const updateQuery = `
        UPDATE ${TABLE.TB_ORDER}
        SET order_state_code = ?, shipped_at = ?, shipped_user_id = ?
        WHERE id = ?
      `;
      const updateParams = [
        isForce ? STATE.출하_강제실적처리 : STATE.출하_등록,
        shipment_date,
        req.user?.id ?? "system",
        order_id_str,
      ];
      await conn.query(updateQuery, updateParams);

      // 이력 추가
      const insertHistoryQuery = `
        INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
        VALUES (?, ?, ?, ?)
      `;
      const insertHistoryParams = [
        order_id_str,
        isForce ? STATE.출하_강제실적처리 : STATE.출하_등록,
        isForce ? "강제 출하 등록" : "출하 등록",
        req.user?.id ?? "system",
      ];
      await conn.query(insertHistoryQuery, insertHistoryParams);

      await conn.commit();
      successes_cnt++;
    } catch (err) {
      await conn.rollback();
      failures.push(`${order_id} - ${err.message}`);
    } finally {
      conn.release();
    }
  }

  message += `${successes_cnt}건 출하 성공.\n`;
  message += `${failures.length}건 출하 실패.\n`;
  if (failures.length > 0) {
    message += "실패 내역:\n" + failures.join("\n");
  }

  return res.json({
    success: true,
    message: message,
  });
};

export const renderShipListPage = async (req, res) => {
  let queryText = "";
  try {
    const { filter_type, filter_keyword, filter_state, date_type, date_from, date_to } = req.query;

    let query = `SELECT t1.*, t2.customer_name, t3.shipment_order_date, t3.shipment_close_date
              , t4.product_name
        FROM ${TABLE.TB_MAIN} AS t1
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS t2 ON t1.client_code = t2.customer_code
        LEFT JOIN ${TABLE.TB_SHIPMENT_INFO} AS t3 ON t1.main_id = t3.main_id
        LEFT JOIN ${TABLE.TB_PRODUCT_INFO} AS t4 ON t1.product_code = t4.part_no
        WHERE t1.deleted_at IS NULL
          AND t1.state >= ${STATE.출하_등록} AND t1.state <= ${STATE.출하_마감}`;

    const params = [];

    // 검색 필터
    if (filter_type && filter_keyword?.trim()) {
      const keyword = `%${filter_keyword.trim()}%`;

      switch (filter_type) {
        case "part_no":
          query += " AND t1.product_code LIKE ?";
          params.push(keyword);
          break;
        case "order_no":
          query += " AND t1.order_no LIKE ?";
          params.push(keyword);
          break;
        case "product_name":
          query += " AND t4.product_name LIKE ?";
          params.push(keyword);
          break;
        case "customer_name":
          query += " AND t2.customer_name LIKE ?";
          params.push(keyword);
          break;
      }
    }

    if (filter_state) {
      query += " AND t1.state = ?";
      params.push(filter_state);
    }

    if (date_from && date_to) {
      if (!date_type) {
        query += ` AND ( DATE(t1.order_date) BETWEEN ? AND ? 
                      OR DATE(t3.shipment_order_date) BETWEEN ? AND ?
                      OR DATE(t3.shipment_close_date) BETWEEN ? AND ?
                      OR DATE(t1.delivery_date) BETWEEN ? AND ? ) `;
        params.push(date_from, date_to, date_from, date_to, date_from, date_to, date_from, date_to);
      } else if (date_type === "order") {
        // 수주일
        query += ` AND DATE(t1.order_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "delivery") {
        // 납기일
        query += ` AND DATE(t1.delivery_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "shipment_order") {
        // 지시일
        query += ` AND DATE(t3.shipment_order_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "shipment_clode") {
        // 마감일
        query += ` AND DATE(t3.shipment_close_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      }
    }

    query += " ORDER BY t1.main_id DESC";
    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    res.render("pages/출하관리/출하현황", {
      title: "출하관리 - 출하현황",
      items: rows,
      filters: req.query,
      state_map: STATE,
    });
  } catch (err) {
    await logError({
      message: "출하현황 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

export const closeShipments = async (req, res) => {
  let queryText = "";
  try {
    const { main_ids } = req.body;

    if (!main_ids || !Array.isArray(main_ids) || main_ids.length === 0) {
      return res.status(400).json({ success: false, message: "마감처리할 항목이 없습니다." });
    }

    for (const main_id of main_ids) {
      // main 상태 업데이트
      const stateQuery = `
        UPDATE ${TABLE.TB_MAIN}
        SET state = ?
        WHERE main_id = ?
      `;
      const stateParams = [STATE.출하_마감, main_id];
      queryText = `${stateQuery} || params :: ${stateParams.join(", ")}`;
      await pool.query(stateQuery, stateParams);

      // 출하 마감 테이블 업데이트
      const query = `
        UPDATE ${TABLE.TB_SHIPMENT_INFO}
        SET shipment_close_date = NOW(), shipment_close_user = ?
        WHERE main_id = ?
      `;
      const params = [req.user?.user_id ?? null, main_id];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      await insertMainHistory(main_id, STATE.출하_마감);
    }

    return res.json({ success: true, message: "마감처리가 완료되었습니다." });
  } catch (err) {
    await logError({
      message: "출하 마감 처리 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "마감처리 중 오류가 발생했습니다." });
  }
};

export const renderShipClosedPage = async (req, res) => {
  let queryText = "";
  try {
    const { filter_type, filter_keyword, filter_state, date_type, date_from, date_to } = req.query;

    let query = `SELECT t1.*, t2.customer_name, t3.shipment_order_date, t3.shipment_close_date
              , t4.product_name
        FROM ${TABLE.TB_MAIN} AS t1
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS t2 ON t1.client_code = t2.customer_code
        LEFT JOIN ${TABLE.TB_SHIPMENT_INFO} AS t3 ON t1.main_id = t3.main_id
        LEFT JOIN ${TABLE.TB_PRODUCT_INFO} AS t4 ON t1.product_code = t4.part_no
        WHERE t1.deleted_at IS NULL
          AND t1.state = ${STATE.출하_마감}`;

    const params = [];

    // 검색 필터
    if (filter_type && filter_keyword?.trim()) {
      const keyword = `%${filter_keyword.trim()}%`;

      switch (filter_type) {
        case "part_no":
          query += " AND t1.product_code LIKE ?";
          params.push(keyword);
          break;
        case "order_no":
          query += " AND t1.order_no LIKE ?";
          params.push(keyword);
          break;
        case "product_name":
          query += " AND t4.product_name LIKE ?";
          params.push(keyword);
          break;
        case "customer_name":
          query += " AND t2.customer_name LIKE ?";
          params.push(keyword);
          break;
      }
    }

    // if (filter_state) {
    //   query += " AND t1.state = ?";
    //   params.push(filter_state);
    // }

    if (date_from && date_to) {
      if (!date_type) {
        query += ` AND ( DATE(t1.order_date) BETWEEN ? AND ? 
                      OR DATE(t3.shipment_order_date) BETWEEN ? AND ?
                      OR DATE(t3.shipment_close_date) BETWEEN ? AND ?
                      OR DATE(t1.delivery_date) BETWEEN ? AND ? ) `;
        params.push(date_from, date_to, date_from, date_to, date_from, date_to, date_from, date_to);
      } else if (date_type === "order") {
        // 수주일
        query += ` AND DATE(t1.order_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "delivery") {
        // 납기일
        query += ` AND DATE(t1.delivery_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "shipment_order") {
        // 지시일
        query += ` AND DATE(t3.shipment_order_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "shipment_clode") {
        // 마감일
        query += ` AND DATE(t3.shipment_close_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      }
    }

    query += " ORDER BY t1.main_id DESC";
    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    res.render("pages/출하관리/마감현황", {
      title: "출하관리 - 마감현황",
      items: rows,
      filters: req.query,
      state_map: STATE,
    });
  } catch (err) {
    await logError({
      message: "마감현황 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
