// controllers/sales/orderController.js
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/* ---------------------------------------------------------
 📦 전역 테이블명 상수
--------------------------------------------------------- */
const TB_ORDER = "tb_main";               // 메인 테이블
const TB_HISTORY = "tb_main_history";     // 공통 히스토리 테이블

/* ---------------------------------------------------------
   📌 1. 일반수주 메인 페이지
--------------------------------------------------------- */
export const renderOrderPage = (req, res) => {
  res.render("pages/영업관리/일반수주", {
    title: "영업관리 - 일반수주",
  });
};

/* ---------------------------------------------------------
   📌 2. 일반수주 목록(JSON) — deleted_at 제외
--------------------------------------------------------- */
export const getOrderList = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        main_id,
        order_no,
        product_code,
        client_code,
        qty,
        price,
        total_amount,
        order_date,
        delivery_date,
        salesman,
        created_at
      FROM ${TB_ORDER}
      WHERE deleted_at IS NULL
      ORDER BY main_id DESC
    `);

    res.json({ success: true, data: rows });
  } catch (err) {
    await logError({
      message: "일반수주 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    res.json({ success: false, message: "조회 실패" });
  }
};

/* ---------------------------------------------------------
   📌 3. 일반수주 등록 페이지
--------------------------------------------------------- */
export const renderOrderInsert = (req, res) => {
  res.render("pages/영업관리/일반수주_INS", {
    title: "일반수주 등록",
  });
};

/* ---------------------------------------------------------
   📌 4. 일반수주 등록 처리
--------------------------------------------------------- */
export const insertOrder = async (req, res) => {
  try {
    const {
      order_no,
      product_code,
      client_code,
      qty,
      price,
      total_amount,
      order_date,
      delivery_date,
      salesman,
    } = req.body;

    const cleanTotal = String(total_amount).replace(/,/g, "");

    // 1) 메인 저장
    const [result] = await pool.query(
      `
      INSERT INTO ${TB_ORDER}
      (order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman, state)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 100)
      `,
      [
        order_no,
        product_code,
        client_code,
        qty,
        price,
        cleanTotal,
        order_date,
        delivery_date,
        salesman,
      ]
    );

    const mainId = result.insertId;

    // 2) 히스토리 저장 (등록 state=100)
    await pool.query(
      `INSERT INTO ${TB_HISTORY} (main_id, state) VALUES (?, 100)`,
      [mainId]
    );

    res.redirect("/orders");
  } catch (err) {
    await logError({
      message: "일반수주 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });

    return res.status(500).send(`
      <script>alert('일반수주 등록 중 오류가 발생했습니다.'); history.back();</script>
    `);
  }
};

/* ---------------------------------------------------------
   📌 5. 일반수주 수정 페이지
--------------------------------------------------------- */
export const renderOrderUpdate = async (req, res) => {
  try {
    const { order_no } = req.params;

    const [rows] = await pool.query(
      `SELECT * FROM ${TB_ORDER} WHERE order_no = ? AND deleted_at IS NULL`,
      [order_no]
    );

    if (rows.length === 0)
      return res.send("해당 수주 정보를 찾을 수 없습니다.");

    res.render("pages/영업관리/일반수주_UPD", {
      title: "일반수주 수정",
      order_no,
      orderData: rows[0],
    });
  } catch (err) {
    await logError({
      message: "일반수주 수정페이지 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.params,
      stack: err.stack,
    });

    return res.status(500).send(`
      <script>alert('일반수주 조회 중 오류가 발생했습니다.'); history.back();</script>
    `);
  }
};

/* ---------------------------------------------------------
   📌 6. 일반수주 수정 처리
--------------------------------------------------------- */
export const updateOrder = async (req, res) => {
  try {
    const { order_no } = req.params;
    const {
      product_code,
      client_code,
      qty,
      price,
      total_amount,
      order_date,
      delivery_date,
      salesman,
    } = req.body;

    const cleanTotal = String(total_amount).replace(/,/g, "");

    // 1) 업데이트
    const [updateResult] = await pool.query(
      `
      UPDATE ${TB_ORDER}
      SET product_code=?, client_code=?, qty=?, price=?, total_amount=?, 
          order_date=?, delivery_date=?, salesman=?
      WHERE order_no=? AND deleted_at IS NULL
      `,
      [
        product_code,
        client_code,
        qty,
        price,
        cleanTotal,
        order_date,
        delivery_date,
        salesman,
        order_no,
      ]
    );

    if (updateResult.affectedRows === 0) {
      return res.send("데이터를 찾을 수 없습니다.");
    }

    // main_id 다시 조회
    const [[row]] = await pool.query(
      `SELECT main_id FROM ${TB_ORDER} WHERE order_no=?`,
      [order_no]
    );

    // 2) 히스토리 저장 (수정 state = 110)
    await pool.query(
      `INSERT INTO ${TB_HISTORY} (main_id, state) VALUES (?, 110)`,
      [row.main_id]
    );

    res.redirect("/orders");
  } catch (err) {
    await logError({
      message: "일반수주 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });

    return res.status(500).send(`
      <script>alert('일반수주 수정 중 오류가 발생했습니다.'); history.back();</script>
    `);
  }
};

/* ---------------------------------------------------------
   📌 7. 선택삭제 (논리삭제 + 히스토리 기록)
--------------------------------------------------------- */
export const deleteOrders = async (req, res) => {
  try {
    const { orderNos } = req.body;

    if (!orderNos || orderNos.length === 0) {
      return res.json({ success: false, message: "삭제할 항목 없음" });
    }

    // 삭제 대상 조회
    const [rows] = await pool.query(
      `SELECT main_id FROM tb_main WHERE order_no IN (?)`,
      [orderNos]
    );

    if (rows.length === 0) {
      return res.json({ success: false, message: "데이터 없음" });
    }

    const mainIds = rows.map(r => r.main_id);

    // 1) 메인 테이블 논리삭제
    await pool.query(
      `UPDATE tb_main SET deleted_at = NOW() WHERE order_no IN (?)`,
      [orderNos]
    );

    // 2) 히스토리 테이블 삭제 상태 기록 (state = 900)
    for (const m of mainIds) {
      await pool.query(
        `INSERT INTO ${TB_HISTORY} (main_id, state) VALUES (?, 0)`,
        [m]
      );
    }

    res.json({ success: true });
  } catch (err) {
    await logError({
      message: "일반수주 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });

    return res.json({ success: false, message: "삭제 실패" });
  }
};
