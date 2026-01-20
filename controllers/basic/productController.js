import { TABLE, CUSTOMER_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllProducts = async (req, res) => {
  const { product_code, product_name, project_name, warehouse_name } = req.query;

  let query = `SELECT t1.*, t2.routing_seq, c.customer_name AS vendor_name
    FROM ${TABLE.TB_PRODUCT} AS t1
      LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} AS t2 ON t1.product_code = t2.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS c ON t1.customer_code = c.customer_code
    WHERE 1=1`;
  const params = [];

  if (product_code?.trim()) {
    query += " AND t1.product_code LIKE ?";
    params.push(`%${product_code.trim()}%`);
  }
  if (product_name?.trim()) {
    query += " AND t1.product_name LIKE ?";
    params.push(`%${product_name.trim()}%`);
  }
  if (project_name?.trim()) {
    query += " AND t1.project_name LIKE ?";
    params.push(`%${project_name.trim()}%`);
  }

  query += ` GROUP BY t1.id `;

  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/제품정보", {
    title: "기준정보 - 제품정보",
    products: rows,
    filters: { product_code, product_name, project_name, warehouse_name },
  });
};

export const renderProductInsert = async (req, res) => {
  const [warehouses] = await db_query(`SELECT * FROM ${TABLE.TB_WAREHOUSE}`);
  const [vendors] = await db_query(
    `SELECT customer_code, customer_name AS vendor_name FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_type = '${CUSTOMER_TYPE.외주}' ORDER BY customer_name`
  );

  return res.render("pages/기준정보/제품정보_INS", {
    title: "기준정보 - 제품등록",
    warehouses,
    vendors,
  });
};

/** 🆕 등록 처리 */
export const insertProduct = async (req, res) => {
  const { product_code, product_name, project_name, remark, cost, customer_code, outsource_price } = req.body;

  if (!product_code || !product_name || !cost) {
    return res.send(`<script>alert('필수 입력 항목이 누락되었습니다.'); history.back();</script>`);
  }

  await db_query(
    `
      INSERT INTO ${TABLE.TB_PRODUCT}
        (product_code, product_name, project_name, remark, created_user_id, cost, customer_code, outsource_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
    [
      product_code,
      product_name,
      project_name,
      remark || "",
      req?.user?.id ?? "system",
      cost,
      customer_code || null,
      outsource_price || 0,
    ]
  );

  return res.send(`
      <script>
        alert('✅ 제품이 등록되었습니다.');
        window.location.href='/products';
      </script>
    `);
};

/** ✏️ 수정 페이지 */
export const renderProductUpdate = async (req, res) => {
  const { product_id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_PRODUCT} WHERE id = ?`, [product_id]);
  if (rows.length === 0)
    return res.status(404).send(`<script>alert('해당 제품 정보를 찾을 수 없습니다.'); history.back();</script>`);

  const [vendors] = await db_query(
    `SELECT customer_code, customer_name AS vendor_name FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_type = '${CUSTOMER_TYPE.외주}' ORDER BY customer_name`
  );

  return res.render("pages/기준정보/제품정보_UPD", {
    title: "기준정보 - 제품수정",
    product: rows[0],
    vendors,
  });
};

/** ✏️ 수정 처리 */
export const updateProduct = async (req, res) => {
  const { product_id } = req.params;
  const { product_name, project_name, remark, cost, customer_code, outsource_price } = req.body;

  await db_query(
    `
      UPDATE ${TABLE.TB_PRODUCT}
      SET product_name=?, project_name=?, remark=?, updated_user_id=?, cost=?, customer_code=?, outsource_price=?
      WHERE id=?
      `,
    [
      product_name,
      project_name,
      remark || "",
      req?.user?.id ?? "system",
      cost,
      customer_code || null,
      outsource_price || 0,
      product_id,
    ]
  );

  return res.send(`
      <script>
        alert('✅ 수정 완료');
        window.location.href='/products';
      </script>
    `);
};

/** 🗑 삭제 */
export const batchDeleteProducts = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_PRODUCT} WHERE id IN (?)`, [idArray]);
  }

  return res.send(`<script>alert('🗑️ 선택된 제품이 삭제되었습니다.'); window.location.href='/products';</script>`);
};
