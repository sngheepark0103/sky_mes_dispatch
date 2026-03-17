import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

const getFacilityKpiSummary = async ( year, month ) => {
    const last_day = new Date( Number( year ), Number( month ), 0 ).getDate();

    const start_date = `${year}-${month}-01`;
    const end_date = `${year}-${month}-${String( last_day ).padStart( 2, "0" )}`;

    const [ rows ] = await db_query(
        `
        SELECT
            f.facility_code,
            f.facility_name,
            IFNULL( r.run_time, 0 ) AS run_time,
            IFNULL( c.load_time, 0 ) AS load_time
        FROM tb_facility f

        LEFT JOIN (
            SELECT
                r.facility_code,
                SUM(
                    TIMESTAMPDIFF( MINUTE, p.start_dt, p.end_dt )
                ) AS run_time
            FROM tb_order_production_performance p
            INNER JOIN tb_order o
                ON p.order_id = o.id
            INNER JOIN tb_product_routing r
                ON o.product_code = r.product_code
                AND p.process_code = r.process_code
                AND r.rev_used = 1
            WHERE DATE( p.start_dt ) BETWEEN ? AND ?
            GROUP BY r.facility_code
        ) r
            ON f.facility_code = r.facility_code

        LEFT JOIN (
            SELECT
                facility_code,
                SUM( work_hours * 60 ) AS load_time
            FROM tb_facility_daily_capacity
            WHERE work_date BETWEEN ? AND ?
            GROUP BY facility_code
        ) c
            ON f.facility_code = c.facility_code

        ORDER BY f.facility_code
        `,
        [ start_date, end_date, start_date, end_date ]
    );

    let load_sum = 0;
    let run_sum = 0;

    rows.forEach( ( row_item ) => {
        load_sum += Number( row_item.load_time || 0 );
        run_sum += Number( row_item.run_time || 0 );
    } );

    const rate = load_sum
        ? ( ( run_sum / load_sum ) * 100 ).toFixed( 1 )
        : "0.0";

    return {
        load: load_sum,
        run: run_sum,
        rate
    };
};

/**
 * 메인(Home) 페이지
 * - 공지사항 전체 조회
 * - 메인 적용 컨텐츠(use_yn='Y') 1개
 * - 설비가동현황 요약(대기 / 생산 / 일시정지)
 * - 설비가동률 KPI 요약(현재 연/월)
 */
export const renderHome = async ( req, res ) => {
    try {
        const [ notice_list ] = await db_query( `
            SELECT
                a.id,
                a.title,
                a.content,
                b.user_name,
                a.created_at
            FROM ${TABLE.TB_NOTICE} a
            INNER JOIN ${TABLE.TB_USER_INFO} b
                ON a.created_user_id = b.user_id
            ORDER BY a.created_at DESC
        ` );

        const [ main_rows ] = await db_query( `
            SELECT *
            FROM ${TABLE.TB_MAIN_VIEWS}
            WHERE use_yn = 'Y'
            ORDER BY id DESC
            LIMIT 1
        ` );

        const [ facility_rows ] = await db_query( `
            SELECT
                a.order_id,
                a.routing_seq,
                a.process_code,
                c.process_name,
                b.product_code,
                b.qty,
                d.facility_code,
                e.facility_name,
                f.pause_id,
                f.pause_reason,
                f.created_at,
                f.pause_end_dt,
                d.labor,
                a.start_dt,
                NOW() AS now_dt
            FROM tb_order_production_performance a
            INNER JOIN tb_order b
                ON a.order_id = b.id
            INNER JOIN tb_process c
                ON a.process_code = c.process_code
            INNER JOIN tb_product_routing d
                ON b.product_code = d.product_code
                AND a.process_code = d.process_code
                AND d.rev_used = 1
            INNER JOIN tb_facility e
                ON d.facility_code = e.facility_code
            LEFT JOIN (
                SELECT ph1.*
                FROM tb_pause_history ph1
                INNER JOIN (
                    SELECT
                        order_no,
                        process_code,
                        MAX( created_at ) AS max_created_at
                    FROM tb_pause_history
                    GROUP BY order_no, process_code
                ) ph2
                    ON ph1.order_no = ph2.order_no
                    AND ph1.process_code = ph2.process_code
                    AND ph1.created_at = ph2.max_created_at
            ) f
                ON a.order_id = f.order_no
                AND a.process_code = f.process_code
            WHERE a.state_code < 90
                AND a.start_dt IS NOT NULL
        ` );

        const [ facility_list ] = await db_query( `
            SELECT
                facility_code,
                facility_name
            FROM tb_facility
            WHERE facility_code != 'N/A'
        ` );

        let run_cnt = 0;
        let wait_cnt = 0;
        let stop_cnt = 0;

        facility_list.forEach( ( facility_item ) => {
            const matched_row = facility_rows.find(
                ( row_item ) => row_item.facility_code === facility_item.facility_code
            );

            if ( !matched_row ) {
                wait_cnt++;
                return;
            }

            if ( matched_row.pause_id && !matched_row.pause_end_dt ) {
                stop_cnt++;
                return;
            }

            run_cnt++;
        } );

        const facility_summary = {
            wait_cnt,
            run_cnt,
            stop_cnt
        };

        const now_date = new Date();
        const current_year = String( now_date.getFullYear() );
        const current_month = String( now_date.getMonth() + 1 ).padStart( 2, "0" );

        const facility_kpi_summary = await getFacilityKpiSummary( current_year, current_month );

        const main_content = main_rows.length > 0 ? main_rows[0] : null;

        return res.render( "pages/home", {
            title: "Smart MES Platform",
            notice_list,
            main_content,
            facility_summary,
            facility_kpi_summary,
            current_year,
            current_month
        } );
    } catch ( err ) {
        console.error( "Home 페이지 로딩 오류:", err );

        return res.status( 500 ).send( `
            <script>
                alert( '메인 페이지 로딩 중 오류가 발생했습니다.' );
                history.back();
            </script>
        ` );
    }
};