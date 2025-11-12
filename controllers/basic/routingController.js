// controllers/routingController.js
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/* ────────────────────────────────
 📦 전역 테이블명 상수
──────────────────────────────── */
const TB_BOM = "tb_bom_info";
const TB_ROUTING = "tb_routing_info";
const TB_PROCESS = "tb_process_info";
const TB_FACILITY = "tb_facility_info";

/** 📋 라우팅정보 메인 페이지 (검색 조건 반영) */
export const getAllRoutings = async (req, res) => {
  try {
    const { product_code = "", product_name = "", material_name = "" } = req.query;

    // ✅ WHERE 조건 구성
    const conditions = [];
    const params = [];

    if (product_code) {
      conditions.push("product_code LIKE ?");
      params.push(`%${product_code}%`);
    }
    if (product_name) {
      conditions.push("product_name LIKE ?");
      params.push(`%${product_name}%`);
    }
    if (material_name) {
      conditions.push("material_name LIKE ?");
      params.push(`%${material_name}%`);
    }

    const whereClause = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";

    // ✅ BOM 목록 조회 (검색 필터 반영)
    const [boms] = await pool.query(
      `
      SELECT product_code, product_name, material_code, material_name, quantity, unit, rev, created_at
      FROM ${TB_BOM}
      ${whereClause}
      ORDER BY product_code ASC
      `,
      params
    );

    // ✅ 공정/설비 목록 콤보박스용
    const [processes] = await pool.query(`
      SELECT process_code, process_name
      FROM ${TB_PROCESS}
      ORDER BY process_code ASC
    `);

    const [facilities] = await pool.query(`
      SELECT facility_code, facility_name
      FROM ${TB_FACILITY}
      ORDER BY facility_code ASC
    `);

    // ✅ 페이지 렌더링
    return res.render("pages/기준정보/라우팅정보", {
      title: "기준정보 - 라우팅정보",
      boms,
      processes,
      facilities,
      filters: { product_code, product_name, material_name },
    });
  } catch (err) {
    await logError({
      message: "라우팅정보 페이지 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    return res.status(500).send(`
      <script>
        alert('라우팅정보 페이지 로딩 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 📦 특정 제품의 라우팅 목록 조회 */
export const getRoutingsByProduct = async (req, res) => {
  try {
    const { product_code } = req.params;
    if (!product_code) return res.json({ success: false, message: "제품코드 누락" });

    const [rows] = await pool.query(
      `
      SELECT routing_id, seq_no, process_code, process_name, facility_code, facility_name, std_time
      FROM ${TB_ROUTING}
      WHERE product_code = ?
        and process_code != ''
      ORDER BY seq_no ASC
      `,
      [product_code]
    );

    return res.json({ success: true, routes: rows });
  } catch (err) {
    await logError({
      message: "라우팅 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.params,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "라우팅 조회 중 오류 발생" });
  }
};

/** 💾 라우팅 저장 (기존 삭제 후 재등록) */
export const saveRoutingRows = async (req, res) => {
  try {
    const { product_code, routes } = req.body;
    if (!product_code || !Array.isArray(routes) || routes.length === 0)
      return res.json({ success: false, message: "저장할 데이터가 없습니다." });

    // ✅ 기존 라우팅 삭제
    await pool.query(`DELETE FROM ${TB_ROUTING} WHERE product_code = ?`, [product_code]);

    // ✅ 신규 등록
    for (const r of routes) {
      const seqNo = Number(r.seq_no) || 10;
      const processCode = r.process_code || "";
      const processName = r.process_name || "";
      const facilityCode = r.facility_code || "";
      const facilityName = r.facility_name || "";
      const stdTime = Number(r.std_time) || 0;

      await pool.query(
        `
        INSERT INTO ${TB_ROUTING}
          (product_code, seq_no, process_code, process_name, facility_code, facility_name, std_time)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [product_code, seqNo, processCode, processName, facilityCode, facilityName, stdTime]
      );
    }

    return res.json({ success: true, message: "✅ 라우팅 저장 완료" });
  } catch (err) {
    await logError({
      message: "라우팅 저장 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "라우팅 저장 중 오류 발생" });
  }
};

/** 🗑 라우팅 선택삭제 */
export const deleteRoutingRows = async (req, res) => {
  try {
    const { routing_ids } = req.body;
    if (!routing_ids || routing_ids.length === 0)
      return res.json({ success: false, message: "삭제할 데이터가 없습니다." });

    const idList = Array.isArray(routing_ids) ? routing_ids : [routing_ids];
    const placeholders = idList.map(() => "?").join(",");

    await pool.query(`DELETE FROM ${TB_ROUTING} WHERE routing_id IN (${placeholders})`, idList);

    return res.json({ success: true, message: "🗑️ 라우팅 삭제 완료" });
  } catch (err) {
    await logError({
      message: "라우팅 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "라우팅 삭제 중 오류 발생" });
  }
};

/** ⚙ 공정목록 조회 (AJAX 콤보박스용) */
export const getProcessList = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT process_code, process_name
      FROM ${TB_PROCESS}
      ORDER BY process_code ASC
    `);
    return res.json({ processes: rows });
  } catch (err) {
    await logError({
      message: "공정목록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    return res.status(500).json({ processes: [] });
  }
};

/** ⚙ 설비목록 조회 (AJAX 콤보박스용) */
export const getFacilityList = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT facility_code, facility_name
      FROM ${TB_FACILITY}
      ORDER BY facility_code ASC
    `);
    return res.json({ facilities: rows });
  } catch (err) {
    await logError({
      message: "설비목록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    return res.status(500).json({ facilities: [] });
  }
};
