import { STATE, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ============================================================
   📌 가공생산지시 목록 조회
============================================================ */
export const renderPlanPage = async (req, res) => {
  let queryText = "";
  try {
    const { filter_type, filter_keyword, date_type, date_from, date_to } = req.query;

    let query = `
      SELECT 
        t1.*,
        t2.production_order_date,
        t2.priority,
        t2.priority_reason,
        t3.product_name
      FROM ${TABLE.TB_MAIN} AS t1
      LEFT JOIN ${TABLE.TB_PRODUCTION_INFO} AS t2
        ON t1.main_id = t2.main_id
      LEFT JOIN ${TABLE.TB_PRODUCT_INFO} AS t3
        ON t1.product_code = t3.part_no
      WHERE 
        t1.deleted_at IS NULL
        AND t1.state >= ${STATE.일반수주_등록}
        AND t1.state < ${STATE.삭제}
    `;

    const params = [];

    // 검색 필터
    if (filter_type && filter_keyword?.trim()) {
      const keyword = `%${filter_keyword.trim()}%`;

      switch (filter_type) {
        case "product_code":
          query += " AND t1.product_code LIKE ?";
          params.push(keyword);
          break;
        case "order_no":
          query += " AND t1.order_no LIKE ?";
          params.push(keyword);
          break;
        case "product_name":
          query += " AND t1.product_name LIKE ?";
          params.push(keyword);
          break;
      }
    }

    if (date_from && date_to) {
      if (!date_type) {
        query += ` AND ( DATE(t2.production_order_date) BETWEEN ? AND ? 
                      OR DATE(t1.delivery_date) BETWEEN ? AND ? ) `;
        params.push(date_from, date_to);
        params.push(date_from, date_to);
      } else if (date_type === "order") {
        query += ` AND DATE(t2.production_order_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      } else if (date_type === "delivery") {
        query += ` AND DATE(t1.delivery_date) BETWEEN ? AND ?`;
        params.push(date_from, date_to);
      }
    }

    query += " ORDER BY t1.main_id DESC";

    queryText = `${query} || params :: ${params.join(", ")}`;
    const [rows] = await pool.query(query, params);

    res.render("pages/가공생산관리/가공생산지시", {
      title: "가공생산관리 - 생산지시",
      items: rows,
      state_map: STATE,
      filters: req.query,
    });
  } catch (err) {
    await logError({
      message: "가공생산지시 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

export const renderOperationSheet = async (req, res) => {
  let queryText = "";
  try {
    const { order_no } = req.query;

    let query = `
      SELECT 
        t1.*
      FROM ${TABLE.TB_MAIN} AS t1
      WHERE 
        t1.deleted_at IS NULL
        AND t1.order_no = ?
    `;

    const params = [order_no];
    const [rows] = await pool.query(query, params);
    const item = rows[0];
    console.log(item);

    /**
     * - 고객사가 KAI이면 제조작업 확인표 KAI 그외는 전부 DAHER
     */
    if (item.client_code === "KAI") {
      res.render("pages/가공생산관리/지시서_KAI", {
        cur_date: new Date().toISOString().slice(0, 10),
        item: item,
      });
    } else {
      res.render("pages/가공생산관리/지시서_DAHER", {
        cur_date: new Date().toISOString().slice(0, 10),
        item: item,
      });
    }
  } catch (err) {
    await logError({
      message: "가공생산지시 지시서 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/* ============================================================
   📌 생산지시 등록 (state → 200)
============================================================ */
export const registerMachiningPlans = async (req, res) => {
  let queryText = "";
  try {
    const { main_ids } = req.body;

    if (!main_ids || !Array.isArray(main_ids) || main_ids.length === 0) {
      return res.status(400).json({ success: false, message: "등록할 항목이 없습니다." });
    }

    for (const main_id of main_ids) {
      // 🚫 이미 생산지시 등록이 되어있으면 패스 (200 이상부터는 지시됨)
      const [[check]] = await pool.query(`SELECT state FROM ${TABLE.TB_MAIN} WHERE main_id = ?`, [main_id]);

      if (check.state >= STATE.생산지시_등록) {
        continue;
      }

      // 1) TB_MAIN 상태 변경
      var query = `
        UPDATE ${TABLE.TB_MAIN}
        SET state = ?
        WHERE main_id = ?
      `;
      var params = [STATE.생산지시_등록, main_id];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      // 2) TB_PRODUCTION_INFO 생성
      query = `
        INSERT INTO ${TABLE.TB_PRODUCTION_INFO}
          (main_id, production_order_user_id)
        VALUES (?, ?)
      `;
      params = [main_id, req.user?.user_id ?? null];
      queryText = `${query} || params :: ${params.join(", ")}`;
      await pool.query(query, params);

      // 3) 히스토리 저장
      await insertMainHistory(main_id, STATE.생산지시_등록);
    }

    return res.json({ success: true, message: "생산지시 등록이 완료되었습니다." });
  } catch (err) {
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
   📌 긴급도 업데이트
============================================================ */
/* ============================================================
   📌 긴급도 업데이트 (최종 안정화 버전)
============================================================ */
export const updatePriority = async (req, res) => {
  let queryText = "";
  try {
    const { main_id, priority, priority_reason } = req.body;

    // main_id는 필수, priority는 0 포함 숫자 OK
    if (!main_id || priority === undefined) {
      return res.status(400).json({ success: false, message: "필수 데이터가 누락되었습니다." });
    }

    const query = `
      UPDATE ${TABLE.TB_PRODUCTION_INFO}
      SET priority = ?, priority_reason = ?
      WHERE main_id = ?
    `;

    const params = [priority, priority_reason, main_id];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await pool.query(query, params);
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
