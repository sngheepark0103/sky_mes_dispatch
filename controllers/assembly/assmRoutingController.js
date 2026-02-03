// controllers/assembly/assmRoutingController.js
import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 조립 라우팅정보 메인 페이지 */
export const getAllAssmRoutings = async (req, res) => {
  const { product_code } = req.query;

  let product = null;
  let routing_list = [];
  let process_list = [];
  let tool_list = [];
  let user_list = [];
  let process_obj = {};
  let tool_obj = {};

  // 사용자 목록 조회
  user_list = (await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`))[0];

  if (product_code && product_code.trim() !== "") {
    const productResult = await db_query(
      `SELECT p.*, c.customer_name AS vendor_name 
       FROM ${TABLE.TB_ASSM_PRODUCT} p 
       LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c ON p.customer_code = c.customer_code 
       WHERE p.product_code = ?`,
      [product_code]
    );
    product = productResult[0].length > 0 ? productResult[0][0] : null;

    if (product) {
      // 조립 공정 목록 조회
      process_list = (await db_query(`SELECT * FROM ${TABLE.TB_ASSM_PROCESS} ORDER BY process_code`))[0];
      for (const p of process_list) {
        process_obj[p.process_code] = p;
      }

      // 치공구 목록 조회
      tool_list = (await db_query(`SELECT * FROM ${TABLE.TB_TOOL}`))[0];
      for (const t of tool_list) {
        tool_obj[t.tool_code] = t;
      }

      // 조립 라우팅 목록 조회
      const [rows] = await db_query(
        `SELECT * FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING} WHERE product_code = ? ORDER BY routing_seq ASC`,
        [product_code]
      );

      routing_list = rows.map((row) => ({
        ...row,
        process_name: process_obj[row.process_code]?.process_name || "",
        tool_number: tool_obj[row.tool_code]?.tool_number || "",
        tool_property: tool_obj[row.tool_code]?.property || "",
        std_time: row.labor || 0,
        work_type: row.work_type === "in" ? "사내" : row.work_type === "out" ? "외주" : row.work_type,
      }));
    }
  }

  return res.render("pages/기준정보/조립라우팅정보", {
    title: "기준정보 - 조립 라우팅정보",
    product_code: product_code || "",
    product: product,
    routing_list: routing_list,
    process_list: process_list,
    tool_list: tool_list,
    user_list: user_list,
  });
};

/** 📦 특정 조립 제품의 라우팅 목록 조회 */
export const getAssmRoutingsByProduct = async (req, res) => {
  const { product_code } = req.params;
  if (!product_code) return res.json({ success: false, message: "Part no 누락" });

  const [rows] = await db_query(
    `SELECT * FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING} WHERE product_code = ? ORDER BY routing_seq ASC`,
    [product_code]
  );

  return res.json({ success: true, routes: rows });
};

/** 💾 조립 라우팅 저장 (트랜잭션) */
export const saveAssmRoutingRows = async (req, res) => {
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

    // 기존 조립 라우팅 삭제
    await connection.query(`DELETE FROM ${TABLE.TB_ASSM_PRODUCT_ROUTING} WHERE product_code = ?`, [product_code]);

    // 라우팅 데이터 삽입
    for (const item of routing_list) {
      // work_type 변환: '사내' -> 'in', '외주' -> 'out'
      let workType = item.work_type;
      if (workType === "사내") workType = "in";
      else if (workType === "외주") workType = "out";

      await connection.query(
        `INSERT INTO ${TABLE.TB_ASSM_PRODUCT_ROUTING} 
          (product_code, routing_seq, process_code, tool_code, labor, work_type, app_by_user_id, qa_app_by_user_id, ordery_type, tv, eff, bin, kit, 
          customer_po, po_item, ic, wc, created_user_id, insp, shop)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product_code,
          item.routing_seq,
          item.process_code || null,
          item.tool_code || null,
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
      message: "조립 라우팅 저장이 완료되었습니다.",
    });
  } catch (error) {
    await connection.rollback();
    console.error("조립 라우팅 저장 오류:", error);
    return res.json({
      success: false,
      message: `조립 라우팅 저장 중 오류가 발생했습니다: ${error.message}`,
    });
  } finally {
    connection.release();
  }
};

/** ⚙ 조립 공정목록 조회 (AJAX 콤보박스용) */
export const getAssmProcessList = async (req, res) => {
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_ASSM_PROCESS}`);
  return res.json({ processes: rows });
};

/** ⚙ 치공구목록 조회 (AJAX 콤보박스용) */
export const getToolList = async (req, res) => {
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_TOOL}`);
  return res.json({ tools: rows });
};
