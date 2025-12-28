import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/**
 * 가공생산지시현황 조회 페이지
 * - STATE: 생산_지시등록(200) ~ 출하_등록(300) 미만
 */
export const renderMachiningPlanListPage = async (req, res) => {
  const { filter_type, filter_keyword, date_type, date_from, date_to, status } = req.query;

  /* ------------------------------------------------------
     📌 기본 쿼리: tb_order + tb_product + tb_customer_info 조인
     - 생산_지시등록(200) ~ 출하_등록(300) 미만만 조회
    ------------------------------------------------------ */
  let query = `
      SELECT
        o.id AS order_no,
        o.product_code,
        p.product_name,
        o.qty,
        DATE_FORMAT(o.instruction_dt, '%Y-%m-%d') AS production_order_date,
        DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS delivery_date,
        o.order_state_code AS state,
        o.urgency AS priority,
        o.urgency_reason AS priority_reason,
        c.customer_name
      FROM ${TABLE.TB_ORDER} AS o
      LEFT JOIN ${TABLE.TB_PRODUCT} AS p
        ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS c
        ON o.customer_code = c.customer_code
      WHERE o.order_state_code >= ${STATE.생산_지시등록}
        AND o.order_state_code < ${STATE.출하_등록}
    `;
  const params = [];

  /* ------------------------------------------------------
     📌 검색유형 필터
    ------------------------------------------------------ */
  if (filter_type && filter_keyword?.trim()) {
    const keyword = `%${filter_keyword.trim()}%`;

    switch (filter_type) {
      case "product_code":
        query += " AND o.product_code LIKE ?";
        params.push(keyword);
        break;

      case "order_no":
        query += " AND o.id LIKE ?";
        params.push(keyword);
        break;

      case "product_name":
        query += " AND p.product_name LIKE ?";
        params.push(keyword);
        break;

      case "customer_name":
        query += " AND c.customer_name LIKE ?";
        params.push(keyword);
        break;
    }
  }

  /* ------------------------------------------------------
     📌 날짜 필터
    ------------------------------------------------------ */
  if (date_type && date_from && date_to) {
    if (date_type === "order") {
      query += ` AND DATE(o.instruction_dt) BETWEEN ? AND ?`;
    } else if (date_type === "delivery") {
      query += ` AND DATE(o.closing_dt) BETWEEN ? AND ?`;
    }
    params.push(date_from, date_to);
  }

  /* ------------------------------------------------------
     📌 상태 필터
     - wait: 생산_지시등록(200)
     - run: 생산_공정시작(210) ~ 생산_공정완료(250) 미만
     - done: 생산_공정완료(250)
    ------------------------------------------------------ */
  if (status) {
    if (status === "wait") {
      query += ` AND o.order_state_code = ${STATE.생산_지시등록}`;
    } else if (status === "run") {
      query += ` AND o.order_state_code >= ${STATE.생산_공정시작} AND o.order_state_code < ${STATE.생산_공정완료}`;
    } else if (status === "done") {
      query += ` AND o.order_state_code = ${STATE.생산_공정완료}`;
    }
  }

  query += " ORDER BY o.instruction_dt DESC, o.id DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/가공생산관리/가공생산지시현황", {
    title: "가공생산관리 - 생산지시현황",
    items: rows,
    filters: { filter_type, filter_keyword, date_type, date_from, date_to, status },
    state_map: STATE,
  });
};

/**
 * 품목별 공정진행현황 조회 페이지
 * - STATE: 생산_지시등록(200) ~ 출하_등록(300) 미만
 * - 각 수주별 공정(라우팅) 진행 상태 표시
 */
export const renderProductProcessStatusPage = async (req, res) => {
  const { filter_type, filter_keyword, date_type, date_from, date_to } = req.query;

  /* ------------------------------------------------------
     📌 기본 쿼리: tb_order + tb_product + tb_order_production_performance 조인
     - 생산_지시등록(200) ~ 출하_등록(300) 미만만 조회
    ------------------------------------------------------ */
  let query = `
    SELECT
      o.id AS order_id,
      o.product_code,
      p.product_name,
      o.qty,
      DATE_FORMAT(o.instruction_dt, '%Y-%m-%d') AS instruction_dt,
      DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS closing_dt,
      o.order_state_code,
      o.urgency AS urgency,
      o.urgency_reason AS urgency_reason,
      pp.routing_seq,
      pp.process_code,
      pr.process_name,
      pp.state_code AS performance_state,
      DATE_FORMAT(pp.start_dt, '%Y-%m-%d %H:%i') AS start_dt,
      DATE_FORMAT(pp.end_dt, '%Y-%m-%d %H:%i') AS end_dt,
      pp.worker_user_id,
      u.user_name AS worker_name
    FROM ${TABLE.TB_ORDER} AS o
    LEFT JOIN ${TABLE.TB_PRODUCT} AS p
      ON o.product_code = p.product_code
    LEFT JOIN ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS pp
      ON o.id = pp.order_id
    LEFT JOIN ${TABLE.TB_PROCESS} AS pr
      ON pp.process_code = pr.process_code
    LEFT JOIN ${TABLE.TB_USER_INFO} AS u
      ON pp.worker_user_id = u.user_id
    WHERE o.order_state_code >= ${STATE.생산_지시등록}
      AND o.order_state_code < ${STATE.출하_등록}
  `;
  const params = [];

  /* ------------------------------------------------------
     📌 검색유형 필터
    ------------------------------------------------------ */
  if (filter_type && filter_keyword?.trim()) {
    const keyword = `%${filter_keyword.trim()}%`;

    switch (filter_type) {
      case "product_code":
        query += " AND o.product_code LIKE ?";
        params.push(keyword);
        break;

      case "order_id":
        query += " AND o.id LIKE ?";
        params.push(keyword);
        break;

      case "product_name":
        query += " AND p.product_name LIKE ?";
        params.push(keyword);
        break;
    }
  }

  /* ------------------------------------------------------
     📌 날짜 필터
    ------------------------------------------------------ */
  if (date_type && date_from && date_to) {
    if (date_type === "instruction") {
      query += ` AND DATE(o.instruction_dt) BETWEEN ? AND ?`;
    } else if (date_type === "closing") {
      query += ` AND DATE(o.closing_dt) BETWEEN ? AND ?`;
    }
    params.push(date_from, date_to);
  }

  query += " ORDER BY o.instruction_dt DESC, o.id DESC, pp.routing_seq ASC";

  const [rows] = await db_query(query, params);

  /* ------------------------------------------------------
     📌 데이터 그룹핑 (order_id 기준)
    ------------------------------------------------------ */
  const orderMap = new Map();
  for (const row of rows) {
    if (!orderMap.has(row.order_id)) {
      orderMap.set(row.order_id, {
        order_id: row.order_id,
        product_code: row.product_code,
        product_name: row.product_name,
        qty: row.qty,
        instruction_dt: row.instruction_dt,
        closing_dt: row.closing_dt,
        order_state_code: row.order_state_code,
        urgency: row.urgency,
        urgency_reason: row.urgency_reason,
        processes: [],
      });
    }
    if (row.routing_seq) {
      orderMap.get(row.order_id).processes.push({
        routing_seq: row.routing_seq,
        process_code: row.process_code,
        process_name: row.process_name,
        performance_state: row.performance_state,
        start_dt: row.start_dt,
        end_dt: row.end_dt,
        worker_user_id: row.worker_user_id,
        worker_name: row.worker_name,
      });
    }
  }

  const items = Array.from(orderMap.values());

  return res.render("pages/가공생산관리/품목별공정진행현황", {
    title: "가공생산관리 - 품목별공정진행현황",
    items,
    filters: { filter_type, filter_keyword, date_type, date_from, date_to },
    state_map: STATE,
    performance_state_map: PERFORMANCE_STATE,
  });
};

/**
 * 공정별 진행현황 조회 페이지
 * - 특정 공정을 선택하면 해당 공정에 해당하는 수주들의 진행 상태 표시
 */
export const renderProcessStatusPage = async (req, res) => {
  const { process_code, filter_type, filter_keyword, date_type, date_from, date_to } = req.query;

  /* ------------------------------------------------------
     📌 공정 목록 조회 (콤보박스용)
    ------------------------------------------------------ */
  const [processList] = await db_query(`
    SELECT process_code, process_name 
    FROM ${TABLE.TB_PROCESS} 
    ORDER BY process_name ASC
  `);

  /* ------------------------------------------------------
     📌 선택된 공정이 없으면 빈 배열 반환
    ------------------------------------------------------ */
  if (!process_code) {
    return res.render("pages/가공생산관리/공정별진행현황", {
      title: "가공생산관리 - 공정별진행현황",
      items: [],
      processList,
      selectedProcess: null,
      filters: { process_code, filter_type, filter_keyword, date_type, date_from, date_to },
      state_map: STATE,
      performance_state_map: PERFORMANCE_STATE,
    });
  }

  /* ------------------------------------------------------
     📌 선택된 공정 정보 조회
    ------------------------------------------------------ */
  const selectedProcess = processList.find((p) => p.process_code === process_code) || null;

  /* ------------------------------------------------------
     📌 기본 쿼리: 해당 공정에 대한 수주별 실적 조회
     - 생산_지시등록(200) ~ 출하_등록(300) 미만만 조회
    ------------------------------------------------------ */
  let query = `
    SELECT
      o.id AS order_id,
      o.product_code,
      p.product_name,
      o.qty,
      DATE_FORMAT(o.instruction_dt, '%Y-%m-%d') AS instruction_dt,
      DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS closing_dt,
      o.urgency,
      o.urgency_reason,
      pp.routing_seq,
      pp.process_code,
      pr.process_name,
      pp.state_code AS performance_state,
      DATE_FORMAT(pp.start_dt, '%Y-%m-%d %H:%i') AS start_dt,
      DATE_FORMAT(pp.end_dt, '%Y-%m-%d %H:%i') AS end_dt,
      pp.worker_user_id,
      u.user_name AS worker_name,
      ptr.labor
    FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS pp
    INNER JOIN ${TABLE.TB_ORDER} AS o
      ON pp.order_id = o.id
    LEFT JOIN ${TABLE.TB_PRODUCT} AS p
      ON o.product_code = p.product_code
    LEFT JOIN ${TABLE.TB_PROCESS} AS pr
      ON pp.process_code = pr.process_code
    LEFT JOIN ${TABLE.TB_USER_INFO} AS u
      ON pp.worker_user_id = u.user_id
    LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} AS ptr
      ON o.product_code = ptr.product_code AND pp.routing_seq = ptr.routing_seq
    WHERE pp.process_code = ?
      AND o.order_state_code >= ${STATE.생산_지시등록}
      AND o.order_state_code < ${STATE.출하_등록}
  `;
  const params = [process_code];

  /* ------------------------------------------------------
     📌 검색유형 필터
    ------------------------------------------------------ */
  if (filter_type && filter_keyword?.trim()) {
    const keyword = `%${filter_keyword.trim()}%`;

    switch (filter_type) {
      case "product_code":
        query += " AND o.product_code LIKE ?";
        params.push(keyword);
        break;

      case "order_id":
        query += " AND o.id LIKE ?";
        params.push(keyword);
        break;

      case "product_name":
        query += " AND p.product_name LIKE ?";
        params.push(keyword);
        break;
    }
  }

  /* ------------------------------------------------------
     📌 날짜 필터
    ------------------------------------------------------ */
  if (date_type && date_from && date_to) {
    if (date_type === "instruction") {
      query += ` AND DATE(o.instruction_dt) BETWEEN ? AND ?`;
    } else if (date_type === "closing") {
      query += ` AND DATE(o.closing_dt) BETWEEN ? AND ?`;
    }
    params.push(date_from, date_to);
  }

  query += " ORDER BY pp.state_code ASC, o.urgency ASC, o.closing_dt ASC, o.id ASC";

  const [rows] = await db_query(query, params);

  return res.render("pages/가공생산관리/공정별진행현황", {
    title: "가공생산관리 - 공정별진행현황",
    items: rows,
    processList,
    selectedProcess,
    filters: { process_code, filter_type, filter_keyword, date_type, date_from, date_to },
    state_map: STATE,
    performance_state_map: PERFORMANCE_STATE,
  });
};

/**
 * 공정 부하율 조회 페이지
 * - 각 공정별 총 지시수량, 1일 처리능력, 금일/금주/금월 표준공수 및 부하율 계산
 */
export const renderProcessLoadRatePage = async (req, res) => {
  const { process_code, filter_keyword, date_type, date_from, date_to } = req.query;

  /* ------------------------------------------------------
     📌 공정 목록 조회 (콤보박스용)
    ------------------------------------------------------ */
  const [processList] = await db_query(`
    SELECT process_code, process_name 
    FROM ${TABLE.TB_PROCESS} 
    ORDER BY process_name ASC
  `);

  /* ------------------------------------------------------
     📌 날짜 계산 (금일, 금주, 금월)
    ------------------------------------------------------ */
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];

  // 금주 시작일 (월요일 기준)
  const weekStart = new Date(today);
  const dayOfWeek = today.getDay();
  weekStart.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  const weekStartStr = weekStart.toISOString().split("T")[0];
  const weekEndStr = todayStr;

  // 금월 시작일
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthStartStr = monthStart.toISOString().split("T")[0];
  const monthEndStr = todayStr;

  /* ------------------------------------------------------
     📌 공정별 부하율 조회 쿼리
     - 모든 공정을 기준으로 LEFT JOIN (부하율 없는 공정도 표시)
     - 작업_시작 이상인 데이터만 집계 (금일/금주/금월 계산용)
    ------------------------------------------------------ */
  // 공정 필터
  const params = [];
  let processFilter = "";
  if (process_code) {
    processFilter = " AND pr.process_code = ?";
    params.push(process_code);
  }

  // 검색어 필터 (공정명)
  if (filter_keyword?.trim()) {
    processFilter += ` AND (pr.process_name LIKE ? OR pr.process_code LIKE ?)`;
    const keyword = `%${filter_keyword.trim()}%`;
    params.push(keyword, keyword);
  }

  const query = `
    SELECT 
      pr.process_code,
      pr.process_name,
      pr.daily_capacity,
      COUNT(DISTINCT pp.order_id) AS total_order_count,
      COALESCE(SUM(o.qty), 0) AS total_qty,
      COALESCE(SUM(COALESCE(ptr.labor, 0) * o.qty), 0) AS total_labor,
      COALESCE(SUM(CASE WHEN DATE(pp.start_dt) = ? THEN COALESCE(ptr.labor, 0) * o.qty ELSE 0 END), 0) AS today_labor,
      COALESCE(SUM(CASE WHEN DATE(pp.start_dt) BETWEEN ? AND ? THEN COALESCE(ptr.labor, 0) * o.qty ELSE 0 END), 0) AS week_labor,
      COALESCE(SUM(CASE WHEN DATE(pp.start_dt) BETWEEN ? AND ? THEN COALESCE(ptr.labor, 0) * o.qty ELSE 0 END), 0) AS month_labor
    FROM ${TABLE.TB_PROCESS} AS pr
    LEFT JOIN ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS pp 
      ON pr.process_code = pp.process_code
      AND pp.state_code >= ${PERFORMANCE_STATE.작업_시작}
    LEFT JOIN ${TABLE.TB_ORDER} AS o 
      ON pp.order_id = o.id
      AND o.order_state_code >= ${STATE.생산_지시등록}
      AND o.order_state_code < ${STATE.출하_등록}
    LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} AS ptr 
      ON o.product_code = ptr.product_code 
      AND pp.routing_seq = ptr.routing_seq 
      AND pp.process_code = ptr.process_code
    WHERE 1=1 ${processFilter}
    GROUP BY pr.process_code, pr.process_name, pr.daily_capacity
    ORDER BY pr.process_name ASC
  `;

  const queryParams = [todayStr, weekStartStr, weekEndStr, monthStartStr, monthEndStr, ...params];
  const [rows] = await db_query(query, queryParams);

  /* ------------------------------------------------------
     📌 부하율 계산 (각 공정의 daily_capacity 기준)
    ------------------------------------------------------ */
  const items = rows.map((row) => {
    const dailyCapacity = row.daily_capacity || 480; // 기본값 480분
    const weeklyCapacity = dailyCapacity * 5; // 주 5일
    const monthlyCapacity = dailyCapacity * 20; // 월 20일

    const todayRate = dailyCapacity > 0 ? Math.round((row.today_labor / dailyCapacity) * 100) : 0;
    const weekRate = weeklyCapacity > 0 ? Math.round((row.week_labor / weeklyCapacity) * 100) : 0;
    const monthRate = monthlyCapacity > 0 ? Math.round((row.month_labor / monthlyCapacity) * 100) : 0;
    const totalRate = dailyCapacity > 0 ? Math.round((row.total_labor / dailyCapacity) * 100) : 0;

    return {
      ...row,
      daily_capacity: dailyCapacity,
      today_rate: todayRate,
      week_rate: weekRate,
      month_rate: monthRate,
      total_rate: totalRate,
    };
  });

  return res.render("pages/가공생산관리/공정부하율", {
    title: "가공생산관리 - 공정부하율",
    items,
    processList,
    filters: { process_code, filter_keyword, date_type, date_from, date_to },
    state_map: STATE,
    performance_state_map: PERFORMANCE_STATE,
  });
};

/**
 * 설비 부하율 조회 페이지
 * - 각 설비별 총 지시수량, 1일 처리능력, 금일/금주/금월 표준공수 및 부하율 계산
 */
export const renderFacilityLoadRatePage = async (req, res) => {
  const { facility_code, filter_keyword, date_type, date_from, date_to } = req.query;

  /* ------------------------------------------------------
     📌 설비 목록 조회 (콤보박스용)
    ------------------------------------------------------ */
  const [facilityList] = await db_query(`
    SELECT facility_code, facility_name 
    FROM ${TABLE.TB_FACILITY} 
    ORDER BY facility_name ASC
  `);

  /* ------------------------------------------------------
     📌 날짜 계산 (금일, 금주, 금월)
    ------------------------------------------------------ */
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];

  // 금주 시작일 (월요일 기준)
  const weekStart = new Date(today);
  const dayOfWeek = today.getDay();
  weekStart.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  const weekStartStr = weekStart.toISOString().split("T")[0];
  const weekEndStr = todayStr;

  // 금월 시작일
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthStartStr = monthStart.toISOString().split("T")[0];
  const monthEndStr = todayStr;

  /* ------------------------------------------------------
     📌 설비별 부하율 조회 쿼리
     - 모든 설비를 기준으로 LEFT JOIN (부하율 없는 설비도 표시)
     - 작업_시작 이상인 데이터만 집계 (금일/금주/금월 계산용)
    ------------------------------------------------------ */
  // 설비 필터
  const params = [];
  let facilityFilter = "";
  if (facility_code) {
    facilityFilter = " AND f.facility_code = ?";
    params.push(facility_code);
  }

  // 검색어 필터 (설비명)
  if (filter_keyword?.trim()) {
    facilityFilter += ` AND (f.facility_name LIKE ? OR f.facility_code LIKE ?)`;
    const keyword = `%${filter_keyword.trim()}%`;
    params.push(keyword, keyword);
  }

  const query = `
    SELECT 
      f.facility_code,
      f.facility_name,
      f.daily_capacity,
      COUNT(DISTINCT pp.order_id) AS total_order_count,
      COALESCE(SUM(o.qty), 0) AS total_qty,
      COALESCE(SUM(COALESCE(ptr.labor, 0) * o.qty), 0) AS total_labor,
      COALESCE(SUM(CASE WHEN DATE(pp.start_dt) = ? THEN COALESCE(ptr.labor, 0) * o.qty ELSE 0 END), 0) AS today_labor,
      COALESCE(SUM(CASE WHEN DATE(pp.start_dt) BETWEEN ? AND ? THEN COALESCE(ptr.labor, 0) * o.qty ELSE 0 END), 0) AS week_labor,
      COALESCE(SUM(CASE WHEN DATE(pp.start_dt) BETWEEN ? AND ? THEN COALESCE(ptr.labor, 0) * o.qty ELSE 0 END), 0) AS month_labor
    FROM ${TABLE.TB_FACILITY} AS f
    LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} AS ptr 
      ON f.facility_code = ptr.facility_code
    LEFT JOIN ${TABLE.TB_ORDER} AS o
      ON ptr.product_code = o.product_code
      AND o.order_state_code >= ${STATE.생산_지시등록}
      AND o.order_state_code < ${STATE.출하_등록}
    LEFT JOIN ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS pp 
      ON o.id = pp.order_id
      AND ptr.routing_seq = pp.routing_seq
      AND ptr.process_code = pp.process_code
      AND pp.state_code >= ${PERFORMANCE_STATE.작업_시작}
    WHERE 1=1 ${facilityFilter}
    GROUP BY f.facility_code, f.facility_name, f.daily_capacity
    ORDER BY f.facility_name ASC
  `;

  const queryParams = [todayStr, weekStartStr, weekEndStr, monthStartStr, monthEndStr, ...params];
  const [rows] = await db_query(query, queryParams);

  /* ------------------------------------------------------
     📌 부하율 계산 (각 설비의 daily_capacity 기준)
    ------------------------------------------------------ */
  const items = rows.map((row) => {
    const dailyCapacity = row.daily_capacity || 480; // 기본값 480분
    const weeklyCapacity = dailyCapacity * 5; // 주 5일
    const monthlyCapacity = dailyCapacity * 20; // 월 20일

    const todayRate = dailyCapacity > 0 ? Math.round((row.today_labor / dailyCapacity) * 100) : 0;
    const weekRate = weeklyCapacity > 0 ? Math.round((row.week_labor / weeklyCapacity) * 100) : 0;
    const monthRate = monthlyCapacity > 0 ? Math.round((row.month_labor / monthlyCapacity) * 100) : 0;
    const totalRate = dailyCapacity > 0 ? Math.round((row.total_labor / dailyCapacity) * 100) : 0;

    return {
      ...row,
      daily_capacity: dailyCapacity,
      today_rate: todayRate,
      week_rate: weekRate,
      month_rate: monthRate,
      total_rate: totalRate,
    };
  });

  return res.render("pages/가공생산관리/설비부하율", {
    title: "가공생산관리 - 설비부하율",
    items,
    facilityList,
    filters: { facility_code, filter_keyword, date_type, date_from, date_to },
    state_map: STATE,
    performance_state_map: PERFORMANCE_STATE,
  });
};
