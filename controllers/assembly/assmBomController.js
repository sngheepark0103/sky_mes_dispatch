import { TABLE, ASSEMBLY_BOM_MATERIAL_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";

/** 📋 조립 BOM 목록 + 검색 */
export const getAllAssmBoms = async (req, res) => {
  const { product_code } = req.query;

  let product = null;
  let bom_list = null;
  let combined_list = []; // 제품재고 + 자재 통합 목록
  let rev_material_obj = {};
  
  // 오토컴플릿 용
  const [productRows] = await db_query(`SELECT * FROM ${TABLE.TB_ASSM_PRODUCT}`);

  // 조립 제품 조회
  product = await db_query(`SELECT * FROM ${TABLE.TB_ASSM_PRODUCT} WHERE product_code = ?`, [product_code]);
  product = product[0].length > 0 ? product[0][0] : null;

  if (product) {
    // 1. 자재 목록 조회 (material_type: "material")
    const [materials] = await db_query(`SELECT * FROM ${TABLE.TB_MATERIAL}`);
    materials.forEach((m) => {
      combined_list.push({
        code: m.material_code,
        name: m.material_name,
        type: ASSEMBLY_BOM_MATERIAL_TYPE.자재,
        type_label: m.material_type,
      });
    });

    // 2. 제품 재고 목록 조회 (material_type: "product") - product_code 기준 GROUP BY
    const [productStocks] = await db_query(
      `SELECT ps.product_code, p.product_name, SUM(ps.current_qty) as current_qty
       FROM ${TABLE.TB_PRODUCT_STOCK} ps
       LEFT JOIN ${TABLE.TB_PRODUCT} p ON ps.product_code = p.product_code
       WHERE ps.current_qty > 0
       GROUP BY ps.product_code, p.product_name`
    );
    productStocks.forEach((ps) => {
      combined_list.push({
        code: ps.product_code,
        name: ps.product_name || ps.product_code,
        type: ASSEMBLY_BOM_MATERIAL_TYPE.제품재고,
        type_label: "생산완료제품",
        current_qty: ps.current_qty,
      });
    });

    // 조립 BOM 목록 조회
    bom_list = await db_query(`SELECT * FROM ${TABLE.TB_ASSM_BOM} WHERE product_code = ?`, [product_code]);
    bom_list = bom_list[0].length > 0 ? bom_list[0] : [];

    // BOM 자재 목록 조회 (bom_list 유무와 상관없이 조회)
    var [rows] = await db_query(
      `SELECT * FROM ${TABLE.TB_ASSM_BOM_MATERIAL} WHERE product_code = ? ORDER BY bom_rev DESC, bom_seq ASC`,
      [product_code]
    );

    if (rows && rows.length > 0) {
      // combined_list를 객체로 변환하여 빠른 조회
      const combinedObj = {};
      combined_list.forEach((item) => {
        const key = `${item.type}_${item.code}`;
        combinedObj[key] = item;
      });

      for (const row of rows) {
        if (!rev_material_obj[row.bom_rev]) {
          rev_material_obj[row.bom_rev] = [];
        }

        // bom_material_type과 material_code로 이름 찾기
        const key = `${row.bom_material_type}_${row.material_code}`;
        const found = combinedObj[key];

        rev_material_obj[row.bom_rev].push({
          ...row,
          material_name: found?.name || "",
          type_label: row.bom_material_type === ASSEMBLY_BOM_MATERIAL_TYPE.제품재고 ? "제품재고" : "자재",
        });
      }
    }
  }

  return res.render("pages/기준정보/조립BOM정보", {
    title: "기준정보 - 조립 BOM 관리",
    product_code: product_code,
    product: product,
    bom_list: bom_list,
    combined_list: combined_list, // 제품재고 + 자재 통합 목록
    rev_material_obj: rev_material_obj,
    ASSEMBLY_BOM_MATERIAL_TYPE: ASSEMBLY_BOM_MATERIAL_TYPE,
    product_all: productRows,
  });
};

/** 💾 조립 BOM 저장 (트랜잭션) */
export const saveAssmBom = async (req, res) => {
  let { product_code, rev, bom_list, bom_info } = req.body;

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 신규 Rev인 경우 다음 Rev 문자 계산
    if (rev === "__NEW__") {
      var [rows] = await connection.query(
        `SELECT bom_rev FROM ${TABLE.TB_ASSM_BOM} WHERE product_code = ? ORDER BY bom_rev DESC`,
        [product_code]
      );
      if (rows.length === 0) {
        rev = "A";
      } else {
        rev = String.fromCharCode(rows[0].bom_rev.charCodeAt(0) + 1);
      }

      // BOM 신규 등록
      await connection.query(
        `INSERT INTO ${TABLE.TB_ASSM_BOM} (product_code, bom_rev, swbs, tr, ir, efc, mfc, created_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product_code,
          rev,
          bom_info?.swbs || "",
          bom_info?.tr || "",
          bom_info?.ir || "",
          bom_info?.efc || "",
          bom_info?.mfc || "",
          req?.user?.id ?? "system",
        ]
      );
    } else {
      // 업데이트
      await connection.query(
        `UPDATE ${TABLE.TB_ASSM_BOM} SET swbs = ?, tr = ?, ir = ?, efc = ?, mfc = ?, updated_user_id = ? WHERE product_code = ? AND bom_rev = ?`,
        [
          bom_info?.swbs || "",
          bom_info?.tr || "",
          bom_info?.ir || "",
          bom_info?.efc || "",
          bom_info?.mfc || "",
          req?.user?.id ?? "system",
          product_code,
          rev,
        ]
      );
    }

    // 기존 BOM 자재 삭제
    await connection.query(`DELETE FROM ${TABLE.TB_ASSM_BOM_MATERIAL} WHERE product_code = ? AND bom_rev = ?`, [
      product_code,
      rev,
    ]);

    // BOM 자재 데이터 삽입 (bom_material_type 포함)
    let i = 0;
    for (const item of bom_list) {
      i += 1;
      await connection.query(
        `INSERT INTO ${TABLE.TB_ASSM_BOM_MATERIAL} (product_code, bom_rev, bom_seq, material_code, bom_material_type, qty, unit, start_condition, finish_condition) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [product_code, rev, i, item.material_code, item.bom_material_type, item.qty, item.unit,
              item.start_condition || "",
              item.finish_condition || ""]
      );
    }

    // 조립 제품 테이블 rev 업데이트
    await connection.query(`UPDATE ${TABLE.TB_ASSM_PRODUCT} SET bom_rev = ? WHERE product_code = ?`, [
      rev,
      product_code,
    ]);

    await connection.commit();

    return res.json({
      success: true,
      message: `저장이 완료되었습니다.`,
    });
  } catch (error) {
    await connection.rollback();
    console.error("조립 BOM 저장 오류:", error);
    return res.json({
      success: false,
      message: `조립 BOM 저장 중 오류가 발생했습니다: ${error.message}`,
    });
  } finally {
    connection.release();
  }
};
