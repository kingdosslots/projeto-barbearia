const HORARIOS_PADRAO = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00", "18:30",
  "19:00", "19:30",
];

const cliState = {
  token: localStorage.getItem("barbearia_token") || null,
  user: null,
  activeTab: "agendar",
  servicos: [],
  barbeiros: [],
  produtos: [],
  agendamentos: [],
  pagamentos: [],
  categoriaAtiva: "todas",
  filtroStatus: "todos",
  pagamentoPendente: null,
  metodoPagamento: "pix",
  comprovantePagamento: null,
  booking: {
    servicosIds: [],
    idFuncionario: null,
    data: "",
    horario: "",
    horariosOcupados: [],
    observacoes: "",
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

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (cliState.token) {
    headers.Authorization = `Bearer ${cliState.token}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    localStorage.removeItem("barbearia_token");
    window.location.href = "/login.html?perfil=cliente";
    throw new Error("Sessão expirada.");
  }

  if (!res.ok) {
    throw new Error(data.erro || `Erro HTTP ${res.status}`);
  }

  return data;
}

function getDefaultDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function initPortal() {
  if (!cliState.token) {
    window.location.href = "/login.html?perfil=cliente";
    return;
  }

  try {
    const me = await apiFetch("/api/auth/me");
    cliState.user = me.usuario;

    if (cliState.user.tipo !== "cliente") {
      window.location.href = "/admin.html";
      return;
    }

    document.getElementById("clienteNomeTop").textContent = cliState.user.nome;

    const [servs, funcs, prods] = await Promise.all([
      apiFetch("/api/servicos"),
      apiFetch("/api/funcionarios"),
      apiFetch("/api/produtos"),
    ]);

    cliState.servicos = servs;
    cliState.barbeiros = funcs;
    cliState.produtos = prods;

    const preServ = Number(sessionStorage.getItem("preselect_servico") || 0);
    const preBarb = Number(sessionStorage.getItem("preselect_barbeiro") || 0);
    sessionStorage.removeItem("preselect_servico");
    sessionStorage.removeItem("preselect_barbeiro");

    if (servs.some((s) => Number(s.idServico) === preServ)) {
      cliState.booking.servicosIds = [preServ];
    } else if (servs[0]) {
      cliState.booking.servicosIds = [Number(servs[0].idServico)];
    }

    cliState.booking.idFuncionario =
      funcs.some((b) => Number(b.idFuncionario) === preBarb)
        ? preBarb
        : funcs[0] ? Number(funcs[0].idFuncionario) : null;

    cliState.booking.data = getDefaultDate();

    await carregarHorariosOcupados();
    renderTab("agendar");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function carregarHorariosOcupados() {
  const { idFuncionario, data } = cliState.booking;
  if (!idFuncionario || !data) {
    cliState.booking.horariosOcupados = [];
    return;
  }

  try {
    const res = await fetch(
      `/api/agendamentos/horarios-ocupados?idFuncionario=${encodeURIComponent(idFuncionario)}&data=${encodeURIComponent(data)}`
    );
    if (res.ok) {
      const json = await res.json();
      cliState.booking.horariosOcupados = json.horariosOcupados || [];
      if (cliState.booking.horariosOcupados.includes(cliState.booking.horario)) {
        cliState.booking.horario = "";
      }
    }
  } catch (_) {}
}

document.querySelectorAll("#clienteTabs .tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => renderTab(btn.dataset.tab));
});

document.getElementById("btnLogout").addEventListener("click", async () => {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch (_) {}
  localStorage.removeItem("barbearia_token");
  window.location.href = "/login.html";
});

async function renderTab(tab) {
  cliState.activeTab = tab;
  document.querySelectorAll("#clienteTabs .tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });

  if (tab === "agendar") renderAbaAgendar();
  else if (tab === "meus-agendamentos") await renderAbaMeusAgendamentos();
  else if (tab === "pagamentos") await renderAbaPagamentos();
  else if (tab === "produtos") renderAbaProdutos();
  else if (tab === "perfil") await renderAbaPerfil();
}

function getServicosSelecionados() {
  return cliState.servicos.filter((s) =>
    cliState.booking.servicosIds.includes(Number(s.idServico))
  );
}

function renderAbaAgendar() {
  const servicosSelecionados = getServicosSelecionados();
  const totalValor = servicosSelecionados.reduce((acc, s) => acc + Number(s.preco), 0);
  const totalDuracao = servicosSelecionados.reduce((acc, s) => acc + Number(s.duracaoMin), 0);
  const barbeiroAtual = cliState.barbeiros.find((b) => Number(b.idFuncionario) === cliState.booking.idFuncionario);
  const hoje = new Date().toISOString().slice(0, 10);

  document.getElementById("portalContent").innerHTML = `
    <div style="margin-bottom: 22px;">
      <h1 style="font-size: 1.9rem;">Marcar Novo Horário</h1>
      <p style="color: var(--text-muted);">Escolha um ou mais serviços, selecione o barbeiro, o horário e siga para o pagamento.</p>
    </div>

    <div class="booking-layout">
      <div>
        <section class="step-card">
          <h2 class="step-title"><span class="step-num">1</span> Escolha os Serviços</h2>
          <p class="step-subtitle">Você pode selecionar dois ou mais serviços ao mesmo tempo (ex.: Corte + Sobrancelha).</p>
          <div class="choice-grid">
            ${cliState.servicos
              .map((s) => {
                const marcado = cliState.booking.servicosIds.includes(Number(s.idServico));
                return `
              <button type="button"
                class="choice-card ${marcado ? "selected" : ""}"
                onclick="selecionarServicoPortal(${Number(s.idServico)})">
                <div class="choice-top">
                  <span class="choice-title">${escapeHtml(s.nome)}</span>
                  <span class="choice-check">${marcado ? "✓" : ""}</span>
                </div>
                <span class="choice-meta">
                  <span>${Number(s.duracaoMin)} min</span>
                  <strong style="color: var(--gold-hover);">${formatBRL(s.preco)}</strong>
                </span>
              </button>`;
              })
              .join("")}
          </div>
        </section>

        <section class="step-card">
          <h2 class="step-title"><span class="step-num">2</span> Escolha o Barbeiro</h2>
          <div class="choice-grid">
            ${cliState.barbeiros
              .map(
                (b) => `
              <button type="button"
                class="choice-card ${Number(b.idFuncionario) === cliState.booking.idFuncionario ? "selected" : ""}"
                onclick="selecionarBarbeiroPortal(${Number(b.idFuncionario)})">
                <span class="choice-title">${escapeHtml(b.nome)}</span>
                <span class="choice-meta">
                  <span>${escapeHtml(b.cargo)}</span>
                </span>
              </button>`
              )
              .join("")}
          </div>
        </section>

        <section class="step-card">
          <h2 class="step-title"><span class="step-num">3</span> Data e Horário Disponível</h2>
          <div class="form-group" style="max-width: 260px;">
            <label for="bookingData">Data desejada</label>
            <input type="date" id="bookingData" min="${hoje}" value="${escapeHtml(cliState.booking.data)}" />
          </div>

          <label style="font-size: 0.84rem; font-weight: 600; color: var(--text-muted); display: block; margin-top: 8px;">
            Horários para ${barbeiroAtual ? escapeHtml(barbeiroAtual.nome) : "o barbeiro"} em ${escapeHtml(cliState.booking.data)}:
          </label>
          <div class="slots-grid">
            ${HORARIOS_PADRAO.map((hora) => {
              const ocupado = cliState.booking.horariosOcupados.includes(hora);
              const selecionado = cliState.booking.horario === hora;
              return `
                <button type="button"
                  class="slot-btn ${selecionado ? "selected" : ""}"
                  ${ocupado ? "disabled title='Horário já reservado'" : `onclick="selecionarHorarioPortal('${hora}')"`}>
                  ${hora}
                </button>`;
            }).join("")}
          </div>
        </section>

        <section class="step-card">
          <h2 class="step-title"><span class="step-num">4</span> Observações (Opcional)</h2>
          <div class="form-group" style="margin-bottom: 0;">
            <textarea id="bookingObs" rows="2" placeholder="Ex.: Degradê navalhado, preferência de máquina...">${escapeHtml(cliState.booking.observacoes)}</textarea>
          </div>
        </section>
      </div>

      <aside class="summary-card">
        <h3 style="font-size: 1.35rem; margin-bottom: 12px;">Resumo da Reserva</h3>
        <div class="summary-row"><span>Cliente</span><strong>${escapeHtml(cliState.user.nome)}</strong></div>
        <div class="summary-row" style="align-items:flex-start;">
          <span>Serviços (${servicosSelecionados.length})</span>
          <div class="summary-services">
            ${
              servicosSelecionados.length === 0
                ? `<strong style="color:var(--danger);">Selecione ao menos 1</strong>`
                : servicosSelecionados
                    .map((s) => `<span class="summary-service-pill">${escapeHtml(s.nome)}</span>`)
                    .join("")
            }
          </div>
        </div>
        <div class="summary-row"><span>Barbeiro</span><strong>${barbeiroAtual ? escapeHtml(barbeiroAtual.nome) : "—"}</strong></div>
        <div class="summary-row"><span>Duração total</span><strong>${totalDuracao > 0 ? `${totalDuracao} min` : "—"}</strong></div>
        <div class="summary-row"><span>Data</span><strong>${escapeHtml(cliState.booking.data || "—")}</strong></div>
        <div class="summary-row"><span>Horário</span><strong>${escapeHtml(cliState.booking.horario || "Selecione")}</strong></div>

        <div class="summary-total">
          <span>Total</span>
          <strong>${formatBRL(totalValor)}</strong>
        </div>

        <button type="button" id="btnConfirmarReserva" class="btn btn-primary" style="width: 100%;" onclick="confirmarAgendamentoPortal()">
          Confirmar e Ir para Pagamento
        </button>

        <div id="portalBookingFeedback"></div>
      </aside>
    </div>
  `;

  document.getElementById("bookingData").addEventListener("change", async (e) => {
    cliState.booking.data = e.target.value;
    await carregarHorariosOcupados();
    renderAbaAgendar();
  });

  document.getElementById("bookingObs").addEventListener("input", (e) => {
    cliState.booking.observacoes = e.target.value;
  });
}

window.selecionarServicoPortal = function selecionarServicoPortal(id) {
  const numId = Number(id);
  const idx = cliState.booking.servicosIds.indexOf(numId);
  if (idx >= 0) {
    cliState.booking.servicosIds.splice(idx, 1);
  } else {
    cliState.booking.servicosIds.push(numId);
  }
  renderAbaAgendar();
};

window.selecionarBarbeiroPortal = async function selecionarBarbeiroPortal(id) {
  cliState.booking.idFuncionario = id;
  await carregarHorariosOcupados();
  renderAbaAgendar();
};

window.selecionarHorarioPortal = function selecionarHorarioPortal(hora) {
  cliState.booking.horario = hora;
  renderAbaAgendar();
};

window.confirmarAgendamentoPortal = async function confirmarAgendamentoPortal() {
  const { servicosIds, idFuncionario, data, horario, observacoes } = cliState.booking;
  const feedback = document.getElementById("portalBookingFeedback");
  const btn = document.getElementById("btnConfirmarReserva");
  feedback.innerHTML = "";

  if (servicosIds.length === 0 || !idFuncionario || !data || !horario) {
    feedback.innerHTML = `<div class="alert-error">Selecione pelo menos 1 serviço, o barbeiro, a data e um horário livre.</div>`;
    return;
  }

  btn.disabled = true;
  btn.textContent = "Confirmando...";

  try {
    const res = await apiFetch("/api/cliente/agendamentos", {
      method: "POST",
      body: JSON.stringify({
        servicos: servicosIds,
        idFuncionario,
        dataHora: `${data} ${horario}:00`,
        observacoes: observacoes.trim() || null,
      }),
    });

    cliState.pagamentoPendente = res.agendamento;
    cliState.comprovantePagamento = null;
    cliState.booking.horario = "";
    cliState.booking.observacoes = "";
    await carregarHorariosOcupados();

    showToast(`Reserva #${res.agendamento.idAgendamento} confirmada! Escolha como pagar.`);
    await renderTab("pagamentos");
  } catch (err) {
    feedback.innerHTML = `<div class="alert-error">${escapeHtml(err.message)}</div>`;
    await carregarHorariosOcupados();
    const b = document.getElementById("btnConfirmarReserva");
    if (b) {
      b.disabled = false;
      b.textContent = "Confirmar e Ir para Pagamento";
    }
  }
};

window.renderTab = renderTab;

async function renderAbaPagamentos() {
  const [pagamentos, agendamentos] = await Promise.all([
    apiFetch("/api/cliente/pagamentos"),
    apiFetch("/api/cliente/agendamentos"),
  ]);
  cliState.pagamentos = pagamentos;
  cliState.agendamentos = agendamentos;

  const emAberto = agendamentos.filter(
    (a) => a.status !== "cancelado" && a.pagamentoStatus !== "pago"
  );

  const agPagar = cliState.pagamentoPendente;
  const comprovante = cliState.comprovantePagamento;
  const pixCodigoMock = agPagar
    ? `00020126580014BR.GOV.BCB.PIX0136barbearia-classica-mock-${agPagar.idAgendamento}5204000053039865405${Number(agPagar.valor).toFixed(2)}5802BR5918BARBEARIA CLASSICA6009FORTALEZA62070503***6304MOCK`
    : "";

  document.getElementById("portalContent").innerHTML = `
    <div style="margin-bottom: 22px;">
      <h1 style="font-size: 1.9rem;">Pagamentos</h1>
      <p style="color: var(--text-muted);">Escolha a forma de pagamento do seu agendamento (ambiente demonstrativo sem gateway).</p>
    </div>

    ${
      comprovante
        ? `
      <div class="confirmation-screen">
        <span class="confirmation-badge">
          ${comprovante.pagamento.status === "pago" ? "Pagamento Simulado Aprovado" : "Pagamento Registrado para Pagar na Barbearia"}
        </span>
        <h2 style="font-size: 1.5rem; margin-bottom: 10px;">Tudo certo com o seu atendimento!</h2>
        <p style="color: var(--text-muted); font-size: 0.94rem; margin-bottom: 16px;">
          <strong>Agendamento:</strong> #${comprovante.agendamento.idAgendamento} •
          <strong>Pagamento:</strong> #${comprovante.pagamento.idPagamento} (${escapeHtml(comprovante.pagamento.metodo.toUpperCase())} — ${escapeHtml(comprovante.pagamento.status)})<br />
          <strong>Serviços:</strong> ${escapeHtml(comprovante.agendamento.servico)}<br />
          <strong>Barbeiro:</strong> ${escapeHtml(comprovante.agendamento.funcionario)} •
          <strong>Data/Hora:</strong> ${escapeHtml(String(comprovante.agendamento.dataHora).slice(0, 16))}<br />
          <strong>Valor Total:</strong> ${formatBRL(comprovante.pagamento.valor)}
        </p>
        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          <button type="button" class="btn btn-primary" onclick="renderTab('meus-agendamentos')">Ver Meus Agendamentos</button>
          <button type="button" class="btn btn-outline" onclick="renderTab('agendar')">Fazer Novo Agendamento</button>
        </div>
      </div>`
        : ""
    }

    ${
      agPagar
        ? `
      <div class="payment-layout" style="margin-bottom: 26px;">
        <div class="panel-card">
          <h3 style="font-size: 1.35rem; margin-bottom: 6px;">Escolha a forma de pagamento</h3>
          <p style="color: var(--text-muted); font-size: 0.88rem; margin-bottom: 18px;">
            Simulação de pagamento para o agendamento #${agPagar.idAgendamento}.
          </p>

          <div class="payment-methods">
            <button type="button" class="payment-option ${cliState.metodoPagamento === "pix" ? "active" : ""}" onclick="selecionarMetodoPagamento('pix')">
              <strong>Pix</strong>
              <span>Aprovação imediata (simulação)</span>
            </button>
            <button type="button" class="payment-option ${cliState.metodoPagamento === "cartao" ? "active" : ""}" onclick="selecionarMetodoPagamento('cartao')">
              <strong>Cartão</strong>
              <span>Crédito ou débito (simulação)</span>
            </button>
            <button type="button" class="payment-option ${cliState.metodoPagamento === "dinheiro" ? "active" : ""}" onclick="selecionarMetodoPagamento('dinheiro')">
              <strong>Na Barbearia</strong>
              <span>Dinheiro/Pix presencial</span>
            </button>
          </div>

          ${
            cliState.metodoPagamento === "pix"
              ? `
            <div class="pix-box">
              <div class="pix-qr" aria-label="QR Code Pix Simulado">
                <svg viewBox="0 0 100 100" width="116" height="116">
                  <rect width="100" height="100" fill="#fff"/>
                  <rect x="6" y="6" width="26" height="26" fill="none" stroke="#2c1e16" stroke-width="5"/>
                  <rect x="14" y="14" width="10" height="10" fill="#2c1e16"/>
                  <rect x="68" y="6" width="26" height="26" fill="none" stroke="#2c1e16" stroke-width="5"/>
                  <rect x="76" y="14" width="10" height="10" fill="#2c1e16"/>
                  <rect x="6" y="68" width="26" height="26" fill="none" stroke="#2c1e16" stroke-width="5"/>
                  <rect x="14" y="76" width="10" height="10" fill="#2c1e16"/>
                  <rect x="42" y="12" width="8" height="8" fill="#2c1e16"/>
                  <rect x="42" y="28" width="14" height="8" fill="#2c1e16"/>
                  <rect x="12" y="42" width="14" height="8" fill="#2c1e16"/>
                  <rect x="38" y="44" width="22" height="14" fill="#b68443"/>
                  <rect x="68" y="42" width="18" height="8" fill="#2c1e16"/>
                  <rect x="44" y="68" width="10" height="22" fill="#2c1e16"/>
                  <rect x="64" y="66" width="24" height="10" fill="#2c1e16"/>
                  <rect x="74" y="82" width="16" height="10" fill="#2c1e16"/>
                </svg>
              </div>
              <div style="flex:1; min-width: 220px;">
                <strong style="color: var(--espresso);">Pix Copia e Cola (Demonstração)</strong>
                <div class="pix-code" id="pixCodeText">${escapeHtml(pixCodigoMock)}</div>
                <div style="display:flex; flex-wrap:wrap; gap:10px;">
                  <button type="button" class="btn btn-outline btn-sm" onclick="copiarPixMock()">Copiar código Pix</button>
                  <button type="button" class="btn btn-primary" id="btnConfirmarPag" onclick="confirmarPagamentoMock('pix')">Confirmar Pagamento via Pix</button>
                </div>
              </div>
            </div>`
              : cliState.metodoPagamento === "cartao"
                ? `
            <form id="cartaoMockForm" onsubmit="event.preventDefault(); confirmarPagamentoMock('cartao');">
              <div class="card-form-grid">
                <div class="form-group" style="grid-column: 1 / -1;">
                  <label>Número do cartão (fictício)</label>
                  <input type="text" value="4111 •••• •••• 1111" required />
                </div>
                <div class="form-group" style="grid-column: 1 / -1;">
                  <label>Nome impresso no cartão</label>
                  <input type="text" value="${escapeHtml(cliState.user.nome.toUpperCase())}" required />
                </div>
                <div class="form-group">
                  <label>Validade</label>
                  <input type="text" value="12/29" required />
                </div>
                <div class="form-group">
                  <label>CVV</label>
                  <input type="text" value="123" required />
                </div>
              </div>
              <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 14px;">
                Nenhum dado de cartão real é processado ou salvo — apenas simulação para o trabalho.
              </p>
              <button type="submit" class="btn btn-primary" id="btnConfirmarPag">Simular Pagamento no Cartão</button>
            </form>`
                : `
            <div style="background: var(--bg-beige); border: 1px solid var(--border); border-radius: 12px; padding: 18px;">
              <p style="margin-bottom: 14px; font-size: 0.92rem; color: var(--text-muted);">
                O horário já está reservado para você. O pagamento de <strong>${formatBRL(agPagar.valor)}</strong> será feito diretamente no caixa da barbearia após o atendimento.
              </p>
              <button type="button" class="btn btn-primary" id="btnConfirmarPag" onclick="confirmarPagamentoMock('dinheiro')">
                Confirmar Pagamento na Barbearia
              </button>
            </div>`
          }

          <div id="pagamentoErro"></div>
        </div>

        <aside class="summary-card">
          <h3 style="font-size: 1.3rem; margin-bottom: 12px;">Pedido #${agPagar.idAgendamento}</h3>
          <div class="summary-row"><span>Serviços</span><strong>${escapeHtml(agPagar.servico)}</strong></div>
          <div class="summary-row"><span>Barbeiro</span><strong>${escapeHtml(agPagar.funcionario)}</strong></div>
          <div class="summary-row"><span>Data/Hora</span><strong>${escapeHtml(String(agPagar.dataHora).slice(0, 16))}</strong></div>
          <div class="summary-total">
            <span>Total a pagar</span>
            <strong>${formatBRL(agPagar.valor)}</strong>
          </div>
          <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="fecharCheckout()">Pagar depois</button>
        </aside>
      </div>`
        : ""
    }

    ${
      !agPagar && emAberto.length > 0
        ? `
      <div class="panel-card" style="margin-bottom: 24px;">
        <h3 style="font-size: 1.2rem; margin-bottom: 12px;">Agendamentos aguardando pagamento</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Protocolo</th>
                <th>Serviços</th>
                <th>Barbeiro</th>
                <th>Data/Hora</th>
                <th>Valor</th>
                <th>Status Pagamento</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              ${emAberto
                .map(
                  (a) => `
                <tr>
                  <td>#${a.id}</td>
                  <td>${escapeHtml(a.servico)}</td>
                  <td>${escapeHtml(a.funcionario)}</td>
                  <td>${escapeHtml(a.data_hora)}</td>
                  <td>${formatBRL(a.valor)}</td>
                  <td><span class="badge badge-${a.pagamentoStatus === "pendente" ? "pendente" : "agendado"}">${escapeHtml(a.pagamentoStatus || "Em aberto")}</span></td>
                  <td><button type="button" class="btn btn-gold btn-sm" onclick="abrirCheckoutAgendamento(${a.id})">Pagar agora</button></td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`
        : ""
    }

    <div class="panel-card">
      <h3 style="font-size: 1.2rem; margin-bottom: 12px;">Histórico de Pagamentos</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID Pag.</th>
              <th>Agendamento</th>
              <th>Serviços</th>
              <th>Barbeiro</th>
              <th>Método</th>
              <th>Valor</th>
              <th>Data</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${
              pagamentos.length === 0
                ? `<tr><td colspan="8">Nenhum pagamento registrado ainda.</td></tr>`
                : pagamentos
                    .map(
                      (p) => `
                <tr>
                  <td>#${p.idPagamento}</td>
                  <td>#${p.idAgendamento}</td>
                  <td>${escapeHtml(p.servico)}</td>
                  <td>${escapeHtml(p.funcionario)}</td>
                  <td style="text-transform:uppercase;">${escapeHtml(p.metodo)}</td>
                  <td>${formatBRL(p.valor)}</td>
                  <td>${escapeHtml(p.data_pagamento)}</td>
                  <td><span class="badge badge-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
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

window.selecionarMetodoPagamento = function selecionarMetodoPagamento(metodo) {
  cliState.metodoPagamento = metodo;
  renderAbaPagamentos();
};

window.copiarPixMock = function copiarPixMock() {
  const el = document.getElementById("pixCodeText");
  if (!el) return;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(el.textContent).catch(() => {});
  }
  showToast("Código Pix copiado!");
};

window.fecharCheckout = function fecharCheckout() {
  cliState.pagamentoPendente = null;
  renderAbaPagamentos();
};

window.abrirCheckoutAgendamento = function abrirCheckoutAgendamento(id) {
  const ag = cliState.agendamentos.find((a) => a.id === id);
  if (!ag) return;
  cliState.pagamentoPendente = {
    idAgendamento: ag.id,
    servico: ag.servico,
    funcionario: ag.funcionario,
    valor: Number(ag.valor),
    dataHora: ag.data_hora,
  };
  cliState.comprovantePagamento = null;
  renderTab("pagamentos");
};

window.confirmarPagamentoMock = async function confirmarPagamentoMock(metodo) {
  const ag = cliState.pagamentoPendente;
  if (!ag) return;
  const btn = document.getElementById("btnConfirmarPag");
  const errEl = document.getElementById("pagamentoErro");
  if (errEl) errEl.innerHTML = "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Processando...";
  }

  try {
    const res = await apiFetch("/api/cliente/pagamentos", {
      method: "POST",
      body: JSON.stringify({
        idAgendamento: ag.idAgendamento,
        metodo,
      }),
    });

    cliState.comprovantePagamento = {
      agendamento: ag,
      pagamento: res.pagamento,
    };
    cliState.pagamentoPendente = null;
    showToast(res.mensagem);
    await renderAbaPagamentos();
  } catch (err) {
    if (errEl) errEl.innerHTML = `<div class="alert-error">${escapeHtml(err.message)}</div>`;
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Tentar novamente";
    }
  }
};

async function renderAbaMeusAgendamentos() {
  const rows = await apiFetch("/api/cliente/agendamentos");
  cliState.agendamentos = rows;

  const filtrados =
    cliState.filtroStatus === "todos"
      ? rows
      : rows.filter((r) => r.status === cliState.filtroStatus);

  document.getElementById("portalContent").innerHTML = `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:14px; margin-bottom: 20px;">
      <div>
        <h1 style="font-size: 1.9rem;">Meus Agendamentos</h1>
        <p style="color: var(--text-muted);">Acompanhe seus horários marcados, pagamentos e histórico de cortes.</p>
      </div>
      <div class="filter-bar">
        ${["todos", "agendado", "realizado", "cancelado"]
          .map(
            (st) => `
          <button type="button" class="filter-btn ${cliState.filtroStatus === st ? "active" : ""}" onclick="filtrarMeusAgendamentos('${st}')">${st}</button>`
          )
          .join("")}
      </div>
    </div>

    <div class="panel-card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Protocolo</th>
              <th>Serviços</th>
              <th>Barbeiro</th>
              <th>Valor</th>
              <th>Data/Hora</th>
              <th>Status</th>
              <th>Pagamento</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtrados.length === 0
                ? `<tr><td colspan="8">Nenhum agendamento encontrado.</td></tr>`
                : filtrados
                    .map((r) => {
                      const pagLabel = r.pagamentoStatus
                        ? `${r.pagamentoStatus} (${String(r.pagamentoMetodo || "").toUpperCase()})`
                        : r.status === "cancelado"
                          ? "—"
                          : "Em aberto";
                      const pagClass = r.pagamentoStatus === "pago" ? "pago" : "pendente";
                      return `
                <tr>
                  <td>#${r.id}</td>
                  <td>${escapeHtml(r.servico)}</td>
                  <td>${escapeHtml(r.funcionario)}</td>
                  <td>${formatBRL(r.valor)}</td>
                  <td>${escapeHtml(r.data_hora)}</td>
                  <td><span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td>
                  <td>${
                    r.status === "cancelado" && !r.pagamentoStatus
                      ? "—"
                      : `<span class="badge badge-${pagClass}">${escapeHtml(pagLabel)}</span>`
                  }</td>
                  <td style="display:flex; gap:6px;">
                    ${
                      r.status !== "cancelado" && r.pagamentoStatus !== "pago"
                        ? `<button type="button" class="btn btn-gold btn-sm" onclick="abrirCheckoutAgendamento(${r.id})">Pagar</button>`
                        : ""
                    }
                    ${
                      r.status === "agendado"
                        ? `<button type="button" class="btn btn-danger btn-sm" onclick="cancelarMeuAgendamento(${r.id})">Cancelar</button>`
                        : ""
                    }
                  </td>
                </tr>`;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

window.filtrarMeusAgendamentos = function filtrarMeusAgendamentos(status) {
  cliState.filtroStatus = status;
  renderAbaMeusAgendamentos();
};

window.cancelarMeuAgendamento = async function cancelarMeuAgendamento(id) {
  if (!confirm(`Deseja cancelar o agendamento #${id}?`)) return;
  try {
    const res = await apiFetch(`/api/cliente/agendamentos/${id}/cancelar`, {
      method: "PATCH",
    });
    showToast(res.mensagem);
    await renderAbaMeusAgendamentos();
  } catch (err) {
    showToast(err.message, "error");
  }
};

function renderAbaProdutos() {
  const categorias = Array.from(new Set(cliState.produtos.map((p) => p.categoria).filter(Boolean)));
  const filtrados =
    cliState.categoriaAtiva === "todas"
      ? cliState.produtos
      : cliState.produtos.filter((p) => p.categoria === cliState.categoriaAtiva);

  document.getElementById("portalContent").innerHTML = `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:14px; margin-bottom: 22px;">
      <div>
        <h1 style="font-size: 1.9rem;">Produtos da Barbearia</h1>
        <p style="color: var(--text-muted);">Confira os itens disponíveis na recepção no dia do seu corte.</p>
      </div>
      <div class="filter-bar">
        <button type="button" class="filter-btn ${cliState.categoriaAtiva === "todas" ? "active" : ""}" onclick="filtrarProdutosPortal('todas')">Todos</button>
        ${categorias
          .map(
            (cat) => `
          <button type="button" class="filter-btn ${cliState.categoriaAtiva === cat ? "active" : ""}" onclick="filtrarProdutosPortal('${escapeHtml(cat)}')">${escapeHtml(cat)}</button>`
          )
          .join("")}
      </div>
    </div>

    <div class="cards-grid">
      ${filtrados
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
              <p class="card-desc" style="margin-top: 10px;">${escapeHtml(p.descricao || "")}</p>
            </div>
            <div class="card-meta">
              <span class="stock-badge ${emEstoque ? "" : "out"}">
                ${emEstoque ? `${Number(p.estoque)} em estoque` : "Esgotado"}
              </span>
              <span>Disponível na loja</span>
            </div>
          </article>`;
        })
        .join("")}
    </div>
  `;
}

window.filtrarProdutosPortal = function filtrarProdutosPortal(cat) {
  cliState.categoriaAtiva = cat;
  renderAbaProdutos();
};

async function renderAbaPerfil() {
  const perfil = await apiFetch("/api/cliente/perfil");

  document.getElementById("portalContent").innerHTML = `
    <div style="margin-bottom: 20px;">
      <h1 style="font-size: 1.9rem;">Meu Perfil</h1>
      <p style="color: var(--text-muted);">Mantenha seus dados e preferências atualizados.</p>
    </div>

    <div class="panel-card" style="max-width: 560px;">
      <form id="perfilForm">
        <div class="form-group">
          <label>Nome completo *</label>
          <input type="text" id="perfNome" value="${escapeHtml(perfil.nome)}" required />
        </div>
        <div class="form-group">
          <label>E-mail *</label>
          <input type="email" id="perfEmail" value="${escapeHtml(perfil.email)}" required />
        </div>
        <div class="form-group">
          <label>Telefone / WhatsApp *</label>
          <input type="tel" id="perfTelefone" value="${escapeHtml(perfil.telefone)}" required />
        </div>
        <div class="form-group">
          <label>Data de nascimento</label>
          <input type="date" id="perfNasc" value="${perfil.dataNascimento ? escapeHtml(perfil.dataNascimento) : ""}" />
        </div>
        <div class="form-group">
          <label>Preferências de corte / Observações</label>
          <textarea id="perfObs" rows="3">${escapeHtml(perfil.observacoes || "")}</textarea>
        </div>
        <button type="submit" class="btn btn-primary">Salvar Alterações</button>
      </form>
    </div>
  `;

  document.getElementById("perfilForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/cliente/perfil", {
        method: "PUT",
        body: JSON.stringify({
          nome: document.getElementById("perfNome").value.trim(),
          email: document.getElementById("perfEmail").value.trim(),
          telefone: document.getElementById("perfTelefone").value.trim(),
          dataNascimento: document.getElementById("perfNasc").value || null,
          observacoes: document.getElementById("perfObs").value.trim() || null,
        }),
      });
      cliState.user.nome = res.perfil.nome;
      cliState.user.email = res.perfil.email;
      cliState.user.telefone = res.perfil.telefone;
      document.getElementById("clienteNomeTop").textContent = res.perfil.nome;
      showToast(res.mensagem);
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}

initPortal();
