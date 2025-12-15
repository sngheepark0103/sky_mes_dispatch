// 로그인 여부 체크 미들웨어
export function isLoggedIn(req, res, next) {
  if (process.env.IS_DEBUG == "true") {
    return next();
  }

  const publicPaths = ["/auth/login", "/auth/logout"];

  if (publicPaths.includes(req.path)) {
    return next(); // 로그인 없이 접근 허용
  }

  if (req.session.user) {
    return next();
  }
  return res.redirect("/auth/login");
}

// 특정 역할(Role)이 있는지 체크하는 미들웨어
export function hasRole(role) {
  return (req, res, next) => {
    if (req.session.user && req.session.user.role === role) {
      return next();
    }
    return res.status(403).send("권한이 없습니다.");
  };
}
