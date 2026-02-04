import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

function formatDateYmd( dt_value ) {
    if ( !dt_value ) { return ""; }
    const date_obj = new Date( dt_value );
    if ( Number.isNaN( date_obj.getTime() ) ) { return ""; }
    return date_obj.toISOString().split( "T" )[ 0 ];
}

export const renderOutsourceSummaryPage = async ( req, res ) => {
    let query_text = "";
    const params = [];

    try {
        const vendor_code = req.query.vendor_code || "all";
        const process_code = req.query.process_code || "all";
        const date_from = req.query.date_from || "";
        const date_to = req.query.date_to || "";

        let where_clause = `
            WHERE pp.state_code = 91
        `;

        if ( vendor_code && vendor_code !== "all" ) {
            where_clause += ` AND c.customer_code = ? `;
            params.push( vendor_code );
        }

        if ( process_code && process_code !== "all" ) {
            where_clause += ` AND pr.process_code = ? `;
            params.push( process_code );
        }

        if ( date_from ) {
            where_clause += ` AND DATE( pp.end_dt ) >= ? `;
            params.push( date_from );
        }

        if ( date_to ) {
            where_clause += ` AND DATE( pp.end_dt ) <= ? `;
            params.push( date_to );
        }

        const outsource_query = `
            SELECT
                c.customer_code                       AS vendor_code,
                c.customer_name                       AS vendor_name,
                pr.process_code                       AS process_code,
                pr.process_name                       AS process_name,
                o.product_code                        AS product_code,
                p.product_name                        AS product_name,
                SUM( pp.qty )                         AS work_qty,
                MIN( p.outsource_price )              AS outsource_price,
                SUM( pp.qty * p.outsource_price )     AS purchase_amount,
                MAX( pp.end_dt )                      AS last_work_date
            FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
            INNER JOIN ${TABLE.TB_ORDER} o
                ON pp.order_id = o.id
            INNER JOIN ${TABLE.TB_PRODUCT} p
                ON o.product_code = p.product_code
            LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c
                ON p.customer_code = c.customer_code
            INNER JOIN ${TABLE.TB_PRODUCT_ROUTING} r
                ON o.product_code = r.product_code
                AND pp.routing_seq = r.routing_seq
            INNER JOIN ${TABLE.TB_PROCESS} pr
                ON r.process_code = pr.process_code
            ${where_clause}
            GROUP BY
                c.customer_code,
                c.customer_name,
                pr.process_code,
                pr.process_name,
                o.product_code,
                p.product_name
            ORDER BY
                purchase_amount DESC,
                last_work_date DESC
        `;

        query_text = `${outsource_query} || params :: ${params.join( ", " )}`;

        const [ rows ] = await db_query( outsource_query, params );

        const outsource_rows = rows.map( ( row ) => {
            return {
                vendor_code: row.vendor_code,
                vendor_name: row.vendor_name,
                process_code: row.process_code,
                process_name: row.process_name,
                product_code: row.product_code,
                product_name: row.product_name,
                work_qty: Number( row.work_qty || 0 ),
                outsource_price: Number( row.outsource_price || 0 ),
                purchase_amount: Number( row.purchase_amount || 0 ),
                last_work_date: formatDateYmd( row.last_work_date )
            };
        } );

        const vendor_options_query = `
            SELECT DISTINCT
                c.customer_code AS vendor_code,
                c.customer_name AS vendor_name
            FROM ${TABLE.TB_PRODUCT} p
            INNER JOIN ${TABLE.TB_CUSTOMER_INFO} c
                ON p.customer_code = c.customer_code
            WHERE p.customer_code IS NOT NULL
            ORDER BY c.customer_name ASC
        `;

        const process_options_query = `
            SELECT DISTINCT
                pr.process_code,
                pr.process_name
            FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
            INNER JOIN ${TABLE.TB_ORDER} o
                ON pp.order_id = o.id
            INNER JOIN ${TABLE.TB_PRODUCT_ROUTING} r
                ON o.product_code = r.product_code
                AND pp.routing_seq = r.routing_seq
            INNER JOIN ${TABLE.TB_PROCESS} pr
                ON r.process_code = pr.process_code
            WHERE pp.state_code = 91
            ORDER BY pr.process_name ASC
        `;

        const [ vendor_option_rows ] = await db_query( vendor_options_query, [] );
        const [ process_option_rows ] = await db_query( process_options_query, [] );

        const vendor_options = vendor_option_rows.map( ( row ) => {
            return {
                vendor_code: row.vendor_code,
                vendor_name: row.vendor_name
            };
        } );

        const process_options = process_option_rows.map( ( row ) => {
            return {
                process_code: row.process_code,
                process_name: row.process_name
            };
        } );

        return res.render( "pages/영업관리/외주별매입집계", {
            outsource_rows: outsource_rows,
            vendor_options: vendor_options,
            process_options: process_options,
            filters: req.query || {}
        } );
    } catch ( err ) {
        await logError( {
            message: "외주별 매입 집계 조회 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            queryText: query_text,
            stack: err.stack
        } );

        return res
            .status( 500 )
            .send( `<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>` );
    }
};
