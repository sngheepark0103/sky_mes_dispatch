// controllers/sales/orderController.js
import { STATE, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ---------------------------------------------------------
   📌 제품 목록 API (검색형 콤보박스용)
--------------------------------------------------------- */
export const getProductList = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT part_no AS code, product_name AS name
      FROM tb_product_info
      ORDER BY part_no ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
};

/* ---------------------------------------------------------
   📌 거래처 목록 API
--------------------------------------------------------- */
export const getCustomerList = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT customer_code AS code, customer_name AS name
      FROM tb_customer_info
      ORDER BY customer_code ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
};

/* ---------------------------------------------------------
   📌 1. 일반수주 메인 페이지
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
      FROM ${TABLE.TB_MAIN}
      WHERE deleted_at IS NULL
      ORDER BY main_id DESC
    `);

    res.json({ success: true, data: rows });
  } catch (err) {
    res.json({ success: false, message: "조회 실패" });
  }
};

/* ---------------------------------------------------------
   📌 3. 일반수주 등록 페이지 — 제품/거래처 목록 전달
--------------------------------------------------------- */
export const renderOrderInsert = async (req, res) => {
  try {
    const [products] = await pool.query(`
      SELECT part_no AS code, product_name AS name
      FROM tb_product_info
      ORDER BY part_no ASC
    `);

    const [clients] = await pool.query(`
      SELECT customer_code AS code, customer_name AS name
      FROM tb_customer_info
      ORDER BY customer_code ASC
    `);

    res.render("pages/영업관리/일반수주_INS", {
      title: "일반수주 등록",
      products,
      clients,
    });
  } catch (err) {
    console.log("등록 페이지 로딩 오류:", err);
    res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 4. 일반수주 등록 처리 (중복 체크 + 총금액 안전 계산)
--------------------------------------------------------- */
export const insertOrder = async (req, res) => {
  try {
    const { order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman } =
      req.body;

    /* ---------------------------------------------------------
       🧡 총금액 자동 계산 (빈값 대비)
    --------------------------------------------------------- */
    const cleanQty = Number(qty) || 0;
    const cleanPrice = Number(price) || 0;

    // total_amount가 비어 있는 경우 직접 계산
    const cleanTotal = total_amount
      ? Number(String(total_amount).replace(/,/g, "")) || cleanQty * cleanPrice
      : cleanQty * cleanPrice;

    if (cleanTotal === 0) {
      return res.send(`
        <script>
          alert("총금액이 0원입니다. 수량과 단가를 확인해주세요.");
          history.back();
        </script>
      `);
    }

    /* ---------------------------------------------------------
       📌 1. Order No 중복 체크
    --------------------------------------------------------- */
    const [[exist]] = await pool.query(`SELECT order_no FROM ${TABLE.TB_MAIN} WHERE order_no = ?`, [order_no]);

    if (exist) {
      return res.send(`
        <script>
          alert("이미 사용 중인 Order No 입니다. 다른 번호를 입력해주세요.");
          history.back();
        </script>
      `);
    }

    /* ---------------------------------------------------------
       📌 2. 제품코드 & 거래처코드 유효성 체크
    --------------------------------------------------------- */
    const [[validProduct]] = await pool.query(`SELECT part_no FROM tb_product_info WHERE part_no=?`, [product_code]);

    const [[validClient]] = await pool.query(`SELECT customer_code FROM tb_customer_info WHERE customer_code=?`, [
      client_code,
    ]);

    if (!validProduct) {
      return res.send(`
        <script>
          alert("유효하지 않은 제품코드입니다. 기준정보에서 검색하여 선택해주세요.");
          history.back();
        </script>
      `);
    }

    if (!validClient) {
      return res.send(`
        <script>
          alert("유효하지 않은 거래처코드입니다. 기준정보에서 검색하여 선택해주세요.");
          history.back();
        </script>
      `);
    }

    /* ---------------------------------------------------------
       📌 3. 저장
    --------------------------------------------------------- */
    const [result] = await pool.query(
      `
      INSERT INTO ${TABLE.TB_MAIN}
      (order_no, product_code, client_code, qty, price, total_amount, order_date, delivery_date, salesman, state)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ${STATE.일반수주_등록})
      `,
      [order_no, product_code, client_code, cleanQty, cleanPrice, cleanTotal, order_date, delivery_date, salesman]
    );

    const mainId = result.insertId;
    await insertMainHistory(mainId, STATE.일반수주_등록);

    return res.redirect("/orders");
  } catch (err) {
    console.error(err);
    return res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 7. 일반수주 선택삭제 (state=100 상태만 삭제 가능)
--------------------------------------------------------- */
export const deleteOrders = async (req, res) => {
  try {
    const { orderNos } = req.body;

    if (!orderNos?.length) {
      return res.json({ success: false, message: "삭제할 항목 없음" });
    }

    /* ---------------------------------------------------------
       📌 1) 삭제 가능한지 체크 (state = 100 인지 확인)
    --------------------------------------------------------- */
    const [rows] = await pool.query(
      `
      SELECT order_no, state 
      FROM ${TABLE.TB_MAIN}
      WHERE order_no IN (?) AND deleted_at IS NULL
      `,
      [orderNos]
    );

    if (!rows.length) {
      return res.json({ success: false, message: "존재하지 않는 데이터입니다." });
    }

    // state가 100이 아닌 데이터가 있는지 체크
    const invalid = rows.filter((r) => r.state !== 100);

    if (invalid.length > 0) {
      const invalidList = invalid.map((i) => i.order_no).join(", ");

      return res.json({
        success: false,
        message: ` Order No : ${invalidList} 는 작업지시가 완료 되었으므로 삭제할 수 없습니다.}`,
      });
    }

    /* ---------------------------------------------------------
       📌 2) 삭제 가능 → 삭제 처리
    --------------------------------------------------------- */
    await pool.query(
      `
      UPDATE ${TABLE.TB_MAIN}
      SET deleted_at = NOW()
      WHERE order_no IN (?)
    `,
      [orderNos]
    );

    return res.json({ success: true });
  } catch (err) {
    return res.json({ success: false, message: err.message });
  }
};

// 샘플 엑셀 다운로드
export const downloadSampleExcel = async (req, res) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const filePath = path.resolve(__dirname, "../../resources/일반수주_업로드_양식.xlsx");

    return res.download(filePath, "일반수주_업로드_양식.xlsx", (err) => {
      if (err) {
        throw err;
      }
    });
  } catch (err) {
    await logError({
      message: "샘플 엑셀 다운로드 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res
      .status(500)
      .send(`<script>alert('샘플 파일 다운로드 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
