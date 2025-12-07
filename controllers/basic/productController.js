import { TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllProducts = async (req, res) => {
  try {
    const { part_no, product_name, project_name, customer_name } = req.query;

    let query = `SELECT * FROM ${TABLE.TB_PRODUCT_INFO}
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} 
        ON ${TABLE.TB_PRODUCT_INFO}.customer_id = ${TABLE.TB_CUSTOMER_INFO}.customer_id
      WHERE 1=1`;
    const params = [];

    if (part_no?.trim()) {
      query += " AND part_no LIKE ?";
      params.push(`%${part_no.trim()}%`);
    }
    if (product_name?.trim()) {
      query += " AND product_name LIKE ?";
      params.push(`%${product_name.trim()}%`);
    }
    if (project_name?.trim()) {
      query += " AND project_name LIKE ?";
      params.push(`%${project_name.trim()}%`);
    }
    if (customer_name?.trim()) {
      query += " AND customer_name LIKE ?";
      params.push(`%${customer_name.trim()}%`);
    }

    query += " ORDER BY product_id DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/제품정보", {
      title: "기준정보 - 제품정보",
      products: rows,
      filters: { part_no, product_name, project_name, customer_name },
    });
  } catch (err) {
    await logError({
      message: "제품 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('제품 목록 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

export const renderProductInsert = async (req, res) => {
  try {
    const [customers] = await pool.query(`SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} ORDER BY customer_name ASC`);

    res.render("pages/기준정보/제품정보_INS", {
      title: "기준정보 - 제품등록",
      customers,
    });
  } catch (err) {
    await logError({
      message: "제품 등록 페이지 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    res.status(500).send(`
      <script>alert('제품 등록 페이지 로딩 중 오류가 발생했습니다.'); history.back();</script>
    `);
  }
};

/** 🆕 등록 처리 */
export const insertProduct = async (req, res) => {
  try {
    const { part_no, product_name, project_name, customer_id } = req.body;

    if (!part_no || !product_name) {
      return res.send(`<script>alert('부품번호와 품명은 필수 입력 항목입니다.'); history.back();</script>`);
    }

    await pool.query(
      `
      INSERT INTO ${TABLE.TB_PRODUCT_INFO}
        (part_no, product_name, project_name, customer_id)
      VALUES (?, ?, ?, ?)
      `,
      [part_no, product_name, project_name, customer_id]
    );

    res.send(`
      <script>
        alert('✅ 제품이 등록되었습니다.');
        window.location.href='/products';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "제품 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('제품 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 페이지 */
export const renderProductUpdate = async (req, res) => {
  const { product_id } = req.params;
  try {
    const [rows] = await pool.query(`SELECT * FROM ${TABLE.TB_PRODUCT_INFO} WHERE product_id = ?`, [product_id]);
    if (rows.length === 0)
      return res.status(404).send(`<script>alert('해당 제품 정보를 찾을 수 없습니다.'); history.back();</script>`);

    const [customers] = await pool.query(`SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} ORDER BY customer_name ASC`);

    res.render("pages/기준정보/제품정보_UPD", {
      title: "기준정보 - 제품수정",
      product: rows[0],
      customers,
    });
  } catch (err) {
    await logError({
      message: "제품 단건 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.params,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('제품 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 처리 */
export const updateProduct = async (req, res) => {
  const { product_id } = req.params;
  try {
    const { part_no, product_name, project_name, customer_id } = req.body;

    await pool.query(
      `
      UPDATE ${TABLE.TB_PRODUCT_INFO}
      SET part_no=?, product_name=?, project_name=?, customer_id=?
      WHERE product_id=?
      `,
      [part_no, product_name, project_name, customer_id, product_id]
    );

    res.send(`
      <script>
        alert('✅ 수정 완료');
        window.location.href='/products';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "제품 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('제품 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑 삭제 */
export const batchDeleteProducts = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    const idArray = Array.isArray(ids) ? ids : [ids];

    if (idArray.length > 0) {
      await pool.query(`DELETE FROM ${TABLE.TB_PRODUCT_INFO} WHERE product_id IN (?)`, [idArray]);
    }

    res.send(`<script>alert('🗑️ 선택된 제품이 삭제되었습니다.'); window.location.href='/products';</script>`);
  } catch (err) {
    await logError({
      message: "제품 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('제품 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
