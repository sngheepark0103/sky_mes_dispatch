import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import ExcelJS from "exceljs";

let productionInspectionColumnsReady = false;

const ensureProductionInspectionColumns = async () => {
  if (productionInspectionColumnsReady) {
    return;
  }

  const conn = await pool.getConnection();
  try {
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
  } finally {
    conn.release();
  }
};

/**
 * 가공생산지시현황 조회 페이지
 * - STATE: 생산_지시등록(200) ~ 출하_등록(300) 미만
 */
export const renderMachiningPlanListPage = async (req, res) => {
  const { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to, status } = req.query;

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
     📌 Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
    ------------------------------------------------------ */
  if (order_no_list && order_no_list.trim()) {
    const orderNos = order_no_list
      .trim()
      .split(/\s+/)
      .filter((v) => v.length > 0);
    if (orderNos.length > 0) {
      query += ` AND o.id IN (${orderNos.map(() => "?").join(", ")})`;
      params.push(...orderNos);
    }
  }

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

  query += " ORDER BY DATE(o.instruction_dt) DESC, o.id DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/가공생산관리/가공생산지시현황", {
    title: "가공생산관리 - 생산지시현황",
    items: rows,
    filters: { order_no_list, filter_type, filter_keyword, date_type, date_from, date_to, status },
    state_map: STATE,
  });
};

/**
 * 품목별 공정진행현황 조회 페이지
 * - STATE: 생산_지시등록(200) ~ 출하_등록(300) 미만
 * - 각 수주별 공정(라우팅) 진행 상태 표시
 */
export const renderProductProcessStatusPage = async (req, res) => {
  const { order_no_list, filter_type, filter_keyword, process_code, status, urgency, urgency_reason, date_type, date_from, date_to } = req.query;

  // urgency는 배열 또는 단일 값일 수 있음
  const urgencyArray = urgency ? (Array.isArray(urgency) ? urgency : [urgency]) : [];

  /* ------------------------------------------------------
     기본 날짜 설정
     - 최초 페이지 진입 시 수주일 기준으로 최근 1개월만 조회
     - 기간 검색은 최대 3개월까지만 허용
     - date_type 미선택 시 기본값은 order(수주일)
    ------------------------------------------------------ */
  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const today = new Date();
  const oneMonthAgo = new Date(today);
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

  const selectedDateType = date_type || "order";
  const selectedDateTo = date_to || formatDate(today);
  const selectedDateFrom = date_from || formatDate(oneMonthAgo);

  const selectedDateFromObj = new Date(selectedDateFrom);
  const selectedDateToObj = new Date(selectedDateTo);
  const maxDateFromObj = new Date(selectedDateToObj);
  maxDateFromObj.setMonth(maxDateFromObj.getMonth() - 3);

  const queryDateFrom =
    selectedDateFromObj < maxDateFromObj
      ? formatDate(maxDateFromObj)
      : selectedDateFrom;

  const queryDateTo = selectedDateTo;

  /* ------------------------------------------------------
     전체조회 여부 판단
     - 검색 조건이 하나도 없으면 최초 전체조회로 판단
     - 기존 최근 3개월 고정 조건 대신 기본 날짜 조건으로 조회
     - 최초 진입 시 수주일 기준 최근 1개월
     - 사용자가 기간을 선택해도 최대 3개월까지만 조회

     추가 요구사항
     - Order No 다중입력 / 검색유형+검색어 / 공정유형 / 진행상태
       / 긴급도 / 긴급사유 검색 시에는 기간 조건을 적용하지 않음
     - 위 조건으로 검색 시 전체 기간 기준으로 조회되도록 처리
    ------------------------------------------------------ */
  const has_non_date_filter =
    (order_no_list && order_no_list.trim()) ||
    (filter_keyword && filter_keyword.trim()) ||
    (process_code && process_code.trim()) ||
    (status && status.trim()) ||
    urgencyArray.length > 0 ||
    (urgency_reason && urgency_reason.trim());

  const has_date_filter = date_from && date_to;

  const use_date_filter = !has_non_date_filter;

  const has_search_filter =
    has_non_date_filter ||
    has_date_filter;

  /* ------------------------------------------------------
     📌 공정 목록 조회 (공정유형 필터용)
    ------------------------------------------------------ */
  const [processList] = await db_query(`
    SELECT process_code, process_name 
    FROM ${TABLE.TB_PROCESS} 
    ORDER BY process_name ASC
  `);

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
      DATE_FORMAT(o.issue_dt, '%Y-%m-%d') AS issue_dt,
      DATE_FORMAT(o.instruction_dt, '%Y-%m-%d') AS instruction_dt,
      DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS closing_dt,
      DATE_FORMAT(o.shipped_at, '%Y-%m-%d') AS shipped_at,
      o.order_state_code,
      o.urgency AS urgency,
      o.urgency_reason AS urgency_reason,
      pp.routing_seq,
      pp.routing_seq AS oper,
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
      AND IFNULL(pr.process_name, '') != '페이지전환'
  `;
  const params = [];

  /* ------------------------------------------------------
     Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
    ------------------------------------------------------ */
  if (order_no_list && order_no_list.trim()) {
    const orderNos = order_no_list
      .trim()
      .split(/\s+/)
      .filter((v) => v.length > 0);
    if (orderNos.length > 0) {
      query += ` AND o.id IN (${orderNos.map(() => "?").join(", ")})`;
      params.push(...orderNos);
    }
  }

  /* ------------------------------------------------------
     📌 검색유형 필터
    ------------------------------------------------------ */
  if (filter_type && filter_keyword?.trim()) {
    const keyword = filter_keyword.trim();

    switch (filter_type) {
      case "product_code":
        query += " AND o.product_code LIKE ?";
        params.push(`%${keyword}%`);
        break;

      case "order_id":
        query += " AND o.id LIKE ?";
        params.push(`%${keyword}%`);
        break;

      case "product_name":
        query += " AND p.product_name LIKE ?";
        params.push(`%${keyword}%`);
        break;
    }
  }

  /* ------------------------------------------------------
     📌 진행상태 필터
     - wait: 모든 공정이 작업_대기 상태
     - run: 하나 이상의 공정이 작업_시작 상태
     - done: 모든 공정이 완료 상태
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

  /* ------------------------------------------------------
     📌 긴급도 필터 (체크박스 다중선택)
    ------------------------------------------------------ */
  if (urgencyArray.length > 0) {
    query += ` AND o.urgency IN (${urgencyArray.map(() => "?").join(", ")})`;
    params.push(...urgencyArray);
  }

  /* ------------------------------------------------------
     📌 긴급사유 필터
    ------------------------------------------------------ */
  if (urgency_reason?.trim()) {
    query += " AND o.urgency_reason LIKE ?";
    params.push(`%${urgency_reason.trim()}%`);
  }

  /* ------------------------------------------------------
     날짜 필터
     - 최초 진입 시에도 자동 적용됨
     - order: 수주일 issue_dt 기준
     - delivery: 납기일 closing_dt 기준
     - shipment: 출하일 shipped_at 기준
     - 조회 가능 기간은 최대 3개월

     추가 요구사항
     - Order No 다중입력 / 검색어 / 공정유형 / 진행상태
       / 긴급도 / 긴급사유 검색 시에는 날짜 조건을 붙이지 않음
     - 날짜 조건을 붙이지 않으면 DB 전체 기간 기준으로 검색됨
    ------------------------------------------------------ */
  if (use_date_filter) {
    if (selectedDateType === "order") {
      query += ` AND DATE(o.issue_dt) BETWEEN ? AND ?`;
      params.push(queryDateFrom, queryDateTo);
    } else if (selectedDateType === "delivery") {
      query += ` AND DATE(o.closing_dt) BETWEEN ? AND ?`;
      params.push(queryDateFrom, queryDateTo);
    } else if (selectedDateType === "shipment") {
      query += ` AND DATE(o.shipped_at) BETWEEN ? AND ?`;
      params.push(queryDateFrom, queryDateTo);
    }
  }

  query += " ORDER BY o.instruction_dt DESC, o.id DESC, pp.routing_seq ASC";

  const [rows] = await db_query(query, params);

  /* ------------------------------------------------------
     데이터 그룹핑 (order_id 기준)
    ------------------------------------------------------ */
  const orderMap = new Map();
  for (const row of rows) {
    if (!orderMap.has(row.order_id)) {
      orderMap.set(row.order_id, {
        order_id: row.order_id,
        product_code: row.product_code,
        product_name: row.product_name,
        qty: row.qty,
        issue_dt: row.issue_dt,
        instruction_dt: row.instruction_dt,
        closing_dt: row.closing_dt,
        shipped_at: row.shipped_at,
        order_state_code: row.order_state_code,
        urgency: row.urgency,
        urgency_reason: row.urgency_reason,
        processes: [],
      });
    }
    if (row.routing_seq) {
      orderMap.get(row.order_id).processes.push({
        routing_seq: row.routing_seq,
        oper: row.oper,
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

  /* ------------------------------------------------------
     📌 공정유형 필터 (orderMap 기준 필터링)
     - 해당 order의 processes 배열에 선택한 process_code가 존재하면 출력
    ------------------------------------------------------ */
  const filteredItems = process_code
    ? items.filter((item) => item.processes.some((proc) => proc.process_code === process_code))
    : items;

  return res.render("pages/가공생산관리/품목별공정진행현황", {
    title: "가공생산관리 - 품목별공정진행현황",
    items: filteredItems,
    processList,
    filters: {
      order_no_list,
      filter_type,
      filter_keyword,
      process_code,
      status,
      urgency: urgencyArray,
      urgency_reason,
      date_type: selectedDateType,

      /*
       * 추가 요구사항
       * - 비날짜 검색조건이 있으면 실제 조회는 전체기간으로 수행됨
       * - 화면에는 기존 입력 날짜값을 유지해서 표시 가능하도록 selectedDateFrom/selectedDateTo 전달
       * - EJS에서 is_date_disabled 값으로 날짜유형/기간 disabled 처리
       */
      date_from: use_date_filter ? queryDateFrom : selectedDateFrom,
      date_to: use_date_filter ? queryDateTo : selectedDateTo,
      is_date_disabled: has_non_date_filter,

      is_recent_default: !has_search_filter,
      is_date_limited: use_date_filter && selectedDateFrom !== queryDateFrom,
    },
    state_map: STATE,
    performance_state_map: PERFORMANCE_STATE,
  });
};

/**
 * 품목별 공정진행현황 상세 공정 이력 조회
 * - Order No 클릭 시 해당 수주의 공정 이력만 별도 조회
 * - EJS에서 전체 items 데이터를 JSON.stringify 하지 않기 위한 API
 */
export const getProductProcessStatusDetail = async (req, res) => {
  const { order_id } = req.query;

  if (!order_id) {
    return res.status(400).json({
      items: [],
    });
  }

  await ensureProductionInspectionColumns();

  const [rows] = await db_query(
    `
    SELECT
      pp.routing_seq,
      pp.process_code,
      pr.process_name,
      IFNULL(NULLIF(pp.conductivity_test, ''), '-') AS conductivity_test,
      IFNULL(NULLIF(pp.hardness_test, ''), '-') AS hardness_test,
      DATE_FORMAT(pp.start_dt, '%Y-%m-%d %H:%i') AS start_time,
      DATE_FORMAT(pp.end_dt, '%Y-%m-%d %H:%i') AS end_time,
      u.user_name AS worker_name
    FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS pp
    LEFT JOIN ${TABLE.TB_PROCESS} AS pr
      ON pp.process_code = pr.process_code
    LEFT JOIN ${TABLE.TB_USER_INFO} AS u
      ON pp.worker_user_id = u.user_id
    WHERE pp.order_id = ?
      AND IFNULL(pr.process_name, '') != '페이지전환'
      AND NOT EXISTS (
        SELECT 1
        FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS newer
        WHERE newer.order_id = pp.order_id
          AND newer.routing_seq = pp.routing_seq
          AND (
            COALESCE(newer.end_dt, newer.updated_at, newer.created_at) > COALESCE(pp.end_dt, pp.updated_at, pp.created_at)
            OR (
              COALESCE(newer.end_dt, newer.updated_at, newer.created_at) = COALESCE(pp.end_dt, pp.updated_at, pp.created_at)
              AND newer.id > pp.id
            )
          )
      )
    ORDER BY pp.routing_seq ASC
    `,
    [order_id]
  );

  return res.json({
    items: rows,
  });
};

/**
 * 공정별 진행현황 조회 페이지
 * - 특정 공정을 선택하면 해당 공정에 해당하는 수주들의 진행 상태 표시
 */
export const renderProcessStatusPage = async ( req, res ) => {
    const {
        order_no_list,
        process_name,
        process_code,
        filter_type,
        filter_keyword,
        date_type,
        date_from,
        date_to
    } = req.query;

    /* ------------------------------------------------------
       - 최초 진입: 지시일 기준 최근 1개월
       - 날짜 조회: 최대 3개월
       - Order No / 공정검색 / 검색어 사용 시 날짜조건 미적용
    ------------------------------------------------------ */
    const formatDate = ( date ) => {
        const year = date.getFullYear();
        const month = String( date.getMonth() + 1 ).padStart( 2, "0" );
        const day = String( date.getDate() ).padStart( 2, "0" );

        return `${year}-${month}-${day}`;
    };

    const today = new Date();
    const one_month_ago = new Date( today );
    one_month_ago.setMonth( one_month_ago.getMonth() - 1 );

    const selected_date_type = date_type || "instruction";
    const selected_date_to = date_to || formatDate( today );
    const selected_date_from = date_from || formatDate( one_month_ago );

    const selected_date_from_obj = new Date( selected_date_from );
    const selected_date_to_obj = new Date( selected_date_to );
    const max_date_from_obj = new Date( selected_date_to_obj );

    max_date_from_obj.setMonth( max_date_from_obj.getMonth() - 3 );

    const query_date_from =
        selected_date_from_obj < max_date_from_obj
            ? formatDate( max_date_from_obj )
            : selected_date_from;

    const query_date_to = selected_date_to;

    const has_non_date_filter =
        ( order_no_list && order_no_list.trim() ) ||
        ( process_name && process_name.trim() ) ||
        ( filter_keyword && filter_keyword.trim() );

    const has_date_filter =
        date_from &&
        date_to;

    const use_date_filter = !has_non_date_filter;

    const has_search_filter =
        has_non_date_filter ||
        has_date_filter;

    /* ------------------------------------------------------
       공정 목록 조회
    ------------------------------------------------------ */
    const [process_list] = await db_query(
        `
        SELECT process_code, process_name
        FROM ${TABLE.TB_PROCESS}
        ORDER BY process_name ASC
        `,
        []
    );

    const selectedProcess = null;

    const where_clauses = [
        `o.order_state_code >= ${STATE.생산_지시등록}`,
        `o.order_state_code < ${STATE.출하_등록}`
    ];

    const params = [];

    if ( process_name && process_name.trim() ) {
        where_clauses.push( `pr.process_name LIKE ?` );
        params.push( `%${process_name.trim()}%` );
    }

    if ( order_no_list && order_no_list.trim() ) {
        const order_nos = order_no_list
            .trim()
            .split( /\s+/ )
            .filter( ( item ) => item.length > 0 );

        if ( order_nos.length > 0 ) {
            where_clauses.push( `o.id IN (${order_nos.map( () => "?" ).join( ", " )})` );
            params.push( ...order_nos );
        }
    }

    if ( filter_type && filter_keyword?.trim() ) {
        const keyword = `%${filter_keyword.trim()}%`;

        switch ( filter_type ) {
            case "product_code":
                where_clauses.push( `o.product_code LIKE ?` );
                params.push( keyword );
                break;

            case "order_id":
                where_clauses.push( `o.id LIKE ?` );
                params.push( keyword );
                break;

            case "product_name":
                where_clauses.push( `p.product_name LIKE ?` );
                params.push( keyword );
                break;
        }
    }

    /* ------------------------------------------------------
       - 비날짜 검색조건이 없을 때만 날짜조건 적용
    ------------------------------------------------------ */
    if ( use_date_filter ) {
        if ( selected_date_type === "instruction" ) {
            where_clauses.push( `DATE(o.instruction_dt) BETWEEN ? AND ?` );
            params.push( query_date_from, query_date_to );
        } else if ( selected_date_type === "closing" ) {
            where_clauses.push( `DATE(o.closing_dt) BETWEEN ? AND ?` );
            params.push( query_date_from, query_date_to );
        }
    }

    const where_sql = `WHERE ${where_clauses.join( " AND " )}`;

    /* ------------------------------------------------------
       기본 쿼리
    ------------------------------------------------------ */
    const query = `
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
            ON o.product_code = ptr.product_code
            AND pp.routing_seq = ptr.routing_seq
            AND ptr.rev_used = 1
        ${where_sql}
        ORDER BY pp.state_code ASC, o.urgency ASC, o.closing_dt ASC, o.id ASC
    `;

    const [ rows ] = await db_query( query, params );

    /* ------------------------------------------------------
       상세 공정 이력
    ------------------------------------------------------ */
    const order_id_list = [
        ...new Set(
            rows
                .map( ( item ) => item.order_id )
                .filter( Boolean )
        )
    ];

    let detail_process_map = {};

    if ( order_id_list.length > 0 ) {
        const detail_query = `
            SELECT
                pp.order_id,
                pp.routing_seq,
                pr.process_name,
                DATE_FORMAT( pp.start_dt, '%Y-%m-%d %H:%i' ) AS start_dt,
                DATE_FORMAT( pp.end_dt, '%Y-%m-%d %H:%i' ) AS end_dt,
                u.user_name AS worker_name
            FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} AS pp
            LEFT JOIN ${TABLE.TB_PROCESS} AS pr
                ON pp.process_code = pr.process_code
            LEFT JOIN ${TABLE.TB_USER_INFO} AS u
                ON pp.worker_user_id = u.user_id
            WHERE pp.order_id IN (${order_id_list.map( () => "?" ).join( ", " )})
            ORDER BY pp.order_id ASC, pp.routing_seq ASC
        `;

        const [ detail_rows ] = await db_query( detail_query, order_id_list );

        detail_process_map = detail_rows.reduce( ( acc, row ) => {
            if ( !acc[ row.order_id ] ) {
                acc[ row.order_id ] = [];
            }

            acc[ row.order_id ].push( {
                routing_seq: row.routing_seq,
                process_name: row.process_name || "-",
                start_dt: row.start_dt || "-",
                end_dt: row.end_dt || "-",
                worker_name: row.worker_name || "-"
            } );

            return acc;
        }, {} );
    }

    return res.render("pages/가공생산관리/공정별진행현황", {
        title: "가공생산관리 - 공정별진행현황",
        items: rows,
        processList: process_list,
        selectedProcess,
        detail_process_map,
        filters: {
            order_no_list,
            process_name,
            process_code,
            filter_type,
            filter_keyword,
            date_type: selected_date_type,
            date_from: use_date_filter ? query_date_from : selected_date_from,
            date_to: use_date_filter ? query_date_to : selected_date_to,

            /* 추가 요구사항: EJS 날짜 disabled 처리용 */
            is_date_disabled: has_non_date_filter,
            is_recent_default: !has_search_filter,
            is_date_limited: use_date_filter && selected_date_from !== query_date_from
        },
        state_map: STATE,
        performance_state_map: PERFORMANCE_STATE,
    });
};



/**
 * 공정별 생산매출통계 조회 페이지
 */

export const renderProcessSalesStatPage = async (req, res) => {
  const { process_code, date_type = "instruction", date_from, date_to } = req.query;

  /* ------------------------------------------------------
     📌 공정 목록 (콤보박스)
  ------------------------------------------------------ */
  const [processList] = await db_query(`
    SELECT process_code, process_name
    FROM ${TABLE.TB_PROCESS}
    ORDER BY process_name ASC
  `);

  /* ------------------------------------------------------
     📌 공정별 생산·매출 통계 (최종 로직)
     - 작업중(20)
     - 첫 공정(이전 공정 없음)
     - 작업대기 + 이전공정 상태 (90,91,92)
  ------------------------------------------------------ */
  let query = `
    SELECT
      cur.process_code,
      pr.process_name,

      COUNT(DISTINCT o.id)        AS order_count,
      SUM(o.qty)                  AS qty_sum,
      SUM(o.qty * p.cost)         AS sales

    FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} cur

    /* 🔑 이전 공정 */
    LEFT JOIN ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} prev
      ON prev.order_id = cur.order_id
     AND prev.routing_seq = (
        SELECT MAX(p.routing_seq)
        FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} p
        WHERE p.order_id = cur.order_id
          AND p.routing_seq < cur.routing_seq
     )

    INNER JOIN ${TABLE.TB_ORDER} o
      ON cur.order_id = o.id

    LEFT JOIN ${TABLE.TB_PRODUCT} p
      ON o.product_code = p.product_code

    LEFT JOIN ${TABLE.TB_PROCESS} pr
      ON cur.process_code = pr.process_code

    WHERE 1=1
      AND o.order_state_code >= ${STATE.생산_지시등록}
      AND o.order_state_code < ${STATE.출하_등록}
      AND cur.process_code != '페이지전환'

      /* 🔥 핵심 상태 조건 (최종) */
      AND (
            -- 1️⃣ 작업중
            cur.state_code = 20

         OR -- 2️⃣ 첫 번째 공정 (이전 공정 없음)
            (
              cur.state_code = 10
              AND prev.id IS NULL
            )

         OR -- 3️⃣ 작업대기 + 이전 공정 완료계열
            (
              cur.state_code = 10
              AND prev.state_code IN (90, 91, 92)
            )
      )
  `;

  const params = [];

  /* ------------------------------------------------------
     📌 공정 필터
  ------------------------------------------------------ */
  if (process_code) {
    query += ` AND cur.process_code = ?`;
    params.push(process_code);
  }

  /* ------------------------------------------------------
     📌 기간 필터
  ------------------------------------------------------ */
  if (date_from && date_to) {
    if (date_type === "instruction") {
      query += ` AND DATE(o.instruction_dt) BETWEEN ? AND ?`;
    } else if (date_type === "closing") {
      query += ` AND DATE(o.closing_dt) BETWEEN ? AND ?`;
    }
    params.push(date_from, date_to);
  }

  /* ------------------------------------------------------
     📌 공정 기준 집계
  ------------------------------------------------------ */
  query += `
    GROUP BY cur.process_code, pr.process_name
    ORDER BY pr.process_name ASC
  `;

  // console.log(query);

  /* ------------------------------------------------------
     📌 실행
  ------------------------------------------------------ */
  const [statList] = await db_query(query, params);

  /* ------------------------------------------------------
     📌 렌더링
  ------------------------------------------------------ */
  return res.render("pages/가공생산관리/공정별생산매출통계", {
    title: "가공생산관리 - 공정별 생산·매출 통계",
    processList,
    statList,
    filters: {
      process_code,
      date_type,
      date_from,
      date_to,
    },
  });
};

/**
 * 설비 부하율 조회 페이지
 * - 가용공수(H): tb_facility_daily_capacity.work_hours 합계
 * - 합산표준공수(H): 선택 기간 내 대상 수주의 tb_product_routing.labor 합계 / 60
 * - 부하율 = ( 합산표준공수 / 가용공수 ) * 100
 */
export const renderFacilityLoadRatePage = async (req, res) => {
  const { facility_code, date_from, date_to } = req.query;

  /* ------------------------------------------------------
     📌 기본 날짜 설정 (오늘 ~ 일주일 후)
    ------------------------------------------------------ */
  const today = new Date();
  const nextWeek = new Date();
  nextWeek.setDate(today.getDate() + 7);

  const formatDate = (d) => d.toISOString().split("T")[0];
  const dateFromValue = date_from || formatDate(today);
  const dateToValue = date_to || formatDate(nextWeek);

  /* ------------------------------------------------------
     📌 설비 목록 조회 (콤보박스용)
    ------------------------------------------------------ */
  const [facilityList] = await db_query(`
    SELECT facility_code, facility_name 
    FROM ${TABLE.TB_FACILITY} 
    ORDER BY facility_name ASC
  `);

  /* ------------------------------------------------------
     📌 설비별 부하율 계산
     - 합산표준공수: tb_facility_daily_capacity의 work_hours 합계 (선택 기간)
     - 가용공수: tb_product_routing.labor 합계 (작업_대기, 작업_시작, 작업_일시정지 상태)
     - 부하율 = (가용공수 / 합산표준공수) * 100
    ------------------------------------------------------ */
  const params = [dateFromValue, dateToValue,dateFromValue,dateToValue];
  let facilityFilter = "";
  if (facility_code) {
    facilityFilter = " AND f.facility_code = ?";
    params.push(facility_code);
  }

  const query = `
    SELECT 
      f.facility_code,
      f.facility_name,
      COALESCE(cap.total_capacity_hours, 0) AS total_capacity_hours,
      COALESCE(labor.total_labor_hours, 0) AS total_labor_hours
    FROM ${TABLE.TB_FACILITY} AS f
    
    /* 합산표준공수: 선택 기간 내 tb_facility_daily_capacity의 work_hours 합계 */
    LEFT JOIN (
      SELECT 
        facility_code,
        SUM(work_hours) AS total_capacity_hours
      FROM ${TABLE.TB_FACILITY_DAILY_CAPACITY}
      WHERE work_date BETWEEN ? AND ?
      GROUP BY facility_code
    ) AS cap ON f.facility_code = cap.facility_code
    
    /* 가용공수: 작업_대기(10), 작업_시작(20), 작업_일시정지(50) 상태의 labor 합계 */
    LEFT JOIN (
      SELECT 
        ptr.facility_code,
        SUM(COALESCE(ptr.labor, 0)) / 60.0 AS total_labor_hours
      FROM ${TABLE.TB_PRODUCT_ROUTING} AS ptr
      INNER JOIN ${TABLE.TB_ORDER} AS o
        ON ptr.product_code = o.product_code
      WHERE o.order_state_code >= ${STATE.생산_지시등록} AND o.order_state_code < ${STATE.생산_공정완료}
        AND ptr.rev_used = 1
        AND DATE(o.instruction_dt) BETWEEN ? AND ?
      GROUP BY ptr.facility_code
    ) AS labor ON f.facility_code = labor.facility_code
    
    WHERE 1=1 ${facilityFilter}
    ORDER BY f.facility_name ASC
  `;

  const [rows] = await db_query(query, params);

  /* ------------------------------------------------------
     📌 부하율 계산 (가용공수 / 합산표준공수 * 100)
    ------------------------------------------------------ */
  const items = rows.map((row) => {
    const totalCapacity = row.total_capacity_hours || 0;
    const totalLabor = row.total_labor_hours || 0;

    // 부하율 계산: 합산표준공수가 0이면 부하율 0
    const loadRate = totalCapacity > 0 ? Math.round((totalLabor / totalCapacity) * 100) : 0;

    return {
      ...row,
      load_rate: loadRate,
    };
  });

  return res.render("pages/가공생산관리/설비부하율", {
    title: "가공생산관리 - 설비부하율",
    items,
    facilityList,
    filters: { facility_code, date_from: dateFromValue, date_to: dateToValue },
    state_map: STATE,
    performance_state_map: PERFORMANCE_STATE,
  });
};

/**
 * 생산공정별진행현황 전체 데이터 엑셀 다운로드
 */
export const downloadProcessStatusExcel = async ( req, res ) => {
    const query = `
        SELECT
            o.id AS order_id,
            o.product_code,
            p.product_name,
            o.qty,
            pp.process_code,
            pr.process_name,
            pp.routing_seq,
            pp.state_code AS performance_state,
            u.user_name AS worker_name,
            ptr.labor,
            o.urgency,
            o.urgency_reason,
            DATE_FORMAT(o.instruction_dt, '%Y-%m-%d') AS instruction_dt,
            DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS closing_dt,
            DATE_FORMAT(pp.start_dt, '%Y-%m-%d %H:%i') AS start_dt,
            DATE_FORMAT(pp.end_dt, '%Y-%m-%d %H:%i') AS end_dt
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
            ON o.product_code = ptr.product_code
            AND pp.routing_seq = ptr.routing_seq
            AND ptr.rev_used = 1
        WHERE o.order_state_code >= ${STATE.생산_지시등록}
            AND o.order_state_code < ${STATE.출하_등록}
        ORDER BY pp.state_code ASC, o.urgency ASC, o.closing_dt ASC, o.id ASC
    `;

    const [ rows ] = await db_query( query, [] );

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet( "공정별진행현황" );

    worksheet.columns = [
        { header: "Order no", key: "order_id", width: 15 },
        { header: "Part no", key: "product_code", width: 20 },
        { header: "Part name", key: "product_name", width: 30 },
        { header: "수량", key: "qty", width: 10 },
        { header: "공정코드", key: "process_code", width: 15 },
        { header: "공정명", key: "process_name", width: 25 },
        { header: "공정순서", key: "routing_seq", width: 10 },
        { header: "상태", key: "performance_state_text", width: 15 },
        { header: "작업자", key: "worker_name", width: 15 },
        { header: "표준공수(분)", key: "labor", width: 15 },
        { header: "긴급도", key: "urgency", width: 10 },
        { header: "긴급사유", key: "urgency_reason", width: 30 },
        { header: "지시일", key: "instruction_dt", width: 15 },
        { header: "납기일", key: "closing_dt", width: 15 },
        { header: "작업시작", key: "start_dt", width: 20 },
        { header: "작업종료", key: "end_dt", width: 20 }
    ];

    const getStateText = ( state_code ) => {
        if ( state_code === PERFORMANCE_STATE.작업_대기 ) {
            return "대기";
        }

        if ( state_code === PERFORMANCE_STATE.작업_대기_외주 ) {
            return "대기(외주)";
        }

        if ( state_code === PERFORMANCE_STATE.작업_시작 ) {
            return "작업중";
        }

        if ( state_code === PERFORMANCE_STATE.작업_시작_외주반출 ) {
            return "반출완료";
        }

        if ( state_code === PERFORMANCE_STATE.작업_일시정지 ) {
            return "일시정지";
        }

        if ( state_code === PERFORMANCE_STATE.작업_완료 ) {
            return "완료";
        }

        if ( state_code === PERFORMANCE_STATE.작업_완료_외주반입 ) {
            return "반입완료";
        }

        if ( state_code === PERFORMANCE_STATE.작업_강제완료 ) {
            return "강제완료";
        }

        return state_code || "-";
    };

    rows.forEach( ( item ) => {
        worksheet.addRow( {
            order_id: item.order_id,
            product_code: item.product_code,
            product_name: item.product_name,
            qty: item.qty,
            process_code: item.process_code,
            process_name: item.process_name,
            routing_seq: item.routing_seq,
            performance_state_text: getStateText( item.performance_state ),
            worker_name: item.worker_name || "-",
            labor: item.labor || "-",
            urgency: item.urgency ? `Lv${item.urgency}` : "-",
            urgency_reason: item.urgency_reason || "-",
            instruction_dt: item.instruction_dt || "-",
            closing_dt: item.closing_dt || "-",
            start_dt: item.start_dt || "-",
            end_dt: item.end_dt || "-"
        } );
    } );

    worksheet.getRow( 1 ).height = 24;

    worksheet.getRow( 1 ).eachCell( ( cell ) => {
        cell.font = {
            bold: true,
            color: {
                argb: "FFFFFFFF"
            }
        };

        cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
                argb: "4472C4"
            }
        };

        cell.alignment = {
            vertical: "middle",
            horizontal: "center"
        };

        cell.border = {
            top: {
                style: "thin"
            },
            left: {
                style: "thin"
            },
            bottom: {
                style: "thin"
            },
            right: {
                style: "thin"
            }
        };
    } );

    worksheet.eachRow( ( row, row_number ) => {
        if ( row_number > 1 ) {
            row.height = 20;
        }

        row.eachCell( ( cell ) => {
            cell.border = {
                top: {
                    style: "thin"
                },
                left: {
                    style: "thin"
                },
                bottom: {
                    style: "thin"
                },
                right: {
                    style: "thin"
                }
            };

            cell.alignment = {
                vertical: "middle",
                horizontal: "center"
            };
        } );
    } );

    worksheet.autoFilter = {
        from: "A1",
        to: "P1"
    };

    worksheet.views = [
        {
            state: "frozen",
            ySplit: 1
        }
    ];

    const file_name = encodeURIComponent( "생산공정별진행현황_전체데이터.xlsx" );

    res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${file_name}`
    );

    await workbook.xlsx.write( res );
    res.end();
};
