import { TABLE, CUSTOMER_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllProducts = async (req, res) => {
    const { product_code, product_name, project_name, warehouse_name } = req.query;

    let query = `SELECT t1.*, t2.routing_seq, c.customer_name AS vendor_name
        FROM ${TABLE.TB_PRODUCT} AS t1
            LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} AS t2 ON t1.product_code = t2.product_code
            LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS c ON t1.customer_code = c.customer_code
        WHERE 1=1`;
    const params = [];

    if (product_code?.trim()) {
        query += " AND t1.product_code LIKE ?";
        params.push(`%${product_code.trim()}%`);
    }
    if (product_name?.trim()) {
        query += " AND t1.product_name LIKE ?";
        params.push(`%${product_name.trim()}%`);
    }
    if (project_name?.trim()) {
        query += " AND t1.project_name LIKE ?";
        params.push(`%${project_name.trim()}%`);
    }

    query += ` GROUP BY t1.id `;

    const [rows] = await db_query(query, params);

    return res.render("pages/기준정보/제품정보", {
        title: "기준정보 - 제품정보",
        products: rows,
        filters: { product_code, product_name, project_name, warehouse_name },
    });
};

export const renderProductInsert = async (req, res) => {
    const [warehouses] = await db_query(`SELECT * FROM ${TABLE.TB_WAREHOUSE}`);
    const [vendors] = await db_query(
        `SELECT customer_code, customer_name AS vendor_name
         FROM ${TABLE.TB_CUSTOMER_INFO}
         WHERE customer_type = '${CUSTOMER_TYPE.외주}'
         ORDER BY customer_name`
    );

    const [all_drawings] = await db_query(
        `SELECT
            id,
            drawing_code,
            drawing_type,
            rev,
            adcn_rev,
            zone,
            sheet,
            drawing_name,
            file_path
         FROM ${TABLE.TB_DRAWINGS}
         ORDER BY drawing_code ASC, id ASC`
    );

    return res.render( "pages/기준정보/제품정보_INS", {
        title: "기준정보 - 제품등록",
        warehouses,
        vendors,
        all_drawings,
    });
};

/** 🆕 등록 처리 */
export const insertProduct = async (req, res) => {
    try {
        const {
            product_code,
            product_name,
            project_name,
            remark,
            cost,
            customer_code,
            outsource_price,
        } = req.body;

        let {drawing_ids, drawing_remarks} = req.body;

        if (!product_code || !product_name || !cost) {
            return res.send(`<script>alert('필수 입력 항목이 누락되었습니다.'); history.back();</script>`);
        }

        await db_query(
            `
                INSERT INTO ${TABLE.TB_PRODUCT}
                    (product_code, product_name, project_name, remark, created_user_id, cost, customer_code, outsource_price)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                product_code,
                product_name,
                project_name,
                remark || "",
                req?.user?.id ?? "system",
                cost,
                customer_code || null,
                outsource_price || 0,
            ]
        );

        // 도면 연결 처리 (tb_product_drawing)
        if ( drawing_ids ) {
            const drawing_id_array = Array.isArray( drawing_ids ) ? drawing_ids : [ drawing_ids ];
            const drawing_remark_array = Array.isArray( drawing_remarks ) ? drawing_remarks : [ drawing_remarks ];

            for ( let i = 0; i < drawing_id_array.length; i++ ) {
                if ( drawing_id_array[i] ) {
                    await db_query(
                        `
                            INSERT INTO ${TABLE.TB_PRODUCT_DRAWING}
                                (product_code, drawing_id, remark, created_user_id)
                            VALUES ( ?, ?, ?, ? )
                        `,
                        [
                            product_code,
                            drawing_id_array[i],
                            drawing_remark_array[i] || "",
                            req?.user?.id ?? "system",
                        ]
                    );
                }
            }
        }

        return res.send( `
            <script>
                alert('✅ 제품이 등록되었습니다.');
                window.location.href='/products';
            </script>
        `);
    } catch ( err ) {
        await logError( {
            message: "제품 등록 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );
        return res.send(`<script>alert('제품 등록 중 오류가 발생했습니다.'); history.back();</script>`);
    }
};

/** ✏️ 수정 페이지 */
export const renderProductUpdate = async (req, res) => {
    const { product_id } = req.params;
    const [rows] = await db_query(
        `SELECT * FROM ${TABLE.TB_PRODUCT} WHERE id = ?`,
        [product_id]
    );
    if (rows.length === 0) {
        return res.status( 404 ).send(`<script>alert('해당 제품 정보를 찾을 수 없습니다.'); history.back();</script>`);
    }

    const [vendors] = await db_query(
        `SELECT customer_code, customer_name AS vendor_name
         FROM ${TABLE.TB_CUSTOMER_INFO}
         WHERE customer_type = '${CUSTOMER_TYPE.외주}'
         ORDER BY customer_name`
    );

    const [all_drawings] = await db_query(
        `SELECT
            id,
            drawing_code,
            drawing_type,
            rev,
            adcn_rev,
            zone,
            sheet,
            drawing_name,
            file_path
         FROM ${TABLE.TB_DRAWINGS}
         ORDER BY drawing_code ASC, id ASC`
    );

    const product = rows[0];

    const [linked_drawings] = await db_query(
        `SELECT
            pd.id AS pivot_id,
            pd.remark AS pivot_remark,
            d.*
         FROM ${TABLE.TB_PRODUCT_DRAWING} pd
         JOIN ${TABLE.TB_DRAWINGS} d ON pd.drawing_id = d.id
         WHERE pd.product_code = ?
         ORDER BY pd.id ASC`,
        [ product.product_code ]
    );

    return res.render("pages/기준정보/제품정보_UPD", {
        title: "기준정보 - 제품수정",
        product,
        vendors,
        all_drawings,
        linked_drawings,
    } );
};

/** ✏️ 수정 처리 */
export const updateProduct = async (req, res) => {
    try {
        const {product_id} = req.params;
        const {
            product_name,
            project_name,
            remark,
            cost,
            customer_code,
            outsource_price,
            drawing_ids,
            drawing_remarks,
        } = req.body;

        // 1) product_code 먼저 조회 (tb_product_drawing 은 product_code로 연결)
        const [product_rows] = await db_query(
            `SELECT product_code FROM ${TABLE.TB_PRODUCT} WHERE id = ?`,
            [product_id]
        );

        const product_code = product_rows.length > 0 ? product_rows[0].product_code : null;

        // 2) 제품정보 업데이트
        await db_query(
            `
                UPDATE ${TABLE.TB_PRODUCT}
                SET product_name=?, project_name=?, remark=?, updated_user_id=?, cost=?, customer_code=?, outsource_price=?
                WHERE id=?
            `,
            [
                product_name,
                project_name,
                remark || "",
                req?.user?.id ?? "system",
                cost,
                customer_code || null,
                outsource_price || 0,
                product_id,
            ]
        );

        // 3) 도면 연결 갱신 (삭제 후 재등록)
        if (product_code) {
            const drawing_id_array = drawing_ids
                ? ( Array.isArray(drawing_ids) ? drawing_ids : [drawing_ids] )
                : [];

            const drawing_remark_array = drawing_remarks
                ? (Array.isArray( drawing_remarks) ? drawing_remarks : [drawing_remarks] )
                : [];

            await db_query(
                `DELETE FROM ${TABLE.TB_PRODUCT_DRAWING} WHERE product_code = ?`,
                [ product_code ]
            );

            for (let i = 0; i < drawing_id_array.length; i++) {
                if (drawing_id_array[i]) {
                    await db_query(
                        `
                            INSERT INTO ${TABLE.TB_PRODUCT_DRAWING}
                                (product_code, drawing_id, remark, created_user_id)
                            VALUES ( ?, ?, ?, ? )
                        `,
                        [
                            product_code,
                            drawing_id_array[i],
                            drawing_remark_array[i] || "",
                            req?.user?.id ?? "system",
                        ]
                    );
                }
            }
        }

        return res.send(`
            <script>
                alert('✅ 수정 완료');
                window.location.href='/products';
            </script>
        `);
    } catch ( err ) {
        await logError( {
            message: "제품 수정 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );
        return res.send(`<script>alert('제품 수정 중 오류가 발생했습니다.'); history.back();</script>`);
    }
};

/** 🗑 삭제 */
export const batchDeleteProducts = async (req, res) => {
    try {
        const ids = req.body.delete_ids || [];
        const id_array = Array.isArray(ids) ? ids : [ids];

        if (id_array.length > 0) {
            // 제품코드 조회 후, 연결 도면 먼저 삭제
            const [products] = await db_query(
                `SELECT product_code FROM ${TABLE.TB_PRODUCT} WHERE id IN (?)`,
                [ id_array ]
            );

            const product_code_array = products.map( p => p.product_code );

            if (product_code_array.length > 0 ) {
                await db_query(
                    `DELETE FROM ${TABLE.TB_PRODUCT_DRAWING} WHERE product_code IN (?)`,
                    [product_code_array]
                );
            }

            await db_query(
                `DELETE FROM ${TABLE.TB_PRODUCT} WHERE id IN (?)`,
                [id_array]
            );
        }

        return res.send(`<script>alert('선택된 제품이 삭제되었습니다.'); window.location.href='/products';</script>`);
    } catch ( err ) {
        await logError( {
            message: "제품 삭제 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );

        return res.send(`<script>alert('제품 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
    }
};
