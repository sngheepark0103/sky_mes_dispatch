// controllers/sales/orderController.js
import { STATE, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";
import XLSX from "xlsx";

const generateOrderId = async (customerCode) => {
  const upperCustomerCode = (customerCode || "").toUpperCase();

  if (upperCustomerCode === "KAI") {
    // KAI: 년도 + 5자리 시퀀스
    const year = String(new Date().getFullYear());

    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE id LIKE ? ORDER BY id DESC LIMIT 1`, [
      `${year}%`,
    ]);

    let seq = 1;
    if (rows.length > 0) {
      const lastId = rows[0].id;
      const lastSeq = parseInt(lastId.slice(-5), 10);
      seq = lastSeq + 1;
    }

    return `${year}${String(seq).padStart(5, "0")}`;
  } else {
    // 그 외: L3 + 9자리 시퀀스
    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE id LIKE 'L3%' ORDER BY id DESC LIMIT 1`);

    let seq = 1;
    if (rows.length > 0) {
      const lastId = rows[0].id;
      const lastSeq = parseInt(lastId.slice(2), 10); // "L3" 이후 9자리 추출
      seq = lastSeq + 1;
    }

    return `L3${String(seq).padStart(8, "0")}`;
  }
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
   📌 Order no 중복 확인 API
--------------------------------------------------------- */
export const checkOrderIdExists = async (req, res) => {
  try {
    const { id } = req.query;
    if (!id || !id.trim()) {
      return res.json({ success: false, message: "ID가 필요합니다." });
    }

    const [rows] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE id = ?`, [id.trim()]);

    res.json({ success: true, exists: rows.length > 0 });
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
        AND o.order_state_code != ${STATE.삭제}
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
      SELECT t1.*
      FROM ${TABLE.TB_PRODUCT} AS t1
      LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} AS t2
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
      const [existing] = await db_query(`SELECT id FROM ${TABLE.TB_ORDER} WHERE id = ?`, [custom_order_id.trim()]);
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
      orderId = await generateOrderId(customer_code);
    }

    // 저장
    await db_query(
      `INSERT INTO ${TABLE.TB_ORDER}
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

    return res.redirect("/orders");
  } catch (err) {
    console.error(err);
    return res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 일반수주 수정 페이지
--------------------------------------------------------- */
export const renderOrderUpdate = async (req, res) => {
  try {
    const { id } = req.params;
    // 수주 단건 조회
    const [orders] = await db_query(
      `
      select a.id,
        a.product_code ,
        a. qty,
        a.price ,
        a.issue_user_id,
        a.issue_dt,
        a.closing_dt,
        a.customer_code,
        b.user_name 
        from ${TABLE.TB_ORDER} a
        inner join ${TABLE.TB_USER_INFO} b
        on a.issue_user_id = b.user_id 
         WHERE a.id = ?
          AND a.order_state_code != ${STATE.삭제}
          `,
      [id]
    );
    if (orders.length === 0) {
      return res.send(`<script>alert("수주 정보를 찾을 수 없습니다."); history.back();</script>`);
    }

    const order = orders[0];

    // 공통 마스터 데이터 (등록 페이지와 동일)

    res.render("pages/영업관리/일반수주_UPD", {
      title: "일반수주 수정",
      order,
    });
  } catch (err) {
    console.error("수정 페이지 오류:", err);
    res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 일반수주 수정 처리
--------------------------------------------------------- */
/* ---------------------------------------------------------
   📌 일반수주 수정 처리 (ID 기준)
--------------------------------------------------------- */
export const updateOrder = async (req, res) => {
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
      UPDATE ${TABLE.TB_ORDER}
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

    return res.redirect("/orders");
  } catch (err) {
    console.error("수주 수정 오류:", err);
    return res.send(`<pre>${err.message}</pre>`);
  }
};

/* ---------------------------------------------------------
   📌 5. 일반수주 선택삭제
--------------------------------------------------------- */
export const deleteOrders = async (req, res) => {
  try {
    const { orderIds } = req.body;

    if (!orderIds?.length) {
      return res.json({ success: false, message: "삭제할 항목 없음" });
    }

    // 삭제 가능한지 체크 (order_state_code = 0 인 경우만 삭제 가능)
    const placeholders = orderIds.map(() => "?").join(",");
    const [rows] = await db_query(
      `SELECT id, order_state_code 
       FROM ${TABLE.TB_ORDER}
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
        message: `Order no: [${invalidList}]는 진행 중인 수주이므로 삭제할 수 없습니다.`,
      });
    }

    // Soft Delete 처리 - order_state_code를 STATE.삭제(900)로 변경
    const validIds = rows.map((r) => r.id);
    const updatePlaceholders = validIds.map(() => "?").join(",");
    await db_query(
      `UPDATE ${TABLE.TB_ORDER} 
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
      const product_code = String(r["Part no"] ?? "").trim();
      const customer_code = String(r["거래처코드"] ?? "").trim();
      const qty = Number(String(r["수량"] ?? "0").replace(/[,]/g, "")) || 0;
      const price = Number(String(r["단가(₩)"] ?? "0").replace(/[,]/g, "")) || 0;
      const issue_dt_raw = String(r["발행일(YYYY.MM.DD)"] ?? "").trim();
      const closing_dt_raw = String(r["마감일(YYYY.MM.DD)"] ?? "").trim();
      const remark = String(r["비고"] ?? "").trim();

      return {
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
          reason: "수량 또는 단가가 0입니다.",
        });
        continue;
      }

      // Part no 유효성 체크
      const [validProduct] = await db_query(`SELECT product_code FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`, [
        p.product_code,
      ]);
      if (validProduct.length === 0) {
        skipped.push({
          row_index: p.row_index,
          reason: "유효하지 않은 Part o입니다.",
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
            reason: "유효하지 않은 거래처코드입니다.",
          });
          continue;
        }
      }

      // ID 생성 및 저장
      const orderId = await generateOrderId();

      await db_query(
        `INSERT INTO ${TABLE.TB_ORDER}
          (id, order_state_code, product_code, customer_code, qty, price, issue_user_id, issue_dt, closing_dt, remark, created_user_id)
         VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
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

//  지시서 페이지 조회 (HTML 렌더링)
export const viewOrderSheet = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({ success: false, message: "주문 ID가 필요합니다." });
    }

    // DB에서 주문 정보 조회
    const [orders] = await db_query(
      `SELECT o.*,
        (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = o.issue_user_id) AS issue_user_name
      FROM ${TABLE.TB_ORDER} o 
      WHERE o.id = ?
        AND o.order_state_code != ${STATE.삭제}`,
      [orderId]
    );

    if (orders.length === 0) {
      return res.status(404).json({ success: false, message: "해당 수주 정보를 찾을 수 없습니다." });
    }

    const order = orders[0];

    // 제품 정보 조회
    const [products] = await db_query(
      `SELECT *
      FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`,
      [order.product_code]
    );
    const product = products[0] || {};

    // 거래처 정보 조회
    const [customers] = await db_query(`SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_code = ?`, [
      order.customer_code,
    ]);
    const customer = customers[0] || {};

    // 창고 정보 조회
    const [warehouses] = await db_query(`SELECT * FROM ${TABLE.TB_WAREHOUSE} WHERE warehouse_code = ?`, [
      order.warehouse_code,
    ]);
    const warehouse = warehouses[0] || {};

    // bom
    let bom = {};
    let bomMaterials = [];
    const [boms] = await db_query(
      `
      SELECT *,
        (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = created_user_id) AS created_user_name,
        (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = updated_user_id) AS updated_user_name
      FROM ${TABLE.TB_BOM}
      WHERE product_code = ?
      ORDER BY bom_rev DESC
      LIMIT 1
    `,
      [order.product_code]
    );
    if (boms.length > 0) {
      bom = boms[0];
      // bom material
      [bomMaterials] = await db_query(
        `
      SELECT *
      FROM ${TABLE.TB_BOM_MATERIAL}
        JOIN ${TABLE.TB_MATERIAL} ON ${TABLE.TB_BOM_MATERIAL}.material_code = ${TABLE.TB_MATERIAL}.material_code
      WHERE product_code = ?
        AND bom_rev = ?
      ORDER BY bom_seq ASC
    `,
        [bom.product_code, bom.bom_rev]
      );
    }

    // routing
    const [routings] = await db_query(
      `
      SELECT *
      FROM (
        SELECT 
          r.*,
          p.process_name,
          f.facility_name,
          f.facility_type,
          f.location,
          f.manufacturer,
          f.model,
          (SELECT user_name FROM TB_USER_INFO WHERE user_id = r.app_by_user_id) AS app_by_user_name,
          (SELECT user_name FROM TB_USER_INFO WHERE user_id = r.qa_app_by_user_id) AS qa_app_by_user_name
        FROM ${TABLE.TB_PRODUCT_ROUTING} r
        JOIN ${TABLE.TB_PROCESS} p 
          ON r.process_code = p.process_code
        LEFT JOIN ${TABLE.TB_FACILITY} f 
          ON r.facility_code = f.facility_code
        WHERE r.product_code = ?

        UNION ALL

        SELECT
          r.*,
          '페이지전환' AS process_name,
          '-' AS facility_name,
          '-' AS facility_type,
          '-' AS location,
          '-' AS manufacturer,
          '-' AS model,
          (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.app_by_user_id) AS app_by_user_name,
          (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.qa_app_by_user_id) AS qa_app_by_user_name
        FROM ${TABLE.TB_PRODUCT_ROUTING} r
        WHERE r.product_code = ?
          AND r.process_code = '페이지전환'
      ) t
      ORDER BY routing_seq ASC
      `,
      [order.product_code, order.product_code]
    );


    // process documents
    let processDocuments = [];
    const processDocumentMap = {};
    if (routings.length > 0) {
      [processDocuments] = await db_query(
        `
      SELECT pd.*, d.document_code, d.document_type, d.rev, d.adcn_rev, d.document_name, d.remark
      FROM ${TABLE.TB_PROCESS_DOCUMENT} as pd
      JOIN ${TABLE.TB_DOCUMENT} d ON pd.document_id = d.id
      WHERE pd.process_code IN (?)
    `,
        [routings.map((r) => r.process_code)]
      );

      // 공정별로 문서 묶기
      processDocuments.forEach((doc) => {
        if (!processDocumentMap[doc.process_code]) {
          processDocumentMap[doc.process_code] = [];
        }
        processDocumentMap[doc.process_code].push(doc);
      });
    }

    // EJS 데이터 준비
    const cur_date = new Date().toISOString().split("T")[0];
    const item = {
      id: orderId,
      order: order,
      product: product,
      customer: customer,
      warehouse: warehouse,
      bom: bom,
      bom_materials: bomMaterials,
      routings: routings,

      basic_documents: [],
      process_document_list: Object.values(processDocumentMap).flat(),
      process_document_map: processDocumentMap,
    };

    if (customer.customer_code && customer.customer_code === "KAI") {
      // KAI 전용 지시서 템플릿
      return res.render("pages/가공생산관리/지시서_KAI", { cur_date, item });
    }

    // EJS 템플릿 렌더링
    return res.render("pages/가공생산관리/지시서_DAHER", { cur_date, item });
  } catch (err) {
    await logError({
      message: "지시서 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "지시서 조회 중 오류가 발생했습니다." });
  }
};
