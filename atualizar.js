
const mysql = require("mysql2/promise");

async function main() {
  const idAgendamento = Number(process.argv[2]);
  const novoStatus = process.argv[3];
  const novaDataHora = process.argv[4];

  if (!idAgendamento || !novoStatus) {
    console.log(
      'Uso: node atualizar.js <idAgendamento> <status: agendado|realizado|cancelado> ["<YYYY-MM-DD HH:MM:SS>"]'
    );
    console.log("Exemplo 1: node atualizar.js 13 realizado");
    console.log('Exemplo 2: node atualizar.js 13 agendado "2026-11-16 15:00:00"');
    return;
  }

  const conexao = await mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "admin",
    database: "barbearia_db",
  });

  try {
    let sql;
    let parametros;

    if (novaDataHora) {
      sql = `UPDATE Agendamento SET status = ?, dataHora = ? WHERE idAgendamento = ?`;
      parametros = [novoStatus, novaDataHora, idAgendamento];
    } else {
      sql = `UPDATE Agendamento SET status = ? WHERE idAgendamento = ?`;
      parametros = [novoStatus, idAgendamento];
    }

    const [resultado] = await conexao.execute(sql, parametros);

    if (resultado.affectedRows === 0) {
      console.log(`Agendamento com id ${idAgendamento} não existe.`);
    } else {
      console.log(`Agendamento ${idAgendamento} atualizado com sucesso!`);
    }
  } catch (erro) {
    console.error("Erro ao atualizar:", erro.message);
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
