import pool from "../../database/connection.js";

/* ==========================================================
   📌 원자재 재고현황 (조회 + 렌더 통합)
   - 최초 페이지 로딩
   - 검색 버튼(GET) 조회
========================================================== */
export const renderRawMaterialStockPage = async (req, res) => {
  try {
    const {
      tag_no,
      material_code,
      material,
      m_type,
      alloy,
      temper,
      shape,
      od,
      wt,
      t,
      w,
    } = req.query;

    let where = ` WHERE m.material_type = '원자재' `;
    const params = [];

    /* 🔍 검색 조건 동적 추가 */
    if (tag_no) {
      where += ` AND i.tag_no LIKE ?`;
      params.push(`%${tag_no}%`);
    }

    if (material_code) {
      where += ` AND m.material_code LIKE ?`;
      params.push(`%${material_code}%`);
    }

    if (material) {
      where += ` AND m.material_en_name LIKE ?`;
      params.push(`%${material}%`);
    }

    if (m_type) {
      where += ` AND m.m_type LIKE ?`;
      params.push(`%${m_type}%`);
    }

    if (alloy) {
      where += ` AND m.alloy LIKE ?`;
      params.push(`%${alloy}%`);
    }

    if (temper) {
      where += ` AND m.temper LIKE ?`;
      params.push(`%${temper}%`);
    }

    if (shape) {
      where += ` AND m.shape LIKE ?`;
      params.push(`%${shape}%`);
    }

    if (od) {
      where += ` AND m.od = ?`;
      params.push(od);
    }

    if (wt) {
      where += ` AND m.wt = ?`;
      params.push(wt);
    }

    if (t) {
      where += ` AND m.t = ?`;
      params.push(t);
    }

    if (w) {
      where += ` AND m.w = ?`;
      params.push(w);
    }

    const sql = `
      SELECT
        ROW_NUMBER() OVER (ORDER BY MAX(i.in_date) DESC) AS no,

        MAX(i.project_name)         AS project,
        MAX(i.po_no)                AS po,

        m.material_code             AS material_code,
        m.material_en_name          AS material,
        m.m_type                    AS m_type,
        m.alloy                     AS alloy,
        m.temper                    AS temper,
        m.spec                      AS spec1,
        NULL                        AS spec2,
        m.shape                     AS shape,
        m.ui                        AS ui,
        m.remark                    AS remark,

        m.od                        AS od,
        m.wt                        AS wt,
        m.t                         AS t,
        m.w                         AS w,
        m.l                         AS l,

        SUM(i.qty)                  AS purchase_qty,
        i.unit                      AS unit,
        MAX(i.in_date)              AS in_date,

        i.tag_no                    AS tag_no,
        i.lot_no                    AS lot_no,
        i.location                  AS location,

        (SUM(i.qty) - IFNULL(SUM(o.qty),0)) AS stock_qty,
        0                            AS surplus_qty,
        (SUM(i.qty) - IFNULL(SUM(o.qty),0)) AS total_qty,

        MAX(i.remark)               AS memo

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
        m.material_en_name,
        m.m_type,
        m.alloy,
        m.temper,
        m.spec,
        m.shape,
        m.ui,
        m.remark,
        m.od,
        m.wt,
        m.t,
        m.w,
        m.l,
        i.unit,
        i.tag_no,
        i.lot_no,
        i.location

      ORDER BY MAX(i.in_date) DESC
    `;

    const [list] = await pool.query(sql, params);

    res.render("pages/자재관리/원자재재고현황", {
      title: "자재관리 - 원자재 재고현황",
      list,
      query: req.query, // ✅ 검색값 유지
    });

  } catch (err) {
    console.error(err);
    res.status(500).send("원자재 재고현황 조회 오류");
  }
};
