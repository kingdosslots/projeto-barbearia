const crypto = require("crypto");

const AUTH_SECRET = process.env.AUTH_SECRET || "barbearia-classica-token-secret-2026";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const revokedTokens = new Set();

function signPayload(payloadB64) {
  return crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(payloadB64)
    .digest("base64url");
}

function createSession(user) {
  const payload = {
    tipo: user.tipo,
    nome: user.nome,
    email: user.email,
    telefone: user.telefone || null,
    idUsuario: user.idUsuario || null,
    idFuncionario: user.idFuncionario || null,
    idCliente: user.idCliente || null,
    idConta: user.idConta || null,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

function getSession(token) {
  if (!token || typeof token !== "string") return null;
  if (revokedTokens.has(token)) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!payload || typeof payload.exp !== "number" || Date.now() > payload.exp) {
      return null;
    }
    return {
      user: {
        tipo: payload.tipo,
        nome: payload.nome,
        email: payload.email,
        telefone: payload.telefone || null,
        idUsuario: payload.idUsuario || null,
        idFuncionario: payload.idFuncionario || null,
        idCliente: payload.idCliente || null,
        idConta: payload.idConta || null,
      },
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}

function deleteSession(token) {
  if (!token) return false;
  revokedTokens.add(token);
  return true;
}

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const session = getSession(token);
  if (!session) {
    return res.status(401).json({
      erro: "Não autorizado. Faça login para continuar.",
    });
  }
  req.token = token;
  req.user = session.user;
  return next();
}

function requireStaff(req, res, next) {
  if (!req.user || (req.user.tipo !== "admin" && req.user.tipo !== "funcionario")) {
    return res.status(403).json({
      erro: "Acesso restrito à equipe da barbearia (barbeiros e administradores).",
    });
  }
  return next();
}

function requireCliente(req, res, next) {
  if (!req.user || req.user.tipo !== "cliente" || !req.user.idCliente) {
    return res.status(403).json({
      erro: "Acesso exclusivo para contas de cliente.",
    });
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.tipo !== "admin") {
    return res.status(403).json({
      erro: "Acesso restrito: apenas usuários com perfil 'admin' podem realizar esta operação.",
    });
  }
  return next();
}

module.exports = {
  createSession,
  getSession,
  deleteSession,
  extractBearerToken,
  requireAuth,
  requireStaff,
  requireCliente,
  requireAdmin,
};
