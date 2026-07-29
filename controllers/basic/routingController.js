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
  let rev_list = [];
  let rev_routing_obj = {};
  let current_routing_rev = null;
  let login_user = req.session?.user || {};
  let planner_user_id = login_user.id || "";
  let planner_user_name = login_user.name || "";


  // 오토컴플릿 용
  const [productRows] = await db_query(`
        SELECT
            t1.*,
            c.customer_name AS vendor_name,
            created_user.user_name AS created_user_name,
            updated_user.user_name AS updated_user_name,
            doc_summary.first_document_code,
            doc_summary.document_count,
            CASE
                WHEN COALESCE( doc_summary.document_count, 0 ) = 0 THEN ''
                WHEN doc_summary.document_count = 1 THEN doc_summary.first_document_code
                ELSE CONCAT(
                    doc_summary.first_document_code,
                    ' 외',
                    doc_summary.document_count - 1,
                    '건'
                )
            END AS document_code_display
        FROM ${TABLE.TB_PRODUCT} AS t1
        LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS c
            ON t1.customer_code = c.customer_code
        LEFT JOIN ${TABLE.TB_USER_INFO} AS created_user
            ON t1.created_user_id = created_user.user_id
        LEFT JOIN ${TABLE.TB_USER_INFO} AS updated_user
            ON t1.updated_user_id = updated_user.user_id
        LEFT JOIN (
            SELECT
                pd.product_code,
                MIN( d.drawing_code ) AS first_document_code,
                COUNT( DISTINCT d.id ) AS document_count
            FROM ${TABLE.TB_PRODUCT_DRAWING} AS pd
            INNER JOIN ${TABLE.TB_DRAWINGS} AS d
                ON pd.drawing_id = d.id
            GROUP BY pd.product_code
        ) AS doc_summary
            ON t1.product_code = doc_summary.product_code
        GROUP BY t1.id
    `);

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

      // Rev 목록 조회 (중복 제거)
      const [revRows] = await db_query(
        `SELECT DISTINCT rev FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ? ORDER BY rev ASC`,
        [product_code]
      );
      rev_list = revRows.map((r) => r.rev);

      // 현재 적용중인 Rev 조회 (rev_used = 1인 것 중 MAX)
      const [[currentRevRow]] = await db_query(
        `SELECT MAX(rev) as current_rev FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ? AND rev_used = 1`,
        [product_code]
      );
      current_routing_rev = currentRevRow?.current_rev || null;

      // user_obj 생성 (user_id -> user_name 매핑)
      const user_obj = {};
      for (const u of user_list) {
        user_obj[u.user_id] = u.user_name;
      }

      // 각 Rev별 라우팅 데이터 조회
      for (const rev of rev_list) {
        const [rows] = await db_query(
          `SELECT * FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ? AND rev = ? ORDER BY routing_seq ASC`,
          [product_code, rev]
        );
        rev_routing_obj[rev] = rows.map((row) => ({
          ...row,
          remark: row.remark || "",
          process_name: process_obj[row.process_code]?.process_name || "",
          facility_name: facility_obj[row.facility_code]?.facility_name || "",
          std_time: row.labor || 0,
          lead_time: process_obj[row.process_code]?.daily_capacity || 0,
          work_type: row.work_type === "in" ? "사내" : row.work_type === "out" ? "외주" : row.work_type,
          app_by_user_name: user_obj[row.app_by_user_id] || "",
          qa_app_by_user_name: user_obj[row.qa_app_by_user_id] || "",
        }));
      }

      // 현재 적용 Rev의 라우팅 목록을 기본으로 설정
      if (current_routing_rev && rev_routing_obj[current_routing_rev]) {
        routing_list = rev_routing_obj[current_routing_rev];
      } else if (rev_list.length > 0) {
        routing_list = rev_routing_obj[rev_list[0]] || [];
      }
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
    rev_list: rev_list,
    rev_routing_obj: rev_routing_obj,
    current_routing_rev: current_routing_rev,
    planner_user_id: planner_user_id,
    planner_user_name: planner_user_name,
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
    header_remark,
    rev,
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

    let targetRev = rev;

    // 신규인 경우 마지막 Rev에서 알파벳 +1
    if (rev === "__NEW__") {
      const [[lastRevRow]] = await connection.query(
        `SELECT MAX(rev) as last_rev FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ?`,
        [product_code]
      );
      const lastRev = lastRevRow?.last_rev || null;

      if (!lastRev) {
        targetRev = "A";
      } else {
        // 마지막 알파벳에서 +1 (A -> B, Z -> AA 등)
        targetRev = getNextRev(lastRev);
      }
    }

    // 기존 같은 Rev 라우팅 삭제
    await connection.query(`DELETE FROM ${TABLE.TB_PRODUCT_ROUTING} WHERE product_code = ? AND rev = ?`, [
      product_code,
      targetRev,
    ]);

    // 모든 라우팅의 rev_used를 0으로 설정
    await connection.query(`UPDATE ${TABLE.TB_PRODUCT_ROUTING} SET rev_used = 0 WHERE product_code = ?`, [
      product_code,
    ]);

    // 라우팅 데이터 삽입 (현재 저장하는 Rev만 rev_used = 1)
    for (const item of routing_list) {
      // work_type 변환: '사내' -> 'in', '외주' -> 'out'
      let workType = item.work_type;
      if (workType === "사내") workType = "in";
      else if (workType === "외주") workType = "out";

      await connection.query(
        `INSERT INTO ${TABLE.TB_PRODUCT_ROUTING} 
          (product_code, routing_seq, rev, rev_used, process_code, facility_code, labor, work_type, app_by_user_id, 
          qa_app_by_user_id, ordery_type, tv, eff, bin, kit, customer_po, po_item, header_remark, ic, wc, created_user_id, insp, shop, remark)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product_code,
          item.routing_seq,
          targetRev,
          1, // 현재 저장하는 Rev만 rev_used = 1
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
          header_remark || null,
          item.ic || null,
          item.wc || null,
          req.session?.user?.id ?? "system",
          item.insp || null,
          item.shop || null,
          item.remark || null,
        ]
      );
    }

    // tb_product 테이블 rev 업데이트
    await connection.query(`UPDATE ${TABLE.TB_PRODUCT} SET routing_rev = ? WHERE product_code = ?`,[targetRev, product_code]);

    await connection.commit();

    return res.json({
      success: true,
      message: `라우팅 저장이 완료되었습니다. (Rev: ${targetRev})`,
      rev: targetRev,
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

/** 알파벳 Rev 증가 함수 (A -> B, Z -> AA 등) */
function getNextRev(rev) {
  if (!rev) return "A";

  const chars = rev.split("");
  let carry = true;

  for (let i = chars.length - 1; i >= 0 && carry; i--) {
    if (chars[i] === "Z") {
      chars[i] = "A";
    } else {
      chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
      carry = false;
    }
  }

  if (carry) {
    chars.unshift("A");
  }

  return chars.join("");
}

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

// 라우팅정보 > 지시서 미리보기 
export const viewOrderSheetPreview = async (req, res) => {
  try {
    const { product_code } = req.params;

    // 제품 정보 조회
    const [products] = await db_query(
      `SELECT *
      FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`,
      [product_code]
    );
    const product = products[0] || {};

  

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
      [product_code]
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
          p.description AS process_description,
          f.facility_name,
          f.facility_type,
          f.location,
          f.manufacturer,
          f.model,
          (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.app_by_user_id) AS app_by_user_name,
          (SELECT user_name FROM ${TABLE.TB_USER_INFO} WHERE user_id = r.qa_app_by_user_id) AS qa_app_by_user_name
        FROM ${TABLE.TB_PRODUCT_ROUTING} r
        JOIN ${TABLE.TB_PROCESS} p 
          ON r.process_code = p.process_code
        LEFT JOIN ${TABLE.TB_FACILITY} f 
          ON r.facility_code = f.facility_code
        WHERE r.product_code = ?
          AND r.rev_used = 1

        UNION ALL

        SELECT
          r.*,
          '페이지전환' AS process_name,
          '-' AS process_description,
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
          AND r.rev_used = 1
      ) t
      ORDER BY routing_seq ASC
      `,
      [product_code, product_code]
    );

    // process documents (documents) - KAI용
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

    const order = {
      product_code: product_code   // DB에서 가져온 값
    };

    // 최상단 Documents List 중복 제거
    const process_document_list = [];
    const process_document_key_set = new Set();

    Object.values( processDocumentMap ).flat().forEach( ( doc ) => {
        const document_key = [
            String( doc.document_code ?? "" ).trim(),
            String( doc.document_type ?? "" ).trim(),
            String( doc.rev ?? "" ).trim()
        ].join( "|" );

        if ( process_document_key_set.has( document_key ) ) {
            return;
        }

        process_document_key_set.add( document_key );
        process_document_list.push( doc );
    } );
    
    // EJS 데이터 준비
    const cur_date = new Date().toISOString().split("T")[0];
    const item = {
      id: '',
      order: order,
      product: product,
      customer: '',
      warehouse: '',
      bom: bom,
      bom_materials: bomMaterials,
      routings: routings,
      basic_documents: '',
      process_document_list: process_document_list,
      process_document_map: processDocumentMap,
    };

    return res.render("pages/가공생산관리/지시서_KAI", { cur_date, item });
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
