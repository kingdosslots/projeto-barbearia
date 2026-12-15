const express = require("express");
const { pool, handleDbError } = require("../db");
const { requireAuth, requireStaff } = require("../auth");

const router = express.Router();

router.get("/", async (req, res) => {
  const { categoria } = req.query;
  try {
    if (categoria && String(categoria).trim() && String(categoria).trim() !== "todas") {
      const [rows] = await pool.execute(
        `
        SELECT idProduto, nome, descricao, preco, estoque, categoria
        FROM Produto
        WHERE categoria = ?
        ORDER BY idProduto ASC
        `,
        [String(categoria).trim()]
      );
      return res.json(rows);
    }

    const [rows] = await pool.execute(`
      SELECT idProduto, nome, descricao, preco, estoque, categoria
      FROM Produto
      ORDER BY idProduto ASC
    `);
    return res.json(rows);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.get("/:id", async (req, res) => {
  const idProduto = Number(req.params.id);
  if (!idProduto) {
    return res.status(400).json({ erro: "ID de produto inválido." });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT idProduto, nome, descricao, preco, estoque, categoria FROM Produto WHERE idProduto = ?`,
      [idProduto]
    );

    if (rows.length === 0) {
      return res.status(404).json({ erro: `Produto com id ${idProduto} não existe.` });
    }

    return res.json(rows[0]);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/", requireAuth, requireStaff, async (req, res) => {
  const { nome, descricao, preco, estoque, categoria } = req.body || {};

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const descLimpa = typeof descricao === "string" && descricao.trim() ? descricao.trim() : null;
  const precoNum = Number(preco);
  const estoqueNum = estoque !== undefined ? Number(estoque) : 0;
  const catLimpa = typeof categoria === "string" ? categoria.trim() : "";

  if (
    !nomeLimpo ||
    !catLimpa ||
    Number.isNaN(precoNum) ||
    precoNum < 0 ||
    !Number.isInteger(estoqueNum) ||
    estoqueNum < 0
  ) {
    return res.status(400).json({
      erro: "Informe nome, categoria, preço (>= 0) e estoque inteiro (>= 0).",
    });
  }

  try {
    const [resultado] = await pool.execute(
      `INSERT INTO Produto (nome, descricao, preco, estoque, categoria) VALUES (?, ?, ?, ?, ?)`,
      [nomeLimpo, descLimpa, precoNum, estoqueNum, catLimpa]
    );

    return res.status(201).json({
      mensagem: "Produto cadastrado com sucesso!",
      idProduto: resultado.insertId,
    });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.put("/:id", requireAuth, requireStaff, async (req, res) => {
  const idProduto = Number(req.params.id);
  const { nome, descricao, preco, estoque, categoria } = req.body || {};

  if (!idProduto) {
    return res.status(400).json({ erro: "ID de produto inválido." });
  }

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const descLimpa = typeof descricao === "string" && descricao.trim() ? descricao.trim() : null;
  const precoNum = Number(preco);
  const estoqueNum = Number(estoque);
  const catLimpa = typeof categoria === "string" ? categoria.trim() : "";

  if (
    !nomeLimpo ||
    !catLimpa ||
    Number.isNaN(precoNum) ||
    precoNum < 0 ||
    !Number.isInteger(estoqueNum) ||
    estoqueNum < 0
  ) {
    return res.status(400).json({
      erro: "Informe nome, categoria, preço (>= 0) e estoque inteiro (>= 0).",
    });
  }

  try {
    const [resultado] = await pool.execute(
      `UPDATE Produto SET nome = ?, descricao = ?, preco = ?, estoque = ?, categoria = ? WHERE idProduto = ?`,
      [nomeLimpo, descLimpa, precoNum, estoqueNum, catLimpa, idProduto]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Produto com id ${idProduto} não existe.` });
    }

    return res.json({ mensagem: `Produto ${idProduto} atualizado com sucesso!` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.delete("/:id", requireAuth, requireStaff, async (req, res) => {
  const idProduto = Number(req.params.id);
  if (!idProduto) {
    return res.status(400).json({ erro: "ID de produto inválido." });
  }

  try {
    const [resultado] = await pool.execute(`DELETE FROM Produto WHERE idProduto = ?`, [idProduto]);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Produto com id ${idProduto} não existe.` });
    }

    return res.json({ mensagem: `Produto ${idProduto} excluído com sucesso!` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

module.exports = router;
