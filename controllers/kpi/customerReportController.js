import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

export const renderCustomerSalesReportPage = async ( req, res ) => {
    let query_text = "";
    const params = [];

    try {
        const customer_code = req.query.customer_code || "all";
        const date_from = req.query.date_from || "";
        const date_to = req.query.date_to || "";

        const customer_options_query = `
            SELECT
                c.customer_code,
                c.customer_name
            FROM ${TABLE.TB_CUSTOMER_INFO} c
            WHERE c.customer_type = ?
            ORDER BY c.customer_name ASC
        `;

        const [ customer_options_rows ] = await db_query( customer_options_query, [ "매출" ] );

        const customer_options = customer_options_rows.map( ( row ) => {
            return {
                customer_code: row.customer_code,
                customer_name: row.customer_name
            };
        } );

        let where_clause = `
            WHERE c.customer_type = ?
              AND o.order_state_code = ?
        `;
        params.push( "매출" );
        params.push( 400 );

        if ( customer_code && customer_code !== "all" ) {
            where_clause += ` AND c.customer_code = ? `;
            params.push( customer_code );
        }

        if ( date_from ) {
            where_clause += ` AND DATE( o.closed_at ) >= ? `;
            params.push( date_from );
        }

        if ( date_to ) {
            where_clause += ` AND DATE( o.closed_at ) <= ? `;
            params.push( date_to );
        }

        const query = `
            SELECT
                c.customer_code,
                c.customer_name,
                COUNT( o.id ) AS order_count,
                SUM( o.qty ) AS qty_sum,
                SUM( o.price ) AS sales,
                ROUND( SUM( o.price ) / NULLIF( SUM( o.qty ), 0 ), 0 ) AS avg_price,
                MAX( o.closed_at ) AS last_order_date
            FROM ${TABLE.TB_CUSTOMER_INFO} c
            JOIN ${TABLE.TB_ORDER} o
                ON o.customer_code = c.customer_code
            ${where_clause}
            GROUP BY
                c.customer_code,
                c.customer_name
            ORDER BY sales DESC
        `;

        query_text = `${query} || params :: ${params.join( ", " )}`;

        const [ rows ] = await db_query( query, params );

        const customer_list = rows.map( ( row ) => {
            return {
                customer_code: row.customer_code,
                customer_name: row.customer_name,
                order_count: Number( row.order_count || 0 ),
                qty_sum: Number( row.qty_sum || 0 ),
                sales: Number( row.sales || 0 ),
                avg_price: Number( row.avg_price || 0 ),
                last_order_date: row.last_order_date
                    ? new Date( row.last_order_date ).toISOString().split( "T" )[ 0 ]
                    : ""
            };
        } );

        return res.render( "pages/영업관리/고객별매출집계", {
            customer_list: customer_list,
            customer_options: customer_options,
            filters: req.query || {}
        } );
    } catch ( err ) {
        await logError( {
            message: "고객별 매출 집계 조회 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            queryText: query_text,
            stack: err.stack
        } );

        return res.status( 500 ).send( `<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>` );
    }
};
