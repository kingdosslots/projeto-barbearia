const path = require("path");
const express = require("express");
const cors = require("cors");
const { pool, ensureSchema } = require("./src/db");

const authRoutes = require("./src/routes/auth");
const dashboardRoutes = require("./src/routes/dashboard");
const agendamentosRoutes = require("./src/routes/agendamentos");
const clientePortalRoutes = require("./src/routes/clientePortal");
const clientesRoutes = require("./src/routes/clientes");
const servicosRoutes = require("./src/routes/servicos");
const produtosRoutes = require("./src/routes/produtos");
const funcionariosRoutes = require("./src/routes/funcionarios");
const pagamentosRoutes = require("./src/routes/pagamentos");

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", async (req, res) => {
  try {
    await pool.execute("SELECT 1");
    return res.json({ ok: true, database: "barbearia_db" });
  } catch (err) {
    return res.status(503).json({
      ok: false,
      erro: "Banco de dados indisponível.",
      codigo: err.code || "DB_ERROR",
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/agendamentos", agendamentosRoutes);
app.use("/api/cliente", clientePortalRoutes);
app.use("/api/clientes", clientesRoutes);
app.use("/api/servicos", servicosRoutes);
app.use("/api/produtos", produtosRoutes);
app.use("/api/funcionarios", funcionariosRoutes);
app.use("/api/pagamentos", pagamentosRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ erro: "Endpoint da API não encontrado." });
});

app.use((err, req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ erro: "JSON inválido no corpo da requisição." });
  }
  console.error("Erro na aplicação:", err);
  return res.status(500).json({ erro: "Erro interno do servidor." });
});

async function start() {
  try {
    await ensureSchema();
  } catch (err) {
    console.error("Erro ao preparar tabela ContaCliente:", err.message || err.code);
  }

  app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
  });
}

start();
