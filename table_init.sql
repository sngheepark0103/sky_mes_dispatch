-- 수주
CREATE TABLE
    tb_order (
        id VARCHAR(20) NOT NULL,
        order_state_code int NOT NULL DEFAULT 0 COMMENT '수주 상태 코드',
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        customer_code VARCHAR(100) DEFAULT NULL COMMENT '거래처 코드',
        warehouse_code VARCHAR(100) DEFAULT NULL COMMENT '보관창고 코드',
        qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '수량',
        price FLOAT NOT NULL DEFAULT 0.0 COMMENT '단가',
        issue_user_id VARCHAR(50) NOT NULL COMMENT '수주(발행) 유저 ID',
        issue_dt DATE NOT NULL COMMENT '수주(발행) 일자',
        closing_dt DATE NOT NULL COMMENT '납기 일자',
        instruction_dt DATE DEFAULT NULL COMMENT '생산 지시일',
        instruction_user_id VARCHAR(50) DEFAULT NULL COMMENT '지시 유저 ID',
        shipped_at DATETIME DEFAULT NULL COMMENT '출하 일자',
        shipped_user_id VARCHAR(50) DEFAULT NULL COMMENT '출하 유저 ID',
        closed_at DATETIME DEFAULT NULL COMMENT '마감일자',
        closed_user_id VARCHAR(50) DEFAULT NULL COMMENT '마감 유저 ID',
        urgency INT DEFAULT NULL COMMENT '긴급도 (NULL, 1, 2, 3)',
        urgency_reason VARCHAR(510) DEFAULT NULL COMMENT '긴급 사유',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        KEY idx_order_state_code (order_state_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '수주 정보';

-- 수주 이력
CREATE TABLE
    tb_order_state_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '이력 ID',
        order_id VARCHAR(20) NOT NULL COMMENT '수주 ID',
        order_state_code INT NOT NULL COMMENT '변경된 수주 상태 코드',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '이력 생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '이력 생성 유저 ID',
        PRIMARY KEY (id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '수주 상태 변경 이력';

-- 제품
CREATE TABLE
    tb_product (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        product_name VARCHAR(255) DEFAULT '' COMMENT '제품 명',
        project_name VARCHAR(255) DEFAULT '' COMMENT '사업 명',
        cost INT DEFAULT 0 COMMENT '단가',
        customer_code VARCHAR(100) DEFAULT NULL COMMENT '외주업체 코드 (tb_customer_info)',
        outsource_price FLOAT DEFAULT 0 COMMENT '외주단가',
        bom_rev VARCHAR(10) DEFAULT NULL COMMENT '적용된 BOM Rev',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE INDEX uk_product_code (product_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '제품 정보';

-- 자재
CREATE TABLE
    tb_material (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        material_code VARCHAR(100) NOT NULL COMMENT '자재 코드',
        material_name VARCHAR(255) DEFAULT '' COMMENT '자재명',
        description VARCHAR(255) DEFAULT NULL COMMENT '설명',
        material_type VARCHAR(50) NOT NULL COMMENT '자재구분 (원자재/부자재/하드웨어 등)',
        qty DECIMAL(15, 4) DEFAULT 0.0000 COMMENT '수량',
        unit VARCHAR(50) DEFAULT 'EA' COMMENT '단위',
        unit_twl VARCHAR(50) DEFAULT NULL COMMENT '단위(T/W/L)',
        material_en_name VARCHAR(255) DEFAULT NULL COMMENT 'MATERIAL (영문명)',
        m_type VARCHAR(50) DEFAULT NULL COMMENT 'M TYPE (재질 분류)',
        alloy VARCHAR(50) DEFAULT NULL COMMENT '합금정보',
        shape VARCHAR(50) DEFAULT NULL COMMENT 'SHAPE (PLATE, BAR 등)',
        ui VARCHAR(20) DEFAULT NULL COMMENT '단위(UI)',
        od VARCHAR(50) DEFAULT NULL COMMENT '외경(OD)',
        wt VARCHAR(50) DEFAULT NULL COMMENT '중량(WT)',
        t VARCHAR(50) DEFAULT NULL COMMENT '두께(T)',
        w VARCHAR(50) DEFAULT NULL COMMENT '폭(W)',
        l VARCHAR(50) DEFAULT NULL COMMENT '길이(L)',
        hazardous_yn CHAR(1) DEFAULT 'N' COMMENT '유해 여부(Y/N)',
        product_name_usage VARCHAR(255) DEFAULT NULL COMMENT '각 제품의 명칭',
        usage_amount VARCHAR(100) DEFAULT NULL COMMENT '사용량 (L/kg 환산)',
        spec VARCHAR(512) DEFAULT NULL COMMENT '사양',
        spec2 VARCHAR(512) DEFAULT NULL COMMENT '사양2',
        temper VARCHAR(512) DEFAULT NULL COMMENT '열처리조건',
        temper_s VARCHAR(512) DEFAULT NULL COMMENT '열처리 시작조건',
        temper_e VARCHAR(512) DEFAULT NULL COMMENT '열처리 종료조건',
        remark VARCHAR(255) DEFAULT NULL COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) DEFAULT NULL COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_material_code (material_code),
        INDEX idx_material_type (material_type)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '자재 정보';

-- 공정
CREATE TABLE
    tb_process (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        process_name VARCHAR(255) NOT NULL COMMENT '공정 명',
        description TEXT COMMENT '공정 설명',
        daily_capacity INT NOT NULL DEFAULT 0 COMMENT '리드타임',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_process_code (process_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '공정 정보';

-- 거래처
CREATE TABLE
    tb_customer_info (
        customer_id bigint (20) NOT NULL AUTO_INCREMENT COMMENT '고유ID',
        customer_code varchar(50) NOT NULL COMMENT '거래처코드',
        customer_name varchar(255) NOT NULL COMMENT '거래처명',
        customer_type varchar(50) NOT NULL COMMENT '거래유형 (매출/매입/외주 등)',
        ceo_name varchar(100) DEFAULT NULL COMMENT '대표자명',
        biz_reg_no varchar(50) DEFAULT NULL COMMENT '사업자등록번호',
        address varchar(255) DEFAULT NULL COMMENT '주소',
        manager_name varchar(100) DEFAULT NULL COMMENT '담당자명',
        phone varchar(50) DEFAULT NULL COMMENT '연락처',
        email varchar(100) DEFAULT NULL COMMENT '이메일',
        created_at datetime DEFAULT CURRENT_TIMESTAMP COMMENT '등록일시',
        updated_at datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정일시',
        PRIMARY KEY (customer_id),
        UNIQUE KEY customer_code (customer_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '거래처 정보';

-- 설비
CREATE TABLE
    tb_facility (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        facility_code VARCHAR(100) NOT NULL COMMENT '설비 코드',
        facility_name VARCHAR(255) NOT NULL COMMENT '설비 명',
        facility_type VARCHAR(255) DEFAULT NULL COMMENT '설비 유형',
        location VARCHAR(255) DEFAULT NULL COMMENT '위치',
        manufacturer VARCHAR(255) DEFAULT NULL COMMENT '제조사',
        model VARCHAR(255) DEFAULT NULL COMMENT '모델명',
        daily_capacity INT NOT NULL DEFAULT 0 COMMENT '리드타임',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_facility_code (facility_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '설비 정보';

-- 작업장
CREATE TABLE
    tb_work_center (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        work_center_code VARCHAR(100) NOT NULL COMMENT '작업장 코드',
        work_center_name VARCHAR(255) NOT NULL COMMENT '작업장 명',
        location VARCHAR(255) DEFAULT NULL COMMENT '위치',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_work_center_code (work_center_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '작업장 정보';

-- 창고
CREATE TABLE
    tb_warehouse (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        warehouse_code VARCHAR(100) NOT NULL COMMENT '창고 코드',
        warehouse_name VARCHAR(255) NOT NULL COMMENT '창고 명',
        location VARCHAR(255) DEFAULT NULL COMMENT '위치',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_warehouse_code (warehouse_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '창고 정보';

CREATE TABLE
    tb_bom (
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        bom_rev VARCHAR(10) NOT NULL COMMENT 'Rev',
        swbs VARCHAR(255) DEFAULT '' COMMENT 'SWBS',
        tr VARCHAR(255) DEFAULT '' COMMENT 'TR',
        ir VARCHAR(255) DEFAULT '' COMMENT 'IR',
        efc VARCHAR(255) DEFAULT '' COMMENT 'EFC',
        mfc VARCHAR(255) DEFAULT '' COMMENT 'MFC',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (product_code, bom_rev)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = 'BOM 정보';

CREATE TABLE
    tb_user_info (
        user_id varchar(50) NOT NULL COMMENT '사용자ID',
        user_name varchar(100) NOT NULL COMMENT '사용자명',
        department varchar(100) DEFAULT NULL COMMENT '부서명',
        position varchar(100) DEFAULT NULL COMMENT '직급',
        phone varchar(50) DEFAULT NULL COMMENT '연락처',
        email varchar(100) DEFAULT NULL COMMENT '이메일',
        created_at datetime DEFAULT current_timestamp() COMMENT '등록일',
        password varchar(255) NOT NULL COMMENT '비밀번호',
        menu_permissions LONGTEXT NOT NULL COMMENT '메뉴 권한 (/ 기준 메뉴명 리스트)',
        PRIMARY KEY (user_id),
        KEY idx_user_name (user_name),
        KEY idx_department (department),
        KEY idx_position (position)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- 문서
CREATE TABLE
    tb_document (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        document_code VARCHAR(50) NOT NULL COMMENT '문서 코드',
        document_type VARCHAR(50) DEFAULT NULL COMMENT '문서 유형 (SPEC, DRAWING 등)',
        rev VARCHAR(20) DEFAULT NULL COMMENT '리비전',
        adcn_rev VARCHAR(20) DEFAULT NULL COMMENT 'ADCN 리비전',
        document_name VARCHAR(255) DEFAULT '' COMMENT '문서명',
        file_path VARCHAR(512) DEFAULT NULL COMMENT '파일 경로',
        file_name VARCHAR(255) DEFAULT NULL COMMENT '원본 파일명',
        remark VARCHAR(512) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE INDEX uk_document_code (document_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '문서 정보';

-- ##############################################################################################################################
-- 여기부터  pivot 테이블
-- ##############################################################################################################################
CREATE TABLE
    tb_process_document (
        id INT UNSIGNED AUTO_INCREMENT COMMENT '고유 ID',
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        document_id INT UNSIGNED NOT NULL COMMENT '문서 ID',
        remark VARCHAR(500) COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        UNIQUE INDEX uk_process_document (process_code, document_id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '공정-문서 연계 테이블';

CREATE TABLE
    tb_bom_material (
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        bom_rev VARCHAR(10) NOT NULL COMMENT 'Rev',
        bom_seq INT UNSIGNED NOT NULL COMMENT '순서',
        material_code VARCHAR(100) NOT NULL COMMENT '자재 코드',
        qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '소요량',
        unit VARCHAR(50) DEFAULT 'EA' COMMENT '단위',
        PRIMARY KEY (product_code, bom_rev, bom_seq)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = 'BOM 자재 목록 정보';

CREATE TABLE
    tb_product_routing (
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        routing_seq INT UNSIGNED NOT NULL COMMENT '공정 순서',
        rev VARCHAR(50) NOT NULL DEFAULT 'A' COMMENT 'Rev',
        rev_used TINYINT (1) NOT NULL DEFAULT 0 COMMENT 'Rev 적용여부',
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        facility_code VARCHAR(100) DEFAULT NULL COMMENT '설비 코드',
        labor INT NOT NULL DEFAULT 0 COMMENT '표준공수(분)',
        work_type VARCHAR(10) NOT NULL DEFAULT 'in' COMMENT '작업 구분 (in: 사내, out: 외주)',
        app_by_user_id VARCHAR(50) DEFAULT NULL COMMENT '승인자 ID',
        qa_app_by_user_id VARCHAR(50) DEFAULT NULL COMMENT 'QA 승인자 ID',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        ordery_type VARCHAR(510) DEFAULT NULL COMMENT 'ordery_type',
        tv VARCHAR(510) DEFAULT NULL COMMENT 'tv',
        eff VARCHAR(510) DEFAULT NULL COMMENT 'eff',
        bin VARCHAR(510) DEFAULT NULL COMMENT 'bin',
        kit VARCHAR(510) DEFAULT NULL COMMENT 'kit',
        customer_po VARCHAR(510) DEFAULT NULL COMMENT 'customer_po',
        po_item VARCHAR(510) DEFAULT NULL COMMENT 'po_item',
        ic VARCHAR(510) DEFAULT NULL COMMENT 'ic',
        wc VARCHAR(510) DEFAULT NULL COMMENT 'wc',
        PRIMARY KEY (product_code, rev, routing_seq),
        INDEX idx_rev_used (product_code, rev_used)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '라우팅 정보 (제품-공정 연계)';

-- ##############################################################################################################################
-- ##############################################################################################################################
-- 수주 생산 실적
CREATE TABLE
    tb_order_production_performance (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        order_id VARCHAR(20) NOT NULL COMMENT '수주 ID',
        routing_seq INT UNSIGNED NOT NULL COMMENT '공정 순서',
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        state_code INT NOT NULL DEFAULT 0 COMMENT '상태코드',
        start_dt DATETIME DEFAULT NULL COMMENT '시작 일시',
        end_dt DATETIME DEFAULT NULL COMMENT '종료 일시',
        qty FLOAT DEFAULT 0.0 COMMENT '공정 작업 수량',
        defect_qty FLOAT DEFAULT 0.0 COMMENT '불량 수량',
        conductivity_test VARCHAR(255) DEFAULT NULL COMMENT '전도도검사',
        hardness_test VARCHAR(255) DEFAULT NULL COMMENT '경도검사',
        worker_user_id VARCHAR(50) DEFAULT NULL COMMENT '작업자 ID',
        sub_worker_user_id VARCHAR(50) DEFAULT NULL COMMENT '보조작업자 ID',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_order_routing (order_id, routing_seq)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '수주 생산 실적';

-- 불량 유형 (가공/생산용)
CREATE TABLE
    tb_defect_type (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '불량유형 ID',
        defect_type_code VARCHAR(50) NOT NULL COMMENT '불량유형 코드',
        defect_type_name VARCHAR(255) NOT NULL COMMENT '불량유형 명',
        is_active TINYINT (1) NOT NULL DEFAULT 1 COMMENT '사용여부 (1: 사용, 0: 미사용)',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_defect_type_code (defect_type_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '불량 유형 (가공/생산용)';

-- 수주 생산 실적 불량 이력
CREATE TABLE
    tb_order_defect_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        order_id VARCHAR(20) NOT NULL COMMENT '수주 ID',
        production_performance_id BIGINT UNSIGNED NOT NULL COMMENT '생산 실적 ID',
        defect_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '불량 수량',
        defect_type_code VARCHAR(50) DEFAULT NULL COMMENT '불량유형 코드',
        action_content TEXT DEFAULT NULL COMMENT '조치내용',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_order_id (order_id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '수주 생산 실적 불량 이력';

-- 설비 일자별 가동시간
CREATE TABLE
    tb_facility_daily_capacity (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '고유 ID',
        facility_code VARCHAR(100) NOT NULL COMMENT '설비 코드',
        work_date DATE NOT NULL COMMENT '작업 일자',
        start_hour INT NOT NULL DEFAULT 8 COMMENT '시작시간(시)',
        end_hour INT NOT NULL DEFAULT 17 COMMENT '종료시간(시)',
        work_hours INT NOT NULL DEFAULT 8 COMMENT '가동시간(시)',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE INDEX uk_facility_date (facility_code, work_date)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '설비 일자별 가동시간';

-- 제품 재고
CREATE TABLE
    tb_product_stock (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '재고 ID',
        order_id VARCHAR(20) NOT NULL COMMENT '수주 ID (입고 기준)',
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        in_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '입고 수량',
        current_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '현재 수량',
        in_dt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '입고 일시',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_order_id (order_id),
        INDEX idx_product_code (product_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '제품 재고';

-- 제품 재고 출고 이력
CREATE TABLE
    tb_product_stock_out_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '출고 이력 ID',
        stock_id BIGINT UNSIGNED NOT NULL COMMENT '재고 ID (tb_product_stock.id)',
        assm_order_id VARCHAR(20) DEFAULT NULL COMMENT '조립 수주 ID',
        out_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '출고 수량',
        out_dt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '출고 일시',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_stock_id (stock_id),
        INDEX idx_assm_order_id (assm_order_id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '제품 재고 출고 이력';

-- 조립 제품 재고
CREATE TABLE
    tb_assm_product_stock (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '재고 ID',
        order_id VARCHAR(20) NOT NULL COMMENT '조립 수주 ID (입고 기준)',
        product_code VARCHAR(100) NOT NULL COMMENT '조립 제품 코드',
        in_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '입고 수량',
        current_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '현재 수량',
        in_dt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '입고 일시',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_order_id (order_id),
        INDEX idx_product_code (product_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 제품 재고';

-- 조립 제품 재고 출고 이력
CREATE TABLE
    tb_assm_product_stock_out_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '출고 이력 ID',
        stock_id BIGINT UNSIGNED NOT NULL COMMENT '재고 ID (tb_assm_product_stock.id)',
        out_order_id VARCHAR(20) DEFAULT NULL COMMENT '출고 관련 수주 ID',
        out_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '출고 수량',
        out_dt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '출고 일시',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_stock_id (stock_id),
        INDEX idx_out_order_id (out_order_id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 제품 재고 출고 이력';

-- ##############################################################################################################################
-- 조립 테이블
-- ##############################################################################################################################
-- 조립 수주
CREATE TABLE
    tb_assm_order (
        id VARCHAR(20) NOT NULL,
        order_state_code INT NOT NULL DEFAULT 0 COMMENT '수주 상태 코드',
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        customer_code VARCHAR(100) DEFAULT NULL COMMENT '거래처 코드',
        warehouse_code VARCHAR(100) DEFAULT NULL COMMENT '보관창고 코드',
        qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '수량',
        price FLOAT NOT NULL DEFAULT 0.0 COMMENT '단가',
        issue_user_id VARCHAR(50) NOT NULL COMMENT '수주(발행) 유저 ID',
        issue_dt DATE NOT NULL COMMENT '수주(발행) 일자',
        closing_dt DATE NOT NULL COMMENT '납기 일자',
        instruction_dt DATE DEFAULT NULL COMMENT '생산 지시일',
        instruction_user_id VARCHAR(50) DEFAULT NULL COMMENT '지시 유저 ID',
        shipped_at DATETIME DEFAULT NULL COMMENT '출하 일자',
        shipped_user_id VARCHAR(50) DEFAULT NULL COMMENT '출하 유저 ID',
        closed_at DATETIME DEFAULT NULL COMMENT '마감일자',
        closed_user_id VARCHAR(50) DEFAULT NULL COMMENT '마감 유저 ID',
        urgency INT DEFAULT NULL COMMENT '긴급도 (NULL, 1, 2, 3)',
        urgency_reason VARCHAR(510) DEFAULT NULL COMMENT '긴급 사유',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        KEY idx_assm_order_state_code (order_state_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 수주 정보';

-- 조립 수주 이력
CREATE TABLE
    tb_assm_order_state_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '이력 ID',
        order_id VARCHAR(20) NOT NULL COMMENT '조립 수주 ID',
        order_state_code INT NOT NULL COMMENT '변경된 수주 상태 코드',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '이력 생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '이력 생성 유저 ID',
        PRIMARY KEY (id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 수주 상태 변경 이력';

-- 조립 제품
CREATE TABLE
    tb_assm_product (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        product_name VARCHAR(255) DEFAULT '' COMMENT '제품 명',
        project_name VARCHAR(255) DEFAULT '' COMMENT '사업 명',
        cost INT DEFAULT 0 COMMENT '단가',
        customer_code VARCHAR(100) DEFAULT NULL COMMENT '외주업체 코드 (tb_customer_info)',
        outsource_price FLOAT DEFAULT 0 COMMENT '외주단가',
        bom_rev VARCHAR(10) DEFAULT NULL COMMENT '적용된 BOM Rev',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE INDEX uk_assm_product_code (product_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 제품 정보';

-- 조립 공정
CREATE TABLE
    tb_assm_process (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        process_name VARCHAR(255) NOT NULL COMMENT '공정 명',
        description TEXT COMMENT '공정 설명',
        daily_capacity INT NOT NULL DEFAULT 0 COMMENT '리드타임',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_assm_process_code (process_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 공정 정보';

-- 조립 BOM
CREATE TABLE
    tb_assm_bom (
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        bom_rev VARCHAR(10) NOT NULL COMMENT 'Rev',
        swbs VARCHAR(255) DEFAULT '' COMMENT 'SWBS',
        tr VARCHAR(255) DEFAULT '' COMMENT 'TR',
        ir VARCHAR(255) DEFAULT '' COMMENT 'IR',
        efc VARCHAR(255) DEFAULT '' COMMENT 'EFC',
        mfc VARCHAR(255) DEFAULT '' COMMENT 'MFC',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (product_code, bom_rev)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 BOM 정보';

-- 조립 공정-문서 연계 테이블
CREATE TABLE
    tb_assm_process_document (
        id INT UNSIGNED AUTO_INCREMENT COMMENT '고유 ID',
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        document_id INT UNSIGNED NOT NULL COMMENT '문서 ID',
        remark VARCHAR(500) COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        UNIQUE INDEX uk_assm_process_document (process_code, document_id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 공정-문서 연계 테이블';

-- 조립 BOM 자재 목록 정보
CREATE TABLE
    tb_assm_bom_material (
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        bom_rev VARCHAR(10) NOT NULL COMMENT 'Rev',
        bom_seq INT UNSIGNED NOT NULL COMMENT '순서',
        bom_material_type VARCHAR(50) DEFAULT NULL COMMENT 'bom 자재구분 (product or material 등)',
        material_code VARCHAR(100) NOT NULL COMMENT '자재 코드',
        qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '소요량',
        unit VARCHAR(50) DEFAULT 'EA' COMMENT '단위',
        PRIMARY KEY (product_code, bom_rev, bom_seq)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 BOM 자재 목록 정보';

-- 조립 라우팅 정보 (제품-공정 연계)
CREATE TABLE
    tb_assm_product_routing (
        product_code VARCHAR(100) NOT NULL COMMENT '제품 코드',
        routing_seq INT UNSIGNED NOT NULL COMMENT '공정 순서',
        rev VARCHAR(50) NOT NULL DEFAULT 'A' COMMENT 'Rev',
        rev_used TINYINT (1) NOT NULL DEFAULT 0 COMMENT 'Rev 적용여부',
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        tool_code VARCHAR(100) DEFAULT NULL COMMENT '치공구 코드',
        labor INT NOT NULL DEFAULT 0 COMMENT '표준공수(분)',
        work_type VARCHAR(10) NOT NULL DEFAULT 'in' COMMENT '작업 구분 (in: 사내, out: 외주)',
        app_by_user_id VARCHAR(50) DEFAULT NULL COMMENT '승인자 ID',
        qa_app_by_user_id VARCHAR(50) DEFAULT NULL COMMENT 'QA 승인자 ID',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        ordery_type VARCHAR(510) DEFAULT NULL COMMENT 'ordery_type',
        tv VARCHAR(510) DEFAULT NULL COMMENT 'tv',
        eff VARCHAR(510) DEFAULT NULL COMMENT 'eff',
        bin VARCHAR(510) DEFAULT NULL COMMENT 'bin',
        kit VARCHAR(510) DEFAULT NULL COMMENT 'kit',
        customer_po VARCHAR(510) DEFAULT NULL COMMENT 'customer_po',
        po_item VARCHAR(510) DEFAULT NULL COMMENT 'po_item',
        ic VARCHAR(510) DEFAULT NULL COMMENT 'ic',
        wc VARCHAR(510) DEFAULT NULL COMMENT 'wc',
        PRIMARY KEY (product_code, rev, routing_seq),
        INDEX idx_assm_rev_used (product_code, rev_used)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 라우팅 정보 (제품-공정 연계)';

-- 조립 수주 생산 실적
CREATE TABLE
    tb_assm_order_production_performance (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        order_id VARCHAR(20) NOT NULL COMMENT '조립 수주 ID',
        routing_seq INT UNSIGNED NOT NULL COMMENT '공정 순서',
        process_code VARCHAR(100) NOT NULL COMMENT '공정 코드',
        state_code INT NOT NULL DEFAULT 0 COMMENT '상태코드',
        start_dt DATETIME DEFAULT NULL COMMENT '시작 일시',
        end_dt DATETIME DEFAULT NULL COMMENT '종료 일시',
        qty FLOAT DEFAULT 0.0 COMMENT '공정 작업 수량',
        defect_qty FLOAT DEFAULT 0.0 COMMENT '불량 수량',
        conductivity_test VARCHAR(255) DEFAULT NULL COMMENT '전도도검사',
        hardness_test VARCHAR(255) DEFAULT NULL COMMENT '경도검사',
        worker_user_id_1 VARCHAR(50) DEFAULT NULL COMMENT '작업자1 ID',
        worker_user_id_2 VARCHAR(50) DEFAULT NULL COMMENT '작업자2 ID',
        worker_user_id_3 VARCHAR(50) DEFAULT NULL COMMENT '작업자3 ID',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_assm_order_routing (order_id, routing_seq)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 수주 생산 실적';

-- 조립 불량 유형
CREATE TABLE
    tb_assm_defect_type (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '불량유형 ID',
        defect_type_code VARCHAR(50) NOT NULL COMMENT '불량유형 코드',
        defect_type_name VARCHAR(255) NOT NULL COMMENT '불량유형 명',
        is_active TINYINT (1) NOT NULL DEFAULT 1 COMMENT '사용여부 (1: 사용, 0: 미사용)',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_assm_defect_type_code (defect_type_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '불량 유형 (조립용)';

-- 조립 수주 생산 실적 불량 이력
CREATE TABLE
    tb_assm_order_defect_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        order_id VARCHAR(20) NOT NULL COMMENT '조립 수주 ID',
        production_performance_id BIGINT UNSIGNED NOT NULL COMMENT '생산 실적 ID',
        defect_qty FLOAT NOT NULL DEFAULT 0.0 COMMENT '불량 수량',
        defect_type_code VARCHAR(50) DEFAULT NULL COMMENT '불량유형 코드',
        action_content TEXT DEFAULT NULL COMMENT '조치내용',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_assm_order_id (order_id)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '조립 수주 생산 실적 불량 이력';

-- ##############################################################################################################################
-- 
-- ##############################################################################################################################
-- 치공구 정보
CREATE TABLE
    tb_tool (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        tool_code VARCHAR(100) NOT NULL COMMENT 'Tool Code',
        oper VARCHAR(50) DEFAULT NULL COMMENT '공정 (OP10, OP20 등)',
        tool_number VARCHAR(100) NOT NULL COMMENT 'Tool Number',
        customer_tool_number VARCHAR(100) DEFAULT NULL COMMENT '고객 Tool Number',
        property VARCHAR(255) DEFAULT NULL COMMENT '속성 (절단용, 조립용 등)',
        remark VARCHAR(510) DEFAULT '' COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '수정 일시',
        updated_user_id VARCHAR(50) COMMENT '수정 유저 ID',
        PRIMARY KEY (id),
        UNIQUE KEY uk_tool_code (tool_code)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '치공구 정보';

-- 일시정지 히스토리
CREATE TABLE
    tb_pause_history (
        pause_id BIGINT AUTO_INCREMENT COMMENT '일시정지 이력 ID',
        work_type VARCHAR(20) NOT NULL COMMENT '작업구분 (PRODUCTION, ASSEMBLY)',
        order_no VARCHAR(50) NOT NULL COMMENT 'Order No',
        product_code VARCHAR(50) NOT NULL COMMENT 'Part No',
        product_name VARCHAR(100) NOT NULL COMMENT 'Part Name',
        process_code VARCHAR(50) NOT NULL COMMENT '공정 코드',
        process_name VARCHAR(100) NOT NULL COMMENT '공정명',
        pause_start_dt DATETIME NOT NULL COMMENT '일시정지 시작시간',
        pause_end_dt DATETIME DEFAULT NULL COMMENT '일시정지 종료시간',
        pause_minutes INT DEFAULT NULL COMMENT '일시정지 시간(분)',
        pause_reason VARCHAR(255) NOT NULL COMMENT '일시정지 사유',
        worker_1 VARCHAR(50) DEFAULT NULL COMMENT '작업자1',
        worker_2 VARCHAR(50) DEFAULT NULL COMMENT '작업자2',
        worker_3 VARCHAR(50) DEFAULT NULL COMMENT '작업자3',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '등록일시',
        PRIMARY KEY (pause_id),
        INDEX idx_pause_work_type (work_type),
        INDEX idx_pause_order_no (order_no),
        INDEX idx_pause_product_code (product_code),
        INDEX idx_pause_process_code (process_code),
        INDEX idx_pause_created_at (created_at)
    ) COMMENT = '생산/조립 공용 일시정지 이력 테이블';

-- 자재(tb_material) 입출고 이력
CREATE TABLE
    tb_material_in_out_history (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '이력 ID',
        order_id VARCHAR(100) DEFAULT NULL COMMENT '수주 ID (입고/출고 기준)',
        material_code VARCHAR(100) NOT NULL COMMENT '자재 코드 (tb_material.material_code)',
        io_qty DECIMAL(12, 3) NOT NULL COMMENT '입/출고 수량 (+입고 / -출고)',
        io_dt DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '입/출고 일자',
        biz_name VARCHAR(255) DEFAULT NULL COMMENT '사업',
        po_no VARCHAR(255) DEFAULT NULL COMMENT 'PO 번호',
        description VARCHAR(255) DEFAULT NULL COMMENT 'Description',
        material_tag VARCHAR(255) DEFAULT NULL COMMENT '자재 TAG',
        lot_no VARCHAR(255) DEFAULT NULL COMMENT 'Lot No',
        material_location VARCHAR(255) DEFAULT NULL COMMENT '자재 Location (원자재용)',
        mfg_date DATE DEFAULT NULL COMMENT 'MFG DATE (부자재용)',
        shelf_life VARCHAR(255) DEFAULT NULL COMMENT 'SHELF LIFE (부자재용)',
        expire_date DATE DEFAULT NULL COMMENT 'EXPIRE DATE (부자재용)',
        mfg_vendor VARCHAR(255) DEFAULT NULL COMMENT 'MFG 업체',
        remark VARCHAR(510) DEFAULT NULL COMMENT '비고',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '생성 일시',
        created_user_id VARCHAR(50) NOT NULL COMMENT '생성 유저 ID',
        PRIMARY KEY (id),
        INDEX idx_material_code (material_code),
        INDEX idx_io_dt (io_dt)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '자재(tb_material) 입출고 이력';
