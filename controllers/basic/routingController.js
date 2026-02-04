// controllers/routingController.js
import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 라우팅정보 메인 페이지 */
export const getAllRoutings = async (req, res) => {
  const { product_code } = req.query;

  let product = null;
  let routing_list = [];
  let process_list = [];
  let facility_list = [];
  let user_list = [];
  let process_obj = {};
  let facility_obj = {};

  // 오토컴플릿 용
  const [productRows] = await db_query(`SELECT * FROM ${TABLE.TB_PRODUCT}`);

  // 사용자 목록 조회
  user_list = (await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`))[0];

  if (product_code && product_code.trim() !== "") {
    const productResult = await db_query(
      `SELECT p.*, c.customer_name AS vendor_name 
       FROM ${TABLE.TB_PRODUCT} p 
       LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON p.customer_code = c.customer_code 
       WHERE p.product_code = ?`,
      [product_code]
    );
    product = productResult[0].length > 0 ? productResult[0][0] : null;

    if (product) {
      // 공정 목록 조회
      process_list = (await db_query(`SELECT * FROM ${TABLE.TB_PROCESS} ORDER BY process_code`))[0];
      for (const p of process_list) {
        process_obj[p.process_code] = p;
      }

      // 설비 목록 조회
      facility_list = (await db_query(`SELECT * FROM ${TABLE.TB_FACILITY}`))[0];
      for (const f of facility_list) {
        facility_obj[f.facility_code] = f;
      }

      // 라우팅 목록 조회
      const [rows] = await db_query(
        `SELECT * FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ? ORDER BY routing_seq ASC`,
        [product_code]
      );

      routing_list = rows.map((row) => ({
        ...row,
        process_name: process_obj[row.process_code]?.process_name || "",
        facility_name: facility_obj[row.facility_code]?.facility_name || "",
        std_time: row.labor || 0,
        work_type: row.work_type === "in" ? "사내" : row.work_type === "out" ? "외주" : row.work_type,
      }));
    }
  }

  return res.render("pages/기준정보/라우팅정보", {
    title: "기준정보 - 라우팅정보",
    product_code: product_code || "",
    product: product,
    routing_list: routing_list,
    process_list: process_list,
    facility_list: facility_list,
    user_list: user_list,
    product_all: productRows,
  });
};

/** 📦 특정 제품의 라우팅 목록 조회 */
export const getRoutingsByProduct = async (req, res) => {
//     console.log("🔥 getRoutingsByProduct called");
//   const { product_code } = req.params;
//   if (!product_code) return res.json({ success: false, message: "Part no 누락" });

//   const [routes] = await db_query(
//     `
//       SELECT *
//       FROM ${TABLE.TB_PRODUCT_ROUTING}
//       WHERE product_code = ?
//       ORDER BY seq ASC
//       `,
//     [product_code]
//   );

//   /* 2️⃣ 공정 전체 리스트 (autocomplete 용) */
//   const [processes_list] = await db_query(
//     `
//     SELECT process_code, process_name
//     FROM ${TABLE.TB_PROCESS}
//     ORDER BY process_code
//     `
//   );

//   /* 3️⃣ 설비 전체 리스트 (autocomplete 용) */
//   const [facilities_list] = await db_query(
//     `
//     SELECT facility_code, model
//     FROM ${TABLE.TB_FACILITY}
//     ORDER BY facility_code
//     `
//   );
// console.log(processes_list)
//   return res.json({ success: true, routes, processes_list, facilities_list });
};

/** 💾 라우팅 저장 (트랜잭션) */
export const saveRoutingRows = async (req, res) => {
  const {
    product_code,
    routing_list,
    app_by_user_id,
    qa_app_by_user_id,
    ordery_type,
    tv,
    eff,
    bin,
    kit,
    customer_po,
    po_item,
  } = req.body;

  if (!product_code || !Array.isArray(routing_list)) {
    return res.json({ success: false, message: "저장할 데이터가 없습니다." });
  }

  if (!app_by_user_id || !qa_app_by_user_id) {
    return res.json({ success: false, message: "App. By와 QA App. By는 필수 입력 항목입니다." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 기존 라우팅 삭제
    await connection.query(`DELETE FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ?`, [product_code]);

    // 라우팅 데이터 삽입
    for (const item of routing_list) {
      // work_type 변환: '사내' -> 'in', '외주' -> 'out'
      let workType = item.work_type;
      if (workType === "사내") workType = "in";
      else if (workType === "외주") workType = "out";

      await connection.query(
        `INSERT INTO ${TABLE.TB_PRODUCT_ROUTING} 
          (product_code, routing_seq, process_code, facility_code, labor, work_type, app_by_user_id, 
          qa_app_by_user_id, ordery_type, tv, eff, bin, kit, customer_po, po_item, ic, wc, created_user_id, insp, shop)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product_code,
          item.routing_seq,
          item.process_code || null,
          item.facility_code || null,
          item.std_time || 0,
          workType || "in",
          app_by_user_id,
          qa_app_by_user_id,
          ordery_type || null,
          tv || null,
          eff || null,
          bin || null,
          kit || null,
          customer_po || null,
          po_item || null,
          item.ic || null,
          item.wc || null,
          req?.user?.id ?? "system",
          item.insp || null,
          item.shop || null,
        ]
      );
    }

    await connection.commit();

    return res.json({
      success: true,
      message: "라우팅 저장이 완료되었습니다.",
    });
  } catch (error) {
    await connection.rollback();
    console.error("라우팅 저장 오류:", error);
    return res.json({
      success: false,
      message: `라우팅 저장 중 오류가 발생했습니다: ${error.message}`,
    });
  } finally {
    connection.release();
  }
};

/** ⚙ 공정목록 조회 (AJAX 콤보박스용) */
export const getProcessList = async (req, res) => {
  const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_PROCESS}
    `);
  return res.json({ processes: rows });
};

/** ⚙ 설비목록 조회 (AJAX 콤보박스용) */
export const getFacilityList = async (req, res) => {
  const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_FACILITY}
    `);
  return res.json({ facilities: rows });
};
