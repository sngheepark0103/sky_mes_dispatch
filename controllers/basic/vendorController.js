import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/** 📋 목록 조회 + 검색 */
export const getAllVendors = async (req, res) => {
  const { vendor_name } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_VENDOR} WHERE 1=1`;
  const params = [];

  if (vendor_name?.trim()) {
    query += " AND vendor_name LIKE ?";
    params.push(`%${vendor_name.trim()}%`);
  }

  query += " ORDER BY id DESC";
  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/외주업체정보", {
    title: "기준정보 - 외주업체정보",
    vendors: rows,
    filters: { vendor_name },
  });
};

/** 🆕 등록 페이지 */
export const renderVendorInsert = (req, res) => {
  res.render("pages/기준정보/외주업체정보_INS", {
    title: "기준정보 - 외주업체등록",
  });
};

/** 🆕 등록 처리 */
export const insertVendor = async (req, res) => {
  const { vendor_name, manager_name, phone, address, remark } = req.body;

  if (!vendor_name) {
    return res.send(`
        <script>
          alert('업체명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
  }

  await db_query(
    `
      INSERT INTO ${TABLE.TB_VENDOR}
        (vendor_name, manager_name, phone, address, remark, created_user_id)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
    [vendor_name, manager_name || null, phone || null, address || null, remark || null, req?.user?.id ?? "system"]
  );

  return res.send(`
      <script>
        alert('✅ 외주업체 등록이 완료되었습니다.');
        window.location.href='/vendors';
      </script>
    `);
};

/** ✏️ 수정 페이지 */
export const renderVendorUpdate = async (req, res) => {
  const { id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_VENDOR} WHERE id = ?`, [id]);
  if (rows.length === 0) return res.send("데이터 없음");

  res.render("pages/기준정보/외주업체정보_UPD", {
    title: "기준정보 - 외주업체수정",
    vendor: rows[0],
  });
};

/** ✏️ 수정 처리 */
export const updateVendor = async (req, res) => {
  const { id } = req.params;
  const { vendor_name, manager_name, phone, address, remark } = req.body;

  if (!vendor_name) {
    return res.send(`
        <script>
          alert('업체명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
  }

  await db_query(
    `
      UPDATE ${TABLE.TB_VENDOR}
      SET vendor_name=?, manager_name=?, phone=?, address=?, remark=?, updated_user_id=?
      WHERE id=?
      `,
    [vendor_name, manager_name || null, phone || null, address || null, remark || null, req?.user?.id ?? "system", id]
  );

  return res.send(`
      <script>
        alert('수정 완료');
        window.location.href='/vendors';
      </script>
    `);
};

/** 🗑 삭제 */
export const batchDeleteVendors = async (req, res) => {
  const ids = req.body.delete_ids || [];
  if (ids.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_VENDOR} WHERE id IN (?)`, [ids]);
  }

  return res.send(`
      <script>
        alert('삭제 완료');
        window.location.href='/vendors';
      </script>
    `);
};

/** API - 외주업체 목록 조회 */
export const getVendorList = async (req, res) => {
  try {
    const [rows] = await db_query(`SELECT id, vendor_code, vendor_name FROM ${TABLE.TB_VENDOR} ORDER BY vendor_name`);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("외주업체 목록 조회 오류:", err);
    res.status(500).json({ success: false, message: "조회 실패" });
  }
};
