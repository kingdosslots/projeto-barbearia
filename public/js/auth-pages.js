const urlParams = new URLSearchParams(window.location.search);
let perfilSelecionado = urlParams.get("perfil") === "barbeiro" ? "barbeiro" : "cliente";
const mode = document.body.dataset.authMode;

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function atualizarPerfilUI() {
  document.querySelectorAll("#profileSelector .profile-option").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.perfil === perfilSelecionado);
  });

  if (mode === "register") {
    const camposCli = document.getElementById("camposCliente");
    const camposBarb = document.getElementById("camposBarbeiro");
    const cargoInput = document.getElementById("cargo");

    if (perfilSelecionado === "cliente") {
      camposCli.classList.remove("hidden");
      camposBarb.classList.add("hidden");
      if (cargoInput) cargoInput.required = false;
    } else {
      camposCli.classList.add("hidden");
      camposBarb.classList.remove("hidden");
      if (cargoInput) cargoInput.required = true;
    }
  }
}

document.querySelectorAll("#profileSelector .profile-option").forEach((btn) => {
  btn.addEventListener("click", () => {
    perfilSelecionado = btn.dataset.perfil;
    atualizarPerfilUI();
  });
});

window.preencherDemo = function preencherDemo(perfil, email, senha) {
  perfilSelecionado = perfil;
  atualizarPerfilUI();
  document.getElementById("email").value = email;
  document.getElementById("senha").value = senha;
};

function redirecionarPorUsuario(usuario) {
  if (usuario && usuario.tipo === "cliente") {
    window.location.href = "/cliente.html";
  } else {
    window.location.href = "/admin.html";
  }
}

async function checarSessaoExistente() {
  const token = localStorage.getItem("barbearia_token");
  if (!token) return;
  try {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      redirecionarPorUsuario(data.usuario);
    }
  } catch (_) {}
}

if (mode === "login") {
  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erroEl = document.getElementById("authErro");
    const btn = document.getElementById("btnSubmit");
    erroEl.innerHTML = "";
    btn.disabled = true;
    btn.textContent = "Entrando...";

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          perfil: perfilSelecionado,
          email: document.getElementById("email").value.trim(),
          senha: document.getElementById("senha").value,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        erroEl.innerHTML = `<div class="alert-error">${escapeHtml(data.erro || "Falha no login.")}</div>`;
        return;
      }
      localStorage.setItem("barbearia_token", data.token);
      redirecionarPorUsuario(data.usuario);
    } catch (_) {
      erroEl.innerHTML = `<div class="alert-error">Erro de conexão com o servidor.</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Entrar";
    }
  });
}

if (mode === "register") {
  document.getElementById("registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erroEl = document.getElementById("authErro");
    const btn = document.getElementById("btnSubmit");
    erroEl.innerHTML = "";

    const senha = document.getElementById("senha").value;
    const confirmar = document.getElementById("confirmarSenha").value;

    if (senha !== confirmar) {
      erroEl.innerHTML = `<div class="alert-error">As senhas digitadas não conferem.</div>`;
      return;
    }

    const payload = {
      perfil: perfilSelecionado,
      nome: document.getElementById("nome").value.trim(),
      email: document.getElementById("email").value.trim(),
      telefone: document.getElementById("telefone").value.trim(),
      senha,
    };

    if (perfilSelecionado === "cliente") {
      payload.dataNascimento = document.getElementById("dataNascimento").value || null;
      payload.observacoes = document.getElementById("observacoes").value.trim() || null;
    } else {
      payload.cargo = document.getElementById("cargo").value.trim() || "Barbeiro";
      payload.especialidade = document.getElementById("especialidade").value.trim() || null;
    }

    btn.disabled = true;
    btn.textContent = "Criando conta...";

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        erroEl.innerHTML = `<div class="alert-error">${escapeHtml(data.erro || "Não foi possível criar a conta.")}</div>`;
        return;
      }
      localStorage.setItem("barbearia_token", data.token);
      redirecionarPorUsuario(data.usuario);
    } catch (_) {
      erroEl.innerHTML = `<div class="alert-error">Erro de conexão com o servidor.</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = "Criar Conta e Entrar";
    }
  });
}

atualizarPerfilUI();
checarSessaoExistente();
