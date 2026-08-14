const fs = require('fs');
const path = require('path');

function updateConfig() {
    const rootDir = "c:/Users/snghe/OneDrive/블루비즈/아인스스카이/sky_mes/";
    const menuGroupsPath = path.join(rootDir, 'constants', 'menuGroups.js');
    const routesPath = path.join(rootDir, 'routes.js');

    // 1. Update menuGroups.js
    let menuGroupsContent = fs.readFileSync(menuGroupsPath, 'utf8');
    
    const menuGroupString = `
  {
    title: "배차관리",
    items: [
      { label: "배차정보", role: "배차정보", href: "/dispatch/info", icon: "car-front" },
      { label: "배차등록", role: "배차등록", href: "/dispatch/register", icon: "calendar-check" },
      { label: "배차이력관리", role: "배차이력관리", href: "/dispatch/history", icon: "clock-history" }
    ]
  },
`;

    if (!menuGroupsContent.includes('title: "배차관리"')) {
        const targetString = `href: "/dashboard/quality"\r\n        },\r\n    ],\r\n},`;
        if (menuGroupsContent.includes(targetString)) {
            menuGroupsContent = menuGroupsContent.replace(targetString, targetString + "\r\n" + menuGroupString);
        } else {
            // Fallback
            menuGroupsContent = menuGroupsContent.replace(/title:\s*"현황판"[\s\S]*?\]\s*,\s*\n?\},/, match => match + "\r\n" + menuGroupString);
        }
        fs.writeFileSync(menuGroupsPath, menuGroupsContent, 'utf8');
    }

    // 2. Update routes.js
    let routesContent = fs.readFileSync(routesPath, 'utf8');
    
    const routeString = `
/* 배차관리 (UI 렌더링용 임시 라우터) */
router.get("/dispatch/info", (req, res) => {
  res.render("pages/배차관리/배차정보");
});
router.get("/dispatch/register", (req, res) => {
  res.render("pages/배차관리/배차등록");
});
router.get("/dispatch/history", (req, res) => {
  res.render("pages/배차관리/배차이력관리");
});
`;

    if (!routesContent.includes('/dispatch/info')) {
        const exportIndex = routesContent.lastIndexOf('export default router;');
        if (exportIndex !== -1) {
            routesContent = routesContent.slice(0, exportIndex) + routeString + "\r\n" + routesContent.slice(exportIndex);
            fs.writeFileSync(routesPath, routesContent, 'utf8');
        }
    }
}

updateConfig();
