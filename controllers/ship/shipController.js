import { STATE, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

export const renderShipPage = async (req, res) => {
  let queryText = "";
  try {
    const { part_no, product_name, project_name, customer_name } = req.query;

    let query = `SELECT t1.*, t2.customer_name, t3.shipment_order_date
        FROM ${TABLE.TB_MAIN} AS t1
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS t2 ON t1.client_code = t2.customer_code
        LEFT JOIN ${TABLE.TB_SHIPMENT_INFO} AS t3 ON t1.main_id = t3.main_id
        WHERE t1.deleted_at IS NULL
          AND t1.state >= ${STATE.일반수주_등록} AND t1.state <= ${STATE.출하_마감}`;

    const params = [];

    // if (part_no?.trim()) {
    //   query += " AND part_no LIKE ?";
    //   params.push(`%${part_no.trim()}%`);
    // }
    // if (product_name?.trim()) {
    //   query += " AND product_name LIKE ?";
    //   params.push(`%${product_name.trim()}%`);
    // }
    // if (project_name?.trim()) {
    //   query += " AND project_name LIKE ?";
    //   params.push(`%${project_name.trim()}%`);
    // }
    // if (customer_name?.trim()) {
    //   query += " AND customer_name LIKE ?";
    //   params.push(`%${customer_name.trim()}%`);
    // }

    query += " ORDER BY t1.main_id DESC";
    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    res.render("pages/출하관리/출하등록", {
      title: "출하관리 - 출하등록",
      items: rows,
      filters: { part_no, product_name, project_name, customer_name },
      state_map: STATE,
    });
  } catch (err) {
    await logError({
      message: "출하등록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

export const registerShip = async (req, res) => {
  let queryText = "";
  try {
    const { main_ids } = req.body;

    if (!main_ids || !Array.isArray(main_ids) || main_ids.length === 0) {
      return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
    }

    for (const main_id of main_ids) {
      var query = `UPDATE ${TABLE.TB_MAIN}
        SET state = ?
        WHERE main_id = ?
    `;
      var params = [STATE.출하_등록, main_id];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      var query = `INSERT INTO ${TABLE.TB_SHIPMENT_INFO}
        (main_id, shipment_order_user)
        VALUES (?, ?)
    `;
      var params = [main_id, req.user?.user_id ?? null];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      await insertMainHistory(main_id, STATE.출하_등록);
    }

    return res.json({ success: true, message: "출하 등록이 완료되었습니다." });
  } catch (err) {
    await logError({
      message: "출하 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "츌허 등록 중 오류가 발생했습니다." });
  }
};

export const renderShipListPage = async (req, res) => {
  let queryText = "";
  try {
    const { part_no, product_name, project_name, customer_name } = req.query;

    let query = `SELECT t1.*, t2.customer_name, t3.shipment_order_date, t3.shipment_close_date
        FROM ${TABLE.TB_MAIN} AS t1
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS t2 ON t1.client_code = t2.customer_code
        LEFT JOIN ${TABLE.TB_SHIPMENT_INFO} AS t3 ON t1.main_id = t3.main_id
        WHERE t1.deleted_at IS NULL
          AND t1.state >= ${STATE.출하_등록} AND t1.state <= ${STATE.출하_마감}`;

    const params = [];

    query += " ORDER BY t1.main_id DESC";
    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    res.render("pages/출하관리/출하현황", {
      title: "출하관리 - 출하현황",
      items: rows,
      filters: { part_no, product_name, project_name, customer_name },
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
    const { part_no, product_name, project_name, customer_name } = req.query;

    let query = `SELECT t1.*, t2.customer_name, t3.shipment_order_date, t3.shipment_close_date
        FROM ${TABLE.TB_MAIN} AS t1
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS t2 ON t1.client_code = t2.customer_code
        LEFT JOIN ${TABLE.TB_SHIPMENT_INFO} AS t3 ON t1.main_id = t3.main_id
        WHERE t1.deleted_at IS NULL
          AND t1.state = ${STATE.출하_마감}`;

    const params = [];

    query += " ORDER BY t1.main_id DESC";
    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    res.render("pages/출하관리/마감현황", {
      title: "출하관리 - 마감현황",
      items: rows,
      filters: { part_no, product_name, project_name, customer_name },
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
