import pool from "../../database/connection.js";

/* ==========================================================
   📌 하드웨어 재고현황 (조회 + 검색)
========================================================== */
export const renderHardwareStockPage = async (req, res) => {
  try {
    const {
      tag_no = "",
      material_name = "",
      description = ""
    } = req.query;

    let where = `
      WHERE i.material_type = '하드웨어'
    `;
    const params = [];

    if (tag_no) {
      where += ` AND i.tag_no LIKE ?`;
      params.push(`%${tag_no}%`);
    }

    if (material_name) {
      where += ` AND m.material_name LIKE ?`;
      params.push(`%${material_name}%`);
    }

    if (description) {
      where += ` AND m.material_en_name LIKE ?`;
      params.push(`%${description}%`);
    }

    const sql = `
      SELECT
        ROW_NUMBER() OVER (ORDER BY MAX(i.in_date) DESC) AS no,

        MAX(i.project_name)        AS project,
        MAX(i.po_no)               AS po,

        m.material_name            AS material_name,
        m.material_en_name         AS description,

        i.tag_no                   AS tag_no,
        i.lot_no                   AS lot_no,

        SUM(i.qty)                 AS purchase_qty,
        i.unit                     AS unit,
        MAX(i.in_date)             AS in_date,

        (SUM(i.qty) - IFNULL(SUM(o.qty),0)) AS stock_qty,
        0                           AS surplus_qty,
        (SUM(i.qty) - IFNULL(SUM(o.qty),0)) AS total_qty,

        MAX(i.manufacturer)        AS manufacturer,
        MAX(i.remark)              AS remark

      FROM tb_material_in i
      JOIN tb_material m
        ON i.material_code = m.material_code
      LEFT JOIN tb_material_out o
        ON i.material_code = o.material_code
       AND i.lot_no = o.lot_no
       AND IFNULL(i.tag_no,'') = IFNULL(o.tag_no,'')

      ${where}

      GROUP BY
        m.material_name,
        m.material_en_name,
        i.tag_no,
        i.lot_no,
        i.unit

      ORDER BY MAX(i.in_date) DESC
    `;

    const [list] = await pool.query(sql, params);

    res.render("pages/자재관리/하드웨어재고현황", {
      title: "자재관리 - 하드웨어 재고현황",
      list,
      query: req.query
    });

  } catch (err) {
    console.error(err);
    res.status(500).send("하드웨어 재고현황 조회 오류");
  }
};
