import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/** 📋 BOM 목록 + 검색 */
export const getAllBoms = async (req, res) => {
  const { product_code, product_name } = req.query;

  let query = `SELECT pd.*, p.product_name, m.material_name
    FROM ${TABLE.TB_PRODUCT_BOM} AS pd
    JOIN ${TABLE.TB_PRODUCT} AS p ON pd.product_code = p.product_code
    JOIN ${TABLE.TB_MATERIAL} AS m ON pd.material_code = m.material_code
    WHERE 1=1`;
  const params = [];

  if (product_code?.trim()) {
    query += " AND pd.product_code LIKE ?";
    params.push(`%${product_code.trim()}%`);
  }
  if (product_name?.trim()) {
    query += " AND p.product_name LIKE ?";
    params.push(`%${product_name.trim()}%`);
  }

  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/BOM정보", {
    title: "기준정보 - BOM 관리",
    boms: rows,
    filters: { product_code, product_name },
  });
};

/** 🆕 등록 페이지 */
export const renderBomInsert = async (req, res) => {
  const [products] = await db_query(`SELECT * FROM ${TABLE.TB_PRODUCT}`);
  const [materials] = await db_query(`SELECT * FROM ${TABLE.TB_MATERIAL}`);

  return res.render("pages/기준정보/BOM정보_INS", {
    title: "기준정보 - BOM 등록",
    products,
    materials,
  });
};

/** 🆕 등록 처리 */
export const insertBom = async (req, res) => {
  const { product_code, material_code, qty, unit, description } = req.body;

  const [exist] = await db_query(
    `SELECT COUNT(*) AS cnt FROM ${TABLE.TB_PRODUCT_BOM}
       WHERE product_code = ? AND material_code = ?`,
    [product_code, material_code]
  );

  if (exist[0].cnt > 0) {
    return res.send(`
        <script>
          alert('⚠️ 이미 등록된 제품-자재 입니다. 다른 제품을 선택해주세요.');
          history.back();
        </script>
      `);
  }

  await db_query(
    `
      INSERT INTO ${TABLE.TB_PRODUCT_BOM} 
        (product_code, material_code, qty, unit, description, created_user_id)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
    [product_code, material_code, qty, unit, description, req?.user?.id ?? "test_user"]
  );

  return res.send(`
      <script>
        alert('✅ BOM이 성공적으로 등록되었습니다.');
        window.location.href='/boms';
      </script>
    `);
};

/** 🗑 선택 삭제 */
export const deleteBom = async (req, res) => {
  const ids = req.body.delete_ids;
  if (!ids || ids.length === 0) return res.redirect("/boms");

  const idArray = Array.isArray(ids) ? ids : [ids];

  for (const bomId of idArray) {
    await db_query(`DELETE FROM ${TABLE.TB_PRODUCT_BOM} WHERE id = ?`, [bomId]);
  }

  return res.redirect("/boms");
};
