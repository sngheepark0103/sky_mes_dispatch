import { db_query } from "../../database/connection.js";
import { TABLE } from "../../constants/constants.js";
import { logError } from "../../utils/errorLogger.js";

/* =========================================================
   📘 설비가동현황 페이지 렌더 (SSR)
   - 카드 1개 = 설비 1대
   - 현재 진행중 공정 쿼리 기준으로 카드 중단 표시
========================================================= */
export const renderFacilityreportPage = async (req, res) => {
  try {
    /* =========================================================
       1️⃣ 설비 카드 목록 + 현재 진행중 공정
    ========================================================= */
    const [rows] = await db_query(`
      --  현재 진행중인 공정
        select 
        a.order_id,
        a.routing_seq, -- 공정 순서 Oper
        a.process_code, -- 공정코드
        c.process_name, -- 공정명
        b.product_code, -- 파트 넘버
        b.qty AS order_qty, -- 지시수량
        a.qty AS process_qty,
        a.start_qty,
        a.good_qty,
        a.defect_qty,
        d.facility_code, -- 설비코드
        e.facility_name, -- 설비명
        f.pause_id, -- 일시정지 번호
        f.pause_reason, -- 일시정지 사유
        f.created_at, -- 일시정지 시간
        f.pause_end_dt, -- 일시정지 종료시간
        d.labor, -- 표준공수
        a.start_dt, -- 작업 시작 시간
        now() -- 현재시간
        FROM tb_order_production_performance a -- 공정에 작업 현황 테이블
        inner join tb_order b -- 오더 테이블
        on a.order_id = b.id
        inner join tb_process c -- 공정명 가져오기 위한 공정 테이블
        on a.process_code = c.process_code
        inner join tb_product_routing d -- 설비코드 가져오기 위한 라우팅정보 테이블
        on b.product_code = d.product_code
        and a.process_code = d.process_code
        and d.rev_used = 1
        inner join tb_facility e
        on d.facility_code = e.facility_code -- 일시정지 사유 가져오기
        LEFT JOIN (
            SELECT ph1.*
            FROM tb_pause_history ph1
            INNER JOIN (
                SELECT
                    order_no,
                    process_code,
                    MAX(created_at) AS max_created_at
                FROM tb_pause_history
                GROUP BY order_no, process_code
            ) ph2
              ON ph1.order_no     = ph2.order_no
            AND ph1.process_code = ph2.process_code
            AND ph1.created_at   = ph2.max_created_at
        ) f
          ON a.order_id     = f.order_no
        AND a.process_code = f.process_code 
        where a.state_code < 90 -- 전체 완료된 것 제외
        AND a.start_dt IS NOT NULL
    `);

    const [facility_list] = await db_query(`
      select 
        facility_code,
        facility_name
      from tb_facility where facility_code != 'N/A'
    `);

    res.render("pages/설비관리/설비가동현황", {
      title: "설비가동현황",
      rows,
      facility_list,
    });
  } catch (err) {
    await logError({
      message: "설비가동현황 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};

export const getFacilityDetail = async (req, res) => {
  try {
    const { order_id } = req.body;
    const { facility_code } = req.body;
    if (!order_id) {
      return res.status(400).json({ success: false, message: "order_id 누락" });
    }

    const [rows] = await db_query(
      `
            SELECT
                a.state_code,
                a.order_id,
                a.routing_seq,
                a.process_code,
                c.process_name,
                a.start_dt,
                a.end_dt,
                b.product_code,
                b.qty AS order_qty,
                a.qty AS process_qty,
                a.start_qty,
                a.good_qty,
                a.defect_qty,
                d.labor,
                f.pause_id,
                f.pause_reason,
                f.created_at AS pause_dt,
                f.pause_end_dt,
                d.facility_code
            FROM tb_order_production_performance a
            INNER JOIN tb_order b
                ON a.order_id = b.id
            INNER JOIN tb_process c
                ON a.process_code = c.process_code
            INNER JOIN tb_product_routing d
                ON b.product_code = d.product_code
               AND a.process_code = d.process_code
               AND d.rev_used = 1
            LEFT JOIN (
                SELECT ph1.*
                FROM tb_pause_history ph1
                INNER JOIN (
                    SELECT order_no, process_code, MAX(created_at) AS max_created_at
                    FROM tb_pause_history
                    GROUP BY order_no, process_code
                ) ph2
                    ON ph1.order_no = ph2.order_no
                   AND ph1.process_code = ph2.process_code
                   AND ph1.created_at = ph2.max_created_at
            ) f
                ON a.order_id = f.order_no
               AND a.process_code = f.process_code
            WHERE a.order_id = ?
              and d.facility_code = ?
            ORDER BY a.routing_seq
            `,
            [order_id, facility_code]
        );

    res.json({ success: true, rows });
  } catch (err) {
    await logError({
      message: "설비가동현황 상세 정보 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    console.error(err);
    res.status(500).json({ success: false });
  }
};
