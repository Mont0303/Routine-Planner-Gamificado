/* ============================================================
   ROUTINE PLANNER — script.js
   Lógica principal: tarefas, XP, metas, persistência
   ============================================================ */

'use strict';

// ============================================================
// CONSTANTES E CONFIGURAÇÃO
// ============================================================

/** XP ganho por categoria ao concluir tarefa */
const XP_POR_CATEGORIA = {
  estudo:    15,
  academia:  20,
  cs2:        5,
  faculdade: 10,
  descanso:   2
};

/** Tabela de níveis: nível → XP mínimo */
const NIVEIS = [
  { nivel: 1,  xp: 0    },
  { nivel: 2,  xp: 100  },
  { nivel: 3,  xp: 250  },
  { nivel: 4,  xp: 450  },
  { nivel: 5,  xp: 700  },
  { nivel: 6,  xp: 1000 },
  { nivel: 7,  xp: 1400 },
  { nivel: 8,  xp: 1900 },
  { nivel: 9,  xp: 2500 },
  { nivel: 10, xp: 3200 }
];

/** Nomes dos dias para exibição */
const NOMES_DIAS = {
  segunda: 'Segunda-feira',
  terca:   'Terça-feira',
  quarta:  'Quarta-feira',
  quinta:  'Quinta-feira',
  sexta:   'Sexta-feira',
  sabado:  'Sábado',
  domingo: 'Domingo'
};

/** Ícone e rótulo por categoria */
const CAT_INFO = {
  estudo:    { icon: '[EDU]', label: 'Estudo' },
  academia:  { icon: '[GYM]', label: 'Academia' },
  cs2:       { icon: '[FPS]', label: 'CS2' },
  faculdade: { icon: '[UNI]', label: 'Faculdade' },
  descanso:  { icon: '[RST]', label: 'Descanso' }
};

// ============================================================
// ESTADO DA APLICAÇÃO
// ============================================================

/** Lista de tarefas (objetos Tarefa) */
let tarefas = [];

/** XP total acumulado pelo usuário */
let xpTotal = 0;

/** Metas semanais definidas pelo usuário */
let metas = {
  estudo:   { label: '[EDU] Horas de Estudo',   meta: 20, unidade: 'h' },
  academia: { label: '[GYM] Treinos Academia',   meta: 5,  unidade: 'x' },
  cs2:      { label: '[FPS] Horas de CS2',       meta: 10, unidade: 'h' }
};

/** Dia atualmente selecionado no cronograma */
let diaAtivo = 'segunda';

/** ID da tarefa sendo editada (null = nova tarefa) */
let editandoId = null;

/** Categoria selecionada no formulário */
let categoriaSelecionada = 'estudo';

/** Próximo ID único para tarefas */
let proximoId = 1;

// ============================================================
// FUNÇÕES DE PERSISTÊNCIA (localStorage)
// ============================================================

/** Salva todos os dados no localStorage */
function salvarDados() {
  localStorage.setItem('rp_tarefas',    JSON.stringify(tarefas));
  localStorage.setItem('rp_xp',         JSON.stringify(xpTotal));
  localStorage.setItem('rp_metas',      JSON.stringify(metas));
  localStorage.setItem('rp_proximo_id', JSON.stringify(proximoId));
}

/** Carrega dados do localStorage (chamado na inicialização) */
function carregarDados() {
  const t  = localStorage.getItem('rp_tarefas');
  const xp = localStorage.getItem('rp_xp');
  const m  = localStorage.getItem('rp_metas');
  const id = localStorage.getItem('rp_proximo_id');

  if (t)  tarefas    = JSON.parse(t);
  if (xp) xpTotal    = JSON.parse(xp);
  if (m)  metas      = JSON.parse(m);
  if (id) proximoId  = JSON.parse(id);
}

// ============================================================
// FUNÇÕES DE TAREFAS
// ============================================================

/**
 * Adiciona uma nova tarefa à lista.
 * @param {object} dados - Dados da tarefa
 */
function adicionarTarefa(dados) {
  const tarefa = {
    id:        proximoId++,
    dia:       dados.dia,
    inicio:    dados.inicio,
    fim:       dados.fim,
    titulo:    dados.titulo.trim(),
    categoria: dados.categoria,
    concluida: false
  };
  tarefas.push(tarefa);
  salvarDados();
  renderizarCronograma();
  atualizarProgresso();
  mostrarToast(`[OK] "${tarefa.titulo}" adicionada!`);
}

/**
 * Edita uma tarefa existente pelo ID.
 * @param {number} id   - ID da tarefa
 * @param {object} dados - Novos dados
 */
function editarTarefa(id, dados) {
  const idx = tarefas.findIndex(t => t.id === id);
  if (idx === -1) return;
  const t = tarefas[idx];
  tarefas[idx] = {
    ...t,
    titulo:    dados.titulo.trim(),
    inicio:    dados.inicio,
    fim:       dados.fim,
    categoria: dados.categoria,
    dia:       dados.dia
  };
  salvarDados();
  renderizarCronograma();
  atualizarProgresso();
  mostrarToast(`✏️ Tarefa atualizada!`);
}

/**
 * Remove uma tarefa pelo ID.
 * @param {number} id
 */
function removerTarefa(id) {
  const t = tarefas.find(x => x.id === id);
  tarefas = tarefas.filter(x => x.id !== id);
  salvarDados();
  renderizarCronograma();
  atualizarProgresso();
  if (t) mostrarToast(`🗑️ "${t.titulo}" removida.`);
}

/**
 * Alterna o estado de conclusão de uma tarefa.
 * Concluir dá XP; desmarcar remove o XP.
 * @param {number} id
 */
function marcarConcluida(id) {
  const idx = tarefas.findIndex(t => t.id === id);
  if (idx === -1) return;

  const tarefa = tarefas[idx];
  tarefa.concluida = !tarefa.concluida;

  // Adiciona ou remove XP conforme estado
  const xp = XP_POR_CATEGORIA[tarefa.categoria] || 0;
  if (tarefa.concluida) {
    xpTotal += xp;
    mostrarToast(`⭐ +${xp} XP — "${tarefa.titulo}" concluída!`);
  } else {
    xpTotal = Math.max(0, xpTotal - xp);
    mostrarToast(`↩️ "${tarefa.titulo}" desmarcada.`);
  }

  salvarDados();
  renderizarCronograma();
  atualizarProgresso();
  atualizarXP();
}

/**
 * Reseta o estado da semana, desmarcando todas as tarefas.
 */
function resetarSemana() {
  const confirmar = confirm("Tem certeza que deseja resetar a semana?\nIsso vai desmarcar todas as tarefas.");

  if (!confirmar) return;

  // Desmarca todas as tarefas
  tarefas.forEach(t => {
    t.concluida = false;
  });

  salvarDados();
  renderizarCronograma();
  atualizarProgresso();
  atualizarXP();

  mostrarToast("Semana resetada com sucesso.");
}

// ============================================================
// FUNÇÕES DE XP E NÍVEL
// ============================================================

/**
 * Calcula o nível atual com base no XP total.
 * @returns {{ nivel: number, xpAtual: number, xpProximo: number, pct: number }}
 */
function calcularNivel() {
  let nivelAtual = NIVEIS[0];
  let nivelProx  = NIVEIS[1] || { nivel: 11, xp: 9999 };

  for (let i = 0; i < NIVEIS.length; i++) {
    if (xpTotal >= NIVEIS[i].xp) {
      nivelAtual = NIVEIS[i];
      nivelProx  = NIVEIS[i + 1] || { nivel: nivelAtual.nivel + 1, xp: nivelAtual.xp + 1000 };
    }
  }

  const diff    = nivelProx.xp - nivelAtual.xp;
  const progresso = xpTotal - nivelAtual.xp;
  const pct     = Math.min(100, Math.round((progresso / diff) * 100));

  return {
    nivel:      nivelAtual.nivel,
    xpProximo:  nivelProx.xp - xpTotal,
    pct
  };
}

/** Atualiza o header com nível e barra de XP */
function atualizarXP() {
  const { nivel, xpProximo, pct } = calcularNivel();
  document.getElementById('xp-total').textContent  = `${xpTotal} XP`;
  document.getElementById('level-num').textContent = nivel;
  document.getElementById('xp-bar').style.width    = `${pct}%`;
  document.getElementById('xp-next').textContent   =
    xpProximo <= 0 ? 'Nível máximo!' : `${xpProximo} XP para o próximo nível`;

  // Resumo semanal
  document.getElementById('total-xp').textContent =
    tarefas.filter(t => t.concluida).reduce((acc, t) => acc + (XP_POR_CATEGORIA[t.categoria] || 0), 0);
}

// ============================================================
// FUNÇÕES DE PROGRESSO
// ============================================================

/** Atualiza barras de progresso diária e semanal */
function atualizarProgresso() {
  // --- Progresso do dia ativo ---
  const dodia    = tarefas.filter(t => t.dia === diaAtivo);
  const concluidas = dodia.filter(t => t.concluida).length;
  const total    = dodia.length;
  const pctDia   = total === 0 ? 0 : Math.round((concluidas / total) * 100);

  document.getElementById('daily-progress-fill').style.width  = `${pctDia}%`;
  document.getElementById('daily-progress-label').textContent =
    total === 0 ? '—' : `${concluidas}/${total} (${pctDia}%)`;

  // --- Resumo semanal ---
  document.getElementById('total-done').textContent = tarefas.filter(t => t.concluida).length;

  // Conta dias com pelo menos uma tarefa concluída
  const diasAtivos = new Set(tarefas.filter(t => t.concluida).map(t => t.dia)).size;
  document.getElementById('streak-count').textContent = diasAtivos;

  // --- Metas ---
  renderizarMetas();

  // Atualiza XP também
  atualizarXP();
}

// ============================================================
// FUNÇÕES DE METAS
// ============================================================

/**
 * Calcula o progresso de cada meta com base nas tarefas concluídas.
 * Estudo e CS2: em horas (soma de duração das tarefas concluídas).
 * Academia: contagem de tarefas concluídas.
 */
function calcularProgressoMeta(cat) {
  const concluidas = tarefas.filter(t => t.categoria === cat && t.concluida);
  if (cat === 'academia') return concluidas.length;

  // Calcula horas somando duração de cada tarefa
  return concluidas.reduce((acc, t) => {
    const [h1, m1] = t.inicio.split(':').map(Number);
    const [h2, m2] = t.fim.split(':').map(Number);
    const mins = (h2 * 60 + m2) - (h1 * 60 + m1);
    return acc + Math.max(0, mins / 60);
  }, 0);
}

/** Renderiza os cards de metas */
function renderizarMetas() {
  const grid = document.getElementById('goals-grid');
  grid.innerHTML = '';

  const configs = [
    { cat: 'estudo',   cor: 'var(--estudo)',   fmt: v => `${v.toFixed(1)}h` },
    { cat: 'academia', cor: 'var(--academia)', fmt: v => `${Math.round(v)}x` },
    { cat: 'cs2',      cor: 'var(--cs2)',      fmt: v => `${v.toFixed(1)}h` }
  ];

  configs.forEach(({ cat, cor, fmt }) => {
    const info    = metas[cat];
    const atual   = calcularProgressoMeta(cat);
    const meta    = info.meta;
    const pct     = meta === 0 ? 0 : Math.min(100, Math.round((atual / meta) * 100));

    const card = document.createElement('div');
    card.className = 'goal-card';
    card.style.setProperty('--cat-color', cor);
    card.innerHTML = `
      <div class="goal-top">
        <span class="goal-label">${info.label}</span>
        <span class="goal-nums">
          <span>${fmt(atual)}</span> / ${fmt(meta)} &nbsp; ${pct}%
        </span>
      </div>
      <div class="goal-bar-wrap">
        <div class="goal-bar-fill" style="width: ${pct}%"></div>
      </div>
    `;
    grid.appendChild(card);
  });
}

// ============================================================
// FUNÇÕES DE RENDERIZAÇÃO DO CRONOGRAMA
// ============================================================

/**
 * Renderiza a lista de tarefas do dia ativo.
 * Ordena por horário de início.
 */
function renderizarCronograma() {
  const lista = document.getElementById('task-list');
  const empty = document.getElementById('empty-state');
  lista.innerHTML = '';

  // Filtra e ordena pelo horário
  const dodia = tarefas
    .filter(t => t.dia === diaAtivo)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

  if (dodia.length === 0) {
    empty.classList.add('show');
    return;
  }
  empty.classList.remove('show');

  dodia.forEach(tarefa => {
    const card = criarCardTarefa(tarefa);
    lista.appendChild(card);
  });
}

/**
 * Cria o elemento HTML de uma tarefa.
 * @param {object} tarefa
 * @returns {HTMLElement}
 */
function criarCardTarefa(tarefa) {
  const xp   = XP_POR_CATEGORIA[tarefa.categoria] || 0;
  const info = CAT_INFO[tarefa.categoria] || { icon: '📌', label: tarefa.categoria };

  const card = document.createElement('div');
  card.className = `task-card cat-${tarefa.categoria} ${tarefa.concluida ? 'concluida' : ''}`;
  card.dataset.id = tarefa.id;

  card.innerHTML = `
    <div class="task-color-bar"></div>
    <div class="task-time">
      <span class="task-time-start">${tarefa.inicio}</span>
      <span class="task-time-sep">↓</span>
      <span class="task-time-end">${tarefa.fim}</span>
    </div>
    <div class="task-body">
      <span class="task-titulo">${escapeHtml(tarefa.titulo)}</span>
      <div class="task-meta">
        <span class="task-cat-badge">${info.icon} ${info.label}</span>
        <span class="task-xp-badge">+${xp} XP</span>
      </div>
    </div>
    <div class="task-actions">
      <button class="task-btn edit-btn"    title="Editar"  data-id="${tarefa.id}">✏️</button>
      <button class="task-btn complete-btn" title="Concluir" data-id="${tarefa.id}">✔</button>
      <button class="task-btn delete-btn"  title="Remover" data-id="${tarefa.id}">✕</button>
    </div>
  `;

  // Eventos dos botões do card
  card.querySelector('.complete-btn').addEventListener('click', () => marcarConcluida(tarefa.id));
  card.querySelector('.edit-btn').addEventListener('click',    () => abrirModalEdicao(tarefa.id));
  card.querySelector('.delete-btn').addEventListener('click',  () => {
    if (confirm(`Remover "${tarefa.titulo}"?`)) removerTarefa(tarefa.id);
  });

  return card;
}

// ============================================================
// MODAL: ADICIONAR / EDITAR TAREFA
// ============================================================

/** Abre o modal para adicionar nova tarefa */
function abrirModalNovaTarefa() {
  editandoId = null;
  document.getElementById('modal-title').textContent = 'Nova Tarefa';
  document.getElementById('input-titulo').value = '';
  document.getElementById('input-inicio').value = '07:00';
  document.getElementById('input-fim').value    = '08:00';
  document.getElementById('input-dia').value    = diaAtivo;
  selecionarCategoria('estudo');
  abrirModal('modal-overlay');
}

/** Abre o modal preenchido com dados de uma tarefa existente */
function abrirModalEdicao(id) {
  const t = tarefas.find(x => x.id === id);
  if (!t) return;
  editandoId = id;
  document.getElementById('modal-title').textContent = 'Editar Tarefa';
  document.getElementById('input-titulo').value = t.titulo;
  document.getElementById('input-inicio').value = t.inicio;
  document.getElementById('input-fim').value    = t.fim;
  document.getElementById('input-dia').value    = t.dia;
  selecionarCategoria(t.categoria);
  abrirModal('modal-overlay');
}

/** Abre um modal pelo ID do overlay */
function abrirModal(id) {
  document.getElementById(id).classList.add('show');
}

/** Fecha um modal pelo ID do overlay */
function fecharModal(id) {
  document.getElementById(id).classList.remove('show');
}

/** Seleciona categoria no picker do formulário */
function selecionarCategoria(cat) {
  categoriaSelecionada = cat;
  document.querySelectorAll('.cat-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.cat === cat);
  });
}

/** Salva os dados do formulário (nova tarefa ou edição) */
function salvarFormulario() {
  const titulo = document.getElementById('input-titulo').value.trim();
  const inicio = document.getElementById('input-inicio').value;
  const fim    = document.getElementById('input-fim').value;
  const dia    = document.getElementById('input-dia').value;

  if (!titulo) { alert('Informe o título da tarefa.'); return; }
  if (!inicio || !fim) { alert('Informe os horários.'); return; }
  if (inicio >= fim) { alert('O horário de início deve ser anterior ao fim.'); return; }

  const dados = { titulo, inicio, fim, dia, categoria: categoriaSelecionada };

  if (editandoId !== null) {
    editarTarefa(editandoId, dados);
  } else {
    adicionarTarefa(dados);
  }

  fecharModal('modal-overlay');
}

// ============================================================
// MODAL: METAS
// ============================================================

/** Abre o modal de edição de metas com os valores atuais */
function abrirModalMetas() {
  document.getElementById('goal-estudo').value   = metas.estudo.meta;
  document.getElementById('goal-academia').value = metas.academia.meta;
  document.getElementById('goal-cs2').value      = metas.cs2.meta;
  abrirModal('modal-goals-overlay');
}

/** Salva as metas do formulário */
function salvarMetas() {
  const estudo   = parseInt(document.getElementById('goal-estudo').value,   10) || 0;
  const academia = parseInt(document.getElementById('goal-academia').value, 10) || 0;
  const cs2      = parseInt(document.getElementById('goal-cs2').value,      10) || 0;

  metas.estudo.meta   = estudo;
  metas.academia.meta = academia;
  metas.cs2.meta      = cs2;

  salvarDados();
  renderizarMetas();
  fecharModal('modal-goals-overlay');
  mostrarToast('🎯 Metas atualizadas!');
}

// ============================================================
// TOAST
// ============================================================

let toastTimer = null;

/** Exibe um toast temporário na tela */
function mostrarToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// ============================================================
// UTILITÁRIOS
// ============================================================

/** Escapa HTML para evitar XSS */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================
// INICIALIZAÇÃO E EVENT LISTENERS
// ============================================================

/** Inicializa a aplicação */
function init() {
  carregarDados();
  renderizarCronograma();
  atualizarProgresso();
  atualizarXP();

  // --- Seletor de dia ---
  document.querySelectorAll('.day-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.day-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      diaAtivo = btn.dataset.day;
      document.getElementById('schedule-day-name').textContent = NOMES_DIAS[diaAtivo];
      document.getElementById('input-dia').value = diaAtivo;
      renderizarCronograma();
      atualizarProgresso();
    });
  });

  // --- Botão adicionar tarefa ---
  document.getElementById('btn-add-task').addEventListener('click', abrirModalNovaTarefa);

  // --- Botão resetar semana ---
  document.getElementById('btn-reset-week').addEventListener('click', resetarSemana);

  // --- Modal tarefa: salvar ---
  document.getElementById('btn-save').addEventListener('click', salvarFormulario);

  // --- Modal tarefa: fechar / cancelar ---
  document.getElementById('modal-close').addEventListener('click',  () => fecharModal('modal-overlay'));
  document.getElementById('btn-cancel').addEventListener('click',   () => fecharModal('modal-overlay'));
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) fecharModal('modal-overlay');
  });

  // --- Category picker ---
  document.querySelectorAll('.cat-btn').forEach(btn => {
    btn.addEventListener('click', () => selecionarCategoria(btn.dataset.cat));
  });

  // --- Modal metas ---
  document.getElementById('btn-edit-goals').addEventListener('click', abrirModalMetas);
  document.getElementById('btn-goals-save').addEventListener('click', salvarMetas);
  document.getElementById('modal-goals-close').addEventListener('click',  () => fecharModal('modal-goals-overlay'));
  document.getElementById('btn-goals-cancel').addEventListener('click',   () => fecharModal('modal-goals-overlay'));
  document.getElementById('modal-goals-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) fecharModal('modal-goals-overlay');
  });

  // --- Tecla Enter no título abre próximo campo ---
  document.getElementById('input-titulo').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('input-inicio').focus();
  });

  // Highlight do dia de hoje ao carregar
  destacarDiaHoje();
}

/**
 * Destaca o dia da semana atual no seletor de dias.
 * Não força a seleção — apenas aplica uma classe visual adicional.
 */
function destacarDiaHoje() {
  const mapaJS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  const hoje   = mapaJS[new Date().getDay()];
  const btnHoje = document.querySelector(`.day-btn[data-day="${hoje}"]`);
  if (btnHoje) btnHoje.style.outline = '1px solid rgba(78,255,176,.35)';
}

// Inicializa quando o DOM estiver pronto
document.addEventListener('DOMContentLoaded', init);
