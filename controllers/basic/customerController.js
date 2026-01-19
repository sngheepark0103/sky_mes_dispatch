import { TABLE, CUSTOMER_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllCustomers = async (req, res) => {
  const { customer_code, customer_name, customer_type, manager_name } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} WHERE 1=1`;
  const params = [];

  if (customer_code?.trim()) {
    query += " AND customer_code LIKE ?";
    params.push(`%${customer_code.trim()}%`);
  }
  if (customer_name?.trim()) {
    query += " AND customer_name LIKE ?";
    params.push(`%${customer_name.trim()}%`);
  }
  if (customer_type?.trim()) {
    query += " AND customer_type LIKE ?";
    params.push(`%${customer_type.trim()}%`);
  }
  if (manager_name?.trim()) {
    query += " AND manager_name LIKE ?";
    params.push(`%${manager_name.trim()}%`);
  }

  query += " ORDER BY customer_id DESC";
  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/거래처정보", {
    title: "기준정보 - 거래처정보",
    customers: rows,
    filters: { customer_code, customer_name, customer_type, manager_name },
    CUSTOMER_TYPE,
  });
};

/** 🆕 등록 페이지 */
export const renderCustomerInsert = (req, res) => {
  res.render("pages/기준정보/거래처정보_INS", {
    title: "기준정보 - 거래처등록",
    CUSTOMER_TYPE,
  });
};

/** 🆕 등록 처리 */
export const insertCustomer = async (req, res) => {
  const { customer_code, customer_name, customer_type, ceo_name, biz_reg_no, address, manager_name, phone, email } =
    req.body;

  if (!customer_code || !customer_name) {
    return res.send(`
        <script>
          alert('거래처코드와 거래처명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
  }

  await db_query(
    `
      INSERT INTO ${TABLE.TB_CUSTOMER_INFO}
        (customer_code, customer_name, customer_type, ceo_name, biz_reg_no, address, manager_name, phone, email)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    [customer_code, customer_name, customer_type, ceo_name, biz_reg_no, address, manager_name, phone, email]
  );

  return res.send(`
      <script>
        alert('✅ 거래처 등록이 완료되었습니다.');
        window.location.href='/customers';
      </script>
    `);
};

/** ✏️ 수정 페이지 */
export const renderCustomerUpdate = async (req, res) => {
  const { customer_id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_id = ?`, [customer_id]);
  if (rows.length === 0) return res.send("데이터 없음");

  res.render("pages/기준정보/거래처정보_UPD", {
    title: "기준정보 - 거래처수정",
    customer: rows[0],
    CUSTOMER_TYPE,
  });
};

/** ✏️ 수정 처리 */
export const updateCustomer = async (req, res) => {
  const { customer_id } = req.params;
  const { customer_code, customer_name, customer_type, ceo_name, biz_reg_no, address, manager_name, phone, email } =
    req.body;

  await db_query(
    `
      UPDATE ${TABLE.TB_CUSTOMER_INFO}
      SET customer_code=?, customer_name=?, customer_type=?, ceo_name=?, biz_reg_no=?, address=?, manager_name=?, phone=?, email=?
      WHERE customer_id=?
      `,
    [
      customer_code,
      customer_name,
      customer_type,
      ceo_name,
      biz_reg_no,
      address,
      manager_name,
      phone,
      email,
      customer_id,
    ]
  );

  return res.send(`
      <script>
        alert('수정 완료');
        window.location.href='/customers';
      </script>
    `);
};

/** 🗑 삭제 */
export const batchDeleteCustomers = async (req, res) => {
  const ids = req.body.delete_ids || [];
  if (ids.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_CUSTOMER_INFO} WHERE customer_id IN (?)`, [ids]);
  }

  return res.send(`
      <script>
        alert('삭제 완료');
        window.location.href='/customers';
      </script>
    `);
};
