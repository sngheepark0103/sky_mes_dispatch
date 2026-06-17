import { STATE, TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

export const renderShipPage = async (req, res) => {
  const { order_no_list, filter_type, filter_keyword, filter_state, date_type, date_from, date_to } = req.query;

  let query = `
    SELECT
        o.id,
        o.order_state_code,
        o.product_code,
        o.customer_code,
        o.issue_user_id,
        o.issue_dt,
        o.instruction_dt,
        o.closing_dt,
        o.qty AS order_qty,

        p.product_name,
        c.customer_name,
        u.user_name AS issue_user_name,

        IFNULL( d.total_defect_qty, 0 ) AS defect_qty,
        GREATEST( o.qty - IFNULL( d.total_defect_qty, 0 ), 0 ) AS shipment_qty

    FROM ${TABLE.TB_ORDER} o

    LEFT JOIN (
        SELECT
            order_id,
            SUM( IFNULL( defect_qty, 0 ) ) AS total_defect_qty
        FROM ${TABLE.TB_ORDER_DEFECT_HISTORY}
        GROUP BY order_id
    ) d
        ON o.id = d.order_id

    LEFT JOIN ${TABLE.TB_PRODUCT} p
        ON o.product_code = p.product_code
    LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c
        ON o.customer_code = c.customer_code
    LEFT JOIN ${TABLE.TB_USER_INFO} u
        ON o.issue_user_id = u.user_id
    WHERE o.order_state_code >= ${STATE.생산_지시등록}
    AND o.order_state_code < ${STATE.출하_마감_등록}
`;


  const params = [];

  /* ------------------------------------------------------
     추가 요구사항
     - 최초 페이지 진입 시 날짜유형은 수주일(order) 기본값
     - 최초 페이지 진입 시 최근 1개월 기준 조회
     - 날짜 조회는 최대 3개월까지만 허용
     - Order No 다중입력 / 검색어 / 진행상태 검색 시 날짜 조건 미적용
     - 위 검색조건 사용 시 EJS에서 날짜유형/기간 disabled 처리용 값 전달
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
     추가 요구사항
     - 비날짜 검색조건 판단
     - 해당 조건이 있으면 날짜 필터를 사용하지 않고 전체 기간에서 조회
    ------------------------------------------------------ */
  const has_non_date_filter =
    (order_no_list && order_no_list.trim()) ||
    (filter_keyword && filter_keyword.trim()) ||
    (filter_state && String(filter_state).trim());

  const has_date_filter = date_from && date_to;

  const use_date_filter = !has_non_date_filter;

  const has_search_filter =
    has_non_date_filter ||
    has_date_filter;

  /* ------------------------------------------------------
     기존 최초 전체조회 제한 로직 대체
     - 기존: 검색조건 없으면 최근 3개월
     - 변경: 검색조건 없으면 수주일 기준 최근 1개월
     - 날짜만 검색 시 최대 3개월 보정
    ------------------------------------------------------ */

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

  // 검색 필터
  if (filter_type && filter_keyword?.trim()) {
    const keyword = filter_keyword.trim();

    switch (filter_type) {
      case "part_no":
        query += " AND o.product_code LIKE ?";
        params.push(`%${keyword}%`);
        break;
      case "product_name":
        query += " AND p.product_name LIKE ?";
        params.push(`%${keyword}%`);
        break;
      case "customer_name":
        query += " AND c.customer_name LIKE ?";
        params.push(`%${keyword}%`);
        break;
    }
  }
  // 진행상태 필터
  if (filter_state) {
    if (filter_state === "ing") {
      // 작업중: 공정시작 이상, 공정완료 미만
      query += ` AND o.order_state_code >= ${STATE.생산_공정시작} AND o.order_state_code < ${STATE.생산_공정완료}`;
    } else {
      query += " AND o.order_state_code = ?";
      params.push(filter_state);
    }
  }

  /* ------------------------------------------------------
     추가 요구사항
     - 날짜 필터는 비날짜 검색조건이 없을 때만 적용
     - 최초 진입: selectedDateType = order, 최근 1개월
     - 날짜 조회: 최대 3개월까지만 queryDateFrom으로 보정
    ------------------------------------------------------ */
  if (use_date_filter) {
    if (selectedDateType === "order") {
      query += " AND DATE(o.issue_dt) BETWEEN ? AND ?";
      params.push(queryDateFrom, queryDateTo);
    } else if (selectedDateType === "shipment_order") {
      query += " AND DATE(o.instruction_dt) BETWEEN ? AND ?";
      params.push(queryDateFrom, queryDateTo);
    } else if (selectedDateType === "delivery") {
      query += " AND DATE(o.closing_dt) BETWEEN ? AND ?";
      params.push(queryDateFrom, queryDateTo);
    }
  }

  query += " ORDER BY o.created_at DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/출하관리/출하등록", {
    title: "출하관리 - 출하등록",
    items: rows,
    filters: {
      order_no_list,
      filter_type,
      filter_keyword,
      filter_state,
      date_type: selectedDateType,
      date_from: use_date_filter ? queryDateFrom : selectedDateFrom,
      date_to: use_date_filter ? queryDateTo : selectedDateTo,

      /* 추가 요구사항: EJS에서 날짜유형/기간 disabled 처리용 */
      is_date_disabled: has_non_date_filter,
      is_recent_default: !has_search_filter,
      is_date_limited: use_date_filter && selectedDateFrom !== queryDateFrom,
    },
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

      /* ------------------------------------------------------
         📌 재고 차감 처리: tb_product_stock에서 order_id로 조회하여 차감
        ------------------------------------------------------ */
      const [stocks] = await conn.query(
        `SELECT id, current_qty
         FROM ${TABLE.TB_PRODUCT_STOCK}
         WHERE order_id = ? AND current_qty > 0`,
        [order_id_str]
      );

      for (const stock of stocks) {
        const outQty = stock.current_qty;

        // 재고 차감 (현재 수량을 0으로)
        await conn.query(
          `UPDATE ${TABLE.TB_PRODUCT_STOCK}
           SET current_qty = 0,
               updated_at = NOW(),
               updated_user_id = ?
           WHERE id = ?`,
          [req.user?.id ?? "system", stock.id]
        );

        // 출고 이력 기록
        await conn.query(
          `INSERT INTO ${TABLE.TB_PRODUCT_STOCK_OUT_HISTORY}
           (stock_id, assm_order_id, out_qty, out_dt, remark, created_user_id)
           VALUES (?, NULL, ?, ?, ?, ?)`,
          [stock.id, outQty, shipment_date, `출하 등록 시 자동 출고 (Order: ${order_id_str})`, req.user?.id ?? "system"]
        );
      }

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

/**
 * 출하 현황 조회 페이지
 */
export const renderShipListPage = async (req, res) => {
    const { order_no_list, filter_type, filter_keyword, filter_state, date_type, date_from, date_to } = req.query;

    let query = `
        SELECT 
            o.*,
            p.product_name,
            c.customer_name,
            u.user_name AS issue_user_name,
            IFNULL( d.total_defect_qty, 0 ) AS defect_qty,
            GREATEST( o.qty - IFNULL( d.total_defect_qty, 0 ), 0 ) AS shipment_qty
        FROM ${TABLE.TB_ORDER} o
        LEFT JOIN (
            SELECT
                order_id,
                SUM( IFNULL( defect_qty, 0 ) ) AS total_defect_qty
            FROM ${TABLE.TB_ORDER_DEFECT_HISTORY}
            GROUP BY order_id
        ) d
            ON o.id = d.order_id
        LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
        LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
        WHERE o.order_state_code >= ${STATE.출하_등록}
          AND o.order_state_code <= ${STATE.출하_마감_등록}
    `;

    const params = [];

    /* ------------------------------------------------------
       추가 요구사항
       - 최초 페이지 진입 시 날짜유형은 수주일(order) 기본값
       - 최초 페이지 진입 시 최근 1개월 기준 조회
       - 날짜 조회는 최대 3개월까지만 허용
       - Order No 다중입력 / 검색어 / 진행상태 검색 시 날짜 조건 미적용
       - 위 검색조건 사용 시 EJS에서 날짜유형/기간 disabled 처리용 값 전달
    ------------------------------------------------------ */
    const formatDate = ( date ) => {
        const year = date.getFullYear();
        const month = String( date.getMonth() + 1 ).padStart( 2, "0" );
        const day = String( date.getDate() ).padStart( 2, "0" );

        return `${year}-${month}-${day}`;
    };

    const today = new Date();
    const oneMonthAgo = new Date( today );
    oneMonthAgo.setMonth( oneMonthAgo.getMonth() - 1 );

    const selectedDateType = date_type || "order";
    const selectedDateTo = date_to || formatDate( today );
    const selectedDateFrom = date_from || formatDate( oneMonthAgo );

    const selectedDateFromObj = new Date( selectedDateFrom );
    const selectedDateToObj = new Date( selectedDateTo );
    const maxDateFromObj = new Date( selectedDateToObj );

    maxDateFromObj.setMonth( maxDateFromObj.getMonth() - 3 );

    const queryDateFrom =
        selectedDateFromObj < maxDateFromObj
            ? formatDate( maxDateFromObj )
            : selectedDateFrom;

    const queryDateTo = selectedDateTo;

    /* ------------------------------------------------------
       추가 요구사항
       - 비날짜 검색조건 판단
       - 해당 조건이 있으면 날짜 필터를 사용하지 않고 전체 기간에서 조회
    ------------------------------------------------------ */
    const has_non_date_filter =
        ( order_no_list && order_no_list.trim() ) ||
        ( filter_keyword && filter_keyword.trim() ) ||
        ( filter_state && String( filter_state ).trim() );

    const has_date_filter = date_from && date_to;
    const use_date_filter = !has_non_date_filter;

    const has_search_filter =
        has_non_date_filter ||
        has_date_filter;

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

  // 검색 필터
  if (filter_type && filter_keyword?.trim()) {
        const keyword = filter_keyword.trim();

    switch (filter_type) {
            case "part_no":
                query += " AND o.product_code LIKE ?";
        params.push(`%${keyword}%`);
                break;
            case "product_name":
                query += " AND p.product_name LIKE ?";
        params.push(`%${keyword}%`);
                break;
            case "customer_name":
                query += " AND c.customer_name LIKE ?";
        params.push(`%${keyword}%`);
                break;
        }
    }

  // 진행상태 필터
  if (filter_state) {
    if (filter_state === "UN_CLOSED") {
      // 미마감: 출하등록 이상, 출하마감 미만
            query += ` AND o.order_state_code >= ${STATE.출하_등록} AND o.order_state_code < ${STATE.출하_마감_등록}`;
        } else {
            query += " AND o.order_state_code = ?";
      params.push(filter_state);
        }
    }

    /* ------------------------------------------------------
       추가 요구사항
       - 날짜 필터는 비날짜 검색조건이 없을 때만 적용
       - 최초 진입: selectedDateType = order, 최근 1개월
       - 날짜 조회: 최대 3개월까지만 queryDateFrom으로 보정
    ------------------------------------------------------ */
    if ( use_date_filter ) {
        if ( selectedDateType === "order" ) {
            query += " AND DATE(o.issue_dt) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        } else if ( selectedDateType === "delivery" ) {
            query += " AND DATE(o.closing_dt) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        } else if ( selectedDateType === "shipment_order" ) {
            query += " AND DATE(o.shipped_at) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        } else if ( selectedDateType === "shipment_close" ) {
            query += " AND DATE(o.closed_at) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        }
    }

    query += " ORDER BY o.created_at DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/출하관리/출하현황", {
        title: "출하관리 - 출하현황",
        items: rows,
        filters: {
            order_no_list,
            filter_type,
            filter_keyword,
            filter_state,
            date_type: selectedDateType,
            date_from: use_date_filter ? queryDateFrom : selectedDateFrom,
            date_to: use_date_filter ? queryDateTo : selectedDateTo,

            /* 추가 요구사항: EJS에서 날짜유형/기간 disabled 처리용 */
            is_date_disabled: has_non_date_filter,
            is_recent_default: !has_search_filter,
            is_date_limited: use_date_filter && selectedDateFrom !== queryDateFrom,
        },
        state_map: STATE,
    } );
};

export const closeShipments = async (req, res) => {
  const { order_ids, close_date } = req.body;

  if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
    return res.status(400).json({ success: false, message: "마감처리할 항목이 없습니다." });
  }

  if (!close_date) {
    return res.status(400).json({ success: false, message: "마감일을 선택해주세요." });
  }

  let successes_cnt = 0;
  let failures = [];

  for (const order_id of order_ids) {
    const order_id_str = String(order_id);
    let conn = await pool.getConnection();
    try {
      // 유효성 검사: 출하등록 상태인지 확인
      const [[order]] = await conn.query(
        `SELECT * FROM ${TABLE.TB_ORDER}
        WHERE id = ?
          AND order_state_code >= ${STATE.출하_등록}
          AND order_state_code < ${STATE.출하_마감_등록}
        `,
        [order_id_str]
      );

      if (!order) {
        conn.release();
        throw new Error("수주 정보가 올바르지 않거나 마감할 수 없는 상태입니다.");
      }

      await conn.beginTransaction();

      // tb_order 업데이트: 상태 코드 및 마감일자/마감 유저
      const updateQuery = `
        UPDATE ${TABLE.TB_ORDER}
        SET order_state_code = ?, closed_at = ?, closed_user_id = ?, updated_user_id = ?
        WHERE id = ?
      `;
      const updateParams = [
        STATE.출하_마감_등록,
        close_date,
        req.user?.id ?? "system",
        req.user?.id ?? "system",
        order_id_str,
      ];
      await conn.query(updateQuery, updateParams);

      // tb_order_state_history 이력 추가
      const insertHistoryQuery = `
        INSERT INTO ${TABLE.TB_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
        VALUES (?, ?, ?, ?)
      `;
      const insertHistoryParams = [order_id_str, STATE.출하_마감_등록, "출하 마감 처리", req.user?.id ?? "system"];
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

  let message = `${successes_cnt}건 마감 성공.\n`;
  message += `${failures.length}건 마감 실패.\n`;
  if (failures.length > 0) {
    message += "실패 내역:\n" + failures.join("\n");
  }

  return res.json({
    success: true,
    message: message,
  });
};

export const renderShipClosedPage = async ( req, res ) => {
    const {
        order_no_list,
        filter_type,
        filter_keyword,
        date_type,
        date_from,
        date_to,
    } = req.query;

    let query = `
        SELECT
            o.*,
            p.product_name,
            c.customer_name,
            u.user_name AS issue_user_name,
            IFNULL( d.total_defect_qty, 0 ) AS defect_qty,
            GREATEST( o.qty - IFNULL( d.total_defect_qty, 0 ), 0 ) AS shipment_qty
        FROM ${TABLE.TB_ORDER} o
        LEFT JOIN (
            SELECT
                order_id,
                SUM( IFNULL( defect_qty, 0 ) ) AS total_defect_qty
            FROM ${TABLE.TB_ORDER_DEFECT_HISTORY}
            GROUP BY order_id
        ) d
            ON o.id = d.order_id
    LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
    LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
    LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
        WHERE o.order_state_code = ${STATE.출하_마감_등록}
    `;

    const params = [];

    /* ------------------------------------------------------
       추가 요구사항
       - 최초 진입 : 수주일 기준 최근 1개월
       - 날짜 조회 : 최대 3개월
       - Order No / 검색어 사용 시 날짜조건 비활성
    ------------------------------------------------------ */
    const formatDate = ( date ) => {
        const year = date.getFullYear();
        const month = String( date.getMonth() + 1 ).padStart( 2, "0" );
        const day = String( date.getDate() ).padStart( 2, "0" );

        return `${year}-${month}-${day}`;
    };

    const today = new Date();

    const oneMonthAgo = new Date( today );
    oneMonthAgo.setMonth( oneMonthAgo.getMonth() - 1 );

    const selectedDateType = date_type || "order";
    const selectedDateTo = date_to || formatDate( today );
    const selectedDateFrom = date_from || formatDate( oneMonthAgo );

    const selectedDateFromObj = new Date( selectedDateFrom );
    const selectedDateToObj = new Date( selectedDateTo );

    const maxDateFromObj = new Date( selectedDateToObj );
    maxDateFromObj.setMonth( maxDateFromObj.getMonth() - 3 );

    const queryDateFrom =
        selectedDateFromObj < maxDateFromObj
            ? formatDate( maxDateFromObj )
            : selectedDateFrom;

    const queryDateTo = selectedDateTo;

    /* ------------------------------------------------------
       추가 요구사항
       - 비날짜 검색조건 여부
    ------------------------------------------------------ */
    const has_non_date_filter =
        ( order_no_list && order_no_list.trim() ) ||
        ( filter_keyword && filter_keyword.trim() );

    const has_date_filter =
        date_from &&
        date_to;

    const use_date_filter = !has_non_date_filter;

    const has_search_filter =
        has_non_date_filter ||
        has_date_filter;

    /* ------------------------------------------------------
       Order No 다중검색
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

  // 검색 필터
  if (filter_type && filter_keyword?.trim()) {
        const keyword = `%${filter_keyword.trim()}%`;

    switch (filter_type) {
            case "part_no":
                query += " AND o.product_code LIKE ?";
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
       추가 요구사항
       - 날짜조건은 비날짜 검색조건이 없을 때만 적용
    ------------------------------------------------------ */
    if ( use_date_filter ) {
        if ( selectedDateType === "order" ) {
            query += " AND DATE( o.issue_dt ) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        }
        else if ( selectedDateType === "delivery" ) {
            query += " AND DATE( o.closing_dt ) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        }
        else if ( selectedDateType === "shipment_order" ) {
            query += " AND DATE( o.shipped_at ) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        }
        else if ( selectedDateType === "shipment_close" ) {
            query += " AND DATE( o.closed_at ) BETWEEN ? AND ?";
            params.push( queryDateFrom, queryDateTo );
        }
    }

    query += " ORDER BY o.closed_at DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/출하관리/마감현황", {
            title: "출하관리 - 마감현황",
            items: rows,
            filters: {
                order_no_list,
                filter_type,
                filter_keyword,
                date_type: selectedDateType,
                date_from: use_date_filter ? queryDateFrom : selectedDateFrom,
                date_to: use_date_filter ? queryDateTo : selectedDateTo,

                /* 추가 요구사항 */
                is_date_disabled: has_non_date_filter,
                is_recent_default: !has_search_filter,
                is_date_limited:
                    use_date_filter &&
                    selectedDateFrom !== queryDateFrom,
            },
            state_map: STATE,
  });
};