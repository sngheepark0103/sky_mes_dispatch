// controllers/sales/assmOrderController.js
import { STATE, TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";
import XLSX from "xlsx";

const generateAssmOrderId = async (offset = 0) => {
  const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE id REGEXP '^E[0-9]{8}$' ORDER BY id DESC LIMIT 1`);

  let seq = 1;
  if (rows.length > 0) {
    const lastId = rows[0].id;
    const lastSeq = parseInt(lastId.slice(1), 10);
    seq = lastSeq + 1;
  }

  return `E${String(seq + offset).padStart(8, "0")}`;
};

const normalizeAssmOrderId = (id) => {
  return String(id || "").trim().toUpperCase();
};

const isValidAssmOrderId = (id) => {
  return /^[A-Z0-9]{9}$/.test(normalizeAssmOrderId(id));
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

    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE UPPER(id) = ?`, [normalizeAssmOrderId(id)]);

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
          whereConditions.push(`planner_user.user_name LIKE ?`);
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
                planner_user.user_name AS issue_user_name
            FROM ${TABLE.TB_ASSM_ORDER} o
            LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p
                ON o.product_code = p.product_code
            LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c
                ON o.customer_code = c.customer_code
            LEFT JOIN (
                SELECT
                    product_code,
                    MAX(created_user_id) AS planner_user_id
                FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING}
                WHERE rev_used = 1
                GROUP BY product_code
            ) current_routing
                ON o.product_code = current_routing.product_code
            LEFT JOIN ${TABLE.TB_USER_INFO} planner_user
                ON current_routing.planner_user_id = planner_user.user_id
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
        ON t1.product_code = t2.product_code AND t2.rev_used = 1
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

    if (custom_order_id && custom_order_id.trim()) {
      const normalizedOrderId = normalizeAssmOrderId(custom_order_id);

      if (!isValidAssmOrderId(normalizedOrderId)) {
        return res.send(`
          <script>
            alert("Order no는 9자리로 입력해주세요.");
            history.back();
          </script>
        `);
      }

      const [existing] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE UPPER(id) = ?`, [normalizedOrderId]);
      if (existing.length > 0) {
        return res.send(`
          <script>
            alert("이미 존재하는 Order no입니다. 다른 값을 입력해주세요.");
            history.back();
          </script>
        `);
      }
      orderId = normalizedOrderId;
    } else {
      // 기존 자동 생성 로직 사용
      orderId = await generateAssmOrderId();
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
        req.session?.user?.id ?? "system",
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
        a.remark,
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
    const { id, product_code, customer_code, qty, price, issue_dt, closing_dt, remark } = req.body;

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
        remark          = ?,
        updated_user_id = ?,
        updated_at     = NOW()
      WHERE id = ?
    `,
      [product_code, customer_code || null, cleanQty, cleanPrice, issue_dt, closing_dt, remark || "", req.session?.user?.id ?? "system", id]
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

    // 물리 삭제 처리 (Hard Delete)
    const validIds = rows.map((r) => r.id);
    const deletePlaceholders = validIds.map(() => "?").join(",");

    await db_query(
      `DELETE FROM ${TABLE.TB_ASSM_ORDER}
      WHERE id IN (${deletePlaceholders})`,
      validIds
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
    const workbook = XLSX.read(file.buffer, {
      type: "buffer",
      cellDates: true, // 🔥 핵심
    });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // 시트 데이터를 JSON으로 변환 (header 첫 줄 사용)
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    if (rows.length === 0) {
      conn.release();
      return res.json({ success: false, message: "업로드할 데이터가 없습니다." });
    }

    // 날짜 포맷 변환 YYYY.MM.DD -> YYYY-MM-DD
    const normalizeDate = (value) => {
      if (!value || value === "-" || value === "") return null;

      // ✅ Date 객체 (cellDates: true)
      if (value instanceof Date) {
        const yyyy = value.getFullYear();
        const mm = String(value.getMonth() + 1).padStart(2, "0");
        const dd = String(value.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`; // 🔥 MySQL DATE 형식
      }

      // 문자열
      if (typeof value === "string") {
        return value.trim().replace(/\./g, "-").replace(/\//g, "-");
      }

      return null;
    };

    const toMysqlDate = (v) => {
      if (!v) return null;

      if (v instanceof Date) {
        const yyyy = v.getFullYear();
        const mm = String(v.getMonth() + 1).padStart(2, "0");
        const dd = String(v.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
      }

      if (typeof v === "string") {
        // Wed Jan 28 2026 ... 같은 문자열 차단
        if (v.length > 10) return v.slice(0, 10);
        return v;
      }

      return null;
    };

    // 열 매핑 (새로운 헤더 기준)
    const parsed = rows.map((r, idx) => {
      const order_no = normalizeAssmOrderId(r["Order No"] ?? "");
      const product_code = String(r["Part no"] ?? "").trim();
      const customer_code = String(r["거래처코드"] ?? "").trim();
      const qty = Number(String(r["수량"] ?? "0").replace(/[,]/g, "")) || 0;
      const issue_dt_raw = r["수주일(YYYY.MM.DD)"];
      const closing_dt_raw = r["납기일(YYYY.MM.DD)"];
      const issue_user_name = String(r["영업담당자"] ?? "").trim();
      const remark = String(r["비고"] ?? "").trim();

      return {
        order_no,
        product_code,
        customer_code,
        qty,
        issue_dt: normalizeDate(issue_dt_raw),
        closing_dt: normalizeDate(closing_dt_raw),
        issue_user_name,
        remark: remark === "-" ? "" : remark,
        row_index: idx + 2, // 헤더가 1행이므로 데이터는 2행부터
      };
    });

    // 유효성 검사 오류 목록
    const errors = [];

    // KAI Order No 중복 체크용 Set (엑셀 내 중복 방지)
    const kaiOrderNoSet = new Set();

    // 1단계: 유효성 검사 (전체 데이터) - ID 생성 전에 수행
    for (const p of parsed) {
      // 수량 체크
      if (p.qty <= 0) {
        errors.push({ row: p.row_index, reason: "수량이 0 이하입니다." });
        continue;
      }

      // Part no 유효성 체크 (cost도 함께 조회)
      const [validProduct] = await db_query(
        `SELECT product_code, cost FROM ${TABLE.TB_ASSM_PRODUCT} WHERE product_code = ?`,
        [p.product_code]
      );
      if (validProduct.length === 0) {
        errors.push({ row: p.row_index, reason: `유효하지 않은 Part no입니다. (${p.product_code})` });
        continue;
      }
      // 단가 저장 (price 계산용)
      p.cost = Number(validProduct[0].cost) || 0;

      // 거래처코드 유효성 체크
      if (!p.customer_code) {
        errors.push({ row: p.row_index, reason: "거래처코드가 비어있습니다." });
        continue;
      }
      const [validCustomer] = await db_query(
        `SELECT customer_code FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_code = ?`,
        [p.customer_code]
      );
      if (validCustomer.length === 0) {
        errors.push({ row: p.row_index, reason: `유효하지 않은 거래처코드입니다. (${p.customer_code})` });
        continue;
      }

      // 영업담당자 유효성 체크
      if (!p.issue_user_name) {
        errors.push({ row: p.row_index, reason: "영업담당자가 비어있습니다." });
        continue;
      }
      const [validUser] = await db_query(`SELECT user_id FROM ${TABLE.TB_USER_INFO} WHERE user_name = ?`, [
        p.issue_user_name,
      ]);
      if (validUser.length === 0) {
        errors.push({ row: p.row_index, reason: `유효하지 않은 영업담당자입니다. (${p.issue_user_name})` });
        continue;
      }
      p.issue_user_id = validUser[0].user_id;

      if (p.order_no) {
        if (!isValidAssmOrderId(p.order_no)) {
          errors.push({ row: p.row_index, reason: `올바르지 않은 Order No입니다. (${p.order_no})` });
          continue;
        }
        // 엑셀 내 중복 체크
        if (kaiOrderNoSet.has(p.order_no)) {
          errors.push({ row: p.row_index, reason: `엑셀 내 중복된 Order No입니다. (${p.order_no})` });
          continue;
        }
        kaiOrderNoSet.add(p.order_no);

        // DB 중복 확인
        const [existing] = await db_query(`SELECT id FROM ${TABLE.TB_ASSM_ORDER} WHERE UPPER(id) = ?`, [p.order_no]);
        if (existing.length > 0) {
          errors.push({ row: p.row_index, reason: `이미 존재하는 Order No입니다. (${p.order_no})` });
          continue;
        }
      }

      // 유효성 검사 통과 표시
      p.validated = true;
    }

    // 유효성 검사 실패 시 오류 반환 (트랜잭션 시작 전)
    if (errors.length > 0) {
      conn.release();
      const errorMessages = errors.map((e) => `${e.row}행: ${e.reason}`).join("\n");
      return res.json({
        success: false,
        message: `유효성 검사 실패로 전체 업로드가 취소되었습니다.\n\n${errorMessages}`,
        errors,
      });
    }

    // 유효성 검사 통과한 항목만 필터링
    const validItems = parsed.filter((p) => p.validated);

    // 2단계: Order ID 생성 (E~~ 패턴용 offset 관리)
    let eOffset = 0;
    for (const p of validItems) {
      if (p.order_no) {
        p.generated_order_id = p.order_no;
      } else {
        p.generated_order_id = await generateAssmOrderId(eOffset);
        eOffset++;
      }
    }

    // 3단계: 트랜잭션 시작 및 데이터 삽입
    await conn.beginTransaction();

    let insertedCount = 0;
    for (const p of validItems) {
      // price = 단가(cost) * 수량(qty)
      const calculatedPrice = p.cost * p.qty;

      // 날짜 타입 변환
      const issueDt =
        p.issue_dt instanceof Date
          ? `${p.issue_dt.getFullYear()}-${String(p.issue_dt.getMonth() + 1).padStart(2, "0")}-${String(
              p.issue_dt.getDate()
            ).padStart(2, "0")}`
          : p.issue_dt;

      const closingDt =
        p.closing_dt instanceof Date
          ? `${p.closing_dt.getFullYear()}-${String(p.closing_dt.getMonth() + 1).padStart(2, "0")}-${String(
              p.closing_dt.getDate()
            ).padStart(2, "0")}`
          : p.closing_dt;

      await conn.query(
        `INSERT INTO ${TABLE.TB_ASSM_ORDER}
          (id, order_state_code, product_code, customer_code, qty, price, issue_user_id, issue_dt, closing_dt, remark, created_user_id)
         VALUES (?, ${STATE.일반수주_등록}, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.generated_order_id,
          p.product_code,
          p.customer_code,
          p.qty,
          calculatedPrice, // price = cost * qty
          p.issue_user_id,
          toMysqlDate(issueDt),
          toMysqlDate(closingDt),
          p.remark || "",
          req.session?.user?.id ?? "system",
        ]
      );
      insertedCount++;
    }

    await conn.commit();
    conn.release();

    return res.json({
      success: true,
      message: `${insertedCount}건이 정상적으로 등록되었습니다.`,
      count: insertedCount,
    });
  } catch (err) {
    await conn.rollback();
    conn.release();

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