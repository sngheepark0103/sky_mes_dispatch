// controllers/sales/assmOrderController.js
import { STATE, TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";
import XLSX from "xlsx";

const generateAssmOrderId = async (customerCode, offset = 0) => {
  const upperCustomerCode = (customerCode || "").toUpperCase();

  if (upperCustomerCode === "KAI") {
    // KAI: 년도 + 5자리 시퀀스
    const year = String(new Date().getFullYear());

    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE id LIKE ? ORDER BY id DESC LIMIT 1`, [
      `${year}%`,
    ]);

    let seq = 1;
    if (rows.length > 0) {
      const lastId = rows[0].id;
      const lastSeq = parseInt(lastId.slice(-5), 10);
      seq = lastSeq + 1;
    }

    return `${year}${String(seq + offset).padStart(5, "0")}`;
  } else {
    // 그 외: L3 + 7자리 시퀀스 (총 9자리)
    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE id LIKE 'L3%' ORDER BY id DESC LIMIT 1`);

    let seq = 1;
    if (rows.length > 0) {
      const lastId = rows[0].id;
      const lastSeq = parseInt(lastId.slice(2), 10); // "L3" 이후 7자리 추출
      seq = lastSeq + 1;
    }

    return `L3${String(seq + offset).padStart(7, "0")}`;
  }
};

/* ---------------------------------------------------------
   📌 조립 제품 목록 API (검색형 콤보박스용)
--------------------------------------------------------- */
export const getAssmProductList = async (req, res) => {
  try {
    const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_ASSM_PRODUCT}
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
};

/* ---------------------------------------------------------
   📌 거래처 목록 API
--------------------------------------------------------- */
export const getAssmCustomerList = async (req, res) => {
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
   📌 Order no 중복 확인 API
--------------------------------------------------------- */
export const checkAssmOrderIdExists = async (req, res) => {
  try {
    const { id } = req.query;
    if (!id || !id.trim()) {
      return res.json({ success: false, message: "ID가 필요합니다." });
    }

    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?`, [id.trim()]);

    res.json({ success: true, exists: rows.length > 0 });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
};

/* ---------------------------------------------------------
   📌 1. 조립 일반수주 메인 페이지
--------------------------------------------------------- */
export const renderAssmOrderPage = (req, res) => {
  res.render("pages/영업관리/조립일반수주", {
    title: "영업관리 - 조립 일반수주",
  });
};

/* ---------------------------------------------------------
   📌 2. 조립 일반수주 목록(JSON)
--------------------------------------------------------- */
export const getAssmOrderList = async (req, res) => {
  try {
    const { order_no_list, filterType, filterKeyword, filterDateType, dateStart, dateEnd } = req.query;

    // 기본 쿼리 및 파라미터
    let whereConditions = [`o.order_state_code >= ${STATE.일반수주_등록}`, `o.order_state_code != ${STATE.삭제}`];
    let queryParams = [];

    /* ------------------------------------------------------
       📌 Order No 다중검색 (order_no_list: 공백으로 구분된 문자열)
      ------------------------------------------------------ */
    if (order_no_list && order_no_list.trim()) {
      const orderNos = order_no_list
        .trim()
        .split(/\s+/)
        .filter((v) => v.length > 0);
      if (orderNos.length > 0) {
        const placeholders = orderNos.map(() => "?").join(", ");
        whereConditions.push(`o.id IN (${placeholders})`);
        queryParams.push(...orderNos);
      }
    }

    // 검색유형 + 검색어 필터
    if (filterType && filterKeyword && filterKeyword.trim()) {
      const keyword = filterKeyword.trim();

      if (filterType === "product_no") {
        whereConditions.push(`o.product_code LIKE ?`);
        queryParams.push(`%${keyword}%`);
      } else if (filterType === "product_name") {
        whereConditions.push(`p.product_name LIKE ?`);
        queryParams.push(`%${keyword}%`);
      } else if (filterType === "customer_name") {
        whereConditions.push(`c.customer_name LIKE ?`);
        queryParams.push(`%${keyword}%`);
      } else if (filterType === "issue_user_name") {
        whereConditions.push(`u.user_name LIKE ?`);
        queryParams.push(`%${keyword}%`);
      }
    }

    // 날짜유형 필터
    if (filterDateType && filterDateType !== "all") {
      if (dateStart) {
        whereConditions.push(`o.${filterDateType} >= ?`);
        queryParams.push(dateStart);
      }
      if (dateEnd) {
        whereConditions.push(`o.${filterDateType} <= ?`);
        queryParams.push(dateEnd);
      }
    }

    const whereClause = whereConditions.join(" AND ");

    const [rows] = await db_query(
      `
      SELECT 
        o.*,
        p.product_name,
        c.customer_name,
        u.user_name AS issue_user_name
      FROM ${TABLE.TB_ASSM_ORDER} o
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON o.customer_code = c.customer_code
      LEFT JOIN ${TABLE.TB_USER_INFO} u ON o.issue_user_id = u.user_id
      WHERE ${whereClause}
      ORDER BY o.created_at DESC
    `,
      queryParams
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("조립 주문 목록 조회 오류:", err);
    res.json({ success: false, message: "조회 실패" });
  }
};

/* ---------------------------------------------------------
   📌 3. 조립 일반수주 등록 페이지 — 제품/거래처 목록 전달
--------------------------------------------------------- */
export const renderAssmOrderInsert = async (req, res) => {
  try {
    const [products] = await db_query(`
      SELECT t1.*
      FROM ${TABLE.TB_ASSM_PRODUCT} AS t1
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT_ROUTING} AS t2
        ON t1.product_code = t2.product_code
      WHERE t2.routing_seq IS NOT NULL
      GROUP BY t1.id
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

    res.render("pages/영업관리/조립일반수주_INS", {
      title: "조립 일반수주 등록",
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
   📌 4. 조립 일반수주 등록 처리
--------------------------------------------------------- */
export const insertAssmOrder = async (req, res) => {
  try {
    const {
      product_code,
      customer_code,
      warehouse_code,
      qty,
      price,
      issue_dt,
      closing_dt,
      remark,
      issue_user_id,
      custom_order_id,
    } = req.body;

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

    let orderId;

    // KAI 거래처이고 custom_order_id가 있으면 해당 ID 사용
    const upperCustomerCode = (customer_code || "").toUpperCase();
    if (upperCustomerCode === "KAI" && custom_order_id && custom_order_id.trim()) {
      // 중복 확인
      const [existing] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE id = ?`, [custom_order_id.trim()]);
      if (existing.length > 0) {
        return res.send(`
          <script>
            alert("이미 존재하는 Order no입니다. 다른 값을 입력해주세요.");
            history.back();
          </script>
        `);
      }
      orderId = custom_order_id.trim();
    } else {
      // 기존 자동 생성 로직 사용
      orderId = await generateAssmOrderId(customer_code);
    }

    // 저장
    await db_query(
      `INSERT INTO ${TABLE.TB_ASSM_ORDER}
        (id, order_state_code, product_code, customer_code, warehouse_code, qty, price, issue_user_id, issue_dt, closing_dt, remark, created_user_id)
       VALUES (?, ${STATE.일반수주_등록}, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        product_code,
        customer_code || null,
        warehouse_code || null,
        cleanQty,
        cleanPrice,
        issue_user_id,
        issue_dt,
        closing_dt,
        remark || "",
        req?.user?.id ?? "system",
      ]
    );

    return res.redirect("/assm-orders");
  } catch (err) {
    console.error(err);
    return res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 조립 일반수주 수정 페이지
--------------------------------------------------------- */
export const renderAssmOrderUpdate = async (req, res) => {
  try {
    const { id } = req.params;
    // 수주 단건 조회
    const [orders] = await db_query(
      `
      SELECT a.id,
        a.product_code,
        a.qty,
        a.price,
        a.issue_user_id,
        a.issue_dt,
        a.closing_dt,
        a.customer_code,
        b.user_name 
      FROM ${TABLE.TB_ASSM_ORDER} a
      INNER JOIN ${TABLE.TB_USER_INFO} b
        ON a.issue_user_id = b.user_id 
      WHERE a.id = ?
        AND a.order_state_code != ${STATE.삭제}
      `,
      [id]
    );
    if (orders.length === 0) {
      return res.send(`<script>alert("조립 수주 정보를 찾을 수 없습니다."); history.back();</script>`);
    }

    const order = orders[0];

    res.render("pages/영업관리/조립일반수주_UPD", {
      title: "조립 일반수주 수정",
      order,
    });
  } catch (err) {
    console.error("수정 페이지 오류:", err);
    res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 조립 일반수주 수정 처리
--------------------------------------------------------- */
export const updateAssmOrder = async (req, res) => {
  try {
    const { id, product_code, customer_code, qty, price, issue_dt, closing_dt } = req.body;

    const cleanQty = Number(qty) || 0;
    const cleanPrice = Number(price) || 0;

    if (!id) {
      throw new Error("ID 누락");
    }

    if (cleanQty <= 0 || cleanPrice <= 0) {
      return res.send(`
        <script>
          alert("수량과 단가를 확인해주세요.");
          history.back();
        </script>
      `);
    }

    await db_query(
      `
      UPDATE ${TABLE.TB_ASSM_ORDER}
      SET
        product_code   = ?,
        customer_code  = ?,
        qty            = ?,
        price          = ?,
        issue_dt       = ?,
        closing_dt     = ?,
        updated_user_id = ?,
        updated_at     = NOW()
      WHERE id = ?
    `,
      [product_code, customer_code || null, cleanQty, cleanPrice, issue_dt, closing_dt, req?.user?.id ?? "system", id]
    );

    return res.redirect("/assm-orders");
  } catch (err) {
    console.error("조립 수주 수정 오류:", err);
    return res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 5. 조립 일반수주 선택삭제
--------------------------------------------------------- */
export const deleteAssmOrders = async (req, res) => {
  try {
    const { orderIds } = req.body;

    if (!orderIds?.length) {
      return res.json({ success: false, message: "삭제할 항목 없음" });
    }

    // 삭제 가능한지 체크 (order_state_code = 0 인 경우만 삭제 가능)
    const placeholders = orderIds.map(() => "?").join(",");
    const [rows] = await db_query(
      `SELECT id, order_state_code 
       FROM ${TABLE.TB_ASSM_ORDER}
       WHERE id IN (${placeholders})
         AND order_state_code != ${STATE.삭제}`,
      orderIds
    );

    if (!rows.length) {
      return res.json({ success: false, message: "존재하지 않는 데이터입니다." });
    }

    // order_state_code가 0이 아닌 데이터가 있는지 체크
    const invalid = rows.filter((r) => r.order_state_code > STATE.일반수주_등록);

    if (invalid.length > 0) {
      const invalidList = invalid.map((i) => `"${i.id}"`).join(", ");
      return res.json({
        success: false,
        message: `Order no: [${invalidList}]는 진행 중인 조립 수주이므로 삭제할 수 없습니다.`,
      });
    }

    // Soft Delete 처리 - order_state_code를 STATE.삭제(900)로 변경
    const validIds = rows.map((r) => r.id);
    const updatePlaceholders = validIds.map(() => "?").join(",");
    await db_query(
      `UPDATE ${TABLE.TB_ASSM_ORDER} 
       SET order_state_code = ${STATE.삭제},
           updated_at = NOW(),
           updated_user_id = ?
       WHERE id IN (${updatePlaceholders})`,
      [req?.user?.id ?? "system", ...validIds]
    );

    return res.json({ success: true });
  } catch (err) {
    return res.json({ success: false, message: err.message });
  }
};

/* ---------------------------------------------------------
   📌 6. 샘플 엑셀 다운로드
--------------------------------------------------------- */
export const downloadAssmSampleExcel = async (req, res) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const filePath = path.resolve(__dirname, "../../resources/xlsx/조립일반수주_업로드_양식.xlsx");

    return res.download(filePath, "조립일반수주_업로드_양식.xlsx", (err) => {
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
export const uploadAssmOrdersExcel = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const file = req.file;
    if (!file) {
      conn.release();
      return res.status(400).json({ success: false, message: "엑셀 파일이 없습니다." });
    }

    // 메모리 버퍼에서 워크북 로드
    const workbook = XLSX.read(file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // 시트 데이터를 JSON으로 변환 (header 첫 줄 사용)
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    if (rows.length === 0) {
      conn.release();
      return res.json({ success: false, message: "업로드할 데이터가 없습니다." });
    }

    // 날짜 포맷 변환 YYYY.MM.DD -> YYYY-MM-DD
    const formatDate = (val) => {
      if (!val) return null;
      const str = String(val).trim();
      // YYYY.MM.DD 또는 YYYY/MM/DD → YYYY-MM-DD
      const m = str.match(/^(\d{4})[.\/](\d{1,2})[.\/](\d{1,2})$/);
      if (m) {
        return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
      }
      // 엑셀 날짜 숫자형 처리
      if (typeof val === "number") {
        const date = XLSX.SSF.parse_date_code(val);
        return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
      }
      return str;
    };

    await conn.beginTransaction();

    let insertCount = 0;
    const skipped = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowIndex = i + 2; // 엑셀 기준 2행부터

      const product_code = String(row["Part no"] ?? "").trim();
      const customer_code = String(row["거래처코드"] ?? "").trim();
      const qty = Number(row["수량"]) || 0;
      const price = Number(row["단가"]) || 0;
      const issue_dt = formatDate(row["발행일"]);
      const closing_dt = formatDate(row["마감일"]);
      const remark = String(row["비고"] ?? "").trim();
      const issue_user_id = String(row["발행자ID"] ?? "").trim();

      // 필수값 체크
      if (!product_code || !qty || !price || !issue_dt || !closing_dt || !issue_user_id) {
        skipped.push({ row_index: rowIndex, id: "", reason: "필수값 누락" });
        continue;
      }

      try {
        const orderId = await generateAssmOrderId(customer_code, insertCount);

        await conn.query(
          `INSERT INTO ${TABLE.TB_ASSM_ORDER}
            (id, order_state_code, product_code, customer_code, qty, price, issue_user_id, issue_dt, closing_dt, remark, created_user_id)
           VALUES (?, ${STATE.일반수주_등록}, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            product_code,
            customer_code || null,
            qty,
            price,
            issue_user_id,
            issue_dt,
            closing_dt,
            remark,
            req?.user?.id ?? "system",
          ]
        );

        insertCount++;
      } catch (insertErr) {
        skipped.push({ row_index: rowIndex, id: "", reason: insertErr.message });
      }
    }

    await conn.commit();
    conn.release();

    return res.json({
      success: true,
      count: insertCount,
      skipped,
    });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("엑셀 업로드 오류:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
