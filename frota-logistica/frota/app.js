/* =========================================================
   Controle de Frota Logística – Tema 6
   Recursos MockAPI: veiculos e entregas
   ========================================================= */

/* >>> COLE AQUI a URL base do seu projeto no MockAPI (sem barra no final).
   Ex.: "https://665f1234abcd.mockapi.io/api/v1"
   Se ficar vazio, o sistema usa um mock local (localStorage) para testes. */
const API_URL = "";

const INTERVALO_MS = 5000; // atualização "em tempo real"

/* ---------------- Camada de dados ---------------- */
const SEED = {
  veiculos: [
    { id: "1", placa: "ABC-1D23", modelo: "Mercedes Accelo 815", motorista: "Carlos Silva", status: "Em Trânsito" },
    { id: "2", placa: "FRT-4B56", modelo: "VW Delivery Express", motorista: "Marina Souza", status: "Disponível" },
    { id: "3", placa: "XYZ-9K87", modelo: "Iveco Daily 35", motorista: "João Pereira", status: "Manutenção" },
  ],
  entregas: [
    { id: "1", veiculoId: "1", destino: "Campinas/SP", valor_carga: 18500, prazo: diasA(2) },
    { id: "2", veiculoId: "2", destino: "Belo Horizonte/MG", valor_carga: 42300.5, prazo: diasA(-1) },
  ],
};

function diasA(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

const usandoMock = !API_URL;

const api = {
  async listar(recurso) {
    if (usandoMock) return lerLocal(recurso);
    return requisitar(`${API_URL}/${recurso}`);
  },
  async criar(recurso, dados) {
    if (usandoMock) {
      const lista = lerLocal(recurso);
      const item = { ...dados, id: String(Date.now()) };
      lista.push(item);
      gravarLocal(recurso, lista);
      return item;
    }
    return requisitar(`${API_URL}/${recurso}`, "POST", dados);
  },
  async atualizar(recurso, id, dados) {
    if (usandoMock) {
      const lista = lerLocal(recurso).map((i) => (i.id === id ? { ...i, ...dados } : i));
      gravarLocal(recurso, lista);
      return dados;
    }
    return requisitar(`${API_URL}/${recurso}/${id}`, "PUT", dados);
  },
  async remover(recurso, id) {
    if (usandoMock) {
      gravarLocal(recurso, lerLocal(recurso).filter((i) => i.id !== id));
      return;
    }
    return requisitar(`${API_URL}/${recurso}/${id}`, "DELETE");
  },
};

async function requisitar(url, metodo = "GET", corpo) {
  const opcoes = { method: metodo, headers: {} };
  if (corpo !== undefined) {
    opcoes.headers["Content-Type"] = "application/json";
    opcoes.body = JSON.stringify(corpo);
  }
  const resp = await fetch(url, opcoes);
  if (!resp.ok) throw new Error(`Erro ${resp.status} em ${metodo} ${url}`);
  return resp.json();
}

function lerLocal(recurso) {
  const bruto = localStorage.getItem("frota_" + recurso);
  if (bruto) return JSON.parse(bruto);
  gravarLocal(recurso, SEED[recurso]);
  return JSON.parse(JSON.stringify(SEED[recurso]));
}
function gravarLocal(recurso, lista) {
  localStorage.setItem("frota_" + recurso, JSON.stringify(lista));
}

/* ---------------- Estado ---------------- */
let veiculos = [];
let entregas = [];
let filtroStatus = "Todos";
let pausado = false;
let timer = null;

/* ---------------- Utilidades ---------------- */
const $ = (id) => document.getElementById(id);

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function esc(txt) {
  const d = document.createElement("div");
  d.textContent = String(txt ?? "");
  return d.innerHTML;
}

function classeStatus(status) {
  if (status === "Manutenção") return "erro"; // regra: Manutenção => .erro
  if (status === "Em Trânsito") return "em-transito";
  return "disponivel";
}

function formatarData(iso) {
  if (!iso) return "—";
  const [a, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function atrasada(iso) {
  return String(iso).slice(0, 10) < diasA(0);
}

function mostrarAlerta(msg) {
  const el = $("alerta");
  if (!msg) return el.classList.add("oculto");
  el.textContent = msg;
  el.classList.remove("oculto");
}

/* ---------------- Renderização ---------------- */
function renderResumo() {
  const cont = (s) => veiculos.filter((v) => v.status === s).length;
  $("kpiTotal").textContent = veiculos.length;
  $("kpiTransito").textContent = cont("Em Trânsito");
  $("kpiDisp").textContent = cont("Disponível");
  $("kpiManut").textContent = cont("Manutenção");
  $("kpiEntregas").textContent = entregas.length;
  $("kpiValor").textContent = moeda.format(entregas.reduce((t, e) => t + Number(e.valor_carga || 0), 0));
}

function renderVeiculos() {
  const lista = $("listaVeiculos");
  const visiveis = veiculos.filter((v) => filtroStatus === "Todos" || v.status === filtroStatus);

  if (!visiveis.length) {
    lista.innerHTML = '<p class="vazio">Nenhum veículo encontrado.</p>';
    return;
  }

  lista.innerHTML = visiveis
    .map(
      (v) => `
    <article class="card ${classeStatus(v.status)}">
      <div class="card-topo">
        <span class="placa">${esc(v.placa)}</span>
        <span class="badge">${esc(v.status)}</span>
      </div>
      <div class="modelo">${esc(v.modelo)}</div>
      <div class="motorista">Motorista: ${esc(v.motorista)}</div>
      <div class="card-acoes">
        <select data-acao="status" data-id="${esc(v.id)}" aria-label="Alterar status">
          ${["Disponível", "Em Trânsito", "Manutenção"]
            .map((s) => `<option ${s === v.status ? "selected" : ""}>${s}</option>`)
            .join("")}
        </select>
        <button class="btn btn-sec btn-peq" data-acao="editar-veiculo" data-id="${esc(v.id)}" type="button">Editar</button>
        <button class="btn btn-perigo btn-peq" data-acao="excluir-veiculo" data-id="${esc(v.id)}" type="button">Excluir</button>
      </div>
    </article>`
    )
    .join("");
}

function renderEntregas() {
  const lista = $("listaEntregas");
  if (!entregas.length) {
    lista.innerHTML = '<p class="vazio">Nenhuma entrega registrada.</p>';
    return;
  }

  lista.innerHTML = entregas
    .map((e) => {
      const v = veiculos.find((x) => String(x.id) === String(e.veiculoId));
      const ref = v ? `${v.placa} · ${v.modelo}` : `Veículo #${e.veiculoId} (não encontrado)`;
      return `
    <article class="card">
      <div class="card-topo">
        <span class="valor">${moeda.format(Number(e.valor_carga || 0))}</span>
        <span class="veiculo-ref">${esc(ref)}</span>
      </div>
      <div class="card-acoes">
        <button class="btn btn-sec btn-peq" data-acao="editar-entrega" data-id="${esc(e.id)}" type="button">Editar</button>
        <button class="btn btn-perigo btn-peq" data-acao="excluir-entrega" data-id="${esc(e.id)}" type="button">Excluir</button>
      </div>
      <div class="card-rodape">
        <span class="destino">${esc(e.destino)}</span>
        <span class="prazo ${atrasada(e.prazo) ? "atrasado" : ""}">${formatarData(e.prazo)}${atrasada(e.prazo) ? " (atrasada)" : ""}</span>
      </div>
    </article>`;
    })
    .join("");
}

function renderSelectVeiculos() {
  const sel = $("entregaVeiculo");
  const atual = sel.value;
  sel.innerHTML = veiculos.length
    ? veiculos.map((v) => `<option value="${esc(v.id)}">${esc(v.placa)} – ${esc(v.modelo)}</option>`).join("")
    : '<option value="">Cadastre um veículo primeiro</option>';
  if (atual) sel.value = atual;
}

function renderTudo() {
  renderResumo();
  renderVeiculos();
  renderEntregas();
  renderSelectVeiculos();
}

/* ---------------- Carga de dados / tempo real ---------------- */
async function carregar() {
  try {
    [veiculos, entregas] = await Promise.all([api.listar("veiculos"), api.listar("entregas")]);
    $("indicador").className = "led on";
    mostrarAlerta("");
    // não re-renderiza a lista enquanto o usuário mexe em um <select> de status
    if (document.activeElement?.dataset?.acao !== "status") renderTudo();
  } catch (err) {
    $("indicador").className = "led off";
    mostrarAlerta("Falha ao comunicar com a API: " + err.message);
  }
}

function iniciarPolling() {
  clearInterval(timer);
  timer = setInterval(() => !pausado && carregar(), INTERVALO_MS);
}

/* ---------------- Formulário de veículos ---------------- */
const PLACA_REGEX = /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/;

function limparFormVeiculo() {
  $("formVeiculo").reset();
  $("veiculoId").value = "";
  $("btnSalvarVeiculo").textContent = "Cadastrar veículo";
  $("btnCancelarVeiculo").classList.add("oculto");
}

$("placa").addEventListener("input", (e) => (e.target.value = e.target.value.toUpperCase()));

$("formVeiculo").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const placa = $("placa").value.trim().toUpperCase();
  if (!PLACA_REGEX.test(placa)) {
    return mostrarAlerta("Placa inválida. Use o formato ABC-1234 ou ABC-1D23.");
  }
  const dados = {
    placa,
    modelo: $("modelo").value.trim(),
    motorista: $("motorista").value.trim(),
    status: $("status").value,
  };
  const id = $("veiculoId").value;
  try {
    if (id) await api.atualizar("veiculos", id, dados);
    else await api.criar("veiculos", dados);
    limparFormVeiculo();
    await carregar();
  } catch (err) {
    mostrarAlerta("Não foi possível salvar o veículo: " + err.message);
  }
});
$("btnCancelarVeiculo").addEventListener("click", limparFormVeiculo);

/* ---------------- Formulário de entregas ---------------- */
function limparFormEntrega() {
  $("formEntrega").reset();
  $("entregaId").value = "";
  $("btnSalvarEntrega").textContent = "Registrar entrega";
  $("btnCancelarEntrega").classList.add("oculto");
}

$("formEntrega").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (!$("entregaVeiculo").value) return mostrarAlerta("Cadastre um veículo antes de registrar uma entrega.");
  const dados = {
    veiculoId: $("entregaVeiculo").value,
    destino: $("destino").value.trim(),
    valor_carga: Number($("valorCarga").value),
    prazo: $("prazo").value,
  };
  const id = $("entregaId").value;
  try {
    if (id) await api.atualizar("entregas", id, dados);
    else await api.criar("entregas", dados);
    limparFormEntrega();
    await carregar();
  } catch (err) {
    mostrarAlerta("Não foi possível salvar a entrega: " + err.message);
  }
});
$("btnCancelarEntrega").addEventListener("click", limparFormEntrega);

/* ---------------- Ações nos cards (delegação de eventos) ---------------- */
document.addEventListener("click", async (ev) => {
  const alvo = ev.target.closest("[data-acao]");
  if (!alvo || alvo.tagName === "SELECT") return;
  const { acao, id } = alvo.dataset;

  try {
    if (acao === "editar-veiculo") {
      const v = veiculos.find((x) => String(x.id) === id);
      $("veiculoId").value = v.id;
      $("placa").value = v.placa;
      $("modelo").value = v.modelo;
      $("motorista").value = v.motorista;
      $("status").value = v.status;
      $("btnSalvarVeiculo").textContent = "Salvar alterações";
      $("btnCancelarVeiculo").classList.remove("oculto");
      $("placa").focus();
    } else if (acao === "excluir-veiculo") {
      const qtd = entregas.filter((e) => String(e.veiculoId) === id).length;
      const aviso = qtd ? ` Ele possui ${qtd} entrega(s) vinculada(s).` : "";
      if (!confirm("Excluir este veículo?" + aviso)) return;
      await api.remover("veiculos", id);
      await carregar();
    } else if (acao === "editar-entrega") {
      const e = entregas.find((x) => String(x.id) === id);
      $("entregaId").value = e.id;
      $("entregaVeiculo").value = e.veiculoId;
      $("destino").value = e.destino;
      $("valorCarga").value = e.valor_carga;
      $("prazo").value = String(e.prazo).slice(0, 10);
      $("btnSalvarEntrega").textContent = "Salvar alterações";
      $("btnCancelarEntrega").classList.remove("oculto");
      $("destino").focus();
    } else if (acao === "excluir-entrega") {
      if (!confirm("Excluir esta entrega?")) return;
      await api.remover("entregas", id);
      await carregar();
    }
  } catch (err) {
    mostrarAlerta("Operação falhou: " + err.message);
  }
});

// Troca rápida de status direto no card
document.addEventListener("change", async (ev) => {
  const sel = ev.target;
  if (sel.dataset?.acao !== "status") return;
  const v = veiculos.find((x) => String(x.id) === sel.dataset.id);
  try {
    await api.atualizar("veiculos", v.id, { ...v, status: sel.value });
    sel.blur();
    await carregar();
  } catch (err) {
    mostrarAlerta("Não foi possível alterar o status: " + err.message);
  }
});

/* ---------------- Filtros, pausa e relógio ---------------- */
document.querySelector(".filtros").addEventListener("click", (ev) => {
  const chip = ev.target.closest(".chip");
  if (!chip) return;
  filtroStatus = chip.dataset.filtro;
  document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("ativo", c === chip));
  renderVeiculos();
});

$("btnPausar").addEventListener("click", () => {
  pausado = !pausado;
  $("btnPausar").textContent = pausado ? "Retomar" : "Pausar";
  $("indicador").className = pausado ? "led" : "led on";
});

setInterval(() => ($("relogio").textContent = new Date().toLocaleTimeString("pt-BR")), 1000);

/* ---------------- Inicialização ---------------- */
$("modo").textContent = usandoMock ? "Modo local (sem MockAPI)" : "MockAPI conectada";
carregar();
iniciarPolling();
