
const mysql = require("mysql2/promise");

async function main() {
  const idAgendamento = Number(process.argv[2]);

  if (!idAgendamento) {
    console.log("Uso: node excluir.js <idAgendamento>");
    console.log("Exemplo: node excluir.js 13");
    return;
  }

  const conexao = await mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "admin",
    database: "barbearia_db",
  });

  try {
    const [resultado] = await conexao.execute(
      `DELETE FROM Agendamento WHERE idAgendamento = ?`,
      [idAgendamento]
    );

    if (resultado.affectedRows === 0) {
      console.log(`Agendamento com id ${idAgendamento} não existe.`);
    } else {
      console.log(`Agendamento ${idAgendamento} excluído com sucesso!`);
    }
  } catch (erro) {
    if (erro.code === "ER_ROW_IS_REFERENCED_2") {
      console.log(
        `Não é possível excluir o agendamento ${idAgendamento} pois ele possui pagamentos registrados na tabela Pagamento.`
      );
    } else {
      console.error("Erro ao excluir:", erro.message);
    }
  } finally {
    await conexao.end();
  }
}

main().catch((erro) => {
  if (erro.code === "ECONNREFUSED" || (erro.errors && erro.errors.some((e) => e.code === "ECONNREFUSED"))) {
    console.error("Erro de conexão: Não foi possível conectar ao MySQL na porta 3306. Verifique se o servidor MySQL está rodando.");
  } else {
    console.error("Erro:", erro.message || erro.code || erro);
  }
});
