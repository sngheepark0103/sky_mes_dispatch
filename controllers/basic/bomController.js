import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 BOM 목록 + 검색 */
export const getAllBoms = async (req, res) => {
  try {
    const { product_code, product_name } = req.query;

    let query = "SELECT * FROM bom_info WHERE 1=1";
    const params = [];

    if (product_code && product_code.trim() !== "") {
      query += " AND product_code LIKE ?";
      params.push(`%${product_code.trim()}%`);
    }
    if (product_name && product_name.trim() !== "") {
      query += " AND product_name LIKE ?";
      params.push(`%${product_name.trim()}%`);
    }

    query += " ORDER BY bom_id DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/BOM정보", {
      title: "기준정보 - BOM 관리",
      boms: rows,
      filters: { product_code, product_name },
    });
  } catch (err) {
    await logError({
      message: "BOM 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.query,
      stack: err?.stack,
    });
    return res.status(500).send(`
      <script>
        alert('BOM 목록 조회 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 🆕 등록 페이지 */
export const renderBomInsert = async (req, res) => {
  try {
    // ✅ 제품 목록 / 자재 목록 조회
    const [products] = await pool.query(
      "SELECT part_no AS code, product_name AS name FROM product_info ORDER BY part_no ASC"
    );
    const [materials] = await pool.query(
      "SELECT material_code AS code, material_name AS name FROM material_info ORDER BY material_code ASC"
    );

    res.render("pages/기준정보/BOM정보_INS", {
      title: "기준정보 - BOM 등록",
      products,
      materials,
    });
  } catch (err) {
    await logError({
      message: "BOM 등록페이지 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      stack: err?.stack,
    });
    return res.status(500).send(`
      <script>
        alert('BOM 등록 페이지 로딩 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 🆕 등록 처리 */
export const insertBom = async (req, res) => {
  try {
    const { product_code, product_name, material_code, material_name, quantity, unit, rev } = req.body;

    // ✅ 중복검사
    const [exist] = await pool.query(`SELECT COUNT(*) AS cnt FROM bom_info WHERE product_code = ?`, [product_code]);

    if (exist[0].cnt > 0) {
      return res.send(`
        <script>
          alert('⚠️ 이미 등록된 제품코드입니다. 다른 제품을 선택해주세요.');
          history.back();
        </script>
      `);
    }

    // ✅ 신규등록
    await pool.query(
      `INSERT INTO bom_info 
        (product_code, product_name, material_code, material_name, quantity, unit, rev, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [product_code, product_name, material_code, material_name, quantity, unit, rev]
    );

    res.send(`
      <script>
        alert('✅ BOM이 성공적으로 등록되었습니다.');
        window.location.href='/boms';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "BOM 등록 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`
      <script>
        alert('BOM 등록 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 🗑 선택 삭제 */
export const deleteBom = async (req, res) => {
  try {
    const ids = req.body.delete_ids;
    if (!ids || ids.length === 0) {
      return res.redirect("/boms");
    }

    // ✅ ids 배열이 단일값일 수도 있으므로 배열로 처리
    const idArray = Array.isArray(ids) ? ids : [ids];

    for (const bomId of idArray) {
      // 1. 제품코드조회
      const [[bom]] = await pool.query(`SELECT product_code FROM bom_info WHERE bom_id = ?`, [bomId]);
      if (!bom) continue;

      // 2. REV 존재 여부 확인
      const [revs] = await pool.query(`SELECT COUNT(*) AS cnt FROM bom_rev_info WHERE product_code = ?`, [
        bom.product_code,
      ]);

      if (revs[0].cnt > 0) {
        // 메시지 전달용 (query string)
        return res.redirect(
          `/boms?errorMsg=${encodeURIComponent(`${bom.product_code} 제품은 REV 이력이 존재하여 삭제할 수 없습니다.`)}`
        );
      }

      // 3. REV 없을 경우만 BOM 삭제
      await pool.query(`DELETE FROM bom_info WHERE bom_id = ?`, [bomId]);
    }

    res.redirect("/boms");
  } catch (err) {
    await logError({
      message: "BOM 삭제 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`
      <script>
        alert('BOM 삭제 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 🧾 REV 이력 저장 */
export const saveBomRevs = async (req, res) => {
  try {
    const { product_code, revs } = req.body;

    if (!product_code || !Array.isArray(revs) || revs.length === 0) {
      return res.json({ success: false, message: "저장할 데이터가 없습니다." });
    }

    for (const rev of revs) {
      const rev_code = rev.rev_code?.trim() || "R0";
      const rev_reason = rev.rev_reason?.trim() || null;

      // ✅ 등록자: NULL 고정
      // ✅ 날짜: 오늘 날짜
      const today = new Date().toISOString().slice(0, 10);
      const rev_user = "null"; // 🔥 강제 NULL 처리

      await pool.query(
        `
        INSERT INTO bom_rev_info
          (product_code, rev_code, rev_date, rev_user, rev_reason)
        VALUES (?, ?, ?, ?, ?)
        `,
        [product_code, rev_code, today, rev_user, rev_reason]
      );
    }

    res.json({ success: true, message: "REV 저장 완료" });
  } catch (err) {
    await logError({
      message: "REV 저장 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    res.status(500).json({ success: false, message: "REV 저장 중 오류 발생" });
  }
};

// 📋 REV 삭제
export const deleteBomRevs = async (req, res) => {
  try {
    const { rev_ids } = req.body;
    if (!rev_ids || rev_ids.length === 0) {
      return res.json({ success: false, message: "삭제할 REV가 없습니다." });
    }

    const idList = Array.isArray(rev_ids) ? rev_ids : [rev_ids];
    const placeholders = idList.map(() => "?").join(",");

    await pool.query(`DELETE FROM bom_rev_info WHERE rev_id IN (${placeholders})`, idList);

    res.json({ success: true });
  } catch (err) {
    await logError({
      message: "REV 삭제 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    res.status(500).json({ success: false, message: "REV 삭제 중 오류 발생" });
  }
};

// 📋 특정 제품의 REV 이력 조회
export const getBomRevs = async (req, res) => {
  try {
    const { product_code } = req.params;

    const [rows] = await pool.query(
      `SELECT rev_id, product_code, rev_code, rev_date, rev_user, rev_reason, created_at
       FROM bom_rev_info
       WHERE product_code = ?
       ORDER BY rev_date DESC, rev_code DESC`,
      [product_code]
    );

    res.json({ success: true, revs: rows });
  } catch (err) {
    await logError({
      message: "REV 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.params,
      stack: err?.stack,
    });
    res.status(500).json({ success: false, message: "REV 조회 중 오류 발생" });
  }
};
