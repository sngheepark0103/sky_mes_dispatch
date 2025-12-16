// controllers/sales/orderController.js
import { STATE, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import XLSX from "xlsx";
import ejs from "ejs";
import puppeteer from "puppeteer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// PDF 저장 디렉토리
const PDF_DIR = path.resolve(__dirname, "../../uploads/order-sheets");

/* ---------------------------------------------------------
   📌 ID 생성 함수 (ORD + YYMMDD + 4자리 시퀀스)
--------------------------------------------------------- */
const generateOrderId = async () => {
  const today = new Date();
  const yy = String(today.getFullYear()).slice(-2);
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const prefix = `ORD${yy}${mm}${dd}`;

  const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE id LIKE ? ORDER BY id DESC LIMIT 1`, [
    `${prefix}%`,
  ]);

  let seq = 1;
  if (rows.length > 0) {
    const lastId = rows[0].id;
    const lastSeq = parseInt(lastId.slice(-4), 10);
    seq = lastSeq + 1;
  }

  return `${prefix}${String(seq).padStart(4, "0")}`;
};

/* ---------------------------------------------------------
   📌 제품 목록 API (검색형 콤보박스용)
--------------------------------------------------------- */
export const getProductList = async (req, res) => {
  try {
    const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_PRODUCT}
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
    const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_CUSTOMER_INFO}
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
    const [rows] = await db_query(`
      SELECT 
        o.*,
        p.product_name,
        c.customer_name,
        u.user_name AS issue_user_name
      FROM ${TABLE.TB_ORDER} o
      LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
      LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
      WHERE o.order_state_code >= ${STATE.일반수주_등록}
      ORDER BY o.created_at DESC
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
    const [products] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_PRODUCT}
    `);

    const [customers] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_CUSTOMER_INFO}
    `);

    const [warehouses] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_WAREHOUSE}
    `);

    const [users] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_USER_INFO}
    `);

    res.render("pages/영업관리/일반수주_INS", {
      title: "일반수주 등록",
      products,
      customers,
      warehouses,
      users,
    });
  } catch (err) {
    console.log("등록 페이지 로딩 오류:", err);
    res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 4. 일반수주 등록 처리
--------------------------------------------------------- */
export const insertOrder = async (req, res) => {
  try {
    const { order_code, product_code, customer_code, warehouse_code, qty, price, issue_dt, closing_dt, remark } =
      req.body;

    const cleanQty = Number(qty) || 0;
    const cleanPrice = Number(price) || 0;

    if (cleanQty <= 0 || cleanPrice <= 0) {
      return res.send(`
        <script>
          alert("수량과 단가를 확인해주세요.");
          history.back();
        </script>
      `);
    }

    // 수주코드 중복 체크
    const [existRows] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE order_code = ?`, [order_code]);

    if (existRows.length > 0) {
      return res.send(`
        <script>
          alert("이미 사용 중인 수주코드입니다. 다른 코드를 입력해주세요.");
          history.back();
        </script>
      `);
    }

    // ID 생성
    const orderId = await generateOrderId();

    // 저장
    await db_query(
      `INSERT INTO ${TABLE.TB_ORDER}
        (id, order_code, order_state_code, product_code, customer_code, warehouse_code, qty, price, issue_user_id, issue_dt, closing_dt, remark, created_user_id)
       VALUES (?, ?, ${STATE.일반수주_등록}, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        order_code,
        product_code,
        customer_code || null,
        warehouse_code || null,
        cleanQty,
        cleanPrice,
        req?.user?.id ?? "system",
        issue_dt,
        closing_dt,
        remark || "",
        req?.user?.id ?? "system",
      ]
    );

    // 📝 PDF 지시서 생성
    try {
      await generateOrderSheetPDF({
        orderId,
        order_code,
        product_code,
        customer_code,
        warehouse_code,
        qty: cleanQty,
        price: cleanPrice,
        issue_dt,
        closing_dt,
        remark,
      });
    } catch (pdfErr) {
      console.error("PDF 생성 오류 (수주 등록은 완료됨):", pdfErr);
    }

    return res.redirect("/orders");
  } catch (err) {
    console.error(err);
    return res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 5. 일반수주 선택삭제
--------------------------------------------------------- */
export const deleteOrders = async (req, res) => {
  try {
    const { orderCodes } = req.body;

    if (!orderCodes?.length) {
      return res.json({ success: false, message: "삭제할 항목 없음" });
    }

    // 삭제 가능한지 체크 (order_state_code = 0 인 경우만 삭제 가능)
    const placeholders = orderCodes.map(() => "?").join(",");
    const [rows] = await db_query(
      `SELECT order_code, order_state_code 
       FROM ${TABLE.TB_ORDER}
       WHERE order_code IN (${placeholders})`,
      orderCodes
    );

    if (!rows.length) {
      return res.json({ success: false, message: "존재하지 않는 데이터입니다." });
    }

    // order_state_code가 0이 아닌 데이터가 있는지 체크
    const invalid = rows.filter((r) => r.order_state_code !== 0);

    if (invalid.length > 0) {
      const invalidList = invalid.map((i) => i.order_code).join(", ");
      return res.json({
        success: false,
        message: `수주코드: ${invalidList}는 진행 중인 수주이므로 삭제할 수 없습니다.`,
      });
    }

    // 삭제 처리
    await db_query(`DELETE FROM ${TABLE.TB_ORDER} WHERE order_code IN (${placeholders})`, orderCodes);

    return res.json({ success: true });
  } catch (err) {
    return res.json({ success: false, message: err.message });
  }
};

/* ---------------------------------------------------------
   📌 6. 샘플 엑셀 다운로드
--------------------------------------------------------- */
export const downloadSampleExcel = async (req, res) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const filePath = path.resolve(__dirname, "../../resources/xlsx/일반수주_업로드_양식.xlsx");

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

/* ---------------------------------------------------------
   📌 7. 엑셀 업로드 처리
--------------------------------------------------------- */
export const uploadOrdersExcel = async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: "엑셀 파일이 없습니다." });
    }

    // 메모리 버퍼에서 워크북 로드
    const workbook = XLSX.read(file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // 시트 데이터를 JSON으로 변환 (header 첫 줄 사용)
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    // 날짜 포맷 변환 YYYY.MM.DD -> YYYY-MM-DD
    const normalizeDate = (s) => {
      if (!s) return null;
      const cleaned = String(s).replace(/\./g, "-");
      return cleaned;
    };

    // 열 매핑
    const parsed = rows.map((r, idx) => {
      const order_code = String(r["수주코드"] ?? "").trim();
      const product_code = String(r["제품코드"] ?? "").trim();
      const customer_code = String(r["거래처코드"] ?? "").trim();
      const qty = Number(String(r["수량"] ?? "0").replace(/[,]/g, "")) || 0;
      const price = Number(String(r["단가(₩)"] ?? "0").replace(/[,]/g, "")) || 0;
      const issue_dt_raw = String(r["발행일(YYYY.MM.DD)"] ?? "").trim();
      const closing_dt_raw = String(r["마감일(YYYY.MM.DD)"] ?? "").trim();
      const remark = String(r["비고"] ?? "").trim();

      return {
        order_code,
        product_code,
        customer_code,
        qty,
        price,
        issue_dt: normalizeDate(issue_dt_raw),
        closing_dt: normalizeDate(closing_dt_raw),
        remark,
        row_index: idx + 1,
      };
    });

    // 개별 처리
    let insertedCount = 0;
    let skipped = [];

    for (const p of parsed) {
      const cleanQty = Number(p.qty) || 0;
      const cleanPrice = Number(p.price) || 0;

      if (cleanQty <= 0 || cleanPrice <= 0) {
        skipped.push({
          row_index: p.row_index,
          order_code: p.order_code,
          reason: "수량 또는 단가가 0입니다.",
        });
        continue;
      }

      // 수주코드 중복 체크
      const [existRows] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE order_code = ?`, [p.order_code]);
      if (existRows.length > 0) {
        skipped.push({
          row_index: p.row_index,
          order_code: p.order_code,
          reason: "이미 사용 중인 수주코드입니다.",
        });
        continue;
      }

      // 제품코드 유효성 체크
      const [validProduct] = await db_query(`SELECT product_code FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`, [
        p.product_code,
      ]);
      if (validProduct.length === 0) {
        skipped.push({
          row_index: p.row_index,
          order_code: p.order_code,
          reason: "유효하지 않은 제품코드입니다.",
        });
        continue;
      }

      // 거래처코드 유효성 체크 (입력된 경우만)
      if (p.customer_code) {
        const [validCustomer] = await db_query(
          `SELECT customer_code FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_code = ?`,
          [p.customer_code]
        );
        if (validCustomer.length === 0) {
          skipped.push({
            row_index: p.row_index,
            order_code: p.order_code,
            reason: "유효하지 않은 거래처코드입니다.",
          });
          continue;
        }
      }

      // ID 생성 및 저장
      const orderId = await generateOrderId();

      await db_query(
        `INSERT INTO ${TABLE.TB_ORDER}
          (id, order_code, order_state_code, product_code, customer_code, qty, price, issue_user_id, issue_dt, closing_dt, remark, created_user_id)
         VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          p.order_code,
          p.product_code,
          p.customer_code || null,
          cleanQty,
          cleanPrice,
          req?.user?.id ?? "system",
          p.issue_dt,
          p.closing_dt,
          p.remark || "",
          req?.user?.id ?? "system",
        ]
      );

      insertedCount += 1;
    }

    return res.json({ success: true, count: insertedCount, skipped });
  } catch (err) {
    await logError({
      message: "엑셀 업로드 처리 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "엑셀 업로드 중 오류가 발생했습니다." });
  }
};

/* ---------------------------------------------------------
   📌 8. PDF 지시서 생성 함수
--------------------------------------------------------- */
const generateOrderSheetPDF = async (orderData) => {
  const { orderId, order_code, product_code, customer_code, warehouse_code, qty, price, issue_dt, closing_dt, remark } =
    orderData;

  // EJS 템플릿 경로
  const templatePath = path.resolve(__dirname, "../../views/pages/가공생산관리/지시서_DAHER.ejs");

  // 제품 정보 조회
  const [products] = await db_query(`SELECT * FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`, [product_code]);
  const product = products[0] || {};

  // 거래처 정보 조회
  const [customers] = await db_query(`SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_code = ?`, [
    customer_code,
  ]);
  const customer = customers[0] || {};

  // 창고 정보 조회
  const [warehouses] = await db_query(`SELECT * FROM ${TABLE.TB_WAREHOUSE} WHERE warehouse_code = ?`, [warehouse_code]);
  const warehouse = warehouses[0] || {};

  // EJS 데이터 준비
  const cur_date = new Date().toISOString().split("T")[0];
  const item = {
    id: orderId,
    order_code,
    order_no: order_code, // 호환성
    product_code,
    product_name: product.product_name || "",
    customer_code,
    customer_name: customer.customer_name || "",
    warehouse_code,
    warehouse_name: warehouse.warehouse_name || "WH01",
    qty,
    price,
    issue_dt,
    closing_dt,
    remark,
  };

  // EJS 렌더링
  const html = await ejs.renderFile(templatePath, { cur_date, item });

  // Puppeteer로 PDF 생성
  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "networkidle0" });

  // PDF 생성
  const pdfPath = path.join(PDF_DIR, `${orderId}.pdf`);
  await page.pdf({
    path: pdfPath,
    format: "A4",
    printBackground: true,
    margin: {
      top: "10mm",
      bottom: "10mm",
      left: "10mm",
      right: "10mm",
    },
  });

  await browser.close();

  return pdfPath;
};

/* ---------------------------------------------------------
   📌 9. PDF 지시서 조회/다운로드
--------------------------------------------------------- */
export const getOrderSheetPDF = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ success: false, message: "주문 ID가 필요합니다." });
    }

    let pdfPath = path.join(PDF_DIR, `${orderId}.pdf`);

    // 파일 존재 여부 확인 - 없으면 새로 생성
    if (!fs.existsSync(pdfPath)) {
      // DB에서 주문 정보 조회
      const [orders] = await db_query(`SELECT * FROM ${TABLE.TB_ORDER} WHERE id = ?`, [orderId]);

      if (orders.length === 0) {
        return res.status(404).json({ success: false, message: "해당 수주 정보를 찾을 수 없습니다." });
      }

      const order = orders[0];

      // PDF 생성
      try {
        pdfPath = await generateOrderSheetPDF({
          orderId: order.id,
          order_code: order.order_code,
          product_code: order.product_code,
          customer_code: order.customer_code,
          warehouse_code: order.warehouse_code,
          qty: order.qty,
          price: order.price,
          issue_dt: order.issue_dt,
          closing_dt: order.closing_dt,
          remark: order.remark,
        });
      } catch (pdfErr) {
        console.error("PDF 생성 오류:", pdfErr);
        return res.status(500).json({ success: false, message: "지시서 PDF 생성 중 오류가 발생했습니다." });
      }
    }

    // PDF 파일 전송
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${orderId}.pdf"`);

    const fileStream = fs.createReadStream(pdfPath);
    fileStream.pipe(res);
  } catch (err) {
    await logError({
      message: "PDF 지시서 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "PDF 조회 중 오류가 발생했습니다." });
  }
};
