// controllers/assembly/assmOutsourcingController.js
import { TABLE, STATE, PERFORMANCE_STATE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";

const stateMap = {
  [PERFORMANCE_STATE.작업_대기_외주]: "대기(외주)",
  [PERFORMANCE_STATE.작업_시작_외주반출]: "작업중(반출완료)",
  [PERFORMANCE_STATE.작업_완료_외주반입]: "작업완료(반입완료)",
};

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
        pp.order_id,
        MIN(pp.state_code) AS state_code,
        MIN(pp.start_dt) AS start_dt,
        MAX(pp.end_dt) AS end_dt,
        MIN(pp.qty) AS work_qty,
        o.product_code,
        o.qty AS order_qty,
        p.product_name,
        c.customer_name AS vendor_name,
        p.outsource_price
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON o.product_code = r.product_code AND pp.routing_seq = r.routing_seq AND r.rev_used = 1
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON p.customer_code = c.customer_code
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

    query += ` GROUP BY pp.order_id, o.product_code, o.qty, p.product_name, c.customer_name, p.outsource_price`;
    query += ` ORDER BY MIN(pp.start_dt) DESC, pp.order_id DESC`;

    const [rows] = await db_query(query, params);

    const result = rows.map((row, idx) => ({
      no: idx + 1,
      order_id: row.order_id,
      product_code: row.product_code,
      product_name: row.product_name || "",
      vendor_name: row.vendor_name || "-",
      outsource_price: row.outsource_price || 0,
      order_qty: row.order_qty || 0,
      work_qty: row.work_qty || 0,
      state_code: row.state_code,
      state_name: stateMap[row.state_code] || row.state_code,
      state_class:
        row.state_code === PERFORMANCE_STATE.작업_완료_외주반입
          ? "text-success"
          : row.state_code === PERFORMANCE_STATE.작업_시작_외주반출
          ? "text-primary"
          : "text-secondary",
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
 * 📋 조립 외주실적 목록 조회 API
 * - assm_product_routing의 work_type이 'out'인 항목만 조회
 * - order_id 기준으로 그룹화하여 같은 주문의 외주 공정들을 한 행으로 표시
 */
export const fetchAssmOutsourcingList = async (req, res) => {
  try {
    const { order_no_list, filterType, filterKeyword, filterDateType, dateStart, dateEnd } = req.query;

    let query = `
      SELECT 
        GROUP_CONCAT(pp.id ORDER BY pp.routing_seq ASC) AS performance_ids,
        pp.order_id,
        GROUP_CONCAT(pp.routing_seq ORDER BY pp.routing_seq ASC) AS routing_seqs,
        GROUP_CONCAT(pr.process_name ORDER BY pp.routing_seq ASC SEPARATOR ', ') AS process_names,
        MIN(pp.state_code) AS state_code,
        MIN(pp.start_dt) AS start_dt,
        MAX(pp.end_dt) AS end_dt,
        MIN(pp.routing_seq) AS min_routing_seq,
        MIN(pp.qty) AS work_qty,
        o.product_code,
        o.qty AS order_qty,
        p.product_name,
        c.customer_name AS vendor_name,
        p.outsource_price
      FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
      INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} r ON o.product_code = r.product_code AND pp.routing_seq = r.routing_seq AND r.rev_used = 1
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON pp.process_code = pr.process_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON p.customer_code = c.customer_code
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

    query += ` GROUP BY pp.order_id, o.product_code, o.qty, p.product_name, c.customer_name, p.outsource_price`;
    query += ` ORDER BY pp.order_id DESC`;

    const [rows] = await db_query(query, params);

    const result = rows.map((row, idx) => ({
      no: idx + 1,
      performance_ids: row.performance_ids,
      order_id: row.order_id,
      routing_seqs: row.routing_seqs,
      min_routing_seq: row.min_routing_seq,
      product_code: row.product_code,
      product_name: row.product_name || "",
      process_names: row.process_names || "",
      vendor_name: row.vendor_name || "-",
      outsource_price: row.outsource_price || 0,
      order_qty: row.order_qty || 0,
      work_qty: row.work_qty || 0,
      state_code: row.state_code,
      state_name: stateMap[row.state_code] || row.state_code,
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
 * - 그룹화된 외주 공정들 모두 한번에 처리
 */
export const registerAssmOutsourceSend = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { performance_ids, send_date } = req.body;

    if (!performance_ids || performance_ids.length === 0) {
      conn.release();
      return res.json({ success: false, message: "실적 ID가 누락되었습니다." });
    }

    if (!send_date) {
      conn.release();
      return res.json({ success: false, message: "반출일시를 선택해주세요." });
    }

    // performance_ids를 배열로 변환
    const idList = Array.isArray(performance_ids) ? performance_ids : performance_ids.split(",").map((id) => id.trim());

    // 첫 번째 실적 정보 조회 (그룹 중 가장 낮은 seq)
    const [performances] = await conn.query(
      `SELECT pp.*, o.order_state_code 
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
       INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
       WHERE pp.id IN (?)
       ORDER BY pp.routing_seq ASC`,
      [idList]
    );

    if (!performances || performances.length === 0) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    const firstPerformance = performances[0];
    const orderId = firstPerformance.order_id;
    const minRoutingSeq = firstPerformance.routing_seq;

    // 상태 체크: 모든 실적이 작업_대기 또는 작업_대기_외주 상태인지 확인
    const invalidState = performances.find(
      (p) => p.state_code !== PERFORMANCE_STATE.작업_대기 && p.state_code !== PERFORMANCE_STATE.작업_대기_외주
    );
    if (invalidState) {
      conn.release();
      return res.json({ success: false, message: "작업 대기 상태에서만 반출등록이 가능합니다." });
    }

    // 이전 공정 완료 여부 체크 (그룹 중 가장 낮은 seq의 이전 공정)
    const [prevPerformances] = await conn.query(
      `SELECT routing_seq, state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} 
       WHERE order_id = ? AND routing_seq < ?`,
      [orderId, minRoutingSeq]
    );
    const hasIncompletePrev = prevPerformances.some((p) => p.state_code < PERFORMANCE_STATE.작업_완료);
    if (hasIncompletePrev) {
      conn.release();
      return res.json({ success: false, message: "이전 공정을 완료해야 반출등록이 가능합니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 모든 실적 상태 업데이트: 작업_시작_외주반출
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           start_dt = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE id IN (?)`,
      [PERFORMANCE_STATE.작업_시작_외주반출, send_date, req?.user?.id ?? "system", idList]
    );

    // 수주 상태가 생산_지시등록이면 생산_공정시작으로 변경
    if (firstPerformance.order_state_code === STATE.생산_지시등록) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?,
             updated_at = NOW(),
             updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정시작, req?.user?.id ?? "system", orderId]
      );

      // 상태 이력 추가
      const routingSeqs = performances.map((p) => p.routing_seq).join(", ");
      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
          (order_id, order_state_code, remark, created_user_id)
         VALUES (?, ?, ?, ?)`,
        [orderId, STATE.생산_공정시작, `공정 ${routingSeqs} 외주 반출`, req?.user?.id ?? "system"]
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
 * - 그룹화된 외주 공정들 모두 한번에 처리
 */
export const registerAssmOutsourceReceive = async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const { performance_ids, receive_date } = req.body;

    if (!performance_ids || performance_ids.length === 0) {
      conn.release();
      return res.json({ success: false, message: "실적 ID가 누락되었습니다." });
    }

    if (!receive_date) {
      conn.release();
      return res.json({ success: false, message: "반입일시를 선택해주세요." });
    }

    // performance_ids를 배열로 변환
    const idList = Array.isArray(performance_ids) ? performance_ids : performance_ids.split(",").map((id) => id.trim());

    // 실적 정보 조회
    const [performances] = await conn.query(
      `SELECT pp.*, o.order_state_code, o.product_code, o.qty AS order_qty, o.customer_code
       FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} pp
       INNER JOIN ${TABLE.TB_ASSM_ORDER} o ON pp.order_id = o.id
       WHERE pp.id IN (?)
       ORDER BY pp.routing_seq ASC`,
      [idList]
    );

    if (!performances || performances.length === 0) {
      conn.release();
      return res.json({ success: false, message: "실적 정보를 찾을 수 없습니다." });
    }

    const firstPerformance = performances[0];
    const orderId = firstPerformance.order_id;

    // 상태 체크: 모든 실적이 작업_시작_외주반출 상태인지 확인
    const invalidState = performances.find((p) => p.state_code !== PERFORMANCE_STATE.작업_시작_외주반출);
    if (invalidState) {
      conn.release();
      return res.json({ success: false, message: "반출완료 상태에서만 반입등록이 가능합니다." });
    }

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 모든 실적 상태 업데이트: 작업_완료_외주반입
    await conn.query(
      `UPDATE ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE}
       SET state_code = ?,
           end_dt = ?,
           updated_at = NOW(),
           updated_user_id = ?
       WHERE id IN (?)`,
      [PERFORMANCE_STATE.작업_완료_외주반입, receive_date, req?.user?.id ?? "system", idList]
    );

    // 해당 order_id의 모든 실적이 완료되었는지 체크
    const [rows] = await conn.query(
      `SELECT state_code FROM ${TABLE.TB_ASSM_ORDER_PRODUCTION_PERFORMANCE} WHERE order_id = ?`,
      [orderId]
    );
    const allDone = rows.length > 0 && rows.every((r) => r.state_code >= PERFORMANCE_STATE.작업_완료);

    // 모두 완료면 수주 상태 변경
    if (allDone) {
      await conn.query(
        `UPDATE ${TABLE.TB_ASSM_ORDER}
         SET order_state_code = ?, updated_at = NOW(), updated_user_id = ?
         WHERE id = ?`,
        [STATE.생산_공정완료, req?.user?.id ?? "system", orderId]
      );

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER_STATE_HISTORY}
           (order_id, order_state_code, created_at, created_user_id)
         VALUES (?, ?, NOW(), ?)`,
        [orderId, STATE.생산_공정완료, req?.user?.id ?? "system"]
      );

      // customer_code가 KAI가 아니면 제품 재고 등록
      if (firstPerformance.customer_code && firstPerformance.customer_code.toUpperCase() !== "001") {
        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?)`,
          [
            orderId,
            firstPerformance.product_code,
            firstPerformance.order_qty,
            firstPerformance.order_qty,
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
