/* Auto Econ — lógica das telas (funciona no celular e no site) */
const TOKEN_KEY = 'ae_token';
const NOME_KEY = 'ae_nome';

const $ = (s) => document.querySelector(s);
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n, d = 1) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d }));
const dataBR = (iso) => String(iso).slice(0, 10).split('-').reverse().join('/');
const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function api(caminho, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch('/api' + caminho, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const dados = await r.json().catch(() => ({}));
  if (r.status === 401 && document.body.dataset.private) {
    localStorage.removeItem(TOKEN_KEY);
    location.href = 'index.html';
  }
  if (!r.ok) throw new Error(dados.erro || 'Algo deu errado. Tente novamente.');
  return dados;
}

function mensagem(el, tipo, texto) {
  el.className = 'msg ' + tipo;
  el.textContent = texto;
}

function guardarSessao({ token, nome }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(NOME_KEY, nome);
}

/* ---------- estrutura comum das telas internas ---------- */
function montarTelaInterna(ativo, titulo, subtitulo, voltar) {
  if (!localStorage.getItem(TOKEN_KEY)) {
    location.href = 'index.html';
    return false;
  }
  const nome = esc(localStorage.getItem(NOME_KEY) || '');
  document.body.classList.add('app-body');
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<div class="app-shell">
       <header class="app-header">
         <div>
           ${voltar ? `<a class="voltar" href="${voltar}">← Voltar</a><br>` : ''}
           <h1>${titulo}</h1>
           <div class="sub">${subtitulo || 'Olá, ' + nome}</div>
         </div>
         <button class="logout" id="btn-sair">Sair</button>
       </header>
       <main class="app-content" id="conteudo"></main>
     </div>
     <nav class="nav">
       <a href="dashboard.html" class="${ativo === 'dashboard' ? 'ativo' : ''}"><span class="ico">📊</span>Resumo</a>
       <a href="veiculos.html" class="${ativo === 'veiculos' ? 'ativo' : ''}"><span class="ico">🚗</span>Veículos</a>
     </nav>`
  );
  $('#btn-sair').addEventListener('click', async () => {
    try { await api('/logout', { method: 'POST' }); } catch (e) { /* segue para a saída */ }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(NOME_KEY);
    location.href = 'index.html';
  });
  return true;
}

/* ---------- login ---------- */
function paginaLogin() {
  if (localStorage.getItem(TOKEN_KEY)) { location.href = 'veiculos.html'; return; }

  // Heurística #1 de IHC: visibilidade do status no campo de senha
  const toggleBtn = $('#toggle-senha');
  const senhaInput = $('#senha');
  toggleBtn.addEventListener('click', () => {
    const oculto = senhaInput.type === 'password';
    senhaInput.type = oculto ? 'text' : 'password';
    toggleBtn.textContent = oculto ? '🙈' : '👁️';
  });

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const r = await api('/login', { method: 'POST', body: { email: $('#email').value, senha: senhaInput.value } });
      guardarSessao(r);
      location.href = 'veiculos.html';
    } catch (err) {
      mensagem($('#msg'), 'erro', err.message);
      btn.disabled = false;
    }
  });
}

/* ---------- cadastro de conta ---------- */
function paginaCadastro() {
  if (localStorage.getItem(TOKEN_KEY)) { location.href = 'veiculos.html'; return; }

  $('#cadastro-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#msg');
    const senha = $('#senha').value;
    if (senha !== $('#senha2').value) return mensagem(msg, 'erro', 'As senhas não conferem.');
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const r = await api('/cadastro', { method: 'POST', body: { nome: $('#nome').value, email: $('#email').value, senha } });
      guardarSessao(r);
      location.href = 'veiculos.html';
    } catch (err) {
      mensagem(msg, 'erro', err.message);
      btn.disabled = false;
    }
  });
}

/* ---------- lista de veículos + cadastro de veículo ---------- */
async function paginaVeiculos() {
  if (!montarTelaInterna('veiculos', 'Meus veículos')) return;
  $('#conteudo').innerHTML = `
    <div class="card" id="box-form" hidden>
      <form id="veiculo-form">
        <div id="msg" class="msg"></div>
        <div class="form-grid">
          <div class="input-group"><label for="placa">Placa</label><input id="placa" maxlength="8" required placeholder="ABC1D23" autocapitalize="characters"></div>
          <div class="input-group"><label for="marca">Marca</label><input id="marca" required placeholder="Ex.: Fiat"></div>
          <div class="input-group"><label for="modelo">Modelo</label><input id="modelo" required placeholder="Ex.: Uno"></div>
          <div class="input-group"><label for="ano">Ano</label><input id="ano" type="number" min="1950" max="2100" placeholder="2020"></div>
          <div class="input-group"><label for="combustivel">Combustível</label>
            <select id="combustivel"><option>Flex</option><option>Gasolina</option><option>Etanol</option><option>Diesel</option><option>GNV</option><option>Elétrico</option></select></div>
          <div class="input-group"><label for="km">Quilometragem atual</label><input id="km" type="number" min="0" inputmode="numeric" placeholder="0"></div>
        </div>
        <button class="btn-primary" type="submit">Salvar veículo</button>
      </form>
    </div>
    <div class="section-title"><span>Veículos cadastrados</span><button class="btn-secondary" id="btn-novo">＋ Novo veículo</button></div>
    <div id="lista" class="grid cols-2"></div>`;

  $('#btn-novo').addEventListener('click', () => {
    const box = $('#box-form');
    box.hidden = !box.hidden;
    if (!box.hidden) $('#placa').focus();
  });

  $('#veiculo-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/veiculos', {
        method: 'POST',
        body: {
          placa: $('#placa').value,
          marca: $('#marca').value,
          modelo: $('#modelo').value,
          ano: parseInt($('#ano').value) || null,
          combustivel: $('#combustivel').value,
          km_atual: parseInt($('#km').value) || 0,
        },
      });
      e.target.reset();
      $('#box-form').hidden = true;
      carregar();
    } catch (err) {
      mensagem($('#msg'), 'erro', err.message);
    }
  });

  async function carregar() {
    const lista = await api('/veiculos');
    $('#lista').innerHTML = lista.length
      ? lista
          .map(
            (v) => `<a class="card veiculo-card" href="detalhes.html?id=${v.id}">
              <span class="placa">${esc(v.placa)}</span>
              <h3>${esc(v.marca)} ${esc(v.modelo)}</h3>
              <p>${v.ano ? esc(v.ano) + ' · ' : ''}${esc(v.combustivel)} · ${num(v.km_atual, 0)} km</p>
              <div class="linha"><span>Consumo médio</span><strong>${v.consumo_medio ? num(v.consumo_medio, 2) + ' km/l' : '—'}</strong></div>
              <div class="linha"><span>Total gasto</span><strong>${brl(v.total_gasto)}</strong></div>
            </a>`
          )
          .join('')
      : `<div class="card vazio" style="grid-column:1/-1">Nenhum veículo ainda.<br>Toque em <strong>＋ Novo veículo</strong> para cadastrar o primeiro.</div>`;
  }
  carregar();
}

/* ---------- detalhes do veículo + abastecimentos + manutenções ---------- */
const TIPOS_MANUTENCAO = [
  'Troca de óleo',
  'Troca de pastilha de freio dianteira',
  'Troca de lona de freio traseira',
  'Troca de pneu',
];
async function paginaDetalhes() {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) { location.href = 'veiculos.html'; return; }
  if (!montarTelaInterna('veiculos', 'Detalhes', 'Carregando…', 'veiculos.html')) return;

  async function carregar() {
    let v;
    try { v = await api('/veiculos/' + encodeURIComponent(id)); }
    catch (e) { location.href = 'veiculos.html'; return; }

    document.querySelector('.app-header h1').textContent = `${v.marca} ${v.modelo}`;
    document.querySelector('.app-header .sub').textContent = `${v.placa} · ${v.combustivel}${v.ano ? ' · ' + v.ano : ''}`;

    $('#conteudo').innerHTML = `
      <div class="grid stats">
        <div class="card stat"><div class="valor">${num(v.km_atual, 0)}</div><div class="rotulo">km atuais</div></div>
        <div class="card stat"><div class="valor">${v.consumo_medio ? num(v.consumo_medio, 2) : '—'}</div><div class="rotulo">km/l médio</div></div>
        <div class="card stat"><div class="valor">${brl(v.total_gasto)}</div><div class="rotulo">total gasto</div></div>
        <div class="card stat"><div class="valor">${num(v.total_litros, 1)} L</div><div class="rotulo">litros abastecidos</div></div>
      </div>

      <div class="section-title"><span>Novo abastecimento</span></div>
      <div class="card">
        <form id="abast-form">
          <div id="msg" class="msg"></div>
          <div class="form-grid">
            <div class="input-group"><label for="data">Data</label><input id="data" type="date" required value="${hoje()}"></div>
            <div class="input-group"><label for="km">Quilometragem</label><input id="km" type="number" min="0" inputmode="numeric" required value="${v.km_atual}"></div>
            <div class="input-group"><label for="litros">Litros</label><input id="litros" type="number" step="0.01" min="0.01" inputmode="decimal" required placeholder="Ex.: 35,5"></div>
            <div class="input-group"><label for="valor">Valor pago (R$)</label><input id="valor" type="number" step="0.01" min="0.01" inputmode="decimal" required placeholder="Ex.: 210,00"></div>
          </div>
          <button class="btn-primary" type="submit">Registrar abastecimento</button>
        </form>
      </div>

      <div class="section-title"><span>Histórico</span></div>
      <div class="card" id="historico">
        ${
          v.lista_abastecimentos.length
            ? v.lista_abastecimentos
                .map(
                  (a) => `<div class="lista-item">
                    <div><strong>${dataBR(a.data)}</strong><div class="detalhe">${num(a.litros, 2)} L · ${num(a.km, 0)} km · ${brl(a.valor / a.litros)}/L</div></div>
                    <div style="text-align:right"><strong>${brl(a.valor)}</strong><br><button class="btn-danger" data-del="${a.id}">Excluir</button></div>
                  </div>`
                )
                .join('')
            : '<div class="vazio">Nenhum abastecimento registrado ainda.</div>'
        }
      </div>
      <div class="section-title"><span>Registro de manutenção</span></div>
      <div class="card">
        <form id="manut-form">
          <div id="msg-manut" class="msg"></div>
          <div class="form-grid">
            <div class="input-group"><label for="m-tipo">Tipo de manutenção</label>
              <select id="m-tipo" required>
                <option value="">Selecione…</option>
                ${TIPOS_MANUTENCAO.map((t) => `<option>${t}</option>`).join('')}
              </select></div>
            <div class="input-group"><label for="m-data">Data</label><input id="m-data" type="date" required value="${hoje()}"></div>
            <div class="input-group"><label for="m-valor">Valor (R$)</label><input id="m-valor" type="number" step="0.01" min="0" inputmode="decimal" required placeholder="Ex.: 180,00"></div>
            <div class="input-group"><label for="m-obs">Observação</label><input id="m-obs" maxlength="500" placeholder="Opcional"></div>
          </div>
          <button class="btn-primary" type="submit">Registrar manutenção</button>
        </form>
      </div>

      <div class="section-title"><span>Histórico de manutenções</span></div>
      <div class="card">
        ${
          v.lista_manutencoes.length
            ? v.lista_manutencoes
                .map(
                  (m) => `<div class="lista-item">
                    <div><strong>${esc(m.tipo)}</strong><div class="detalhe">${dataBR(m.data)}${m.observacao ? ' · ' + esc(m.observacao) : ''}</div></div>
                    <div style="text-align:right"><strong>${brl(m.valor)}</strong><br><button class="btn-danger" data-del-manut="${m.id}">Excluir</button></div>
                  </div>`
                )
                .join('')
            : '<div class="vazio">Nenhuma manutenção registrada ainda.</div>'
        }
      </div>
      <p style="text-align:center;margin-top:24px"><button class="btn-danger" id="btn-excluir-veiculo">Excluir este veículo</button></p>`;

    $('#abast-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api(`/veiculos/${encodeURIComponent(id)}/abastecimentos`, {
          method: 'POST',
          body: {
            data: $('#data').value,
            km: parseInt($('#km').value),
            litros: parseFloat($('#litros').value),
            valor: parseFloat($('#valor').value),
          },
        });
        carregar();
      } catch (err) {
        mensagem($('#msg'), 'erro', err.message);
      }
    });

    document.querySelectorAll('[data-del]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!confirm('Excluir este abastecimento?')) return;
        await api('/abastecimentos/' + b.dataset.del, { method: 'DELETE' });
        carregar();
      })
    );

    $('#manut-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api(`/veiculos/${encodeURIComponent(id)}/manutencoes`, {
          method: 'POST',
          body: {
            tipo: $('#m-tipo').value,
            data: $('#m-data').value,
            valor: parseFloat($('#m-valor').value),
            observacao: $('#m-obs').value,
          },
        });
        carregar();
      } catch (err) {
        mensagem($('#msg-manut'), 'erro', err.message);
      }
    });

    document.querySelectorAll('[data-del-manut]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!confirm('Excluir este registro de manutenção?')) return;
        await api('/manutencoes/' + b.dataset.delManut, { method: 'DELETE' });
        carregar();
      })
    );

    $('#btn-excluir-veiculo').addEventListener('click', async () => {
      if (!confirm('Excluir o veículo e todos os abastecimentos dele? Isso não pode ser desfeito.')) return;
      await api('/veiculos/' + encodeURIComponent(id), { method: 'DELETE' });
      location.href = 'veiculos.html';
    });
  }
  carregar();
}

/* ---------- dashboard ---------- */
async function paginaDashboard() {
  if (!montarTelaInterna('dashboard', 'Resumo')) return;
  const d = await api('/dashboard');
  const maxMes = Math.max(...d.mensal.map((m) => m.total), 1);

  $('#conteudo').innerHTML = `
    <div class="grid stats">
      <div class="card stat"><div class="valor">${d.total_veiculos}</div><div class="rotulo">veículos</div></div>
      <div class="card stat"><div class="valor">${brl(d.total_gasto)}</div><div class="rotulo">gasto total</div></div>
      <div class="card stat"><div class="valor">${num(d.total_litros, 1)} L</div><div class="rotulo">litros</div></div>
      <div class="card stat"><div class="valor">${d.consumo_medio ? num(d.consumo_medio, 2) : '—'}</div><div class="rotulo">km/l médio</div></div>
    </div>

    <div class="section-title"><span>Gasto por mês</span></div>
    <div class="card">
      ${
        d.mensal.length
          ? `<div class="barras">${d.mensal
              .map((m) => {
                const [ano, mes] = m.mes.split('-');
                return `<div class="barra"><span class="val">${num(m.total, 0)}</span><div class="col" style="height:${Math.round((m.total / maxMes) * 100)}%"></div><span class="mes">${mes}/${ano.slice(2)}</span></div>`;
              })
              .join('')}</div>`
          : '<div class="vazio">Registre abastecimentos para ver o gráfico.</div>'
      }
    </div>

    <div class="grid cols-2">
      <div>
        <div class="section-title"><span>Por veículo</span></div>
        <div class="card">
          ${
            d.por_veiculo.length
              ? d.por_veiculo
                  .map(
                    (v) => `<a class="lista-item" style="text-decoration:none;color:inherit" href="detalhes.html?id=${v.id}">
                      <div><strong>${esc(v.modelo)}</strong><div class="detalhe">${esc(v.placa)} · ${v.consumo_medio ? num(v.consumo_medio, 2) + ' km/l' : 'sem média ainda'}</div></div>
                      <strong>${brl(v.total_gasto)}</strong></a>`
                  )
                  .join('')
              : '<div class="vazio">Nenhum veículo cadastrado.</div>'
          }
        </div>
      </div>
      <div>
        <div class="section-title"><span>Últimos abastecimentos</span></div>
        <div class="card">
          ${
            d.recentes.length
              ? d.recentes
                  .map(
                    (a) => `<div class="lista-item"><div><strong>${esc(a.modelo)}</strong><div class="detalhe">${dataBR(a.data)} · ${num(a.litros, 2)} L</div></div><strong>${brl(a.valor)}</strong></div>`
                  )
                  .join('')
              : '<div class="vazio">Nada por aqui ainda.</div>'
          }
        </div>
      </div>
    </div>`;
}

/* ---------- roteamento por página ---------- */
const paginas = {
  login: paginaLogin,
  cadastro: paginaCadastro,
  veiculos: paginaVeiculos,
  detalhes: paginaDetalhes,
  dashboard: paginaDashboard,
};
document.addEventListener('DOMContentLoaded', () => {
  const fn = paginas[document.body.dataset.page];
  if (fn) fn();
});
