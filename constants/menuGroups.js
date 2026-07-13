/**
 *
 * !!! role 추가/수정 시 반드시 신중하게 해야합니다 (DB에 이미 권한 문자열이 들어가있기 때문에)
 * !!!
 * !!! # 신규 메뉴 추가 : 권한이 같은 기존 role을 사용하는게 가장 편함(DB 데이터 안건드리는 방법)
 * !!! # role 추가/수정 : 대상자들 DB 유저권한 컬럼 수정해야함
 *
 */
export const MENU_GROUPS = [
  {
    title: "기준정보",
    items: [
      { label: "[생산] 제품정보", role: "생산제품정보", href: "/products", labelType: "machining" },
      { label: "[생산] 공정정보", role: "생산공정정보", href: "/processes", labelType: "machining" },
      { label: "[생산] BOM정보", role: "생산BOM정보", href: "/boms", labelType: "machining" },
      { label: "[생산] 라우팅정보", role: "생산라우팅정보", href: "/routings", labelType: "machining" },
      { label: "[조립] 제품정보", role: "조립제품정보", href: "/assm-products", labelType: "assembly" },
      { label: "[조립] 공정정보", role: "조립공정정보", href: "/assm-processes", labelType: "assembly" },
      { label: "[조립] BOM정보", role: "조립BOM정보", href: "/assm-boms", labelType: "assembly" },
      { label: "[조립] 라우팅정보", role: "조립라우팅정보", href: "/assm-routings", labelType: "assembly" },
      { label: "자재정보", role: "자재정보", href: "/materials" },
      { label: "설비정보", role: "설비정보", href: "/facilities" },
      { label: "사용자정보", role: "사용자정보", href: "/users" },
      { label: "거래처정보", role: "거래처정보", href: "/customers" },
      { label: "치공구정보", role: "치공구정보", href: "/tools" },
      { label: "권한관리", role: "권한관리", href: "/permissions" },
      { label: "표준공수관리", role: "표준공수관리", href: "/daily-capacity" },
      { label: "공지사항", role: "공지사항", href: "/notice" },
      { label: "메인관리", role: "메인관리", href: "/main" },
    ],
  },

  {
    title: "자재관리",
    items: [
      { label: "원자재관리", role: "원자재관리", href: "/material-stock/raw" },
      { label: "부자재관리", role: "부자재관리", href: "/material-stock/sub" },
      { label: "하드웨어관리", role: "하드웨어관리", href: "/material-stock/hw" },
    ],
  },

  {
    title: "영업관리",
    items: [
      { label: "예상수주", role: "예상수주", href: "/estimate-orders"},
      { label: "[생산] 일반수주", role: "생산일반수주", href: "/orders", labelType: "machining" },
      { label: "[조립] 일반수주", role: "조립일반수주", href: "/assm-orders", labelType: "assembly" },
      { label: "고객별 매출 집계 레포트", role: "고객별매출집계레포트", href: "/customer-summary", labelType: "report" },
      { label: "외주별 매입 집계 레포트", role: "외주별매입집계레포트", href: "/outsource-summary", labelType: "report" },
      // { label: "작업자별 실적 집계 레포트", role: "작업자별실적집계레포트", href: "/worker-performance", labelType: "report" },
    ],
  },

  {
    title: "문서관리",
    items: [{ label: "기술자료", role: "기술자료", href: "/documents" },
      { label: "도면관리대장", role: "도면관리대장", href: "/drawings" }
    ],
  },

  {
    title: "생산관리",
    items: [
      { label: "[생산] 생산지시", role: "생산생산지시", href: "/machining-plans", labelType: "machining" },
      { label: "[생산] 실적등록", role: "생산실적등록", href: "/multiple-performance", labelType: "machining" },
      { label: "[생산] 가공지시현황", role: "생산가공지시현황", href: "/machining-plans-list", labelType: "machining" },
      {
        label: "[생산] 품목별 공정진행현황",
        role: "생산품목별공정진행현황",
        href: "/product-process-status",
        labelType: "machining",
      },
      { label: "[생산] 공정별 진행현황", role: "생산공정별진행현황", href: "/process-status", labelType: "machining" },
      {
        label: "[생산] 공정별 생산매출통계",
        role: "생산공정별생산매출통계",
        href: "/process-load-rate",
        labelType: "machining",
      },
      { label: "[생산] 설비 부하율", role: "생산설비부하율", href: "/facility-load-rate", labelType: "machining" },
      // {
      //   label: "[생산] 예상 설비 부하율",
      //   role: "생산예상설비부하율",
      //   href: "/pages/가공생산관리/예상설비부하율",
      //   labelType: "machining",
      //   icon: "todo",
      // },
      {
        label: "[생산] 일시정지 현황",
        role: "생산일시정지현황",
        href: "/production-pause-history",
        labelType: "machining",
      },
      { label: "[조립] 조립지시", role: "조립조립지시", href: "/assm-machining-plans", labelType: "assembly" },
      {
        label: "[조립] 조립실적등록",
        role: "조립조립실적등록",
        href: "/assm-multiple-performance",
        labelType: "assembly",
      },
      {
        label: "[조립] 조립지시현황",
        role: "조립조립지시현황",
        href: "/assm-machining-plans-list",
        labelType: "assembly",
      },
      {
        label: "[조립] 품목별 공정진행현황",
        role: "조립품목별공정진행현황",
        href: "/assm-product-process-status",
        labelType: "assembly",
      },
      {
        label: "[조립] 공정별 진행현황",
        role: "조립공정별진행현황",
        href: "/assm-process-status",
        labelType: "assembly",
      },
      {
        label: "[조립] 조립 일시정지 현황",
        role: "조립조립일시정지현황",
        href: "/assembly-pause-history",
        labelType: "assembly",
      },
    ],
  },

  {
    title: "출하관리",
    items: [
      { label: "[생산] 출하등록", role: "생산출하등록", href: "/ships", labelType: "machining" },
      { label: "[생산] 출하현황", role: "생산출하현황", href: "/ships/list", labelType: "machining" },
      { label: "[생산] 마감현황", role: "생산마감현황", href: "/ships/closed", labelType: "machining" },
      { label: "[조립] 출하등록", role: "조립출하등록", href: "/assm-ships", labelType: "assembly" },
      { label: "[조립] 출하현황", role: "조립출하현황", href: "/assm-ships/list", labelType: "assembly" },
      { label: "[조립] 마감현황", role: "조립마감현황", href: "/assm-ships/closed", labelType: "assembly" },
    ],
  },

  {
    title: "재고관리",
    items: [
      { label: "[생산] 제품 재고현황", role: "생산제품재고현황", href: "/product-stock", labelType: "machining" },
      { label: "[조립] 제품 재고현황", role: "조립제품재고현황", href: "/assm-product-stock", labelType: "assembly" },
    ],
  },

  {
    title: "설비관리",
        items: [
      { label: "설비수리점검이력", role: "설비수리점검이력", href: "/facility-repair" },
      { label: "설비가동현황", role: "설비가동현황", href: "/facility-report" },
    ],
  },

  {
    title: "현장단말기",
    items: [
      { label: "[생산] 실적등록", role: "생산실적등록_현장", href: "/performance", labelType: "machining" },
      { label: "열처리실적등록", role: "생산실적등록_현장", href: "/heat-treatment-performance" },
      { label: "[조립] 실적등록", role: "조립실적등록_현장", href: "/assm-performance", labelType: "assembly" },
    ],
  },

  {
    title: "품질관리",
    items: [
      { label: "[생산] 불량관리", role: "생산불량관리", href: "/defect", labelType: "machining" },
      { label: "[생산] 불량현황", role: "생산불량현황", href: "/defect-status", labelType: "machining" },
      { label: "품질문서관리", role: "품질문서관리", href: "/quality-document", labelType: "machining" },
      { label: "[조립] 불량관리", role: "조립불량관리", href: "/assm-defect", labelType: "assembly" },
      { label: "[조립] 불량현황", role: "조립불량현황", href: "/assm-defect-status", labelType: "assembly" },
    ],
  },

  {
    title: "시스템관리",
    items: [
      { label: "로그인로그", role: "로그인로그", href: "/system/login-logs" },
      { label: "에러코드관리", role: "에러코드관리", href: "/system/error-logs" },
    ],
  },

  {
    title: "SCM관리",
    items: [
      { label: "[생산] 외주실적등록", role: "생산외주실적등록", href: "/outsourcing", labelType: "machining" },
      { label: "[생산] 외주실적현황", role: "생산외주실적현황", href: "/outsourcing-status", labelType: "machining" },
      { label: "[조립] 외주실적등록", role: "조립외주실적등록", href: "/assm-outsourcing", labelType: "assembly" },
      {
        label: "[조립] 외주실적현황",
        role: "조립외주실적현황",
        href: "/assm-outsourcing-status",
        labelType: "assembly",
      },
    ],
  },

  {
    title: "현황판",
    items: [
        {
            label: "생산종합현황판",
            role: "생산종합현황판",
            href: "/dashboard/production"
        },
        {
            label: "설비현황판",
            role: "설비현황판",
            href: "/dashboard/facility"
        },
        {
            label: "출하현황판",
            role: "출하현황판",
            href: "/dashboard/shipping"
        },
        {
            label: "품질현황판",
            role: "품질현황판",
            href: "/dashboard/quality"
        },
    ],
},

  // {
  //   title: "KPI",
  //   items: [
  //     { label: "설비가동률", role: "설비가동률", href: "/oee-utilization", icon: "progress"},
  //     { label: "제조리드타임", role: "제조리드타임", href: "/production-lead-time", icon: "progress"},
  //   ],
  // },
];
