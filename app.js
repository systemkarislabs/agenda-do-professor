/* Agenda do Professor: app web de consulta para iPhone (Safari, "Adicionar à Tela de Início").
 *
 * Não cadastra nada: mostra o resumo da agenda que o notebook envia para a pasta escondida do app
 * no Google Drive (agenda-visao.json, montado pelas mesmas regras do notebook). Entrada com a conta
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
const K = { dados: "agenda.visao", token: "agenda.token", conta: "agenda.conta", cliente: "agenda.cliente",
  estado: "agenda.estado", tentativa: "agenda.tentativa", tela: "agenda.tela" };

const ICONES = {
  sync: "M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z",
  hoje: "M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z",
  sol: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM11 1h2v3h-2zm0 19h2v3h-2zM3.51 4.93l1.42-1.42 2.12 2.12-1.42 1.42zm12.02 12.02 1.42-1.42 2.12 2.12-1.42 1.42zM20 11h3v2h-3zM1 11h3v2H1zm15.53-5.37 2.12-2.12 1.42 1.42-2.12 2.12zM3.51 19.07l2.12-2.12 1.42 1.42-2.12 2.12z",
  mes: "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-2 .9-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zM7 12h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zm-8 4h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z",
  turmas: "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  esq: "M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z",
  dir: "M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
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
  return (estado.dados && estado.dados.dias && estado.dados.dias[iso(d)]) || [];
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
      el("button", { class: "botao-cab" + (estado.buscando ? " girando" : ""), "aria-label": "Atualizar com os dados do notebook",
        onclick: abrirSincronia }, icone("sync")),
      estado.aba === "turmas" ? null : el("button", { class: "botao-cab", "aria-label": "Voltar para hoje", onclick: () => irDia(hoje()) }, icone("hoje"))),
    estado.aba === "turmas" ? null : el("div", { class: "semana" }, dias)].filter(Boolean));
}

function linhaItem(it) {
  const quad = it.t !== "horario";
  const e = escola(it.e);
  const geral = (it.t === "sem_aula" || it.t === "data") && !e;
  const sub = [quad ? it.r : null, geral ? "todas as escolas" : (e && e.n)].filter(Boolean).join(", ") || it.r;
  return el("div", { class: "item" },
    el("div", { class: "item-hora", texto: it.i || "Dia" }),
    el("div", { class: "marcador " + it.t }),
    el("div", {},
      el("p", { class: "item-titulo", texto: it.ti }),
      el("div", { class: "item-sub" }, marcaEscola(e), el("span", { texto: sub })),
      it.t === "sem_aula" && it.d ? el("div", { class: "item-det", texto: it.d }) : null));
}

function linhaSinc() {
  const g = estado.dados && estado.dados.gerado_em;
  const txt = estado.sinc || (g ? `Dados do notebook de ${quando(g)}` : "Ainda não há dados neste celular");
  return [el("div", { class: "linha-sinc" }, icone("sync"), el("span", { texto: txt })),
    estado.erro ? el("p", { class: "erro", role: "alert", texto: estado.erro }) : null];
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
    const pend = estado.dados.tarefas || [];
    if (pend.length) {
      const hi = iso(hoje());
      out.push(el("section", { class: "cartao pilha" },
        el("div", { class: "cartao-topo" }, el("h2", { texto: "Tarefas pendentes" }), el("span", { class: "n", texto: String(pend.length) })),
        pend.slice(0, 5).map((t) => {
          const atras = !!t.p && t.p < hi;
          return el("div", { class: "tarefa" }, el("span", { class: "t", texto: t.ti }),
            el("span", { class: "m" + (atras ? " atrasada" : ""), texto: atras ? "Atrasada" : (t.p ? maiuscula(relativo(t.p)) : "") }));
        })));
    }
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
  out.push(el("p", { class: "nota-rodape", texto: "Aqui aparecem só o nome e o número de chamada. A ficha de cada aluno fica no notebook." }));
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

async function pedirGoogle(url, token) {
  let r;
  try {
    r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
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
      }
    }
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
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
