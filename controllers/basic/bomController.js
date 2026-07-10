import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";

/** 📋 BOM 목록 + 검색 */
export const getAllBoms = async (req, res) => {
  
  const { product_code } = req.query;

  let product = null;
  let bom_list = null;
  let material_list = [];
  let rev_material_obj = {};
  let material_obj = {};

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
  
  product = await db_query(`SELECT * FROM ${TABLE.TB_PRODUCT} WHERE product_code = ?`, [product_code]);
  product = product[0].length > 0 ? product[0][0] : null;

  if (product) {
    material_list = (await db_query(`SELECT * FROM ${TABLE.TB_MATERIAL}`))[0];

    for (const material of material_list) {
      material_obj[material.material_code] = material;
    }

    bom_list = await db_query(`SELECT * FROM ${TABLE.TB_BOM} WHERE product_code = ?`, [product_code]);
    bom_list = bom_list[0].length > 0 ? bom_list[0] : [];

    if (bom_list.length > 0) {
      var [rows] = await db_query(
          `
          SELECT
              a.*,
              b.material_name,
              b.unit AS material_unit,
              b.t,
              b.w,
              b.l
          FROM ${TABLE.TB_BOM_MATERIAL} a
          LEFT JOIN ${TABLE.TB_MATERIAL} b
              ON a.material_code = b.material_code
          WHERE a.product_code = ?
          ORDER BY a.bom_rev DESC, a.bom_seq ASC
          `,
          [product_code]
      );

      for ( const row of rows ) {
          if ( !rev_material_obj[row.bom_rev] ) {
              rev_material_obj[row.bom_rev] = [];
          }

          rev_material_obj[row.bom_rev].push( {
              ...row,
              material_name: row.material_name || "",
              t: row.t || "",
              w: row.w || "",
              l: row.l || ""
          } );
      }
    }
  }

  return res.render("pages/기준정보/BOM정보", {
    title: "기준정보 - BOM 관리",
    product_code: product_code,
    product: product,
    bom_list: bom_list,
    material_list: material_list,
    rev_material_obj: rev_material_obj,
    product_all: productRows,
  });
};

/** 💾 BOM 저장 (트랜잭션) */
export const saveBom = async (req, res) => {
  let { product_code, rev, bom_list, bom_info } = req.body;

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 신규 Rev인 경우 다음 Rev 문자 계산

    if (rev === "__NEW__") {
      // 신규
      var [rows] = await connection.query(
        `select bom_rev from ${TABLE.TB_BOM} where product_code = ? order by bom_rev desc`,
        [product_code]
      );
      if (rows.length === 0) {
        rev = "A";
      } else {
        rev = String.fromCharCode(rows[0].bom_rev.charCodeAt(0) + 1);
      }

      // BOM 신규 등록
      await connection.query(
        `INSERT INTO ${TABLE.TB_BOM} (product_code, bom_rev, swbs, tr, ir, efc, mfc, created_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
        `UPDATE ${TABLE.TB_BOM} SET swbs = ?, tr = ?, ir = ?, efc = ?, mfc = ?, updated_user_id = ? WHERE product_code = ? AND bom_rev = ?`,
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
    await connection.query(`DELETE FROM ${TABLE.TB_BOM_MATERIAL} WHERE product_code = ? AND bom_rev = ?`, [
      product_code,
      rev,
    ]);

    // BOM 자재 데이터 삽입
    let i = 0;
    for (const item of bom_list) {
      i += 1;
      await connection.query(
          `INSERT INTO ${TABLE.TB_BOM_MATERIAL}
              (product_code, bom_rev, bom_seq, material_code, qty, unit, start_condition, finish_condition)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
              product_code,
              rev,
              i,
              item.material_code,
              item.qty,
              item.unit,
              item.start_condition || "",
              item.finish_condition || ""
          ]
      );
      await connection.query(
                `
                UPDATE ${TABLE.TB_MATERIAL}
                SET
                    t = ?,
                    w = ?,
                    l = ?,
                    updated_user_id = ?
                WHERE material_code = ?
                `,
                [
                    item.t || "",
                    item.w || "",
                    item.l || "",
                    req?.user?.id ?? "system",
                    item.material_code
                ]
          );
    }

    // product 테이블 rev 업데이트
    await connection.query(`UPDATE ${TABLE.TB_PRODUCT} SET bom_rev = ? WHERE product_code = ?`, [rev, product_code]);

    await connection.commit();

    return res.json({
      success: true,
      message: `저장이 완료되었습니다.`,
    });
  } catch (error) {
    await connection.rollback();
    console.error("BOM 저장 오류:", error);
    return res.json({
      success: false,
      message: `BOM 저장 중 오류가 발생했습니다: ${error.message}`,
    });
  } finally {
    connection.release();
  }
};
