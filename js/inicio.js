/* =============================================================================
   inicio.js

   A página inicial. No alto, a abertura: o mapa do Brasil por município,
   grande, com a busca do município ao lado (no computador) ou logo acima
   (no celular); o mapa troca de ano e responde ao toque. Abaixo, os cinco
   achados do Brasil, um por tela, cada um com um número grande, uma frase e
   um gráfico que reage:

     1. a demanda potencial (68,6 milhões, com as pessoas que moram em
        presídios): cem quadradinhos;
     2. a parte a até 30 minutos a pé: a curva de 0 a 120 minutos, com a
        régua do minuto e a troca de etapa;
     3. a queda de 2010 a 2025: as linhas por área ou a cascata das duas
        partes da mudança (onde mora a demanda e onde estão as escolas);
     4. as cinco situações, com a troca de área e o destaque da situação
        tocada;
     5. longe de estrada, perto de rio: os estados.

   O texto fixo está no index.html; aqui se calculam os números (a partir
   de dados/base.js) e se desenham os gráficos e o mapa. Os números do
   Brasil saem da linha "Brasil" dos dados, no ano mais recente (2025),
   todas as etapas, salvo onde a frase diz outra coisa. As medidas de
   caminhada têm por base a demanda sem as pessoas presas (68,3 milhões);
   o número em destaque da demanda potencial as inclui (EJA.PRESIDIO).
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var G = EJA.graficos;
        var M = EJA.mapas;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var B = EJA.BRASIL;
        var A0 = EJA.ANO_INICIAL;
        var A1 = EJA.ANO_FINAL;
        var pagina = EJA.$("pagina-inicio");
        var montada = false;
        var estado = {mapaAno: A1, area: "Total", etapa: "total", queda: "linhas", minuto: 30};
        var mapa = null;
        var situacoes = null;

        // Os municípios de exemplo embaixo da busca: uma capital, um
        // município da ilha do Marajó e um pequeno do interior
        var EXEMPLOS = ["3550308", "1501808", "3105004"];

        // 1. Os números das frases ----------------------------------------------
        var dem = EJA.v(B, "demanda");
        var demTotal = dem + EJA.PRESIDIO.total;
        var pop = EJA.v(B, "pop15");
        var demFund = EJA.v(B, "demanda", {etapa: "fund"}) + EJA.PRESIDIO.fund;
        var demMedio = EJA.v(B, "demanda", {etapa: "medio"}) + EJA.PRESIDIO.medio;
        var p30 = EJA.v(B, "p_ate30");
        var rioBr = EJA.linhasDiag("fluvial", function (l) {
                return l.nivel === "Brasil" && l.ano === A1;
        })[0];
        var rioUf = EJA.linhasDiag("fluvial", function (l) {
                return l.nivel === "UF" && l.ano === A1 && l.demanda_fluvial > 0;
        }).sort(function (a, b) {
                return b.demanda_fluvial - a.demanda_fluvial;
        });
        function rioDe(uf) {
                var l = rioUf.filter(function (x) {
                        return x.uf === uf;
                })[0];
                return l ? l.demanda_fluvial : 0;
        }
        // Os números que contam de zero: o valor e como escrever cada passo
        var CONTAGENS = {
                demanda: {valor: demTotal, fmt: function (x) {
                        return fmt.dec(x / 1e6, 1) + " milhões";
                }},
                p30: {valor: p30, fmt: function (x) {
                        return fmt.pct(x, 0);
                }},
                longe: {valor: (1 - p30) * dem, fmt: function (x) {
                        return fmt.dec(x / 1e6, 1) + " milhões";
                }},
                rio: {valor: rioBr.demanda_fluvial, fmt: function (x) {
                        return fmt.dec(x / 1e3, 0) + " mil";
                }}
        };
        function numeros() {
                var v = {
                        demanda_pct: fmt.pct(demTotal / pop, 0),
                        p30_urbana: fmt.pct(EJA.v(B, "p_ate30", {situacao: "Urbana"}), 0),
                        p30_rural: fmt.pct(EJA.v(B, "p_ate30", {situacao: "Rural"}), 0),
                        p30_2010: fmt.pct(EJA.v(B, "p_ate30", {ano: A0}), 0),
                        p30_2025: fmt.pct(p30, 0),
                        esc_2010: fmt.curto(EJA.of(B, "n_esc_eja", {ano: A0})),
                        esc_2025: fmt.curto(EJA.of(B, "n_esc_eja", {ano: A1})),
                        mun_sem_2010: fmt.n(EJA.of(B, "n_mun", {ano: A0}) -
                                            EJA.of(B, "n_mun_com_eja", {ano: A0})),
                        mun_sem_2025: fmt.n(EJA.of(B, "n_mun", {ano: A1}) -
                                            EJA.of(B, "n_mun_com_eja", {ano: A1})),
                        rio_pa_am: fmt.pct((rioDe("PA") + rioDe("AM")) / rioBr.demanda_fluvial, 0),
                        rio_prova: fmt.curto(rioBr.demanda_fluvial_prova),
                        longe_sem_escola_eja: fmt.curto((EJA.v(B, "dec_escola_sem_eja") || 0) * dem),
                        n_mun: fmt.n(EJA.municipios.length)
                };
                Object.keys(CONTAGENS).forEach(function (k) {
                        v[k] = CONTAGENS[k].fmt(CONTAGENS[k].valor);
                });
                EJA.preencher(pagina, v);
        }

        // 2. A abertura: o mapa do Brasil por município ---------------------------
        function mapaAbertura() {
                var anos = EJA.botoes("Ano do mapa", EJA.ANOS.map(function (a) {
                        return {valor: a, texto: String(a)};
                }), estado.mapaAno, function (a) {
                        estado.mapaAno = a;
                        mapa.pintar();
                });
                function valor(i) {
                        return EJA.v(i, "p_ate30", {ano: estado.mapaAno});
                }
                mapa = M.municipios(EJA.$("mapa-brasil"), {
                        rotulo: "Mapa do Brasil por município: a parte da demanda potencial a até 30 minutos a pé de uma escola com EJA",
                        classe: "mapa-abertura",
                        sobre: anos,
                        noInfo: EJA.$("abertura-info"),
                        noLegenda: EJA.$("abertura-legenda"),
                        convite: "Toque num município para ver o número dele.",
                        valor: valor,
                        limites: [0.2, 0.4, 0.6, 0.8],
                        cores: EJA.cores.prop5,
                        rotulos: ["até 20%", "20 a 40%", "40 a 60%", "60 a 80%", "mais de 80%"],
                        tituloLegenda: function () {
                                return "Parte da demanda potencial a até 30 minutos a pé de uma escola com EJA, " +
                                        estado.mapaAno;
                        },
                        dica: function (l, v) {
                                return {titulo: l.nome + " (" + l.uf + ")",
                                        linhas: [{valor: fmt.pct(v, 0),
                                                  rotulo: "a até 30 minutos a pé, " + estado.mapaAno}]};
                        },
                        info: function (l, v) {
                                var d = EJA.v(l.i, "demanda", {ano: estado.mapaAno});
                                return el("div", {classe: "mapa-info-caixa"}, [
                                        el("p", null, el("strong", {texto: l.nome + " (" + l.uf + ")"})),
                                        el("p", null, v === null ? "Sem dado neste ano." :
                                           fmt.pct(v, 0) + " da demanda potencial (" + fmt.pessoas(d) +
                                           ") mora a até 30 minutos a pé de uma escola com EJA, em " +
                                           estado.mapaAno + "."),
                                        el("p", {classe: "mapa-info-acoes"}, [
                                                el("a", {classe: "botao botao-pequeno",
                                                         href: EJA.enderecoLugar(l.codigo)},
                                                   "Abrir a página de " + l.nome),
                                                el("a", {classe: "link-seta",
                                                         href: "#/mapa/perto/" + estado.mapaAno + "/total/" + l.codigo},
                                                   "Ver os hexágonos no mapa")
                                        ])
                                ]);
                        }
                });
        }

        // 3. Os gráficos dos achados --------------------------------------------------
        // Achado 1: de cada 100 pessoas de 15 anos ou mais
        function grafDemanda() {
                var alvo = EJA.limpar(EJA.$("g-demanda"));
                var nTotal = Math.round(100 * demTotal / pop);
                var nFund = Math.round(100 * demFund / pop);
                var partes = [
                        {nome: "não concluíram o ensino fundamental", n: nFund,
                         cor: EJA.cores.malva, apoio: fmt.pessoas(demFund)},
                        {nome: "concluíram o fundamental, mas não o médio", n: nTotal - nFund,
                         cor: EJA.cores.malvaClara, apoio: fmt.pessoas(demMedio)},
                        {nome: "não fazem parte da demanda potencial: concluíram a educação básica, estudam no ensino regular ou têm 15 a 17 anos e já concluíram o fundamental",
                         n: 100 - nTotal, cor: EJA.cores.grade, apoio: fmt.pessoas(pop - demTotal)}
                ];
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.quadrados(caixa, partes, {rotulo: "De cada 100 pessoas de 15 anos ou mais, " + nTotal +
                                                    " formam a demanda potencial por EJA"});
                alvo.appendChild(el("ul", {classe: "legenda legenda-numeros"}, partes.map(function (p) {
                        return el("li", null, [
                                el("span", {classe: "chave chave-quadro", style: "--cor:" + p.cor,
                                            "aria-hidden": "true"}),
                                el("span", null, [el("strong", {texto: String(p.n)}), " " + p.nome])
                        ]);
                })));
                alvo.appendChild(G.tabela("População de 15 anos ou mais, Censo 2022",
                        ["Grupo", "De cada 100", "Pessoas"],
                        partes.map(function (p, k) {
                                return [p.nome.charAt(0).toUpperCase() + p.nome.slice(1), String(p.n),
                                        fmt.n([demFund, demMedio, pop - demTotal][k])];
                        })));
        }
        // Achado 2: a curva de 0 a 120 minutos, com a régua e a etapa
        var AREAS = [["Total", "Brasil", EJA.cores.malva, true],
                     ["Urbana", "Área urbana", EJA.cores.verdeMedio, false],
                     ["Rural", "Área rural", "#bfa35c", false]];
        function grafPerto() {
                var controles = EJA.limpar(EJA.$("perto-controles"));
                controles.appendChild(EJA.botoes("Etapa de ensino", EJA.ETAPAS.map(function (e) {
                        return {valor: e, texto: EJA.rotulos.etapa[e]};
                }), estado.etapa, function (e) {
                        estado.etapa = e;
                        grafPerto();
                }));
                var alvo = EJA.limpar(EJA.$("g-perto"));
                var series = AREAS.map(function (a) {
                        return {nome: a[1], cor: a[2], forte: a[3],
                                valores: EJA.curva(B, {situacao: a[0], etapa: estado.etapa})};
                });
                alvo.appendChild(G.legenda(series.map(function (s) {
                        return {nome: s.nome, cor: s.cor, forma: "linha"};
                })));
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.curva(caixa, series, {
                        minuto: estado.minuto,
                        rotulo: "Parte da demanda potencial a até cada tempo de caminhada de uma escola com EJA, " + A1,
                        aoMudar: function (m) {
                                estado.minuto = m;
                        }
                });
                alvo.appendChild(G.tabela("Parte da demanda potencial a até cada tempo a pé de uma escola com EJA, " +
                                          A1 + ", " + EJA.rotulos.etapaFrase[estado.etapa],
                        ["Tempo a pé"].concat(series.map(function (s) {
                                return s.nome;
                        })),
                        [15, 30, 45, 60, 90, 120].map(function (t) {
                                return ["a até " + t + " minutos"].concat(series.map(function (s) {
                                        return fmt.pct(s.valores[t], 0);
                                }));
                        })));
        }
        // Achado 3: 2010, 2022 e 2025, por área ou em passos
        function grafQueda() {
                var controles = EJA.limpar(EJA.$("queda-controles"));
                controles.appendChild(EJA.botoes("Forma do gráfico", [
                        {valor: "linhas", texto: "Por área"},
                        {valor: "cascata", texto: "As duas partes da mudança"}
                ], estado.queda, function (v) {
                        estado.queda = v;
                        grafQueda();
                }));
                var alvo = EJA.limpar(EJA.$("g-queda"));
                var titulo = EJA.$("queda-titulo");
                var nota = EJA.$("queda-nota");
                if (estado.queda === "cascata") {
                        titulo.textContent = "De " + A0 + " a " + A1 + ": o que mudou a parte da demanda potencial a até 30 minutos a pé";
                        nota.textContent = "A primeira parte junta as escolas com EJA de 2010 com a demanda do Censo 2010 e com a do Censo 2022: mostra o efeito de a demanda ter mudado de lugar. As outras mantêm a demanda do Censo 2022 e trocam as escolas: mostram o efeito de as escolas com EJA terem mudado. Todas as etapas, áreas urbana e rural juntas.";
                        var p = function (k) {
                                return EJA.mud(B, k);
                        };
                        var passos = [
                                {nome: String(A0), total: true, ate: p("p30_e10_d10")},
                                {nome: "A demanda mudou de lugar (Censo 2010 para 2022)",
                                 de: p("p30_e10_d10"), ate: p("p30_e10_d22")},
                                {nome: "As escolas com EJA mudaram (2010 para 2022)",
                                 de: p("p30_e10_d22"), ate: p("p30_e22_d22")},
                                {nome: "2022", total: true, ate: p("p30_e22_d22")},
                                {nome: "As escolas com EJA mudaram (2022 para " + A1 + ")",
                                 de: p("p30_e22_d22"), ate: p("p30_e25_d22")},
                                {nome: String(A1), total: true, ate: p("p30_e25_d22")}
                        ];
                        var caixa0 = el("div");
                        alvo.appendChild(caixa0);
                        G.cascata(caixa0, passos, {rotulo: "A mudança da parte a até 30 minutos, em passos"});
                        alvo.appendChild(G.tabela("A mudança da parte da demanda potencial a até 30 minutos a pé",
                                ["Passo", "Parte a até 30 minutos", "Mudança"],
                                passos.map(function (q) {
                                        return [q.nome, fmt.pct(q.ate, 1), q.total ? "" : fmt.pp(q.ate - q.de)];
                                })));
                        return;
                }
                titulo.textContent = "Demanda potencial a até 30 minutos a pé de uma escola com EJA";
                nota.textContent = "Cada ano junta as escolas daquele ano com a moradia do Censo mais próximo: a do Censo 2010 em 2010; a do Censo 2022 em 2022 e 2025.";
                var series = AREAS.map(function (a) {
                        return {nome: a[1], sit: a[0], cor: a[2], forte: a[3], forma: "linha"};
                });
                series.forEach(function (s) {
                        s.valores = EJA.ANOS.map(function (a) {
                                return EJA.v(B, "p_ate30", {situacao: s.sit, ano: a});
                        });
                });
                alvo.appendChild(G.legenda(series));
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.linhas(caixa, series, {rotulo: "Demanda potencial a até 30 minutos a pé de uma escola com EJA, de " +
                                                 A0 + " a " + A1});
                alvo.appendChild(G.tabela("Demanda potencial a até 30 minutos a pé de uma escola com EJA",
                        ["Ano"].concat(series.map(function (s) {
                                return s.nome;
                        })),
                        EJA.ANOS.map(function (a, k) {
                                return [String(a)].concat(series.map(function (s) {
                                        return fmt.pct(s.valores[k], 0);
                                }));
                        })));
        }
        // Achado 4: as cinco situações, com a troca de área
        function grafSituacoes() {
                var controles = EJA.limpar(EJA.$("situacoes-controles"));
                controles.appendChild(EJA.botoes("Área", [
                        {valor: "Total", texto: "Brasil"},
                        {valor: "Urbana", texto: "Área urbana"},
                        {valor: "Rural", texto: "Área rural"}
                ], estado.area, function (a) {
                        estado.area = a;
                        situacoes.atualizar();
                }));
                situacoes = G.situacoes(EJA.$("g-situacoes"), function () {
                        // A quinta situação só existe no campo: o número
                        // exato de pessoas é o mesmo no Brasil e na área rural
                        return {valores: EJA.situacoes(B, {situacao: estado.area}),
                                demanda: EJA.v(B, "demanda", {situacao: estado.area}),
                                pessoas: [null, null, null, null, rioBr.demanda_fluvial]};
                }, {rotulo: "As cinco situações da demanda potencial, " + A1});
        }
        // Achado 5: os estados com mais gente longe de estrada, perto de rio
        function grafRios() {
                var alvo = EJA.limpar(EJA.$("g-rios-inicio"));
                var topo = rioUf.slice(0, 5);
                var resto = rioBr.demanda_fluvial - topo.reduce(function (s, l) {
                        return s + l.demanda_fluvial;
                }, 0);
                var linhas = topo.map(function (l) {
                        return {nome: EJA.nomeUf(l.uf), valor: l.demanda_fluvial,
                                texto: fmt.curto(l.demanda_fluvial), cor: "#9ecae1",
                                href: EJA.enderecoLugar(l.uf)};
                });
                linhas.push({nome: "Outros " + (rioUf.length - topo.length) + " estados", valor: resto,
                             texto: fmt.curto(resto), cor: "#9ecae1", fraca: true});
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.barras(caixa, linhas, {unidade: "pessoas",
                                         rotulo: "Pessoas longe de estrada, perto de rio, por estado"});
                alvo.appendChild(G.tabela("Demanda potencial longe de estrada, perto de rio, " + A1,
                        ["Estado", "Pessoas"], linhas.map(function (l) {
                                return [l.nome, fmt.n(l.valor)];
                        })));
        }
        function desenhar() {
                grafDemanda();
                grafPerto();
                grafQueda();
                grafSituacoes();
                grafRios();
        }

        // 4. A montagem, na primeira vez que a página aparece ---------------------
        function montar() {
                numeros();
                // A busca, na abertura e no fim
                EJA.$("busca-inicio").appendChild(EJA.busca({grande: true,
                        rotulo: "Ache o seu município",
                        dica: "Município ou estado"}));
                EJA.$("busca-fecho").appendChild(EJA.busca({rotulo: "Nome do município ou do estado"}));
                var exemplos = EJA.$("busca-exemplos");
                exemplos.appendChild(el("span", {texto: "Por exemplo: "}));
                EXEMPLOS.forEach(function (cod) {
                        var l = EJA.lugar("Município", cod);
                        if (l) {
                                exemplos.appendChild(el("a", {classe: "ficha", href: EJA.enderecoLugar(cod),
                                                              texto: l.nome + " (" + l.uf + ")"}));
                        }
                });
                // A seta da abertura rola até o primeiro achado
                pagina.querySelector(".seta-rolar").addEventListener("click", function (ev) {
                        ev.preventDefault();
                        EJA.$("achado-demanda").scrollIntoView({
                                behavior: EJA.semMovimento ? "auto" : "smooth", block: "start"});
                });
                mapaAbertura();
                desenhar();
                // Cada achado, ao entrar na tela: os gráficos se animam (a
                // classe "entrou", no CSS) e o número grande conta de zero
                pagina.querySelectorAll(".achado").forEach(function (sec) {
                        EJA.aoEntrar(sec, function () {
                                sec.querySelectorAll("[data-contar]").forEach(function (no) {
                                        var c = CONTAGENS[no.getAttribute("data-n")];
                                        if (c) {
                                                EJA.contar(no, c.valor, c.fmt);
                                        }
                                });
                        });
                });
        }

        EJA.paginas.inicio = {
                mostrar: function () {
                        if (!montada) {
                                montada = true;
                                montar();
                        } else {
                                desenhar();
                                if (mapa && mapa.map) {
                                        mapa.map.invalidateSize();
                                }
                        }
                        return null;
                },
                redesenhar: function () {
                        desenhar();
                        if (mapa && mapa.map) {
                                mapa.map.invalidateSize();
                        }
                }
        };
})();
