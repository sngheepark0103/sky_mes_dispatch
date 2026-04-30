import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";


/* =========================================
   KPI 페이지 렌더
========================================= */
export const renderFacilityKpiPage = async (req, res) => {

  try {

    res.render("pages/KPI/설비가동률", {
      title: "설비가동률 KPI"
    });

  } catch (err) {

    await logError({
      message: "설비가동률 KPI 페이지 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack
    });

    res.status(500).send("페이지 오류");

  }

};



/* =========================================
   월 기준 KPI 조회
========================================= */
export const getFacilityKpiData = async (req, res) => {

  try {

    const { year, month } = req.body;

    const lastDay = new Date(year, month, 0).getDate();

    const startDate = `${year}-${month}-01`;
    const endDate   = `${year}-${month}-${lastDay}`;


    const [rows] = await db_query(`

    SELECT
      f.facility_code,
      f.facility_name,

      /* 실제 가동시간 */
      IFNULL(r.run_time,0) AS run_time,

      /* 설비 월 부하시간 */
      IFNULL(c.load_time,0) AS load_time

    FROM tb_facility f

    /* 실제 가동시간 */
    LEFT JOIN (

      SELECT
        x.facility_code,

        SUM(x.labor) AS run_time

      FROM (
        SELECT DISTINCT
          p.id,
          r.facility_code,
          IFNULL(r.labor,0) AS labor

        FROM tb_order_production_performance p
      
        INNER JOIN tb_order o
          ON p.order_id = o.id

        INNER JOIN tb_product_routing r
          ON o.product_code = r.product_code
        AND p.routing_seq = r.routing_seq
        AND p.process_code = r.process_code
        AND r.rev_used = 1

        WHERE p.start_dt IS NOT NULL
        AND DATE(p.start_dt) BETWEEN ? AND ?
      ) x
      
      GROUP BY x.facility_code

    ) r
    ON f.facility_code = r.facility_code


    /* 설비 월 부하시간 */
    LEFT JOIN (

      SELECT
        facility_code,
        SUM(work_hours * 60) AS load_time

      FROM tb_facility_daily_capacity

      WHERE work_date BETWEEN ? AND ?
      GROUP BY facility_code

    ) c
    ON f.facility_code = c.facility_code


    /* 👉 여기로 내려야 함 */
    WHERE f.facility_code <> 'N/A'

    ORDER BY f.facility_code

  `, [startDate, endDate, startDate, endDate]);


    /* KPI 합계 계산 */

    let loadSum = 0;
    let runSum  = 0;

    rows.forEach(r => {

      const load = Number(r.load_time || 0);
      const run  = Number(r.run_time  || 0);

      loadSum += load;
      runSum  += run;

      r.load_time = Number((load / 60).toFixed(1));
      r.run_time = Number((run / 60).toFixed(1));
      r.rate = load
        ? Number(((run / load) * 100).toFixed(1))
        : 0;

    });


    const loadTime = loadSum / 60;
    const runTime = runSum / 60;

    const rate = loadTime
      ? ((runTime / loadTime) * 100).toFixed(1)
      : 0;


    res.json({
      success:true,
      rows,
      summary:{
        load:Number(loadTime.toFixed(1)),
        run:Number(runTime.toFixed(1)),
        rate
      }
    });

  } catch(err){

    await logError({
      message: "설비가동률 KPI 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack
    });

    res.status(500).json({success:false});

  }

};