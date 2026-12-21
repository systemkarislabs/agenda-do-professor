/* Agenda do Professor: app web de consulta para iPhone (Safari, "Adicionar à Tela de Início").
 *
 * Mostra o resumo da agenda que o notebook envia para a pasta escondida do app no Google Drive
 * (agenda-visao.json, montado pelas mesmas regras do notebook). O que ela anota aqui (tarefa, compromisso,
 * aula dada ou cancelada) vira um "pedido" guardado no aparelho e enviado para celular-pedidos.json, na
 * mesma pasta; o notebook aplica cada pedido uma vez e devolve o resultado na visão. Entrada com a conta
 * Google pelo próprio Google (redirecionamento OAuth); o app só pede acesso a essa pasta escondida.
 * Os últimos dados ficam guardados no aparelho, então ele abre mesmo sem internet.
 */
"use strict";

const DIAS_LONGOS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro",
  "outubro", "novembro", "dezembro"];
const ESCOPOS = "openid email https://www.googleapis.com/auth/drive.appdata";
const ARQUIVO = "agenda-visao.json";
const ARQ_PEDIDOS = "celular-pedidos.json";
const K = { dados: "agenda.visao", token: "agenda.token", conta: "agenda.conta", cliente: "agenda.cliente",
  estado: "agenda.estado", tentativa: "agenda.tentativa", tela: "agenda.tela",
  pedidos: "agenda.pedidos", envio: "agenda.envio", avisos: "agenda.avisos" };
const MOTIVOS = [["feriado", "Feriado"], ["evento", "Evento da escola"], ["falta", "Falta da professora"], ["outro", "Outro"]];
const SITUACAO_AULA = { dada: "dada", cancelada: "cancelada", reprogramada: "reprogramada" };

const ICONES = {
  sync: "M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z",
  hoje: "M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z",
  sol: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM11 1h2v3h-2zm0 19h2v3h-2zM3.51 4.93l1.42-1.42 2.12 2.12-1.42 1.42zm12.02 12.02 1.42-1.42 2.12 2.12-1.42 1.42zM20 11h3v2h-3zM1 11h3v2H1zm15.53-5.37 2.12-2.12 1.42 1.42-2.12 2.12zM3.51 19.07l2.12-2.12 1.42 1.42-2.12 2.12z",
  mes: "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zM7 12h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zm-8 4h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z",
  turmas: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  esq: "M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z",
  dir: "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  mais: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
};

// ------------------------------------------------------------------ utilidades
function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "texto") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f);
  return e;
}
function icone(nome) {
  const ns = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(ns, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", ICONES[nome]);
  s.append(p);
  return s;
}
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* cheio: segue sem guardar */ } };
const apagar = (k) => localStorage.removeItem(k);

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deIso = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };
const somar = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const hoje = () => { const a = new Date(); return new Date(a.getFullYear(), a.getMonth(), a.getDate()); };
const mesmoDia = (a, b) => iso(a) === iso(b);
const doisDig = (n) => String(n).padStart(2, "0");
const dataLonga = (d) => `${DIAS_LONGOS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
const maiuscula = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
const minutos = (h) => { if (!h) return 0; const [a, b] = h.split(":").map(Number); return a * 60 + b; };

function relativo(s) {
  if (!s) return "";
  const d = deIso(s), h = hoje();
  const n = Math.round((d - h) / 86400000);
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  if (n === -1) return "ontem";
  if (n > 1 && n < 7) return DIAS_LONGOS[d.getDay()];
  return `${doisDig(d.getDate())}/${doisDig(d.getMonth() + 1)}` + (d.getFullYear() === h.getFullYear() ? "" : `/${d.getFullYear()}`);
}

function quando(isoHora) {
  if (!isoHora) return "";
  const d = new Date(isoHora);
  if (isNaN(d)) return "";
  return `${doisDig(d.getDate())}/${doisDig(d.getMonth() + 1)} às ${doisDig(d.getHours())}:${doisDig(d.getMinutes())}`;
}

// ------------------------------------------------------------------ estado
const estado = {
  dados: ler(K.dados),
  dia: hoje(),
  aba: "hoje",
  sinc: "",
  erro: "",
  buscando: false,
  turma: null,
};

function cliente() {
  return (window.AGENDA_CONFIG && window.AGENDA_CONFIG.clienteGoogle) || ler(K.cliente) || "";
}

function escola(id) {
  return (id && estado.dados && estado.dados.escolas && estado.dados.escolas[id]) || null;
}

function logoValida(l) {
  return typeof l === "string" && l.startsWith("iVBORw0KGgo") && /^[A-Za-z0-9+/=]+$/.test(l);
}

function marcaEscola(e, grande) {
  if (e && logoValida(e.l)) return el("img", { class: "logo" + (grande ? " grande" : ""), src: "data:image/png;base64," + e.l, alt: "" });
  return null;
}

function bolinha(cor) {
  const b = el("span", { class: "bolinha" });
  if (/^#[0-9A-Fa-f]{6}$/.test(cor || "")) b.style.background = cor;  // propriedade CSSOM: permitida pela CSP
  return b;
}

function itensDoDia(d) {
  const dt = iso(d);
  const base = ((estado.dados && estado.dados.dias && estado.dados.dias[dt]) || []).map((it) => ({ ...it, _dt: dt }));
  for (const p of fila()) {
    if (p.tipo === "compromisso_novo" && p.dados.data === dt) {
      base.push({ t: "compromisso", ti: p.dados.titulo, r: "Compromisso", i: p.dados.inicio, f: p.dados.fim, _dt: dt, _fila: p });
    } else if ((p.tipo === "aula_dada" || p.tipo === "aula_cancelada") && p.dados.data === dt) {
      const it = base.find((x) => x.tu && ((p.dados.horario_id && x.h === p.dados.horario_id) || (p.dados.registro_id && x.rg === p.dados.registro_id)));
      if (it) it._fila = p;
    }
  }
  return base.sort((a, b) => (a.i ? 1 : 0) - (b.i ? 1 : 0) || (a.i || "").localeCompare(b.i || ""));
}

function situacao(it, d) {
  const agora = new Date();
  if (!mesmoDia(d, agora) || !it.i) return "";
  const m = agora.getHours() * 60 + agora.getMinutes();
  const ini = minutos(it.i);
  const fim = it.f ? minutos(it.f) : ini + 1;
  if (ini <= m && m < Math.max(fim, ini + 1)) return "agora";
  return m >= fim ? "passou" : "futuro";
}

// ------------------------------------------------------------------ desenho
function irDia(d, aba) {
  estado.dia = d;
  if (aba) estado.aba = aba;
  desenhar();
}

function desenharCabeca() {
  const d = estado.dia, h = hoje();
  const inicio = somar(d, -((d.getDay() + 6) % 7));
  const dias = [];
  for (let k = 0; k < 7; k++) {
    const x = somar(inicio, k);
    const sel = mesmoDia(x, d);
    dias.push(el("button", {
      class: "dia-semana" + (k >= 5 ? " fds" : "") + (sel ? " sel" : ""),
      "aria-label": dataLonga(x) + (mesmoDia(x, h) ? ", hoje" : ""), "aria-pressed": sel ? "true" : "false",
      onclick: () => irDia(x, "hoje"),
    }, el("span", { class: "ds", texto: DIAS_CURTOS[x.getDay()] }), el("span", { class: "dn", texto: String(x.getDate()) }),
    el("span", { class: "ponto" + (mesmoDia(x, h) ? " hoje" : "") })));
  }
  const cab = document.getElementById("cabeca");
  cab.replaceChildren(...[
    el("div", { class: "cab-linha" },
      el("div", { class: "cab-textos" },
        el("div", { class: "cab-mes", texto: estado.aba === "turmas" ? "Listas de chamada" : `${maiuscula(MESES[d.getMonth()])} de ${d.getFullYear()}` }),
        el("h1", { class: "cab-titulo", texto: { hoje: "Meu dia", agenda: "Agenda", turmas: "Turmas" }[estado.aba] || "Meu dia" })),
      estado.dados && cliente() ? el("button", { class: "botao-cab", "aria-label": "Anotar: nova tarefa ou compromisso", onclick: abrirNovo }, icone("mais")) : null,
      el("button", { class: "botao-cab" + (estado.buscando ? " girando" : ""), "aria-label": "Atualizar com os dados do notebook",
        onclick: abrirSincronia }, icone("sync")),
      estado.aba === "turmas" ? null : el("button", { class: "botao-cab", "aria-label": "Voltar para hoje", onclick: () => irDia(hoje()) }, icone("hoje"))),
    estado.aba === "turmas" ? null : el("div", { class: "semana" }, dias)].filter(Boolean));
}

function etiquetaAula(it) {
  if (it._fila) return { texto: it._fila.tipo === "aula_dada" ? "Dada, aguardando o notebook" : "Cancelada, aguardando o notebook", espera: true };
  if (it.s === "dada") return { texto: "Aula dada" };
  if (it.s === "cancelada") return { texto: "Aula cancelada" };
  if (it.s === "reprogramada") return { texto: "Aula reprogramada" };
  return null;
}

function linhaItem(it) {
  const quad = it.t !== "horario";
  const e = escola(it.e);
  const geral = (it.t === "sem_aula" || it.t === "data") && !e;
  const sub = [quad ? (it.t === "avaliacao" && it.d ? `${it.r} da turma ${it.d}` : it.r) : null,
    geral ? "todas as escolas" : (e && e.n)].filter(Boolean).join(", ") || it.r;
  const aula = it.t === "horario" && it.tu;
  const etq = aula ? etiquetaAula(it) : (it._fila ? { texto: "Aguardando o notebook", espera: true } : null);
  const filhos = [
    el("div", { class: "item-hora", texto: it.i || "Dia" }),
    el("div", { class: "marcador " + it.t }),
    el("div", {},
      el("p", { class: "item-titulo", texto: it.ti }),
      el("div", { class: "item-sub" }, marcaEscola(e), el("span", { texto: sub })),
      (it.t === "sem_aula" || (aula && it.s && it.s !== "dada")) && it.d ? el("div", { class: "item-det", texto: it.d }) : null,
      etq ? el("span", { class: "etiqueta" + (etq.espera ? " espera" : ""), texto: etq.texto }) : null)];
  if (aula) return el("button", { class: "item toque", "aria-label": `${it.ti}, ${it.i || ""}. Registrar ou cancelar esta aula`, onclick: () => abrirAula(it) }, filhos);
  return el("div", { class: "item" }, filhos);
}

function linhaSinc() {
  const g = estado.dados && estado.dados.gerado_em;
  const txt = estado.sinc || (g ? `Dados do notebook de ${quando(g)}` : "Ainda não há dados neste celular");
  const n = fila().length;
  const avisos = ler(K.avisos) || [];
  return [el("div", { class: "linha-sinc" }, icone("sync"), el("span", { texto: txt })),
    n ? el("div", { class: "linha-fila" }, el("span", { texto: n === 1 ? "1 alteração feita aqui aguarda o notebook" : `${n} alterações feitas aqui aguardam o notebook` })) : null,
    estado.erro ? el("p", { class: "erro", role: "alert", texto: estado.erro }) : null,
    avisos.length ? el("section", { class: "cartao pilha aviso-pedidos", role: "status" },
      el("h2", { texto: "Do notebook" }),
      avisos.map((a) => el("p", { texto: a })),
      el("div", {}, el("button", { class: "botao texto", texto: "Entendi", onclick: () => { apagar(K.avisos); desenhar(); } }))) : null];
}

function abaHoje() {
  const d = estado.dia;
  const out = [...linhaSinc()];
  if (!estado.dados) {
    out.push(el("section", { class: "cartao pilha" },
      el("h2", { texto: "Sua agenda vem do notebook" }),
      el("p", { texto: cliente()
        ? "Tudo é cadastrado no notebook, que envia a agenda para o seu Google Drive. Entre com a mesma conta Google do notebook para trazer a agenda para cá."
        : "Para começar, abra este app pelo link (ou código QR) que aparece no notebook, na tela Celular." }),
      cliente() ? el("div", {}, el("button", { class: "botao primario", onclick: () => entrar(false), texto: "Entrar com a conta Google" })) : null));
    return out;
  }
  const itens = itensDoDia(d);
  const sits = itens.map((i) => situacao(i, d));
  const ehHoje = mesmoDia(d, hoje());
  out.push(el("h2", { class: "titulo-dia", texto: maiuscula((ehHoje ? "Hoje, " : "") + dataLonga(d)) }));
  if (estado.dados.de && (iso(d) < estado.dados.de || iso(d) > estado.dados.ate)) {
    out.push(el("section", { class: "cartao" }, el("p", { texto: "Esta data está fora do período que o notebook envia (dois meses para trás e um ano para frente)." })));
    return out;
  }
  const agoraIdx = sits.indexOf("agora");
  if (agoraIdx >= 0) {
    const it = itens[agoraIdx], e = escola(it.e);
    out.push(el("section", { class: "agora", "aria-label": "Agora" },
      el("div", { class: "agora-topo" }, el("span", { class: "selo-agora", texto: "Agora" }),
        el("span", { class: "agora-hora", texto: it.f ? `${it.i} às ${it.f}` : it.i })),
      el("p", { class: "agora-titulo", texto: it.ti }),
      e ? el("div", { class: "agora-escola" }, marcaEscola(e, true) || bolinha(e.c), el("span", { texto: e.n })) : null,
      it.d ? el("div", { class: "agora-det", texto: it.d }) : null));
  }
  let resto = itens.filter((_, i) => i !== agoraIdx && sits[i] !== "passou");
  let tituloLista = "Resto do dia";
  if (!ehHoje) { resto = itens; tituloLista = "Agenda do dia"; }
  if (resto.length) {
    out.push(el("section", { class: "cartao lista" }, el("h2", { texto: tituloLista }), resto.map(linhaItem)));
  } else if (agoraIdx < 0) {
    out.push(el("section", { class: "cartao" }, el("p", { class: "vazio", texto: itens.length ? "Nada mais marcado para este dia." : "Nenhuma aula ou compromisso neste dia." })));
  }
  if (ehHoje) {
    const passaram = itens.filter((it, i) => sits[i] === "passou" && it.t === "horario" && it.tu);
    if (passaram.length) {
      out.push(el("section", { class: "cartao lista" }, el("h2", { texto: "Aulas que já passaram hoje" }),
        el("p", { class: "nota-cartao", texto: "Toque na aula para registrar como dada ou cancelada." }), passaram.map(linhaItem)));
    }
    const ini = iso(hoje()), ate = iso(somar(hoje(), 14));
    const prox = (estado.dados.datas || []).filter((x) => x.dt > ini && x.dt <= ate).slice(0, 3);
    if (prox.length) {
      out.push(el("section", { class: "cartao pilha" }, el("h2", { texto: "Próximas datas" }),
        prox.map((x) => {
          const dx = deIso(x.dt), e = escola(x.e);
          const s = [x.r, (e && e.n) || (x.t === "sem_aula" ? "todas as escolas" : "")].filter(Boolean).join(", ") + (x.t === "sem_aula" ? ". Sem aulas." : "");
          return el("div", { class: "proxima" }, el("div", { class: "quando", texto: `${doisDig(dx.getDate())}/${doisDig(dx.getMonth() + 1)}` }),
            el("div", {}, el("div", { class: "t", texto: x.ti }), el("div", { class: "s", texto: s })));
        })));
    }
    const pend = tarefasPendentes();
    const hi = iso(hoje());
    out.push(el("section", { class: "cartao pilha" },
      el("div", { class: "cartao-topo" }, el("h2", { texto: "Tarefas pendentes" }), el("span", { class: "n", texto: String(pend.length) })),
      pend.length ? pend.slice(0, 8).map((t) => {
        const atras = !!t.p && t.p < hi;
        return el("button", { class: "tarefa toque", "aria-label": `${t.ti}. Abrir tarefa`, onclick: () => abrirTarefa(t) },
          el("span", { class: "t" }, el("span", { texto: t.ti }), t._fila ? el("span", { class: "etiqueta espera", texto: "Aguardando o notebook" }) : null),
          el("span", { class: "m" + (atras ? " atrasada" : ""), texto: atras ? "Atrasada" : (t.p ? maiuscula(relativo(t.p)) : "") }));
      }) : el("p", { class: "vazio", texto: "Nenhuma tarefa pendente." }),
      pend.length > 8 ? el("p", { class: "nota-rodape", texto: `Mais ${pend.length - 8} no notebook.` }) : null,
      el("div", {}, el("button", { class: "botao texto com-icone", onclick: () => formTarefa() }, icone("mais"), el("span", { texto: "Nova tarefa" })))));
  }
  return out;
}

function marcas(d) {
  const its = itensDoDia(d);
  if (!its.length) return null;
  const sems = its.filter((i) => i.t === "sem_aula");
  const sem = sems.find((i) => !i.e) || sems[0];
  return { n: its.length, semAula: sem ? sem.ti : "", todas: !!(sem && !sem.e), datas: its.filter((i) => i.t === "data").length };
}

function abaAgenda() {
  const d = estado.dia, h = hoje();
  const primeiro = new Date(d.getFullYear(), d.getMonth(), 1);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const mudarMes = (n) => irDia(new Date(d.getFullYear(), d.getMonth() + n, 1));
  const grade = ["S", "T", "Q", "Q", "S", "S", "D"].map((n) => el("div", { class: "cab", "aria-hidden": "true", texto: n }));
  let cursor = somar(primeiro, -((primeiro.getDay() + 6) % 7));
  while (cursor <= ultimo) {
    for (let k = 0; k < 7; k++) {
      const x = somar(cursor, k);
      const noMes = x.getMonth() === d.getMonth();
      const sel = mesmoDia(x, d), eh = mesmoDia(x, h);
      const mk = noMes ? marcas(x) : null;
      const folga = !!(mk && mk.semAula && mk.todas);
      const cls = "cel" + (noMes ? "" : " fora") + (sel ? " sel" : "") + (eh && !sel ? " hoje" : "") + (folga && !sel ? " folga" : "");
      const ponto = mk && !folga ? (sel || mk.datas ? "ponto ouro" : "ponto") : "ponto nada";
      const rot = dataLonga(x) + (folga ? `, ${mk.semAula}` : mk ? `, ${mk.n} ${mk.n === 1 ? "item" : "itens"}` : "");
      grade.push(noMes
        ? el("button", { class: cls, "aria-label": rot, title: folga ? mk.semAula : null, onclick: () => irDia(x) },
          el("span", { class: "n", texto: String(x.getDate()) }), el("span", { class: ponto }))
        : el("div", { class: cls, "aria-hidden": "true" }, el("span", { class: "n", texto: String(x.getDate()) }), el("span", { class: "ponto nada" })));
    }
    cursor = somar(cursor, 7);
  }
  const itens = itensDoDia(d);
  return [
    el("section", { class: "cartao" },
      el("div", { class: "mes-topo" },
        el("button", { class: "seta", "aria-label": "Mês anterior", onclick: () => mudarMes(-1) }, icone("esq")),
        el("h2", { texto: `${maiuscula(MESES[d.getMonth()])} de ${d.getFullYear()}` }),
        el("button", { class: "seta", "aria-label": "Próximo mês", onclick: () => mudarMes(1) }, icone("dir"))),
      el("div", { class: "grade" }, grade)),
    el("section", { class: "cartao lista" }, el("h2", { texto: maiuscula(dataLonga(d)) }),
      itens.length ? itens.map(linhaItem) : el("div", { class: "vazio", texto: "Nada marcado neste dia." })),
  ];
}

// Números da turma (nada por aluno: notas, faltas de cada um e observações ficam no notebook)
function resumoTurma(r) {
  if (!r) return [];
  const caixa = (num, rot) => el("div", { class: "num-turma" }, el("span", { class: "v", texto: num }), el("span", { class: "r", texto: rot }));
  const nums = [];
  if (r.cp) nums.push(caixa(`${r.cp[0]} de ${r.cp[1]}`, "conteúdos no período"));
  else if (r.ca) nums.push(caixa(`${r.ca[0]} de ${r.ca[1]}`, "conteúdos no ano"));
  nums.push(caixa(String(r.ad || 0), r.ad === 1 ? "aula dada" : "aulas dadas"));
  if (r.pm != null) nums.push(caixa(`${r.pm}%`, "presença média"));
  if (r.at != null) nums.push(caixa(String(r.at), r.at === 1 ? "pede atenção" : "pedem atenção"));
  const blocos = [el("div", { class: "resumo-topo" }, el("h3", { texto: r.per ? `Resumo do ${r.per}` : "Resumo do ano letivo" }),
    r.ac ? el("span", { class: "n", texto: `${r.ac} ${r.ac === 1 ? "cancelada" : "canceladas"}` }) : null),
    el("div", { class: "nums-turma" }, nums)];
  if (r.cp && r.ca) blocos.push(el("p", { class: "resumo-linha", texto: `No ano: ${r.ca[0]} de ${r.ca[1]} conteúdos dados.` }));
  if (r.ul && r.ul.length) blocos.push(el("h4", { texto: "Últimas aulas" }), el("ul", { class: "resumo-lista" },
    r.ul.map(([d, t]) => el("li", {}, el("span", { class: "q", texto: dataCurta(d) }), el("span", { texto: t.length ? t.join(", ") : "Sem conteúdo anotado" })))));
  if (r.px && r.px.length) blocos.push(el("h4", { texto: "Próximos conteúdos" }), el("ul", { class: "resumo-lista" },
    r.px.map((t) => el("li", {}, el("span", { texto: t })))));
  if (r.av && r.av.length) blocos.push(el("h4", { texto: "Próximas avaliações" }), el("ul", { class: "resumo-lista" },
    r.av.map(([d, t]) => el("li", {}, el("span", { class: "q", texto: dataCurta(d) }), el("span", { texto: t })))));
  blocos.push(el("h4", { texto: "Lista de chamada" }));
  return [el("div", { class: "resumo-turma" }, blocos)];
}

// Turmas: só nome e nº de chamada (o resto da ficha fica no notebook)
function abaTurmas() {
  const out = [...linhaSinc()];
  const turmas = (estado.dados && estado.dados.turmas) || [];
  if (!estado.dados || !turmas.length) {
    out.push(el("section", { class: "cartao pilha" }, el("h2", { texto: "Listas das turmas" }),
      el("p", { texto: estado.dados && estado.dados.turmas
        ? "Nenhuma turma com alunos ainda. Cadastre os alunos no notebook, em Escolas e turmas."
        : "As listas de alunos chegam aqui quando o notebook enviar a agenda de novo (versão 2.4 ou mais nova)." })));
    return out;
  }
  const sel = turmas[estado.turma];
  if (sel) {
    const e = escola(sel.e);
    out.push(el("button", { class: "voltar", onclick: () => { estado.turma = null; desenhar(); } }, icone("esq"), el("span", { texto: "Todas as turmas" })));
    out.push(el("section", { class: "cartao lista" },
      el("div", { class: "cartao-topo" }, el("h2", { texto: sel.n }), el("span", { class: "n", texto: String(sel.a.length) })),
      e ? el("div", { class: "item-sub turma-escola" }, marcaEscola(e) || bolinha(e.c), el("span", { texto: e.n })) : null,
      ...resumoTurma(sel.r),
      sel.a.length
        ? el("ol", { class: "chamada" }, sel.a.map(([n, nome]) => el("li", {}, el("span", { class: "num", texto: n === null ? "–" : String(n) }), el("span", { texto: nome }))))
        : el("p", { class: "vazio", texto: "Nenhum aluno nesta turma ainda." })));
    return out;
  }
  out.push(el("section", { class: "cartao lista" }, turmas.map((t, i) => {
    const e = escola(t.e);
    const sub = [e && e.n, `${t.a.length} ${t.a.length === 1 ? "aluno" : "alunos"}`].filter(Boolean).join(", ");
    return el("button", { class: "linha-turma", onclick: () => { estado.turma = i; desenhar(); } },
      el("div", {}, el("p", { class: "item-titulo", texto: t.n }), el("div", { class: "item-sub" }, marcaEscola(e), el("span", { texto: sub }))),
      icone("dir"));
  })));
  out.push(el("p", { class: "nota-rodape", texto: "Aqui aparecem o nome, o número de chamada e os números da turma. Notas, faltas de cada aluno e observações ficam no notebook." }));
  return out;
}

function desenharBarra() {
  const botao = (aba, rotulo, ic) => el("button", { class: "aba", "aria-current": estado.aba === aba ? "page" : null,
    onclick: () => { estado.aba = aba; estado.turma = null; desenhar(); } }, icone(ic), el("span", { texto: rotulo }));
  document.getElementById("barra").replaceChildren(botao("hoje", "Hoje", "sol"), botao("agenda", "Agenda", "mes"), botao("turmas", "Turmas", "turmas"));
}

function desenhar() {
  desenharCabeca();
  const corpo = document.getElementById("corpo");
  const rolagem = corpo.scrollTop;
  const aba = { hoje: abaHoje, agenda: abaAgenda, turmas: abaTurmas }[estado.aba] || abaHoje;
  corpo.replaceChildren(...aba().filter(Boolean));
  corpo.scrollTop = rolagem;
  desenharBarra();
}

// ------------------------------------------------------------------ conta Google e Drive
function tokenValido() {
  const t = ler(K.token);
  return t && t.t && t.exp > Date.now() + 60000 ? t.t : null;
}

function entrar(silencioso) {
  const cid = cliente();
  if (!cid) return;
  const st = crypto.getRandomValues(new Uint32Array(4)).join("-");
  gravar(K.estado, { st, aba: estado.aba, dia: iso(estado.dia), silencioso: !!silencioso });
  const volta = location.origin + location.pathname.replace(/index\.html$/, "");
  const conta = ler(K.conta);
  const p = new URLSearchParams({ client_id: cid, redirect_uri: volta, response_type: "token", scope: ESCOPOS,
    include_granted_scopes: "true", state: st });
  if (silencioso) p.set("prompt", "none");
  if (conta && conta.email) p.set("login_hint", conta.email);
  location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + p.toString());
}

function lerRetornoDoGoogle() {
  if (!location.hash || location.hash.length < 2) return null;
  const p = new URLSearchParams(location.hash.slice(1));
  const salvo = ler(K.estado);
  history.replaceState(null, "", location.pathname + location.search);
  if (!p.get("state") || !salvo || p.get("state") !== salvo.st) return null;
  apagar(K.estado);
  if (salvo.dia) estado.dia = deIso(salvo.dia);
  if (salvo.aba) estado.aba = salvo.aba;
  if (p.get("access_token")) {
    if (!(p.get("scope") || "").includes("drive.appdata")) {
      return { erro: "Para trazer a agenda, é preciso permitir o acesso à pasta do app no Google Drive. Toque em atualizar e marque essa permissão." };
    }
    gravar(K.token, { t: p.get("access_token"), exp: Date.now() + Number(p.get("expires_in") || 3600) * 1000 });
    return { ok: true };
  }
  const e = p.get("error");
  if (salvo.silencioso) return { precisaEntrar: true };
  if (e === "access_denied") return { erro: "A entrada foi cancelada na tela do Google." };
  return { erro: "Não foi possível entrar com a conta Google agora. Tente de novo em instantes." };
}

async function pedirGoogle(url, token, opcoes) {
  let r;
  const o = opcoes || {};
  try {
    r = await fetch(url, { method: o.method || "GET", body: o.body, headers: { Authorization: "Bearer " + token, ...(o.headers || {}) } });
  } catch (e) {
    throw new Error("sem-internet");
  }
  if (r.status === 401) throw new Error("expirou");
  if (!r.ok) throw new Error("drive-" + r.status);
  return r;
}

async function buscar(silencioso) {
  const token = tokenValido();
  if (!token) {
    if (navigator.onLine === false) { estado.erro = silencioso ? "" : "Sem internet agora. Mostrando os últimos dados guardados."; desenhar(); return; }
    entrar(true);
    return;
  }
  estado.buscando = true; estado.sinc = "Buscando os dados no Google Drive..."; estado.erro = "";
  desenhar();
  try {
    if (!(ler(K.conta) || {}).email) {
      try {
        const c = await (await pedirGoogle("https://openidconnect.googleapis.com/v1/userinfo", token)).json();
        if (c.email) gravar(K.conta, { email: c.email });
      } catch (e) { /* o e-mail é só para mostrar; segue sem ele */ }
    }
    const q = new URLSearchParams({ spaces: "appDataFolder", q: `name = '${ARQUIVO}' and trashed = false`,
      fields: "files(id,modifiedTime)", orderBy: "modifiedTime desc" });
    const lista = await (await pedirGoogle("https://www.googleapis.com/drive/v3/files?" + q, token)).json();
    const arq = (lista.files || [])[0];
    if (!arq) {
      estado.erro = "Ainda não há agenda no Drive. No notebook, vá em Celular, entre com a mesma conta Google e toque em Enviar agora.";
    } else {
      const dados = await (await pedirGoogle(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(arq.id)}?alt=media`, token)).json();
      if (!dados || dados.formato !== "agenda-visao-1" || typeof dados.dias !== "object") {
        estado.erro = "Os dados do Drive não são do Agenda do Professor. Atualize o app do notebook.";
      } else {
        estado.dados = dados;
        gravar(K.dados, dados);
        if (podarFila(dados)) gravar(K.envio, true);
      }
    }
    if (ler(K.envio)) await enviarPedidos(token);
  } catch (e) {
    if (e.message === "expirou") { apagar(K.token); estado.buscando = false; entrar(true); return; }
    estado.erro = e.message === "sem-internet"
      ? (silencioso ? "" : "Sem internet agora. Mostrando os últimos dados guardados.")
      : "O Google Drive não respondeu agora. Tente de novo em instantes.";
  }
  estado.buscando = false; estado.sinc = "";
  desenhar();
}

function fecharJanela() {
  const j = document.getElementById("janela");
  j.hidden = true;
  j.replaceChildren();
}

function abrirSincronia() {
  const conta = ler(K.conta);
  const conectado = !!(conta || tokenValido());
  const corpo = [el("h2", { id: "titulo-janela", texto: "Receber do notebook" })];
  if (!cliente()) {
    corpo.push(el("p", { texto: "Abra este app pelo link (ou código QR) que aparece no notebook, na tela Celular. É ele que diz ao Google que este app é seu." }));
  } else if (conectado) {
    corpo.push(el("p", { texto: `Conectado ao Google Drive${conta && conta.email ? " como " + conta.email : ""}.` }),
      el("p", { class: "nota", texto: "A agenda é buscada toda vez que o app abre. O notebook envia alguns segundos depois de cada alteração." }));
  } else {
    corpo.push(el("p", { texto: "Entre com a mesma conta Google que está no notebook. O app só enxerga a pasta escondida dele no seu Drive." }));
  }
  const acoes = [];
  if (conectado) {
    acoes.push(el("button", { class: "botao perigo", texto: "Sair da conta", onclick: () => {
      apagar(K.token); apagar(K.conta); fecharJanela(); estado.erro = ""; desenhar(); } }));
  }
  acoes.push(el("button", { class: "botao texto", texto: "Fechar", onclick: fecharJanela }));
  if (cliente()) {
    acoes.push(conectado
      ? el("button", { class: "botao primario", texto: "Atualizar agora", onclick: () => { fecharJanela(); buscar(false); } })
      : el("button", { class: "botao primario", texto: "Entrar com a conta Google", onclick: () => entrar(false) }));
  }
  corpo.push(el("div", { class: "acoes" }, acoes));
  const j = document.getElementById("janela");
  j.replaceChildren(el("div", { class: "janela", role: "dialog", "aria-modal": "true", "aria-labelledby": "titulo-janela" }, corpo));
  j.hidden = false;
  j.querySelector(".botao.primario, .botao.texto").focus();
}

document.getElementById("janela").addEventListener("click", (e) => { if (e.target.id === "janela") fecharJanela(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharJanela(); });

// ------------------------------------------------------------------ anotar no celular (pedidos para o notebook)
const fila = () => ler(K.pedidos) || [];
const igual = (a, b) => (a || "").trim().toLocaleLowerCase("pt-BR") === (b || "").trim().toLocaleLowerCase("pt-BR");

function novoId() {
  return "cel-" + Date.now().toString(36) + "-" + crypto.getRandomValues(new Uint32Array(2)).join("").slice(0, 10);
}

function tarefasPendentes() {
  const q = fila();
  const concluidas = new Set(q.filter((p) => p.tipo === "tarefa_concluida").map((p) => p.dados.tarefa_id));
  const reais = ((estado.dados && estado.dados.tarefas) || []).filter((t) => !concluidas.has(t.id));
  const novas = q.filter((p) => p.tipo === "tarefa_nova").map((p) => ({ ti: p.dados.titulo, p: p.dados.prazo || undefined, _fila: p }));
  return [...reais, ...novas].sort((a, b) => (a.p ? 0 : 1) - (b.p ? 0 : 1) || (a.p || "").localeCompare(b.p || ""));
}

// Tira da fila o que o notebook já respondeu. Avisa quando algo não entrou ou ficou para ela decidir lá.
function podarFila(dados) {
  const res = dados.pedidos || {};
  const q = fila();
  const resta = q.filter((p) => !res[p.id]);
  if (resta.length === q.length) return false;
  const avisos = ler(K.avisos) || [];
  for (const p of q) {
    const r = res[p.id];
    if (!r) continue;
    if (r.r === "conflito") avisos.push(`${p.resumo}: já existia no notebook. Escolha lá, no Meu Dia, se mantém ou duplica.`);
    else if (r.r === "recusado") avisos.push(`${p.resumo}: não entrou no notebook. ${r.m || ""}`.trim());
  }
  gravar(K.pedidos, resta);
  if (avisos.length) gravar(K.avisos, avisos.slice(-6));
  return true;
}

async function enviarPedidos(tokenDado) {
  const token = tokenDado || tokenValido();
  if (!token) return false;
  const corpo = JSON.stringify({ formato: "agenda-pedidos-1", atualizado_em: new Date().toISOString(), pedidos: fila() });
  try {
    const q = new URLSearchParams({ spaces: "appDataFolder", q: `name = '${ARQ_PEDIDOS}' and trashed = false`, fields: "files(id)" });
    const arq = ((await (await pedirGoogle("https://www.googleapis.com/drive/v3/files?" + q, token)).json()).files || [])[0];
    if (arq) {
      await pedirGoogle(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(arq.id)}?uploadType=media`, token,
        { method: "PATCH", body: corpo, headers: { "Content-Type": "application/json; charset=UTF-8" } });
    } else {
      const lim = "agenda" + novoId();
      const meta = JSON.stringify({ name: ARQ_PEDIDOS, parents: ["appDataFolder"], mimeType: "application/json" });
      const multi = `--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${corpo}\r\n--${lim}--`;
      await pedirGoogle("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", token,
        { method: "POST", body: multi, headers: { "Content-Type": `multipart/related; boundary=${lim}` } });
    }
    gravar(K.envio, false);
    return true;
  } catch (e) {
    gravar(K.envio, true);
    if (e.message === "expirou") apagar(K.token);
    return false;
  }
}

function avisar(msg) {
  let t = document.getElementById("aviso");
  if (!t) { t = el("div", { id: "aviso", class: "aviso", role: "status" }); document.body.append(t); }
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(avisar.tempo);
  avisar.tempo = setTimeout(() => { t.hidden = true; }, 4500);
}

async function criarPedido(tipo, dados, resumo) {
  const q = fila();
  q.push({ id: novoId(), tipo, criado_em: new Date().toISOString(), dados, resumo });
  gravar(K.pedidos, q);
  gravar(K.envio, true);
  fecharJanela();
  desenhar();
  if (tokenValido()) {
    const ok = await enviarPedidos();
    avisar(ok ? "Guardado. Entra no notebook quando ele estiver aberto." : "Guardado no celular. Vai para o notebook quando houver internet.");
  } else if (navigator.onLine === false) {
    avisar("Guardado no celular. Vai para o notebook quando houver internet.");
  } else {
    avisar("Guardado. Conectando com o Google para enviar...");
    setTimeout(() => entrar(true), 900);
  }
}

function abrirJanela(titulo, corpo, acoes) {
  const j = document.getElementById("janela");
  j.replaceChildren(el("div", { class: "janela", role: "dialog", "aria-modal": "true", "aria-labelledby": "titulo-janela" },
    el("h2", { id: "titulo-janela", texto: titulo }), corpo, el("div", { class: "acoes" }, acoes)));
  j.hidden = false;
  const f = j.querySelector("input, textarea, .botao.primario");
  if (f) f.focus();
}

// O aviso pedido por ela: "Alteração já realizada. Deseja duplicar a informação?"
function confirmarRepetida(mensagem, rotuloSim, seguir) {
  abrirJanela("Alteração já realizada", el("p", { texto: mensagem }), [
    el("button", { class: "botao texto", texto: "Não, voltar", onclick: fecharJanela }),
    el("button", { class: "botao primario", texto: rotuloSim, onclick: seguir })]);
}

function campo(rotulo, entrada, ajuda) {
  return el("label", { class: "campo" }, el("span", { class: "rotulo", texto: rotulo }), entrada,
    ajuda ? el("span", { class: "ajuda", texto: ajuda }) : null);
}

function erroForm(caixa, msg) {
  caixa.textContent = msg;
  caixa.hidden = !msg;
}

const dataCurta = (s) => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : "";

function abrirNovo() {
  abrirJanela("Anotar", el("p", { texto: "O que você quer anotar? Entra no notebook na próxima vez que ele estiver aberto." }), [
    el("button", { class: "botao texto", texto: "Fechar", onclick: fecharJanela }),
    el("button", { class: "botao secundario", texto: "Novo compromisso", onclick: () => formCompromisso() }),
    el("button", { class: "botao primario", texto: "Nova tarefa", onclick: () => formTarefa() })]);
}

function formTarefa() {
  const titulo = el("input", { type: "text", maxlength: "200", autocomplete: "off", enterkeyhint: "done" });
  const prazo = el("input", { type: "date" });
  const notas = el("textarea", { rows: "2", maxlength: "500" });
  const erro = el("p", { class: "erro", role: "alert", hidden: true });
  const salvar = () => {
    const t = titulo.value.trim();
    if (!t) { erroForm(erro, "Escreva o que precisa ser feito."); titulo.focus(); return; }
    const dados = { titulo: t, prazo: prazo.value || "", notas: notas.value.trim() };
    const resumo = `Tarefa “${t}”` + (dados.prazo ? ` (${dataCurta(dados.prazo)})` : "");
    const ja = tarefasPendentes().find((x) => igual(x.ti, t) && (x.p || "") === dados.prazo);
    if (ja) {
      confirmarRepetida(`Já existe a tarefa “${ja.ti}”${dados.prazo ? " com esse prazo" : ""}${ja._fila ? " (anotada aqui, aguardando o notebook)" : ""}. Deseja duplicar a informação?`,
        "Duplicar", () => criarPedido("tarefa_nova", { ...dados, confirmado: true }, resumo));
      return;
    }
    criarPedido("tarefa_nova", dados, resumo);
  };
  titulo.addEventListener("keydown", (e) => { if (e.key === "Enter") salvar(); });
  abrirJanela("Nova tarefa", el("div", { class: "form" }, campo("O que fazer", titulo), campo("Prazo (opcional)", prazo),
    campo("Anotações (opcional)", notas), erro), [
    el("button", { class: "botao texto", texto: "Cancelar", onclick: fecharJanela }),
    el("button", { class: "botao primario", texto: "Salvar tarefa", onclick: salvar })]);
}

function formCompromisso() {
  const titulo = el("input", { type: "text", maxlength: "200", autocomplete: "off" });
  const data = el("input", { type: "date", value: iso(estado.dia) });
  const ini = el("input", { type: "time" });
  const fim = el("input", { type: "time" });
  const local = el("input", { type: "text", maxlength: "200", autocomplete: "off" });
  const erro = el("p", { class: "erro", role: "alert", hidden: true });
  const salvar = () => {
    const t = titulo.value.trim();
    if (!t) { erroForm(erro, "Dê um nome ao compromisso."); titulo.focus(); return; }
    if (!data.value) { erroForm(erro, "Escolha o dia."); return; }
    if (ini.value && fim.value && fim.value <= ini.value) { erroForm(erro, "O fim precisa ser depois do início."); return; }
    const dados = { titulo: t, data: data.value, inicio: ini.value || "", fim: fim.value || "", local: local.value.trim() };
    const resumo = `Compromisso “${t}” (${dataCurta(dados.data)})`;
    const ja = itensDoDia(deIso(dados.data)).find((x) => x.t === "compromisso" && igual(x.ti, t));
    if (ja) {
      confirmarRepetida(`Já existe o compromisso “${ja.ti}” em ${dataCurta(dados.data)}${ja.i ? " às " + ja.i : ""}${ja._fila ? " (anotado aqui, aguardando o notebook)" : ""}. Deseja duplicar a informação?`,
        "Duplicar", () => criarPedido("compromisso_novo", { ...dados, confirmado: true }, resumo));
      return;
    }
    criarPedido("compromisso_novo", dados, resumo);
  };
  abrirJanela("Novo compromisso", el("div", { class: "form" }, campo("Nome", titulo), campo("Dia", data),
    el("div", { class: "duas" }, campo("Começa (opcional)", ini), campo("Termina (opcional)", fim)),
    campo("Local (opcional)", local), erro), [
    el("button", { class: "botao texto", texto: "Cancelar", onclick: fecharJanela }),
    el("button", { class: "botao primario", texto: "Salvar compromisso", onclick: salvar })]);
}

function abrirTarefa(t) {
  if (t._fila) {
    abrirJanela(t.ti, el("p", { texto: "Anotada aqui no celular. Entra no notebook na próxima vez que ele estiver aberto." }), [
      el("button", { class: "botao perigo", texto: "Desistir dela", onclick: () => {
        gravar(K.pedidos, fila().filter((p) => p.id !== t._fila.id)); gravar(K.envio, true); fecharJanela(); desenhar();
        enviarPedidos().then(() => avisar("Tirada da fila. Se o notebook já tiver recebido, apague por lá."));
      } }),
      el("button", { class: "botao primario", texto: "Fechar", onclick: fecharJanela })]);
    return;
  }
  abrirJanela(t.ti, el("p", { texto: t.p ? `Prazo: ${relativo(t.p)}.` : "Sem prazo." }), [
    el("button", { class: "botao texto", texto: "Fechar", onclick: fecharJanela }),
    el("button", { class: "botao primario", texto: "Marcar como concluída", onclick: () =>
      criarPedido("tarefa_concluida", { tarefa_id: t.id, titulo: t.ti }, `Tarefa “${t.ti}” concluída`) })]);
}

function dadosDaAula(it) {
  return { data: it._dt, horario_id: it.h || "", registro_id: it.rg || "", turma: it.ti, inicio: it.i || "" };
}

function abrirAula(it) {
  const d = deIso(it._dt);
  const passou = it._dt <= iso(hoje());
  const ja = it._fila ? (it._fila.tipo === "aula_dada" ? "dada" : "cancelada") : SITUACAO_AULA[it.s];
  const linhas = [el("p", { texto: `${maiuscula(dataLonga(d))}${it.i ? ", " + it.i + (it.f ? " às " + it.f : "") : ""}.` })];
  if (ja) linhas.push(el("p", { class: "nota", texto: `Esta aula já está registrada como ${ja}${it._fila ? " aqui no celular (aguardando o notebook)" : " no notebook"}.` }));
  const seguir = (f) => () => {
    if (!ja) { f(false); return; }
    confirmarRepetida(`Esta aula já foi registrada como ${ja}. Deseja substituir pelo que você marcar agora?`, "Substituir", () => f(true));
  };
  abrirJanela(it.ti, el("div", { class: "form" }, linhas), [
    el("button", { class: "botao texto", texto: "Fechar", onclick: fecharJanela }),
    el("button", { class: "botao secundario", texto: "Cancelar aula", onclick: seguir((c) => formCancelarAula(it, c)) }),
    passou ? el("button", { class: "botao primario", texto: "Registrar aula dada", onclick: seguir((c) => formAulaDada(it, c)) }) : null]);
}

function trocarPedidoDaAula(it) {
  // um registro novo desta aula substitui o que ainda está na fila
  if (it._fila) gravar(K.pedidos, fila().filter((p) => p.id !== it._fila.id));
}

function formAulaDada(it, confirmado) {
  const seg = iso(somar(deIso(it._dt), -((deIso(it._dt).getDay() + 6) % 7)));
  const conts = ((estado.dados && estado.dados.conteudos) || {})[it.tu] || [];
  const marcas = conts.map(([id, titulo, semana]) => {
    const cx = el("input", { type: "checkbox", value: id });
    cx.checked = semana === seg;
    const cont = el("input", { type: "checkbox" });
    const linhaCont = el("label", { class: "continua" }, cont, el("span", { texto: "Continua na próxima aula" }));
    linhaCont.hidden = !cx.checked;
    cx.addEventListener("change", () => { linhaCont.hidden = !cx.checked; if (!cx.checked) cont.checked = false; });
    return { id, cx, cont, no: el("div", { class: "opcao-cont" }, el("label", { class: "opcao" }, cx, el("span", { texto: titulo })), linhaCont) };
  });
  const livre = el("textarea", { rows: "2", maxlength: "500" });
  const obs = el("textarea", { rows: "2", maxlength: "500" });
  const salvar = () => {
    const conteudos = marcas.filter((m) => m.cx.checked).map((m) => m.id);
    const continuam = marcas.filter((m) => m.cx.checked && m.cont.checked).map((m) => m.id);
    trocarPedidoDaAula(it);
    criarPedido("aula_dada", { ...dadosDaAula(it), conteudos, continuam, conteudo_livre: livre.value.trim(), observacoes: obs.value.trim(),
      ...(confirmado ? { confirmado: true } : {}) }, `Aula de ${it.ti} em ${dataCurta(it._dt)} dada`);
  };
  abrirJanela(`Aula dada: ${it.ti}`, el("div", { class: "form" },
    el("p", { class: "nota", texto: `${maiuscula(dataLonga(deIso(it._dt)))}${it.i ? ", " + it.i : ""}.` }),
    conts.length ? el("fieldset", { class: "grupo" }, el("legend", { texto: "O que foi trabalhado" }), marcas.map((m) => m.no))
      : el("p", { class: "nota", texto: "Esta turma não tem conteúdos planejados para marcar. Escreva abaixo o que foi trabalhado." }),
    campo(conts.length ? "Outro conteúdo (opcional)" : "O que foi trabalhado (opcional)", livre),
    campo("Observações (opcional)", obs)), [
    el("button", { class: "botao texto", texto: "Cancelar", onclick: fecharJanela }),
    el("button", { class: "botao primario", texto: "Salvar aula", onclick: salvar })]);
}

function formCancelarAula(it, confirmado) {
  const nome = "motivo-" + novoId();
  const opcoes = MOTIVOS.map(([v, r]) => {
    const rd = el("input", { type: "radio", name: nome, value: v });
    return { v, rd, no: el("label", { class: "opcao" }, rd, el("span", { texto: r })) };
  });
  const motivo = el("textarea", { rows: "2", maxlength: "500" });
  const erro = el("p", { class: "erro", role: "alert", hidden: true });
  const salvar = () => {
    const sel = opcoes.find((o) => o.rd.checked);
    if (!sel) { erroForm(erro, "Escolha o motivo do cancelamento."); return; }
    if (sel.v === "outro" && !motivo.value.trim()) { erroForm(erro, "Conte o motivo do cancelamento."); motivo.focus(); return; }
    trocarPedidoDaAula(it);
    criarPedido("aula_cancelada", { ...dadosDaAula(it), motivo_tipo: sel.v, motivo: motivo.value.trim(),
      ...(confirmado ? { confirmado: true } : {}) }, `Aula de ${it.ti} em ${dataCurta(it._dt)} cancelada`);
  };
  abrirJanela(`Cancelar aula: ${it.ti}`, el("div", { class: "form" },
    el("p", { class: "nota", texto: `${maiuscula(dataLonga(deIso(it._dt)))}${it.i ? ", " + it.i : ""}.` }),
    el("fieldset", { class: "grupo" }, el("legend", { texto: "Motivo" }), opcoes.map((o) => o.no)),
    campo("Conte o motivo (obrigatório em Outro)", motivo), erro), [
    el("button", { class: "botao texto", texto: "Voltar", onclick: fecharJanela }),
    el("button", { class: "botao primario", texto: "Cancelar a aula", onclick: salvar })]);
}

// ------------------------------------------------------------------ início
(function iniciar() {
  const url = new URL(location.href);
  const c = url.searchParams.get("cliente");
  if (c && /^[\w.-]+\.apps\.googleusercontent\.com$/.test(c)) {
    gravar(K.cliente, c);
    history.replaceState(null, "", location.pathname + location.hash);
  }
  const retorno = lerRetornoDoGoogle();
  desenhar();
  if (retorno && retorno.erro) { estado.erro = retorno.erro; desenhar(); }
  else if (retorno && retorno.precisaEntrar) {
    if (!estado.dados) { desenhar(); } else { estado.erro = "Toque no botão de atualizar e entre de novo com a conta Google para buscar a agenda mais nova."; desenhar(); }
  } else if (cliente() && (tokenValido() || ler(K.conta))) {
    buscar(true);
  }
  // atualiza o "Agora" a cada minuto e busca de novo ao voltar para o app
  setInterval(() => { if (mesmoDia(estado.dia, hoje()) && estado.aba === "hoje") desenhar(); }, 60000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && tokenValido()) buscar(true);
  });
  window.addEventListener("online", () => { if (ler(K.envio) && tokenValido()) enviarPedidos(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
