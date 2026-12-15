const adminState = {
  token: localStorage.getItem("barbearia_token") || null,
  user: null,
  activeTab: "dashboard",
  cache: {
    agendamentos: [],
    clientes: [],
    servicos: [],
    produtos: [],
    funcionarios: [],
    pagamentos: [],
  },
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

function toDatetimeLocal(mysqlStr) {
  if (!mysqlStr) return "";
  return String(mysqlStr).replace(" ", "T").slice(0, 16);
}

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 4200);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (adminState.token) {
    headers.Authorization = `Bearer ${adminState.token}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && url !== "/api/auth/login") {
    logoutLocal();
    throw new Error(data.erro || "Sessão expirada. Faça login novamente.");
  }

  if (!res.ok) {
    throw new Error(data.erro || `Erro HTTP ${res.status}`);
  }

  return data;
}

function logoutLocal() {
  adminState.token = null;
  adminState.user = null;
  localStorage.removeItem("barbearia_token");
  document.getElementById("appView").classList.add("hidden");
  document.getElementById("loginView").classList.remove("hidden");
}

function enterApp() {
  if (adminState.user && adminState.user.tipo === "cliente") {
    window.location.href = "/cliente.html";
    return;
  }
  document.getElementById("loginView").classList.add("hidden");
  document.getElementById("appView").classList.remove("hidden");
  document.getElementById("userNome").textContent = adminState.user.nome;
  document.getElementById("userTipo").textContent =
    adminState.user.tipo === "admin" ? "Administrador" : `Barbeiro • ${adminState.user.cargo || "Equipe"}`;
  switchTab(adminState.activeTab);
}

async function initAuth() {
  if (!adminState.token) return;
  try {
    const data = await apiFetch("/api/auth/me");
    adminState.user = data.usuario;
    enterApp();
  } catch {
    logoutLocal();
  }
}

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const erroEl = document.getElementById("loginErro");
  const btn = document.getElementById("btnLogin");
  erroEl.textContent = "";
  btn.disabled = true;

  try {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        perfil: "barbeiro",
        email: document.getElementById("loginEmail").value.trim(),
        senha: document.getElementById("loginSenha").value,
      }),
    });
    adminState.token = data.token;
    adminState.user = data.usuario;
    localStorage.setItem("barbearia_token", data.token);
    enterApp();
    showToast(`Bem-vindo, ${data.usuario.nome}!`);
  } catch (err) {
    erroEl.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnLogout").addEventListener("click", async () => {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch (_) {}
  logoutLocal();
});

function openModal(title, bodyHtml, onSubmit) {
  document.getElementById("modalTitle").textContent = title;
  const form = document.getElementById("modalForm");
  form.innerHTML = `${bodyHtml}
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="modalCancel">Cancelar</button>
      <button type="submit" class="btn btn-primary">Salvar</button>
    </div>`;
  document.getElementById("modalBackdrop").classList.remove("hidden");
  document.getElementById("modalCancel").onclick = closeModal;
  form.onsubmit = async (e) => {
    e.preventDefault();
    await onSubmit(form);
  };
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
  document.getElementById("modalForm").innerHTML = "";
}

document.getElementById("modalClose").addEventListener("click", closeModal);
document.getElementById("modalBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeModal();
});

document.querySelectorAll("#sidebarNav .nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

async function switchTab(tab) {
  adminState.activeTab = tab;
  document.querySelectorAll("#sidebarNav .nav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });

  const titles = {
    dashboard: "Dashboard",
    agendamentos: "Agendamentos",
    clientes: "Clientes",
    servicos: "Serviços",
    produtos: "Produtos",
    funcionarios: "Funcionários",
    pagamentos: "Pagamentos",
  };

  document.getElementById("pageTitle").textContent = titles[tab] || tab;
  document.getElementById("topbarActions").innerHTML = "";
  document.getElementById("tabContent").innerHTML = `<div class="panel">Carregando...</div>`;

  try {
    if (tab === "dashboard") await renderDashboard();
    else if (tab === "agendamentos") await renderAgendamentos();
    else if (tab === "clientes") await renderClientes();
    else if (tab === "servicos") await renderServicos();
    else if (tab === "produtos") await renderProdutos();
    else if (tab === "funcionarios") await renderFuncionarios();
    else if (tab === "pagamentos") await renderPagamentos();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function renderDashboard() {
  const data = await apiFetch("/api/dashboard");
  const k = data.kpis;
  const rows = data.proximosAgendamentos || [];

  document.getElementById("tabContent").innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card"><span>Agendados (em aberto)</span><strong>${k.agendados}</strong></div>
      <div class="kpi-card"><span>Realizados</span><strong>${k.realizados}</strong></div>
      <div class="kpi-card"><span>Cancelados</span><strong>${k.cancelados}</strong></div>
      <div class="kpi-card"><span>Clientes Cadastrados</span><strong>${k.totalClientes}</strong></div>
      <div class="kpi-card"><span>Faturamento Pago</span><strong>${formatBRL(k.faturamentoPago)}</strong></div>
      <div class="kpi-card"><span>Pagamentos Pendentes</span><strong>${formatBRL(k.faturamentoPendente)}</strong></div>
    </div>
    <div class="panel">
      <h3 style="margin-bottom: 14px;">Próximos Agendamentos</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Cliente</th>
              <th>Barbeiro</th>
              <th>Serviço</th>
              <th>Valor</th>
              <th>Data/Hora</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${
              rows.length === 0
                ? `<tr><td colspan="7">Nenhum agendamento pendente.</td></tr>`
                : rows
                    .map(
                      (r) => `
                <tr>
                  <td>#${r.id}</td>
                  <td>${escapeHtml(r.cliente)}</td>
                  <td>${escapeHtml(r.funcionario)}</td>
                  <td>${escapeHtml(r.servico)}</td>
                  <td>${formatBRL(r.valor)}</td>
                  <td>${escapeHtml(r.data_hora)}</td>
                  <td><span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td>
                </tr>`
                    )
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function renderAgendamentos() {
  document.getElementById("topbarActions").innerHTML =
    `<button class="btn btn-primary" type="button" id="btnNovoAg">+ Novo Agendamento</button>`;
  document.getElementById("btnNovoAg").onclick = () => abrirModalAgendamento();

  const [clientes, funcionarios, servicos] = await Promise.all([
    apiFetch("/api/clientes"),
    apiFetch("/api/funcionarios"),
    apiFetch("/api/servicos"),
  ]);
  adminState.cache.clientes = clientes;
  adminState.cache.funcionarios = funcionarios;
  adminState.cache.servicos = servicos;

  const meuIdFunc = adminState.user && adminState.user.idFuncionario;

  document.getElementById("tabContent").innerHTML = `
    <div class="panel">
      <div class="toolbar">
        <input type="text" id="agBusca" placeholder="Buscar cliente, barbeiro ou serviço..." style="min-width: 220px;" />
        <select id="agFiltroStatus">
          <option value="">Todos os status</option>
          <option value="agendado">Agendado</option>
          <option value="realizado">Realizado</option>
          <option value="cancelado">Cancelado</option>
        </select>
        <select id="agFiltroFunc">
          <option value="">Todos os barbeiros</option>
          ${funcionarios.map((f) => `<option value="${f.idFuncionario}">${escapeHtml(f.nome)}</option>`).join("")}
        </select>
        <button class="btn btn-outline btn-sm" id="agBtnFiltrar" type="button">Filtrar</button>
        ${
          meuIdFunc
            ? `<button class="btn btn-gold btn-sm" id="agBtnMeus" type="button">Meus atendimentos</button>`
            : ""
        }
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Cliente</th>
              <th>Barbeiro</th>
              <th>Serviço</th>
              <th>Valor</th>
              <th>Data/Hora</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody id="agTableBody"></tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("agBtnFiltrar").onclick = carregarTabelaAgendamentos;
  document.getElementById("agFiltroStatus").onchange = carregarTabelaAgendamentos;
  document.getElementById("agFiltroFunc").onchange = carregarTabelaAgendamentos;
  if (meuIdFunc) {
    document.getElementById("agBtnMeus").onclick = () => {
      document.getElementById("agFiltroFunc").value = String(meuIdFunc);
      carregarTabelaAgendamentos();
    };
  }
  await carregarTabelaAgendamentos();
}

async function carregarTabelaAgendamentos() {
  const params = new URLSearchParams();
  const busca = document.getElementById("agBusca").value.trim();
  const status = document.getElementById("agFiltroStatus").value;
  const idFunc = document.getElementById("agFiltroFunc").value;
  if (busca) params.set("busca", busca);
  if (status) params.set("status", status);
  if (idFunc) params.set("idFuncionario", idFunc);

  const query = params.toString() ? `?${params.toString()}` : "";
  const rows = await apiFetch(`/api/agendamentos${query}`);
  adminState.cache.agendamentos = rows;

  const tbody = document.getElementById("agTableBody");
  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8">Nenhum agendamento encontrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td>#${r.id}</td>
        <td>${escapeHtml(r.cliente)}</td>
        <td>${escapeHtml(r.funcionario)}</td>
        <td>${escapeHtml(r.servico)}</td>
        <td>${formatBRL(r.valor)}</td>
        <td>${escapeHtml(r.data_hora)}</td>
        <td>
          <select class="badge badge-${escapeHtml(r.status)}" onchange="alterarStatusAgendamento(${r.id}, this.value)" style="border:none; cursor:pointer;">
            <option value="agendado" ${r.status === "agendado" ? "selected" : ""}>agendado</option>
            <option value="realizado" ${r.status === "realizado" ? "selected" : ""}>realizado</option>
            <option value="cancelado" ${r.status === "cancelado" ? "selected" : ""}>cancelado</option>
          </select>
        </td>
        <td class="actions-cell">
          <button class="btn btn-outline btn-sm" type="button" onclick="abrirModalAgendamento(${r.id})">Editar</button>
          <button class="btn btn-danger btn-sm" type="button" onclick="excluirAgendamento(${r.id})">Excluir</button>
        </td>
      </tr>
    `
    )
    .join("");
}

window.alterarStatusAgendamento = async function alterarStatusAgendamento(id, status) {
  try {
    await apiFetch(`/api/agendamentos/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    showToast(`Status do agendamento #${id} alterado para ${status}.`);
    await carregarTabelaAgendamentos();
  } catch (err) {
    showToast(err.message, "error");
    await carregarTabelaAgendamentos();
  }
};

window.excluirAgendamento = async function excluirAgendamento(id) {
  if (!confirm(`Confirma excluir o agendamento #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/agendamentos/${id}`, { method: "DELETE" });
    showToast(res.mensagem);
    await carregarTabelaAgendamentos();
  } catch (err) {
    showToast(err.message, "error");
  }
};

window.abrirModalAgendamento = function abrirModalAgendamento(id = null) {
  const item = id ? adminState.cache.agendamentos.find((a) => a.id === id) : null;
  const clientes = adminState.cache.clientes;
  const funcs = adminState.cache.funcionarios;
  const servs = adminState.cache.servicos;
  const servicosMarcados = item
    ? (Array.isArray(item.servicosIds) && item.servicosIds.length > 0 ? item.servicosIds : [item.idServico])
    : servs[0] ? [servs[0].idServico] : [];

  const body = `
    <div class="form-group">
      <label>Cliente *</label>
      <select name="idCliente" required>
        ${clientes.map((c) => `<option value="${c.idCliente}" ${item && item.idCliente === c.idCliente ? "selected" : ""}>${escapeHtml(c.nome)} (${escapeHtml(c.telefone)})</option>`).join("")}
      </select>
    </div>
    <div class="form-group">
      <label>Barbeiro *</label>
      <select name="idFuncionario" required>
        ${funcs.map((f) => `<option value="${f.idFuncionario}" ${item && item.idFuncionario === f.idFuncionario ? "selected" : ""}>${escapeHtml(f.nome)}</option>`).join("")}
      </select>
    </div>
    <div class="form-group">
      <label>Serviços (marque 1 ou mais) *</label>
      <div style="display:grid; gap:6px; padding:10px 12px; border:1px solid var(--border-strong); border-radius:10px; background:var(--bg);">
        ${servs
          .map(
            (s) => `
          <label style="display:flex; align-items:center; gap:8px; font-weight:500; color:var(--text); cursor:pointer;">
            <input type="checkbox" name="servicos" value="${s.idServico}" ${servicosMarcados.includes(s.idServico) ? "checked" : ""} style="width:auto;" />
            <span>${escapeHtml(s.nome)} — ${formatBRL(s.preco)} (${Number(s.duracaoMin)} min)</span>
          </label>`
          )
          .join("")}
      </div>
    </div>
    <div class="form-group">
      <label>Data e Hora *</label>
      <input type="datetime-local" name="dataHora" value="${item ? toDatetimeLocal(item.dataHora) : ""}" required />
    </div>
    <div class="form-group">
      <label>Status *</label>
      <select name="status" required>
        <option value="agendado" ${!item || item.status === "agendado" ? "selected" : ""}>agendado</option>
        <option value="realizado" ${item && item.status === "realizado" ? "selected" : ""}>realizado</option>
        <option value="cancelado" ${item && item.status === "cancelado" ? "selected" : ""}>cancelado</option>
      </select>
    </div>
    <div class="form-group">
      <label>Observações</label>
      <textarea name="observacoes" rows="2">${item ? escapeHtml(item.observacoes || "") : ""}</textarea>
    </div>
  `;

  openModal(item ? `Editar Agendamento #${item.id}` : "Novo Agendamento", body, async (form) => {
    const fd = new FormData(form);
    const servicos = fd.getAll("servicos").map((v) => Number(v)).filter((n) => n > 0);
    if (servicos.length === 0) {
      showToast("Selecione pelo menos um serviço.", "error");
      return;
    }

    const payload = {
      idCliente: Number(fd.get("idCliente")),
      idFuncionario: Number(fd.get("idFuncionario")),
      servicos,
      dataHora: fd.get("dataHora"),
      status: fd.get("status"),
      observacoes: fd.get("observacoes").trim() || null,
    };

    try {
      if (item) {
        await apiFetch(`/api/agendamentos/${item.id}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Agendamento atualizado!");
      } else {
        const res = await apiFetch("/api/agendamentos", { method: "POST", body: JSON.stringify(payload) });
        showToast(`Agendamento #${res.idAgendamento} criado!`);
      }
      closeModal();
      await carregarTabelaAgendamentos();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
};

async function renderClientes() {
  document.getElementById("topbarActions").innerHTML =
    `<button class="btn btn-primary" type="button" id="btnNovoCli">+ Novo Cliente</button>`;
  document.getElementById("btnNovoCli").onclick = () => abrirModalCliente();

  document.getElementById("tabContent").innerHTML = `
    <div class="panel">
      <div class="toolbar">
        <input type="text" id="cliBusca" placeholder="Buscar por nome, telefone ou e-mail..." style="min-width: 260px;" />
        <button class="btn btn-outline btn-sm" id="cliBtnBuscar" type="button">Buscar</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nome</th>
              <th>Telefone</th>
              <th>E-mail</th>
              <th>Nascimento</th>
              <th>Observações</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody id="cliTableBody"></tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("cliBtnBuscar").onclick = carregarTabelaClientes;
  await carregarTabelaClientes();
}

async function carregarTabelaClientes() {
  const busca = document.getElementById("cliBusca").value.trim();
  const rows = await apiFetch(`/api/clientes${busca ? `?busca=${encodeURIComponent(busca)}` : ""}`);
  adminState.cache.clientes = rows;

  const tbody = document.getElementById("cliTableBody");
  tbody.innerHTML =
    rows.length === 0
      ? `<tr><td colspan="7">Nenhum cliente encontrado.</td></tr>`
      : rows
          .map(
            (c) => `
      <tr>
        <td>#${c.idCliente}</td>
        <td>${escapeHtml(c.nome)}</td>
        <td>${escapeHtml(c.telefone)}</td>
        <td>${escapeHtml(c.email || "—")}</td>
        <td>${escapeHtml(c.dataNascimento || "—")}</td>
        <td>${escapeHtml(c.observacoes || "—")}</td>
        <td class="actions-cell">
          <button class="btn btn-outline btn-sm" type="button" onclick="abrirModalCliente(${c.idCliente})">Editar</button>
          <button class="btn btn-danger btn-sm" type="button" onclick="excluirCliente(${c.idCliente})">Excluir</button>
        </td>
      </tr>`
          )
          .join("");
}

window.abrirModalCliente = function abrirModalCliente(id = null) {
  const c = id ? adminState.cache.clientes.find((x) => x.idCliente === id) : null;
  const body = `
    <div class="form-group"><label>Nome *</label><input name="nome" value="${c ? escapeHtml(c.nome) : ""}" required /></div>
    <div class="form-group"><label>Telefone *</label><input name="telefone" value="${c ? escapeHtml(c.telefone) : ""}" required /></div>
    <div class="form-group"><label>E-mail</label><input type="email" name="email" value="${c ? escapeHtml(c.email || "") : ""}" /></div>
    <div class="form-group"><label>Data de Nascimento</label><input type="date" name="dataNascimento" value="${c && c.dataNascimento ? escapeHtml(c.dataNascimento) : ""}" /></div>
    <div class="form-group"><label>Observações</label><textarea name="observacoes" rows="2">${c ? escapeHtml(c.observacoes || "") : ""}</textarea></div>
  `;

  openModal(c ? `Editar Cliente #${c.idCliente}` : "Novo Cliente", body, async (form) => {
    const fd = new FormData(form);
    const payload = {
      nome: fd.get("nome").trim(),
      telefone: fd.get("telefone").trim(),
      email: fd.get("email").trim() || null,
      dataNascimento: fd.get("dataNascimento") || null,
      observacoes: fd.get("observacoes").trim() || null,
    };

    try {
      if (c) {
        await apiFetch(`/api/clientes/${c.idCliente}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Cliente atualizado!");
      } else {
        await apiFetch("/api/clientes", { method: "POST", body: JSON.stringify(payload) });
        showToast("Cliente cadastrado!");
      }
      closeModal();
      await carregarTabelaClientes();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
};

window.excluirCliente = async function excluirCliente(id) {
  if (!confirm(`Excluir cliente #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/clientes/${id}`, { method: "DELETE" });
    showToast(res.mensagem);
    await carregarTabelaClientes();
  } catch (err) {
    showToast(err.message, "error");
  }
};

async function renderServicos() {
  document.getElementById("topbarActions").innerHTML =
    `<button class="btn btn-primary" type="button" id="btnNovoServ">+ Novo Serviço</button>`;
  document.getElementById("btnNovoServ").onclick = () => abrirModalServico();

  const rows = await apiFetch("/api/servicos");
  adminState.cache.servicos = rows;

  document.getElementById("tabContent").innerHTML = `
    <div class="panel">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nome</th>
              <th>Descrição</th>
              <th>Preço</th>
              <th>Duração</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (s) => `
              <tr>
                <td>#${s.idServico}</td>
                <td>${escapeHtml(s.nome)}</td>
                <td>${escapeHtml(s.descricao || "—")}</td>
                <td>${formatBRL(s.preco)}</td>
                <td>${Number(s.duracaoMin)} min</td>
                <td class="actions-cell">
                  <button class="btn btn-outline btn-sm" type="button" onclick="abrirModalServico(${s.idServico})">Editar</button>
                  <button class="btn btn-danger btn-sm" type="button" onclick="excluirServico(${s.idServico})">Excluir</button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.abrirModalServico = function abrirModalServico(id = null) {
  const s = id ? adminState.cache.servicos.find((x) => x.idServico === id) : null;
  const body = `
    <div class="form-group"><label>Nome *</label><input name="nome" value="${s ? escapeHtml(s.nome) : ""}" required /></div>
    <div class="form-group"><label>Descrição</label><input name="descricao" value="${s ? escapeHtml(s.descricao || "") : ""}" /></div>
    <div class="form-group"><label>Preço (R$) *</label><input type="number" step="0.01" min="0" name="preco" value="${s ? Number(s.preco) : ""}" required /></div>
    <div class="form-group"><label>Duração (minutos) *</label><input type="number" min="5" name="duracaoMin" value="${s ? Number(s.duracaoMin) : 30}" required /></div>
  `;

  openModal(s ? `Editar Serviço #${s.idServico}` : "Novo Serviço", body, async (form) => {
    const fd = new FormData(form);
    const payload = {
      nome: fd.get("nome").trim(),
      descricao: fd.get("descricao").trim() || null,
      preco: Number(fd.get("preco")),
      duracaoMin: Number(fd.get("duracaoMin")),
    };

    try {
      if (s) {
        await apiFetch(`/api/servicos/${s.idServico}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Serviço atualizado!");
      } else {
        await apiFetch("/api/servicos", { method: "POST", body: JSON.stringify(payload) });
        showToast("Serviço cadastrado!");
      }
      closeModal();
      await renderServicos();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
};

window.excluirServico = async function excluirServico(id) {
  if (!confirm(`Excluir serviço #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/servicos/${id}`, { method: "DELETE" });
    showToast(res.mensagem);
    await renderServicos();
  } catch (err) {
    showToast(err.message, "error");
  }
};

async function renderProdutos() {
  document.getElementById("topbarActions").innerHTML =
    `<button class="btn btn-primary" type="button" id="btnNovoProd">+ Novo Produto</button>`;
  document.getElementById("btnNovoProd").onclick = () => abrirModalProduto();

  const rows = await apiFetch("/api/produtos");
  adminState.cache.produtos = rows;

  document.getElementById("tabContent").innerHTML = `
    <div class="panel">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nome</th>
              <th>Categoria</th>
              <th>Preço</th>
              <th>Estoque</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (p) => `
              <tr>
                <td>#${p.idProduto}</td>
                <td>${escapeHtml(p.nome)}</td>
                <td>${escapeHtml(p.categoria)}</td>
                <td>${formatBRL(p.preco)}</td>
                <td>${Number(p.estoque)} un.</td>
                <td class="actions-cell">
                  <button class="btn btn-outline btn-sm" type="button" onclick="abrirModalProduto(${p.idProduto})">Editar</button>
                  <button class="btn btn-danger btn-sm" type="button" onclick="excluirProduto(${p.idProduto})">Excluir</button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.abrirModalProduto = function abrirModalProduto(id = null) {
  const p = id ? adminState.cache.produtos.find((x) => x.idProduto === id) : null;
  const body = `
    <div class="form-group"><label>Nome *</label><input name="nome" value="${p ? escapeHtml(p.nome) : ""}" required /></div>
    <div class="form-group"><label>Descrição</label><input name="descricao" value="${p ? escapeHtml(p.descricao || "") : ""}" /></div>
    <div class="form-group"><label>Categoria *</label><input name="categoria" placeholder="Ex.: pomada, shampoo, oleo, balm" value="${p ? escapeHtml(p.categoria) : ""}" required /></div>
    <div class="form-group"><label>Preço (R$) *</label><input type="number" step="0.01" min="0" name="preco" value="${p ? Number(p.preco) : ""}" required /></div>
    <div class="form-group"><label>Estoque *</label><input type="number" min="0" name="estoque" value="${p ? Number(p.estoque) : 10}" required /></div>
  `;

  openModal(p ? `Editar Produto #${p.idProduto}` : "Novo Produto", body, async (form) => {
    const fd = new FormData(form);
    const payload = {
      nome: fd.get("nome").trim(),
      descricao: fd.get("descricao").trim() || null,
      categoria: fd.get("categoria").trim(),
      preco: Number(fd.get("preco")),
      estoque: Number(fd.get("estoque")),
    };

    try {
      if (p) {
        await apiFetch(`/api/produtos/${p.idProduto}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Produto atualizado!");
      } else {
        await apiFetch("/api/produtos", { method: "POST", body: JSON.stringify(payload) });
        showToast("Produto cadastrado!");
      }
      closeModal();
      await renderProdutos();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
};

window.excluirProduto = async function excluirProduto(id) {
  if (!confirm(`Excluir produto #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/produtos/${id}`, { method: "DELETE" });
    showToast(res.mensagem);
    await renderProdutos();
  } catch (err) {
    showToast(err.message, "error");
  }
};

async function renderFuncionarios() {
  const isAdmin = adminState.user && adminState.user.tipo === "admin";
  if (isAdmin) {
    document.getElementById("topbarActions").innerHTML =
      `<button class="btn btn-primary" type="button" id="btnNovoFunc">+ Novo Funcionário</button>`;
    document.getElementById("btnNovoFunc").onclick = () => abrirModalFuncionario();
  }

  const rows = await apiFetch("/api/funcionarios");
  adminState.cache.funcionarios = rows;

  document.getElementById("tabContent").innerHTML = `
    <div class="panel">
      ${
        !isAdmin
          ? `<p style="margin-bottom: 14px; color: var(--warning); font-size: 0.88rem;">Visualização somente leitura: apenas usuários com perfil <strong>admin</strong> podem editar ou excluir outros funcionários.</p>`
          : ""
      }
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nome</th>
              <th>E-mail de Acesso</th>
              <th>Telefone</th>
              <th>Cargo</th>
              <th>Especialidade</th>
              <th>Contratação</th>
              ${isAdmin ? "<th>Ações</th>" : ""}
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (f) => `
              <tr>
                <td>#${f.idFuncionario}</td>
                <td>${escapeHtml(f.nome)}</td>
                <td>${escapeHtml(f.email || "—")}</td>
                <td>${escapeHtml(f.telefone || "—")}</td>
                <td>${escapeHtml(f.cargo)}</td>
                <td>${escapeHtml(f.especialidade || "—")}</td>
                <td>${escapeHtml(f.dataContratacao || "—")}</td>
                ${
                  isAdmin
                    ? `<td class="actions-cell">
                        <button class="btn btn-outline btn-sm" type="button" onclick="abrirModalFuncionario(${f.idFuncionario})">Editar</button>
                        <button class="btn btn-danger btn-sm" type="button" onclick="excluirFuncionario(${f.idFuncionario})">Excluir</button>
                      </td>`
                    : ""
                }
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.abrirModalFuncionario = function abrirModalFuncionario(id = null) {
  const f = id ? adminState.cache.funcionarios.find((x) => x.idFuncionario === id) : null;
  const body = `
    <div class="form-group"><label>Nome *</label><input name="nome" value="${f ? escapeHtml(f.nome) : ""}" required /></div>
    ${
      !f
        ? `<div class="form-group"><label>E-mail de Login *</label><input type="email" name="email" required /></div>
           <div class="form-group"><label>Senha inicial *</label><input type="password" name="senha" value="123456" required /></div>`
        : ""
    }
    <div class="form-group"><label>Telefone</label><input name="telefone" value="${f ? escapeHtml(f.telefone || "") : ""}" /></div>
    <div class="form-group"><label>Cargo *</label><input name="cargo" value="${f ? escapeHtml(f.cargo) : ""}" placeholder="Ex.: Barbeiro Pleno" required /></div>
    <div class="form-group"><label>Especialidade</label><input name="especialidade" value="${f ? escapeHtml(f.especialidade || "") : ""}" /></div>
    <div class="form-group"><label>Data de Contratação *</label><input type="date" name="dataContratacao" value="${f ? escapeHtml(f.dataContratacao) : new Date().toISOString().slice(0, 10)}" required /></div>
  `;

  openModal(f ? `Editar Funcionário #${f.idFuncionario}` : "Novo Funcionário", body, async (form) => {
    const fd = new FormData(form);
    const payload = {
      nome: fd.get("nome").trim(),
      telefone: fd.get("telefone").trim() || null,
      cargo: fd.get("cargo").trim(),
      especialidade: fd.get("especialidade").trim() || null,
      dataContratacao: fd.get("dataContratacao"),
    };

    if (!f) {
      payload.email = fd.get("email").trim();
      payload.senha = fd.get("senha");
    }

    try {
      if (f) {
        await apiFetch(`/api/funcionarios/${f.idFuncionario}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Funcionário atualizado!");
      } else {
        await apiFetch("/api/funcionarios", { method: "POST", body: JSON.stringify(payload) });
        showToast("Funcionário e usuário de acesso criados!");
      }
      closeModal();
      await renderFuncionarios();
    } catch (err) {
      showToast(err.message, "error");
    }
  });
};

window.excluirFuncionario = async function excluirFuncionario(id) {
  if (!confirm(`Excluir funcionário #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/funcionarios/${id}`, { method: "DELETE" });
    showToast(res.mensagem);
    await renderFuncionarios();
  } catch (err) {
    showToast(err.message, "error");
  }
};

async function renderPagamentos() {
  document.getElementById("topbarActions").innerHTML =
    `<button class="btn btn-primary" type="button" id="btnNovoPag">+ Registrar Pagamento</button>`;
  document.getElementById("btnNovoPag").onclick = () => abrirModalPagamento();

  const [pagamentos, agendamentos] = await Promise.all([
    apiFetch("/api/pagamentos"),
    apiFetch("/api/agendamentos"),
  ]);
  adminState.cache.pagamentos = pagamentos;
  adminState.cache.agendamentos = agendamentos;

  document.getElementById("tabContent").innerHTML = `
    <div class="panel">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Agendamento</th>
              <th>Cliente</th>
              <th>Serviço</th>
              <th>Método</th>
              <th>Valor</th>
              <th>Data Pagamento</th>
              <th>Status</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            ${pagamentos
              .map(
                (p) => `
              <tr>
                <td>#${p.idPagamento}</td>
                <td>#${p.idAgendamento} (${escapeHtml(p.data_agendamento)})</td>
                <td>${escapeHtml(p.cliente)}</td>
                <td>${escapeHtml(p.servico)}</td>
                <td style="text-transform: uppercase;">${escapeHtml(p.metodo)}</td>
                <td>${formatBRL(p.valor)}</td>
                <td>${escapeHtml(p.data_pagamento)}</td>
                <td><span class="badge badge-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
                <td class="actions-cell">
                  <button class="btn btn-outline btn-sm" type="button" onclick="abrirModalPagamento(${p.idPagamento})">Editar</button>
                  <button class="btn btn-danger btn-sm" type="button" onclick="excluirPagamento(${p.idPagamento})">Excluir</button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.abrirModalPagamento = function abrirModalPagamento(id = null) {
  const p = id ? adminState.cache.pagamentos.find((x) => x.idPagamento === id) : null;
  const ags = adminState.cache.agendamentos;
  const nowStr = new Date().toISOString().slice(0, 16);

  const body = `
    <div class="form-group">
      <label>Agendamento *</label>
      <select name="idAgendamento" id="pagSelectAg" required>
        ${ags.map((a) => `<option value="${a.id}" data-valor="${Number(a.valor)}" ${p && p.idAgendamento === a.id ? "selected" : ""}>#${a.id} — ${escapeHtml(a.cliente)} (${escapeHtml(a.servico)} - ${formatBRL(a.valor)})</option>`).join("")}
      </select>
    </div>
    <div class="form-group">
      <label>Método *</label>
      <select name="metodo" required>
        <option value="pix" ${!p || p.metodo === "pix" ? "selected" : ""}>pix</option>
        <option value="cartao" ${p && p.metodo === "cartao" ? "selected" : ""}>cartao</option>
        <option value="dinheiro" ${p && p.metodo === "dinheiro" ? "selected" : ""}>dinheiro</option>
      </select>
    </div>
    <div class="form-group">
      <label>Valor (R$) *</label>
      <input type="number" step="0.01" min="0.01" name="valor" id="pagInputValor" value="${p ? Number(p.valor) : ags[0] ? Number(ags[0].valor) : ""}" required />
    </div>
    <div class="form-group">
      <label>Data e Hora do Pagamento *</label>
      <input type="datetime-local" name="dataPagamento" value="${p ? toDatetimeLocal(p.dataPagamento) : nowStr}" required />
    </div>
    <div class="form-group">
      <label>Status *</label>
      <select name="status" required>
        <option value="pago" ${!p || p.status === "pago" ? "selected" : ""}>pago</option>
        <option value="pendente" ${p && p.status === "pendente" ? "selected" : ""}>pendente</option>
      </select>
    </div>
  `;

  openModal(p ? `Editar Pagamento #${p.idPagamento}` : "Registrar Pagamento", body, async (form) => {
    const fd = new FormData(form);
    const payload = {
      idAgendamento: Number(fd.get("idAgendamento")),
      metodo: fd.get("metodo"),
      valor: Number(fd.get("valor")),
      dataPagamento: fd.get("dataPagamento"),
      status: fd.get("status"),
    };

    try {
      if (p) {
        await apiFetch(`/api/pagamentos/${p.idPagamento}`, { method: "PUT", body: JSON.stringify(payload) });
        showToast("Pagamento atualizado!");
      } else {
        await apiFetch("/api/pagamentos", { method: "POST", body: JSON.stringify(payload) });
        showToast("Pagamento registrado!");
      }
      closeModal();
      await renderPagamentos();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  if (!p) {
    const selectAg = document.getElementById("pagSelectAg");
    const inputValor = document.getElementById("pagInputValor");
    if (selectAg && inputValor) {
      selectAg.addEventListener("change", () => {
        const opt = selectAg.options[selectAg.selectedIndex];
        if (opt && opt.dataset.valor) inputValor.value = opt.dataset.valor;
      });
    }
  }
};

window.excluirPagamento = async function excluirPagamento(id) {
  if (!confirm(`Excluir pagamento #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/pagamentos/${id}`, { method: "DELETE" });
    showToast(res.mensagem);
    await renderPagamentos();
  } catch (err) {
    showToast(err.message, "error");
  }
};

initAuth();
