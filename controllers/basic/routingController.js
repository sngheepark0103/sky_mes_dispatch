// controllers/routingController.js
import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 라우팅정보 메인 페이지 (검색 조건 반영) */
export const getAllRoutings = async (req, res) => {
  const { product_code = "", product_name = "", material_name = "" } = req.query;

  let query = `select pb.*, p.product_name, m.material_name
    from ${TABLE.TB_PRODUCT_BOM} as pb
    join ${TABLE.TB_PRODUCT} as p
      on pb.product_code = p.product_code
    join ${TABLE.TB_MATERIAL} as m
      on pb.material_code = m.material_code
    where 1=1`;
  const params = [];

  if (product_code?.trim()) {
    conditions.push("pb.product_code LIKE ?");
    params.push(`%${product_code}%`);
  }
  if (product_name?.trim()) {
    conditions.push("p.product_name LIKE ?");
    params.push(`%${product_name}%`);
  }
  if (material_name?.trim()) {
    conditions.push("m.material_name LIKE ?");
    params.push(`%${material_name}%`);
  }

  // ✅ BOM 목록 조회 (검색 필터 반영)
  const boms = [];
  const bom_detail_map = {};

  const [rows] = await db_query(query, params);

  rows.forEach((b) => {
    if (bom_detail_map.hasOwnProperty(b.product_code) === false) {
      boms.push({ product_code: b.product_code, product_name: b.product_name });
      bom_detail_map[b.product_code] = [];
    }

    bom_detail_map[b.product_code].push({
      id: b.id,
      material_code: b.material_code,
      material_name: b.material_name,
      qty: b.qty,
      unit: b.unit,
      description: b.description,
      created_at: b.created_at,
    });
  });

  // ✅ 페이지 렌더링
  return res.render("pages/기준정보/라우팅정보", {
    title: "기준정보 - 라우팅정보",
    boms: boms,
    bom_detail_map: bom_detail_map,
    filters: { product_code, product_name, material_name },
  });
};

/** 📦 특정 제품의 라우팅 목록 조회 */
export const getRoutingsByProduct = async (req, res) => {
  const { product_code } = req.params;
  if (!product_code) return res.json({ success: false, message: "제품코드 누락" });

  const [rows] = await db_query(
    `
      SELECT *
      FROM ${TABLE.TB_PRODUCT_ROUTING}
      WHERE product_code = ?
      ORDER BY seq ASC
      `,
    [product_code]
  );

  return res.json({ success: true, routes: rows });
};

/** 💾 라우팅 저장 (기존 삭제 후 재등록) */
export const saveRoutingRows = async (req, res) => {
  try {
    const { product_code, routes } = req.body;
    if (!product_code || !Array.isArray(routes) || routes.length === 0)
      return res.json({ success: false, message: "저장할 데이터가 없습니다." });

    // ✅ 기존 라우팅 삭제
    await db_query(`DELETE FROM ${TABLE.TB_ROUTING_INFO} WHERE product_code = ?`, [product_code]);

    // ✅ 신규 등록
    for (const r of routes) {
      const seqNo = Number(r.seq_no) || 10;
      const processCode = r.process_code || "";
      const processName = r.process_name || "";
      const facilityCode = r.facility_code || "";
      const facilityName = r.facility_name || "";
      const stdTime = Number(r.std_time) || 0;

      await db_query(
        `
        INSERT INTO ${TABLE.TB_ROUTING_INFO}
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

    await db_query(`DELETE FROM ${TABLE.TB_ROUTING_INFO} WHERE routing_id IN (${placeholders})`, idList);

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
  const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_PROCESS}
    `);
  return res.json({ processes: rows });
};

/** ⚙ 설비목록 조회 (AJAX 콤보박스용) */
export const getFacilityList = async (req, res) => {
  const [rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_FACILITY}
    `);
  return res.json({ facilities: rows });
};
