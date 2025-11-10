import pool from "../../database/connection.js";

/** 📋 목록 조회 + 검색 */
export const getAllCustomers = async (req, res) => {
  try {
    const { customer_code, customer_name, customer_type, manager_name } = req.query;

    let query = "SELECT * FROM customer_info WHERE 1=1";
    const params = [];

    if (customer_code && customer_code.trim() !== "") {
      query += " AND customer_code LIKE ?";
      params.push(`%${customer_code.trim()}%`);
    }
    if (customer_name && customer_name.trim() !== "") {
      query += " AND customer_name LIKE ?";
      params.push(`%${customer_name.trim()}%`);
    }
    if (customer_type && customer_type.trim() !== "") {
      query += " AND customer_type LIKE ?";
      params.push(`%${customer_type.trim()}%`);
    }
    if (manager_name && manager_name.trim() !== "") {
      query += " AND manager_name LIKE ?";
      params.push(`%${manager_name.trim()}%`);
    }

    query += " ORDER BY customer_id DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/거래처정보", {
      title: "기준정보 - 거래처정보",
      customers: rows,
      filters: { customer_code, customer_name, customer_type, manager_name },
    });
  } catch (err) {
    console.error("❌ 거래처정보 조회 오류:", err);
    res.send("조회 중 오류 발생");
  }
};

/** 🆕 등록 페이지 */
export const renderCustomerInsert = (req, res) => {
  res.render("pages/기준정보/거래처정보_INS", {
    title: "기준정보 - 거래처등록",
  });
};

/** 🆕 등록 처리 */
export const insertCustomer = async (req, res) => {
  try {
    const {
      customer_code,
      customer_name,
      customer_type,
      ceo_name,
      biz_reg_no,
      address,
      manager_name,
      phone,
      email,
    } = req.body;

    if (!customer_code || !customer_name) {
      return res.send(`
        <script>
          alert('거래처코드와 거래처명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    await pool.query(
      `INSERT INTO customer_info 
        (customer_code, customer_name, customer_type, ceo_name, biz_reg_no, address, manager_name, phone, email)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [customer_code, customer_name, customer_type, ceo_name, biz_reg_no, address, manager_name, phone, email]
    );

    res.send(`
      <script>
        alert('등록 완료');
        window.location.href='/customers';
      </script>
    `);
  } catch (err) {
    console.error("❌ 거래처 등록 오류:", err);
    res.send(`
      <script>
        alert('등록 중 오류 발생: ${err.message}');
        history.back();
      </script>
    `);
  }
};

/** ✏️ 수정 페이지 */
export const renderCustomerUpdate = async (req, res) => {
  const { customer_id } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM customer_info WHERE customer_id = ?", [customer_id]);
    if (rows.length === 0) return res.send("데이터 없음");

    res.render("pages/기준정보/거래처정보_UPD", {
      title: "기준정보 - 거래처수정",
      customer: rows[0],
    });
  } catch (err) {
    console.error("❌ 거래처 단건 조회 오류:", err);
    res.send("조회 중 오류 발생");
  }
};

/** ✏️ 수정 처리 */
export const updateCustomer = async (req, res) => {
  const { customer_id } = req.params;
  try {
    const {
      customer_code,
      customer_name,
      customer_type,
      ceo_name,
      biz_reg_no,
      address,
      manager_name,
      phone,
      email,
    } = req.body;

    await pool.query(
      `UPDATE customer_info
       SET customer_code=?, customer_name=?, customer_type=?, ceo_name=?, biz_reg_no=?, address=?, manager_name=?, phone=?, email=?
       WHERE customer_id=?`,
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

    res.send(`
      <script>
        alert('수정 완료');
        window.location.href='/customers';
      </script>
    `);
  } catch (err) {
    console.error("❌ 거래처 수정 오류:", err);
    res.send(`
      <script>
        alert('수정 중 오류 발생: ${err.message}');
        history.back();
      </script>
    `);
  }
};

/** 🗑 삭제 */
export const batchDeleteCustomers = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    if (ids.length > 0) {
      await pool.query("DELETE FROM customer_info WHERE customer_id IN (?)", [ids]);
    }
    res.send(`
      <script>
        alert('삭제 완료');
        window.location.href='/customers';
      </script>
    `);
  } catch (err) {
    console.error("❌ 거래처 삭제 오류:", err);
    res.send("삭제 중 오류 발생");
  }
};
