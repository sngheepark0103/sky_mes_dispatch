// controllers/assembly/assmOutsourcingController.js
import { TABLE, STATE, PERFORMANCE_STATE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";

/**
 * 📋 조립 외주실적등록 페이지 렌더링
 */
export const renderAssmOutsourcingPage = async (req, res) => {
  try {
    res.render("pages/SCM관리/조립외주실적등록", {
      title: "조립생산관리 - 외주실적등록",
      filters: req.query,
    });
  } catch (err) {
    console.error("조립 외주실적등록 페이지 렌더링 오류:", err);
    res.status(500).send("페이지를 불러올 수 없습니다.");
  }
};

/**
 * � 조립 외주실적현황 페이지 렌더링
 */
export const renderAssmOutsourcingStatusPage = async (req, res) => {
  try {
    res.render("pages/SCM관리/조립외주실적현황", {
      title: "조립생산관리 - 외주실적현황",
      filters: req.query,
    });
  } catch (err) {
    console.error("조립 외주실적현황 페이지 렌더링 오류:", err);
    res.status(500).send("페이지를 불러올 수 없습니다.");
  }
};

/**
 * 📊 조립 외주실적현황 목록 조회 API
 * - 조립 외주 공정의 반출/반입 완료된 실적 조회 (최근 6개월 기본)
 */
export const fetchAssmOutsourcingStatusList = async (req, res) => {
  try {
    const { order_no_list, filterType, filterKeyword, filterDateType, dateStart, dateEnd } = req.query;

    let query = `
      SELECT 
        pp.id,
        pp.order_id,
        pp.routing_seq,
        pp.process_code,
        pp.state_code,
        pp.start_dt,
        pp.end_dt,
        pp.qty,
        o.product_code,
        o.qty AS order_qty,
        p.product_name,
        pr.process_name,
        c.customer_name AS vendor_name,
        pr.customer_code,
        pr.outsource_price
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON o.product_code = r.product_code AND pp.routing_seq = r.routing_seq
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON pr.customer_code = c.customer_code
      WHERE r.work_type = 'out'
    `;

    const params = [];

    // Order No 다중 검색
    if (order_no_list && order_no_list.trim()) {
      const orderNos = order_no_list.trim().split(/\s+/).filter(Boolean);
      if (orderNos.length > 0) {
        query += ` AND pp.order_id IN (${orderNos.map(() => "?").join(",")})`;
        params.push(...orderNos);
      }
    }

    // 검색 유형별 필터
    if (filterKeyword && filterKeyword.trim()) {
      const keyword = `%${filterKeyword.trim()}%`;
      if (filterType === "part_no") {
        query += ` AND o.product_code LIKE ?`;
        params.push(keyword);
      } else if (filterType === "product_name") {
        query += ` AND p.product_name LIKE ?`;
        params.push(keyword);
      } else if (filterType === "vendor_name") {
        query += ` AND c.customer_name LIKE ?`;
        params.push(keyword);
      }
    }

    // 날짜 유형별 필터 (기본: 최근 6개월)
    if (filterDateType && filterDateType !== "all" && dateStart && dateEnd) {
      if (filterDateType === "send_date") {
        query += ` AND DATE(pp.start_dt) BETWEEN ? AND ?`;
        params.push(dateStart, dateEnd);
      } else if (filterDateType === "receive_date") {
        query += ` AND DATE(pp.end_dt) BETWEEN ? AND ?`;
        params.push(dateStart, dateEnd);
      }
    } else if (!order_no_list && !filterKeyword) {
      // 기본값: 최근 6개월 반출일 기준
      query += ` AND pp.start_dt >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)`;
    }

    query += ` ORDER BY pp.start_dt DESC, pp.order_id DESC, pp.routing_seq ASC`;

    const [rows] = await db_query(query, params);

    // 상태명 매핑
    const stateMap = {
      [PERFORMANCE_STATE.작업_대기]: "대기",
      [PERFORMANCE_STATE.작업_대기_외주]: "대기(외주)",
      [PERFORMANCE_STATE.작업_시작]: "작업중",
      [PERFORMANCE_STATE.작업_시작_외주반출]: "반출완료",
      [PERFORMANCE_STATE.작업_일시정지]: "일시정지",
      [PERFORMANCE_STATE.작업_완료]: "완료",
      [PERFORMANCE_STATE.작업_완료_외주반입]: "반입완료",
      [PERFORMANCE_STATE.작업_강제완료]: "강제완료",
    };

    const result = rows.map((row, idx) => ({
      no: idx + 1,
      id: row.id,
      order_id: row.order_id,
      routing_seq: row.routing_seq,
      product_code: row.product_code,
      product_name: row.product_name || "",
      process_code: row.process_code,
      process_name: row.process_name || "",
      customer_code: row.customer_code || null,
      vendor_name: row.vendor_name || "-",
      outsource_price: row.outsource_price || 0,
      order_qty: row.order_qty || 0,
      qty_out: row.start_dt ? row.order_qty : 0,
      qty_in: row.state_code >= PERFORMANCE_STATE.작업_완료 ? row.order_qty : 0,
      state_code: row.state_code,
      state_name: stateMap[row.state_code] || "알수없음",
      start_dt: row.start_dt,
      end_dt: row.end_dt,
    }));

    return res.json({ success: true, data: result });
  } catch (err) {
    console.error("조립 외주실적현황 목록 조회 오류:", err);
    return res.json({ success: false, message: "목록 조회 중 오류가 발생했습니다." });
  }
};

/**
 * �📋 조립 외주실적 목록 조회 API
 * - assm_product_routing의 work_type이 'out'인 항목만 조회
 */
export const fetchAssmOutsourcingList = async (req, res) => {
  try {
    const { order_no_list, filterType, filterKeyword, filterDateType, dateStart, dateEnd } = req.query;

    let query = `
      SELECT 
        pp.id,
        pp.order_id,
        pp.routing_seq,
        pp.process_code,
        pp.state_code,
        pp.start_dt,
        pp.end_dt,
        pp.qty,
        o.product_code,
        o.qty AS order_qty,
        p.product_name,
        pr.process_name,
        c.customer_name AS vendor_name,
        pr.outsource_price
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON o.product_code = r.product_code AND pp.routing_seq = r.routing_seq
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON pr.customer_code = c.customer_code
      WHERE r.work_type = 'out'
        AND pp.state_code >= ${PERFORMANCE_STATE.작업_대기}
        AND pp.state_code < ${PERFORMANCE_STATE.작업_완료}
    `;

    const params = [];

    // Order No 다중 검색
    if (order_no_list && order_no_list.trim()) {
      const orderNos = order_no_list.trim().split(/\s+/).filter(Boolean);
      if (orderNos.length > 0) {
        query += ` AND pp.order_id IN (${orderNos.map(() => "?").join(",")})`;
        params.push(...orderNos);
      }
    }

    // 검색 유형별 필터
    if (filterKeyword && filterKeyword.trim()) {
      const keyword = `%${filterKeyword.trim()}%`;
      if (filterType === "part_no") {
        query += ` AND o.product_code LIKE ?`;
        params.push(keyword);
      } else if (filterType === "product_name") {
        query += ` AND p.product_name LIKE ?`;
        params.push(keyword);
      } else if (filterType === "vendor_name") {
        query += ` AND c.customer_name LIKE ?`;
        params.push(keyword);
      }
    }

    // 날짜 유형별 필터
    if (filterDateType && filterDateType !== "all" && dateStart && dateEnd) {
      if (filterDateType === "send_date") {
        query += ` AND DATE(pp.start_dt) BETWEEN ? AND ?`;
        params.push(dateStart, dateEnd);
      } else if (filterDateType === "receive_date") {
        query += ` AND DATE(pp.end_dt) BETWEEN ? AND ?`;
        params.push(dateStart, dateEnd);
      }
    }

    query += ` ORDER BY pp.order_id DESC, pp.routing_seq ASC`;

    const [rows] = await db_query(query, params);

    // 상태명 매핑
    const stateMap = {
      [PERFORMANCE_STATE.작업_대기]: "대기",
      [PERFORMANCE_STATE.작업_대기_외주]: "대기(외주)",
      [PERFORMANCE_STATE.작업_시작]: "작업중",
      [PERFORMANCE_STATE.작업_시작_외주반출]: "작업중(외주_반출완료)",
      [PERFORMANCE_STATE.작업_일시정지]: "일시정지",
      [PERFORMANCE_STATE.작업_완료]: "완료",
      [PERFORMANCE_STATE.작업_완료_외주반입]: "완료(외주_반입완료)",
      [PERFORMANCE_STATE.작업_강제완료]: "강제완료",
    };

    const result = rows.map((row, idx) => ({
      no: idx + 1,
      id: row.id,
      order_id: row.order_id,
      routing_seq: row.routing_seq,
      product_code: row.product_code,
      product_name: row.product_name || "",
      process_code: row.process_code,
      process_name: row.process_name || "",
      vendor_name: row.vendor_name || "-",
      outsource_price: row.outsource_price || 0,
      order_qty: row.order_qty || 0,
      qty: row.qty || 0,
      state_code: row.state_code,
      state_name: stateMap[row.state_code] || "알수없음",
      start_dt: row.start_dt,
      end_dt: row.end_dt,
    }));

    return res.json({ success: true, data: result });
  } catch (err) {
    console.error("조립 외주실적 목록 조회 오류:", err);
    return res.json({ success: false, message: "목록 조회 중 오류가 발생했습니다." });
  }
};

/**
 * 📤 조립 반출등록 API
 * - 상태를 "작업_시작_외주반출"(23)로 변경
 * - start_dt 설정
 */
export const registerAssmOutsourceSend = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { performance_id, send_date } = req.body;

    if (!performance_id) {
      conn.release();
      return res.json({ success: false, message: "실적 ID가 누락되었습니다." });
    }

    if (!send_date) {
      conn.release();
      return res.json({ success: false, message: "반출일시를 선택해주세요." });
    }

    // 현재 실적 정보 조회
    const [[performance]] = await conn.query(
      `SELECT pp.*, o.order_state_code 
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
       INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
       WHERE pp.id = ?`,
      [performance_id]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    // 상태 체크: 작업_대기 또는 작업_대기_외주 상태만 반출 가능
    if (
      performance.state_code !== PERFORMANCE_STATE.작업_대기 &&
      performance.state_code !== PERFORMANCE_STATE.작업_대기_외주
    ) {
      conn.release();
      return res.json({ success: false, message: "작업 대기 상태에서만 반출등록이 가능합니다." });
    }

    // 이전 공정 완료 여부 체크
    const [prevPerformances] = await conn.query(
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [performance.order_id, performance.routing_seq]
    );
    const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 반출등록이 가능합니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 실적 상태 업데이트: 작업_시작_외주반출
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           start_dt = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE id = ?`,
      [PERFORMANCE_STATE.작업_시작_외주반출, send_date, req?.user?.id ?? "system", performance_id]
    );

    // 수주 상태가 생산_지시등록이면 생산_공정시작으로 변경
    if (performance.order_state_code === STATE.생산_지시등록) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?,
             updated_at = NOW(),
             updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", performance.order_id]
      );

      // 상태 이력 추가
      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [
          performance.order_id,
          STATE.생산_공정시작,
          `공정 ${performance.routing_seq} 외주 반출`,
          req?.user?.id ?? "system",
        ]
      );
    }

    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "반출등록이 완료되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 반출등록 오류:", err);
    return res.json({ success: false, message: "반출등록 중 오류가 발생했습니다." });
  }
};

/**
 * 📥 조립 반입등록 API
 * - 상태를 "작업_완료"(90)로 변경
 * - end_dt 설정
 */
export const registerAssmOutsourceReceive = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { performance_id, receive_date } = req.body;

    if (!performance_id) {
      conn.release();
      return res.json({ success: false, message: "실적 ID가 누락되었습니다." });
    }

    if (!receive_date) {
      conn.release();
      return res.json({ success: false, message: "반입일시를 선택해주세요." });
    }

    // 현재 실적 정보 조회
    const [[performance]] = await conn.query(
      `SELECT pp.*, o.order_state_code, o.product_code, o.qty AS order_qty, o.customer_code
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
       INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
       WHERE pp.id = ?`,
      [performance_id]
    );

    if (!performance) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    // 상태 체크: 작업_시작_외주반출 상태만 반입 가능
    if (performance.state_code !== PERFORMANCE_STATE.작업_시작_외주반출) {
      conn.release();
      return res.json({ success: false, message: "반출완료 상태에서만 반입등록이 가능합니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 실적 상태 업데이트: 작업_완료_외주반입
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           end_dt = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE id = ?`,
      [PERFORMANCE_STATE.작업_완료_외주반입, receive_date, req?.user?.id ?? "system", performance_id]
    );

    // 해당 order_id의 모든 실적이 완료되었는지 체크
    const [rows] = await conn.query(
      `SELECT state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ?`,
      [performance.order_id]
    );
    const allDone = rows.length > 0 && rows.every((r) => r.state_code >= PERFORMANCE_STATE.작업_완료);

    // 모두 완료면 수주 상태 변경
    if (allDone) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정완료, req?.user?.id ?? "system", performance.order_id]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
           (order_id, order_state_code, created_at, created_user_id)
         VALUES (?, ?, NOW(), ?)`,
        [performance.order_id, STATE.생산_공정완료, req?.user?.id ?? "system"]
      );

      // customer_code가 KAI가 아니면 제품 재고 등록
      if (performance.customer_code && performance.customer_code.toUpperCase() !== "KAI") {
        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [
            performance.order_id,
            performance.product_code,
            performance.order_qty,
            performance.order_qty,
            req?.user?.id ?? "system",
          ]
        );
      }
    }

    await conn.commit();
    conn.release();

    return res.json({ success: true, message: "반입등록이 완료되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("조립 반입등록 오류:", err);
    return res.json({ success: false, message: "반입등록 중 오류가 발생했습니다." });
  }
};
