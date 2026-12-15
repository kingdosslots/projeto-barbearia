const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : "admin",
  database: process.env.DB_NAME || "barbearia_db",
  charset: "utf8mb4",
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

const AGENDAMENTO_SERVICOS_JOIN = `
  LEFT JOIN (
    SELECT
      ags.idAgendamento,
      GROUP_CONCAT(s2.nome ORDER BY ags.idServico SEPARATOR ' + ') AS servicosNomes,
      GROUP_CONCAT(ags.idServico ORDER BY ags.idServico SEPARATOR ',') AS servicosIds,
      SUM(s2.preco) AS valorTotal,
      SUM(s2.duracaoMin) AS duracaoTotal
    FROM AgendamentoServico ags
    INNER JOIN Servico s2 ON s2.idServico = ags.idServico
    GROUP BY ags.idAgendamento
  ) ms ON ms.idAgendamento = a.idAgendamento
`;

function parseServicosIds(servicosIdsStr, fallbackId) {
  if (typeof servicosIdsStr === "string" && servicosIdsStr.trim()) {
    return servicosIdsStr
      .split(",")
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n > 0);
  }
  return fallbackId ? [Number(fallbackId)] : [];
}

function extractServicosInput(servicos, idServico) {
  const lista = Array.isArray(servicos) ? servicos : idServico ? [idServico] : [];
  return Array.from(
    new Set(lista.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))
  );
}

async function ensureSchema() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS ContaCliente (
      idConta INT AUTO_INCREMENT PRIMARY KEY,
      idCliente INT NOT NULL UNIQUE,
      email VARCHAR(100) NOT NULL UNIQUE,
      senha VARCHAR(100) NOT NULL,
      dataCadastro DATE NOT NULL,
      FOREIGN KEY (idCliente) REFERENCES Cliente(idCliente) ON DELETE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4
  `);

  await pool.execute(`
    INSERT IGNORE INTO ContaCliente (idCliente, email, senha, dataCadastro)
    SELECT idCliente, email, '123456', CURDATE()
    FROM Cliente
    WHERE idCliente = 1 AND email IS NOT NULL
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS AgendamentoServico (
      idAgendamento INT NOT NULL,
      idServico INT NOT NULL,
      PRIMARY KEY (idAgendamento, idServico),
      FOREIGN KEY (idAgendamento) REFERENCES Agendamento(idAgendamento) ON DELETE CASCADE,
      FOREIGN KEY (idServico) REFERENCES Servico(idServico)
    ) DEFAULT CHARACTER SET utf8mb4
  `);
}

function normalizeDateTime(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace("T", " ");
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function handleDbError(res, err) {
  const code = err && err.code;
  const hasConnRefused =
    code === "ECONNREFUSED" ||
    (Array.isArray(err && err.errors) && err.errors.some((e) => e.code === "ECONNREFUSED"));

  if (hasConnRefused) {
    return res.status(503).json({
      erro: "Não foi possível conectar ao servidor MySQL/MariaDB na porta 3306. Verifique se o banco está rodando.",
      codigo: "ECONNREFUSED",
    });
  }

  if (code === "ER_NO_REFERENCED_ROW_2" || code === "ER_NO_REFERENCED_ROW") {
    return res.status(400).json({
      erro: "Referência inválida: o registro relacionado (chave estrangeira) não existe no banco de dados.",
      codigo: code,
    });
  }

  if (code === "ER_ROW_IS_REFERENCED_2" || code === "ER_ROW_IS_REFERENCED") {
    return res.status(409).json({
      erro: "Não é possível excluir este registro porque ele está sendo utilizado em outra tabela.",
      codigo: code,
    });
  }

  if (code === "ER_DUP_ENTRY") {
    return res.status(409).json({
      erro: "Já existe um registro cadastrado com esse valor único (ex.: e-mail duplicado).",
      codigo: code,
    });
  }

  if (
    code === "ER_TRUNCATED_WRONG_VALUE" ||
    code === "ER_TRUNCATED_WRONG_VALUE_FOR_FIELD" ||
    code === "WARN_DATA_TRUNCATED" ||
    code === "ER_BAD_NULL_ERROR" ||
    code === "ER_DATA_TOO_LONG"
  ) {
    return res.status(400).json({
      erro: "Dados inválidos ou fora do formato esperado pelo banco de dados.",
      codigo: code,
    });
  }

  console.error("Erro inesperado no banco:", err);
  return res.status(500).json({
    erro: "Erro interno no servidor ao acessar o banco de dados.",
  });
}

module.exports = {
  pool,
  AGENDAMENTO_SERVICOS_JOIN,
  parseServicosIds,
  extractServicosInput,
  ensureSchema,
  normalizeDateTime,
  handleDbError,
};
