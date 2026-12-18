/* =============================================================================
   explorar.js

   A página "Explorar o mapa" (#/mapa/<medida>/<ano>/<etapa>/<código>, todos
   opcionais): o Brasil por município, pintado por uma de sete medidas; de
   perto, os hexágonos e as escolas com EJA (M.explorar, em mapas.js).

   No celular: o título e os controles no alto, o mapa no meio (a página
   ainda rola tocando fora dele) e a legenda e o número do lugar tocado
   embaixo. No computador: os controles, a legenda e o número numa coluna à
   esquerda; o mapa ocupa o resto da tela.

   Cada medida diz como ler o valor de um município (valor), as classes
   (limites, cores, rotulos), o título da legenda e a frase do lugar tocado.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var M = EJA.mapas;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var alvo = EJA.$("explorar-conteudo");
        var est = {medida: "perto", ano: EJA.ANO_FINAL, etapa: "total", cod: null};
        var mapa = null;
        var partes = {};

        function daEtapa(etapa) {
                return etapa === "total" ? "" : " de " + EJA.rotulos.etapaFrase[etapa];
        }

        // 1. As medidas ------------------------------------------------------
        var MEDIDAS = [
                {chave: "perto", nome: "Perto de escola com EJA",
                 valor: function (i, ano, etapa) {
                         return EJA.v(i, "p_ate30", {ano: ano, etapa: etapa});
                 },
                 limites: [0.2, 0.4, 0.6, 0.8],
                 cores: EJA.cores.prop5,
                 rotulos: ["até 20%", "20 a 40%", "40 a 60%", "60 a 80%", "mais de 80%"],
                 titulo: function (ano, etapa) {
                         return "Parte da demanda potencial" + daEtapa(etapa) +
                                 " a até 30 minutos a pé de uma escola com EJA, " + ano;
                 },
                 frase: function (v, d, ano, etapa) {
                         return fmt.pct(v, 0) + " da demanda potencial" + daEtapa(etapa) + " (" + fmt.pessoas(d) +
                                 ") mora a até 30 minutos a pé de uma escola com EJA, em " + ano + ".";
                 }},
                {chave: "tempo", nome: "Tempo a pé até a escola com EJA",
                 valor: function (i, ano, etapa) {
                         return EJA.tempoMediano(i, {ano: ano, etapa: etapa});
                 },
                 limites: [15, 30, 45, 60, 120],
                 cores: EJA.FAIXAS_CEL.map(function (f) {
                         return f.cor;
                 }),
                 rotulos: ["até 15 min", "15 a 30", "30 a 45", "45 a 60", "1 a 2 h", "mais de 2 h"],
                 titulo: function (ano, etapa) {
                         return "Metade da demanda potencial" + daEtapa(etapa) +
                                 " está a até este tempo a pé da escola com EJA mais próxima, " + ano;
                 },
                 frase: function (v, d, ano) {
                         return v === Infinity ?
                                 "Mais da metade da demanda potencial está a mais de 2 horas a pé de uma escola com EJA, ou sem caminho a pé, em " + ano + "." :
                                 "Metade da demanda potencial está a até " + fmt.min(v) +
                                 " a pé da escola com EJA mais próxima, em " + ano + ".";
                 }},
                {chave: "demanda", nome: "Demanda potencial (pessoas)",
                 valor: function (i, ano, etapa) {
                         return EJA.v(i, "demanda", {ano: ano, etapa: etapa});
                 },
                 limites: [2000, 5000, 10000, 50000],
                 cores: ["#d3c4ca", "#b39ca6", "#907582", "#6d5260", "#4a3340"],
                 rotulos: ["até 2 mil", "2 a 5 mil", "5 a 10 mil", "10 a 50 mil", "mais de 50 mil"],
                 titulo: function (ano, etapa) {
                         return "Pessoas da demanda potencial" + daEtapa(etapa) + ", Censo " +
                                 (ano === 2010 ? "2010" : "2022");
                 },
                 frase: function (v, d, ano, etapa) {
                         return fmt.pessoas(v) + " na demanda potencial" + daEtapa(etapa) + " (Censo " +
                                 (ano === 2010 ? "2010" : "2022") + ").";
                 }},
                {chave: "sem_eja", nome: "Municípios sem escola com EJA",
                 valor: function (i, ano, etapa) {
                         return EJA.of(i, "n_esc_eja", {ano: ano, etapa: etapa});
                 },
                 limites: [1],
                 cores: ["#9d4333", "#e0dbd3"],
                 rotulos: ["nenhuma escola com EJA", "com escola com EJA"],
                 titulo: function (ano, etapa) {
                         return "Escolas com EJA" + daEtapa(etapa) + " no município, " + ano;
                 },
                 frase: function (v, d, ano, etapa) {
                         return v === 0 ? "Nenhuma escola pública tinha EJA" + daEtapa(etapa) + " em " + ano + "." :
                                 fmt.n(v) + (v === 1 ? " escola pública tinha" : " escolas públicas tinham") +
                                 " EJA" + daEtapa(etapa) + " em " + ano + ".";
                 }},
                {chave: "escola_sem_eja", nome: "Perto de escola pública sem EJA",
                 valor: function (i, ano, etapa) {
                         return EJA.v(i, "dec_escola_sem_eja", {ano: ano, etapa: etapa});
                 },
                 limites: [0.05, 0.15, 0.3, 0.5],
                 cores: ["#fbf3d9", "#f6e4a8", "#f0d685", "#d9b44a", "#a8822a"],
                 rotulos: ["até 5%", "5 a 15%", "15 a 30%", "30 a 50%", "mais de 50%"],
                 titulo: function (ano, etapa) {
                         return "Parte da demanda potencial" + daEtapa(etapa) +
                                 " longe da escola com EJA e a até 30 minutos a pé de uma escola pública sem EJA, " + ano;
                 },
                 frase: function (v, d, ano) {
                         return fmt.pct(v, 0) + " da demanda potencial (" + fmt.pessoas(v * d) +
                                 ") está longe da escola com EJA, mas a até 30 minutos a pé de uma escola pública sem EJA, em " +
                                 ano + ".";
                 }},
                {chave: "rio", nome: "Longe de estrada, perto de rio",
                 valor: function (i, ano, etapa) {
                         return EJA.v(i, "dec_fluvial", {ano: ano, etapa: etapa});
                 },
                 limites: [0.01, 0.05, 0.15, 0.3],
                 cores: EJA.cores.km5,
                 rotulos: ["até 1%", "1 a 5%", "5 a 15%", "15 a 30%", "mais de 30%"],
                 corVazia: "#ebe8e3",
                 nomeVazia: "Ninguém nessa situação",
                 titulo: function (ano, etapa) {
                         return "Parte da demanda potencial" + daEtapa(etapa) +
                                 " no campo, longe de estrada e perto de rio, " + ano;
                 },
                 frase: function (v, d, ano) {
                         return v > 0 ? fmt.pct(v) + " da demanda potencial (" + fmt.pessoas(v * d) +
                                 ") mora no campo, longe de estrada e perto de rio, sem escola com EJA a até 30 minutos a pé, em " +
                                 ano + "." : "Ninguém da demanda potencial está nessa situação em " + ano + ".";
                 }},
                {chave: "taxa", nome: "Taxa de atendimento",
                 valor: function (i, ano, etapa) {
                         return EJA.of(i, "taxa", {ano: ano, etapa: etapa});
                 },
                 limites: [0.01, 0.02, 0.05, 0.1],
                 cores: ["#e3ebe4", "#b5c7b8", "#819984", "#536857", "#384b3c"],
                 rotulos: ["até 1", "1 a 2", "2 a 5", "5 a 10", "mais de 10"],
                 corVazia: "#e8ccc4",
                 nomeVazia: "Nenhuma matrícula de EJA",
                 titulo: function (ano, etapa) {
                         return "Taxa de atendimento: matrículas de EJA" + daEtapa(etapa) +
                                 " para cada 100 pessoas da demanda potencial, " + ano;
                 },
                 frase: function (v, d, ano) {
                         return "Taxa de atendimento de " + fmt.dec(100 * v, 1) +
                                 ": matrículas de EJA (presenciais, semipresenciais ou a distância) para cada 100 pessoas da demanda potencial, em " +
                                 ano + ".";
                 }}
        ];
        function medida(chave) {
                return MEDIDAS.filter(function (m) {
                        return m.chave === chave;
                })[0] || MEDIDAS[0];
        }

        // 2. O texto do município tocado ----------------------------------------
        function info(l, v) {
                var me = medida(est.medida);
                var d = EJA.v(l.i, "demanda", {ano: est.ano, etapa: est.etapa});
                var sem = v === null || v === undefined;
                return el("div", {classe: "mapa-info-caixa"}, [
                        el("p", null, el("strong", {texto: l.nome + " (" + l.uf + ")"})),
                        el("p", {texto: sem ? "Sem dado neste ano." : me.frase(v, d, est.ano, est.etapa)}),
                        el("p", {classe: "mapa-info-acoes"}, [
                                el("a", {classe: "botao botao-pequeno", href: EJA.enderecoLugar(l.codigo)},
                                   "Abrir a página de " + l.nome),
                                el("a", {classe: "link-seta",
                                         href: "#/comparar/" + encodeURIComponent(l.codigo) + "," + l.uf + ",Brasil"},
                                   "Comparar com o estado e o Brasil")
                        ])
                ]);
        }
        function dica(l, v) {
                var me = medida(est.medida);
                var texto;
                if (v === null || v === undefined) {
                        texto = "sem dado";
                } else if (me.chave === "tempo") {
                        texto = fmt.min(v);
                } else if (me.chave === "demanda") {
                        texto = fmt.curto(v);
                } else if (me.chave === "sem_eja") {
                        texto = v === 0 ? "nenhuma" : fmt.n(v);
                } else if (me.chave === "taxa") {
                        texto = fmt.dec(100 * v, 1);
                } else {
                        texto = fmt.pct(v);
                }
                return {titulo: l.nome + " (" + l.uf + ")",
                        linhas: [{valor: texto, rotulo: me.nome.toLowerCase() + ", " + est.ano}]};
        }

        // 3. O endereço da página acompanha as escolhas ------------------------
        function endereco() {
                var h = "#/mapa/" + est.medida + "/" + est.ano + "/" + est.etapa +
                        (est.cod ? "/" + encodeURIComponent(est.cod) : "");
                if (window.history && history.replaceState) {
                        history.replaceState(null, "", h);
                }
        }
        function mudou() {
                endereco();
                partes.nota.textContent = notaDa(est.medida);
                if (mapa) {
                        mapa.definir({medida: medida(est.medida), ano: est.ano, etapa: est.etapa});
                }
        }
        function notaDa(chave) {
                if (chave === "taxa") {
                        return "Matrículas das redes estadual e municipal, pelo município da escola; demanda pelo município onde as pessoas moram. A taxa compara as matrículas de um ano com a população do Censo: não diz quanto da demanda está na escola.";
                }
                if (chave === "demanda") {
                        return "Demanda potencial pelo lugar onde as pessoas moram: a do Censo 2010 em 2010; a do Censo 2022 em 2022 e 2025.";
                }
                if (chave === "sem_eja") {
                        return "Escolas das redes estadual e municipal com matrícula de EJA no ano, presencial, semipresencial ou a distância.";
                }
                return EJA.FRASE_PRESIDIO_LUGAR;
        }

        // 4. A montagem -----------------------------------------------------------
        function montar() {
                M.desfazer(mapa);
                EJA.limpar(alvo);
                var busca = EJA.busca({
                        rotulo: "Ir para um lugar",
                        dica: "Município, estado ou região",
                        niveis: ["UF", "Região", "Brasil"],
                        aoEscolher: function (l) {
                                est.cod = l.nivel === "Brasil" ? null : l.codigo;
                                endereco();
                                if (mapa) {
                                        mapa.focar(est.cod);
                                }
                                // No celular, o mapa volta para a tela
                                partes.mapa.scrollIntoView({block: "nearest"});
                        }
                });
                var controles = el("div", {classe: "explorar-controles"}, [
                        EJA.seletor("O que o mapa mostra", MEDIDAS.map(function (m) {
                                return {valor: m.chave, texto: m.nome};
                        }), est.medida, function (v) {
                                est.medida = v;
                                mudou();
                        }),
                        el("div", {classe: "explorar-linha"}, [
                                EJA.botoes("Ano", EJA.ANOS.map(function (a) {
                                        return {valor: a, texto: String(a)};
                                }), est.ano, function (a) {
                                        est.ano = a;
                                        mudou();
                                }),
                                EJA.seletor("Etapa de ensino", EJA.ETAPAS.map(function (e) {
                                        return {valor: e, texto: EJA.rotulos.etapa[e]};
                                }), est.etapa, function (e) {
                                        est.etapa = e;
                                        mudou();
                                }, true)
                        ]),
                        busca
                ]);
                partes.topo = el("div", {classe: "explorar-topo"}, [
                        el("h1", {texto: "Explorar o mapa"}),
                        el("p", {classe: "explorar-intro",
                                 texto: "Aproxime o mapa para ver os hexágonos onde mora a demanda potencial e as escolas com EJA."}),
                        controles
                ]);
                partes.mapa = el("div", {classe: "explorar-mapa"});
                partes.legenda = el("div", {classe: "mapa-legenda"});
                partes.info = el("div", {classe: "mapa-info", "aria-live": "polite"});
                partes.nota = el("p", {classe: "nota", texto: notaDa(est.medida)});
                partes.baixo = el("div", {classe: "explorar-baixo"}, [partes.legenda, partes.info, partes.nota]);
                alvo.appendChild(partes.topo);
                alvo.appendChild(partes.mapa);
                alvo.appendChild(partes.baixo);
                mapa = M.explorar(partes.mapa, {
                        medida: medida(est.medida),
                        ano: est.ano,
                        etapa: est.etapa,
                        noInfo: partes.info,
                        noLegenda: partes.legenda,
                        info: info,
                        dica: dica
                });
                if (est.cod) {
                        mapa.focar(est.cod);
                }
        }

        EJA.paginas.mapa = {
                mostrar: function (p) {
                        var antes = JSON.stringify(est);
                        est.medida = medida(p[0]).chave;
                        est.ano = EJA.ANOS.indexOf(Number(p[1])) >= 0 ? Number(p[1]) : EJA.ANO_FINAL;
                        est.etapa = EJA.ETAPAS.indexOf(p[2]) >= 0 ? p[2] : "total";
                        est.cod = p[3] && EJA.lugarPorCodigo(p[3]) ? p[3] : null;
                        // A página é montada de novo a cada visita: os
                        // controles mostram o que o endereço pede
                        if (!mapa || antes !== JSON.stringify(est) || !alvo.firstChild) {
                                montar();
                        } else {
                                mapa.medir();
                        }
                        return "Explorar o mapa";
                },
                redesenhar: function () {
                        if (mapa) {
                                mapa.medir();
                        }
                }
        };
})();
