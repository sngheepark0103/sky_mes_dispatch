import pool from "../../database/connection.js";

/* ==========================================================
   📌 부자재 재고현황 (조회 + 렌더 통합)
========================================================== */
export const renderSubMaterialStockPage = async (req, res) => {
  try {

    const {
      material_code = "",
      material_name = "",
      product_name = ""
    } = req.query;

    /* ===============================
       WHERE : 고정 조건만
    =============================== */
    let where = `
      WHERE m.material_type = '부자재'
    `;

    /* ===============================
       HAVING : 검색 조건
    =============================== */
    let having = ` HAVING 1=1 `;
    const params = [];

    if (material_code) {
      having += ` AND m.material_code LIKE ?`;
      params.push(`%${material_code}%`);
    }

    if (material_name) {
      having += ` AND m.material_name LIKE ?`;
      params.push(`%${material_name}%`);
    }

    if (product_name) {
      having += ` AND m.remark LIKE ?`;
      params.push(`%${product_name}%`);
    }


    const sql = `
      SELECT
        ROW_NUMBER() OVER (ORDER BY MAX(i.in_date) DESC) AS no,

        MAX(i.project_name)        AS project,
        MAX(i.po_no)               AS po,

        m.material_code            AS material_code,
        m.material_name            AS material_name,
        m.material_en_name         AS description,
        m.m_type                   AS type,

        i.lot_no                   AS lot_no,

        SUM(i.qty)                 AS purchase_qty,
        i.unit                     AS unit,
        MAX(i.in_date)             AS in_date,

        (SUM(i.qty) - IFNULL(SUM(o.qty),0)) AS stock_qty,

        MAX(i.mfg_date)            AS mfg_date,
        MAX(i.shelf_life)          AS shelf_life,
        MAX(i.expire_date)         AS expire_date,
        MAX(i.manufacturer)        AS manufacturer,

        CASE
          WHEN m.hazardous_yn = 'Y' THEN '유해'
          ELSE '무해'
        END                        AS hazardous,

        m.remark                   AS product_alias,
        NULL                       AS usage_qty

      FROM tb_material_in i
      JOIN tb_material m
        ON i.material_code = m.material_code
      LEFT JOIN tb_material_out o
        ON i.material_code = o.material_code
       AND i.lot_no = o.lot_no
       AND IFNULL(i.tag_no,'') = IFNULL(o.tag_no,'')

      ${where}

      GROUP BY
        m.material_code,
        m.material_name,
        m.material_en_name,
        m.m_type,
        i.lot_no,
        i.unit,
        m.hazardous_yn,
        m.remark

      ${having}

      ORDER BY MAX(i.in_date) DESC
    `;

    const [list] = await pool.query(sql, params);

    res.render("pages/자재관리/부자재재고현황", {
      title: "자재관리 - 부자재 재고현황",
      list,
      query: req.query
    });

  } catch (err) {
    console.error(err);
    res.status(500).send("부자재 재고현황 조회 오류");
  }
};
