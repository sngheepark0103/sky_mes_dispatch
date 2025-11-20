// controllers/sales/orderController.js
import pool from "../../database/connection.js";

/* ---------------------------------------------------------
 📦 📦 전역 테이블명 상수
--------------------------------------------------------- */
const TB_ORDER = "tb_main";            // 일반수주 메인 테이블
const TB_ORDER_HIST = "tb_order_history";  // 일반수주 히스토리 테이블

/* ---------------------------------------------------------
   📌 1. 일반수주 메인 페이지 렌더링
--------------------------------------------------------- */
export const renderOrderPage = (req, res) => {
  res.render("pages/영업관리/일반수주", {
    title: "영업관리 - 일반수주",
  });
};

/* ---------------------------------------------------------
   📌 2. 일반수주 목록(JSON)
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
      ORDER BY main_id DESC
    `);

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("📌 일반수주 조회 오류:", err);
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
   📌 4. 일반수주 등록 처리 (INSERT)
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

    // 메인 INSERT
    await pool.query(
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

    // 히스토리 INSERT
    await pool.query(
      `
      INSERT INTO ${TB_ORDER_HIST}
      (main_id, order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman, state)
      SELECT main_id, order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman, state
      FROM ${TB_ORDER}
      WHERE order_no = ?
    `,
      [order_no]
    );

    res.redirect("/orders");
  } catch (err) {
    console.error("📌 일반수주 등록 오류:", err);
    res.status(500).send("등록 실패");
  }
};

/* ---------------------------------------------------------
   📌 5. 일반수주 수정 페이지 렌더링
--------------------------------------------------------- */
export const renderOrderUpdate = async (req, res) => {
  try {
    const { order_no } = req.params;

    const [rows] = await pool.query(
      `SELECT * FROM ${TB_ORDER} WHERE order_no = ?`,
      [order_no]
    );

    if (rows.length === 0)
      return res.status(404).send("해당 수주 정보를 찾을 수 없습니다.");

    res.render("pages/영업관리/일반수주_UPD", {
      title: "일반수주 수정",
      order_no,
      orderData: rows[0],
    });
  } catch (err) {
    console.error("📌 일반수주 수정 페이지 로드 오류:", err);
    res.status(500).send("페이지 로드 실패");
  }
};

/* ---------------------------------------------------------
   📌 6. 일반수주 수정 처리 (UPDATE)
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

    await pool.query(
      `
      UPDATE ${TB_ORDER}
      SET product_code = ?, client_code = ?, qty = ?, price = ?, total_amount = ?, 
          order_date = ?, delivery_date = ?, salesman = ?
      WHERE order_no = ?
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

    // 히스토리 INSERT
    await pool.query(
      `
      INSERT INTO ${TB_ORDER_HIST}
      (main_id, order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman, state)
      SELECT main_id, order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman, state
      FROM ${TB_ORDER}
      WHERE order_no = ?
    `,
      [order_no]
    );

    res.redirect("/orders");
  } catch (err) {
    console.error("📌 일반수주 수정 오류:", err);
    res.status(500).send("수정 실패");
  }
};

/* ---------------------------------------------------------
   📌 7. 선택삭제 (DELETE)
--------------------------------------------------------- */
export const deleteOrders = async (req, res) => {
  try {
    const { orderNos } = req.body;

    if (!orderNos || orderNos.length === 0) {
      return res.json({ success: false, message: "삭제할 항목 없음" });
    }

    // 🔥 main_id 조회
    const [rows] = await pool.query(
      `SELECT main_id FROM tb_main WHERE order_no IN (?)`,
      [orderNos]
    );

    const mainIds = rows.map(r => r.main_id);

    // 🔥 1. 히스토리 삭제
    await pool.query(
      `DELETE FROM tb_order_history WHERE main_id IN (?)`,
      [mainIds]
    );

    // 🔥 2. 메인 삭제
    await pool.query(
      `DELETE FROM tb_main WHERE order_no IN (?)`,
      [orderNos]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("📌 일반수주 삭제 오류:", err);
    res.json({ success: false, message: "삭제 실패" });
  }
};

