const state = {
  servicos: [],
  barbeiros: [],
  produtos: [],
  categoriaAtiva: "todas",
  usuarioLogado: null,
};

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBRL(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function getInitials(name) {
  const parts = String(name || "").trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0] || "").join("").toUpperCase();
}

async function verificarSessao() {
  const token = localStorage.getItem("barbearia_token");
  if (!token) return;
  try {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = await res.json();
    state.usuarioLogado = data.usuario;

    const destino = data.usuario.tipo === "cliente" ? "/cliente.html" : "/admin.html";
    const navActions = document.getElementById("navAuthActions");
    navActions.innerHTML = `
      <a href="${destino}" class="btn btn-primary btn-sm">Meu Painel (${escapeHtml(data.usuario.nome.split(" ")[0])})</a>
      <button class="nav-toggle" id="navToggle" type="button" aria-label="Abrir menu">☰</button>
    `;
    bindMenuToggle();

    const heroBtn = document.getElementById("heroAgendarBtn");
    const cardBtn = document.getElementById("cardReservaBtn");
    if (data.usuario.tipo === "cliente") {
      heroBtn.href = "/cliente.html";
      heroBtn.textContent = "Ir para Agendamento";
      cardBtn.href = "/cliente.html";
      cardBtn.textContent = "Marcar Horário Agora";
    } else {
      heroBtn.href = "/admin.html";
      heroBtn.textContent = "Abrir Painel do Barbeiro";
      cardBtn.href = "/admin.html";
      cardBtn.textContent = "Gerenciar Agenda";
    }
  } catch (_) {}
}

window.irParaAgendamento = function irParaAgendamento({ idServico = null, idFuncionario = null }) {
  if (idServico) sessionStorage.setItem("preselect_servico", String(idServico));
  if (idFuncionario) sessionStorage.setItem("preselect_barbeiro", String(idFuncionario));

  if (state.usuarioLogado && state.usuarioLogado.tipo === "cliente") {
    window.location.href = "/cliente.html";
  } else {
    window.location.href = "/login.html?perfil=cliente";
  }
};

function renderServicos() {
  const grid = document.getElementById("servicosGrid");
  if (state.servicos.length === 0) {
    grid.innerHTML = `<p class="loading-state">Nenhum serviço cadastrado.</p>`;
    return;
  }

  grid.innerHTML = state.servicos
    .map(
      (s) => `
      <article class="card">
        <div>
          <div class="card-top">
            <h3 class="card-title">${escapeHtml(s.nome)}</h3>
            <span class="price-tag">${formatBRL(s.preco)}</span>
          </div>
          <p class="card-desc" style="margin-top: 10px;">
            ${escapeHtml(s.descricao || "Atendimento profissional personalizado.")}
          </p>
        </div>
        <div class="card-meta">
          <span>${Number(s.duracaoMin)} min</span>
          <button class="btn btn-outline btn-sm" type="button" onclick="irParaAgendamento({ idServico: ${Number(s.idServico)} })">
            Agendar
          </button>
        </div>
      </article>
    `
    )
    .join("");
}

function renderBarbeiros() {
  const grid = document.getElementById("barbeirosGrid");
  if (state.barbeiros.length === 0) {
    grid.innerHTML = `<p class="loading-state">Nenhum barbeiro cadastrado.</p>`;
    return;
  }

  grid.innerHTML = state.barbeiros
    .map(
      (b) => `
      <article class="card">
        <div>
          <div class="barber-head">
            <div class="barber-avatar">${escapeHtml(getInitials(b.nome))}</div>
            <div>
              <h3 class="card-title">${escapeHtml(b.nome)}</h3>
              <span class="badge-role">${escapeHtml(b.cargo)}</span>
            </div>
          </div>
          <p class="card-desc" style="margin-top: 14px;">
            <strong>Especialidade:</strong> ${escapeHtml(b.especialidade || "Cortes clássicos e modernos")}
          </p>
        </div>
        <div class="card-meta">
          <span>Desde ${escapeHtml(String(b.dataContratacao || "").slice(0, 4))}</span>
          <button class="btn btn-outline btn-sm" type="button" onclick="irParaAgendamento({ idFuncionario: ${Number(b.idFuncionario)} })">
            Agendar com ele
          </button>
        </div>
      </article>
    `
    )
    .join("");
}

function renderFiltrosProdutos() {
  const container = document.getElementById("produtoFiltros");
  const categorias = Array.from(new Set(state.produtos.map((p) => p.categoria).filter(Boolean)));

  container.innerHTML = [
    `<button class="filter-btn ${state.categoriaAtiva === "todas" ? "active" : ""}" data-categoria="todas" type="button">Todos</button>`,
    ...categorias.map(
      (cat) =>
        `<button class="filter-btn ${state.categoriaAtiva === cat ? "active" : ""}" data-categoria="${escapeHtml(cat)}" type="button">${escapeHtml(cat)}</button>`
    ),
  ].join("");

  container.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.categoriaAtiva = btn.dataset.categoria;
      renderFiltrosProdutos();
      renderProdutos();
    });
  });
}

function renderProdutos() {
  const grid = document.getElementById("produtosGrid");
  const filtrados =
    state.categoriaAtiva === "todas"
      ? state.produtos
      : state.produtos.filter((p) => p.categoria === state.categoriaAtiva);

  if (filtrados.length === 0) {
    grid.innerHTML = `<p class="loading-state">Nenhum produto encontrado nesta categoria.</p>`;
    return;
  }

  grid.innerHTML = filtrados
    .map((p) => {
      const emEstoque = Number(p.estoque) > 0;
      return `
      <article class="card">
        <div>
          <div class="card-top">
            <div>
              <span class="cat-badge">${escapeHtml(p.categoria)}</span>
              <h3 class="card-title" style="margin-top: 4px;">${escapeHtml(p.nome)}</h3>
            </div>
            <span class="price-tag">${formatBRL(p.preco)}</span>
          </div>
          <p class="card-desc" style="margin-top: 10px;">
            ${escapeHtml(p.descricao || "Produto selecionado da barbearia.")}
          </p>
        </div>
        <div class="card-meta">
          <span class="stock-badge ${emEstoque ? "" : "out"}">
            ${emEstoque ? `${Number(p.estoque)} em estoque` : "Esgotado"}
          </span>
          <span>Disponível na loja</span>
        </div>
      </article>
    `;
    })
    .join("");
}

async function carregarCatalogo() {
  try {
    const [resServicos, resBarbeiros, resProdutos] = await Promise.all([
      fetch("/api/servicos"),
      fetch("/api/funcionarios"),
      fetch("/api/produtos"),
    ]);

    if (!resServicos.ok || !resBarbeiros.ok || !resProdutos.ok) {
      throw new Error("Erro ao carregar catálogo.");
    }

    state.servicos = await resServicos.json();
    state.barbeiros = await resBarbeiros.json();
    state.produtos = await resProdutos.json();

    document.getElementById("statServicos").textContent = String(state.servicos.length);
    document.getElementById("statBarbeiros").textContent = String(state.barbeiros.length);
    document.getElementById("statProdutos").textContent = String(state.produtos.length);

    renderServicos();
    renderBarbeiros();
    renderFiltrosProdutos();
    renderProdutos();
  } catch (err) {
    document.getElementById("servicosGrid").innerHTML = `<p class="alert-error">Não foi possível carregar os serviços.</p>`;
    document.getElementById("barbeirosGrid").innerHTML = `<p class="alert-error">Erro ao carregar barbeiros.</p>`;
    document.getElementById("produtosGrid").innerHTML = `<p class="alert-error">Erro ao carregar produtos.</p>`;
  }
}

function bindMenuToggle() {
  const toggle = document.getElementById("navToggle");
  if (!toggle) return;
  toggle.addEventListener("click", () => {
    document.getElementById("navLinks").classList.toggle("open");
  });
}

bindMenuToggle();
document.querySelectorAll("#navLinks a").forEach((link) => {
  link.addEventListener("click", () => {
    document.getElementById("navLinks").classList.remove("open");
  });
});

verificarSessao();
carregarCatalogo();
