/* =============================================================================
   comparar.js

   A página "Comparar" (#/comparar/<códigos separados por vírgula>/<ano>/
   <etapa>): até seis lugares lado a lado (municípios, estados, grandes
   regiões e o Brasil). Sem códigos no endereço, entram o Brasil e as cinco
   grandes regiões.

   De cima para baixo: os lugares escolhidos (cada um com a sua cor e o
   botão de tirar), a busca para pôr outro, o ano e a etapa; depois, a parte
   da demanda a até 30 minutos (barras), a mudança desde 2010 (linhas), as
   faixas de tempo a pé, as cinco situações e a tabela com os números.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var G = EJA.graficos;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var alvo = EJA.$("comparar-conteudo");
        var MAXIMO = 6;
        var est = {codigos: [], ano: EJA.ANO_FINAL, etapa: "total"};
        var partes = {};

        function lugares() {
                return est.codigos.map(function (c) {
                        return EJA.lugarPorCodigo(c);
                }).filter(function (l) {
                        return l;
                });
        }
        function padrao() {
                return ["Brasil"].concat(EJA.dados.meta.regioes);
        }
        function o() {
                return {ano: est.ano, etapa: est.etapa};
        }
        function daEtapa() {
                return est.etapa === "total" ? "" : " de " + EJA.rotulos.etapaFrase[est.etapa];
        }
        function cor(k) {
                return EJA.CORES_LUGARES[k % EJA.CORES_LUGARES.length];
        }
        // O nome de cada lugar na comparação: o município com a sigla do
        // estado; o estado de mesmo nome de um município, com "(estado)"
        function nome(l) {
                return EJA.nomeLista(l);
        }

        // 1. O endereço da página acompanha as escolhas ------------------------
        function endereco() {
                var h = "#/comparar/" + est.codigos.map(encodeURIComponent).join(",") + "/" +
                        est.ano + "/" + est.etapa;
                if (window.history && history.replaceState) {
                        history.replaceState(null, "", h);
                }
        }

        // 2. Os lugares escolhidos ------------------------------------------------
        function desenharFichas() {
                var c = EJA.limpar(partes.fichas);
                lugares().forEach(function (l, k) {
                        var tirar = el("button", {type: "button", classe: "ficha-tirar",
                                                 "aria-label": "Tirar " + nome(l) + " da comparação",
                                                 texto: "×"});
                        tirar.addEventListener("click", function () {
                                est.codigos = est.codigos.filter(function (x) {
                                        return x !== l.codigo;
                                });
                                mudou();
                        });
                        c.appendChild(el("li", {classe: "ficha-lugar"}, [
                                el("span", {classe: "chave", style: "--cor:" + cor(k), "aria-hidden": "true"}),
                                el("a", {href: l.nivel === "Brasil" ? "#/" : EJA.enderecoLugar(l.codigo),
                                         texto: nome(l)}),
                                est.codigos.length > 1 ? tirar : null
                        ]));
                });
                var cheio = est.codigos.length >= MAXIMO;
                partes.buscaCaixa.hidden = cheio;
                partes.cheio.hidden = !cheio;
        }

        // 3. Os gráficos ------------------------------------------------------------
        function figura(titulo, nota) {
                var caixa = el("div", {classe: "grafico"});
                var fig = el("figure", {classe: "figura comparar-figura"}, [
                        el("figcaption", {classe: "figura-titulo", texto: titulo}),
                        caixa,
                        nota ? el("p", {classe: "nota", texto: nota}) : null
                ]);
                partes.graficos.appendChild(fig);
                return {fig: fig, caixa: caixa};
        }
        function desenharGraficos() {
                var c = EJA.limpar(partes.graficos);
                var ls = lugares();
                if (!ls.length) {
                        c.appendChild(el("p", {classe: "nota", texto: "Escolha pelo menos um lugar."}));
                        return;
                }
                // A parte a até 30 minutos
                var f1 = figura("Demanda potencial" + daEtapa() + " a até 30 minutos a pé de uma escola com EJA, " +
                                est.ano);
                G.barras(f1.caixa, ls.map(function (l, k) {
                        var p = EJA.v(l.i, "p_ate30", o());
                        var d = EJA.v(l.i, "demanda", o());
                        return {nome: nome(l), valor: p, texto: fmt.pct(p, 0), cor: cor(k),
                                apoio: [{valor: fmt.curto(p * d), rotulo: "de " + fmt.curto(d) + " pessoas"}]};
                }), {max: 1, unidade: "a até 30 minutos a pé", rotulo: "A parte a até 30 minutos a pé, por lugar"});

                // Desde 2010
                var series = ls.map(function (l, k) {
                        return {nome: nome(l), cor: cor(k), forte: false, forma: "linha",
                                valores: EJA.ANOS.map(function (a) {
                                        return EJA.v(l.i, "p_ate30", {ano: a, etapa: est.etapa});
                                })};
                });
                var f2 = figura("Desde 2010: a parte a até 30 minutos a pé" + daEtapa(),
                                "Cada ano junta as escolas daquele ano com a moradia do Censo mais próximo: a do Censo 2010 em 2010; a do Censo 2022 em 2022 e 2025.");
                f2.fig.insertBefore(G.legenda(series), f2.caixa);
                G.linhas(f2.caixa, series, {rotulo: "A parte a até 30 minutos a pé, de 2010 a 2025, por lugar"});

                // As faixas de tempo
                var f3 = figura("Tempo a pé até a escola com EJA" + daEtapa() + " mais próxima, " + est.ano);
                f3.fig.insertBefore(G.legenda(EJA.FAIXAS), f3.caixa);
                G.empilhadas(f3.caixa, ls.map(function (l) {
                        return {nome: nome(l), valores: EJA.faixas(l.i, o()) || [0, 0, 0, 0, 0],
                                base: "de " + fmt.pessoas(EJA.v(l.i, "demanda", o()))};
                }), EJA.FAIXAS, {rotulo: "Faixas de tempo a pé, por lugar"});

                // As cinco situações
                var f4 = figura("As cinco situações da demanda potencial" + daEtapa() + ", " + est.ano,
                                "Toque numa parte da barra para ver o número.");
                f4.fig.insertBefore(G.legenda(EJA.SITUACOES.map(function (s) {
                        return {nome: s.nome, cor: s.cor};
                })), f4.caixa);
                G.empilhadas(f4.caixa, ls.map(function (l) {
                        return {nome: nome(l), valores: EJA.situacoes(l.i, o()) || [0, 0, 0, 0, 0],
                                base: "de " + fmt.pessoas(EJA.v(l.i, "demanda", o()))};
                }), EJA.SITUACOES, {rotulo: "As cinco situações, por lugar"});
        }

        // 4. A tabela dos números -------------------------------------------------------
        function desenharTabela() {
                var c = EJA.limpar(partes.tabela);
                var ls = lugares();
                if (!ls.length) {
                        return;
                }
                function semEja(l) {
                        if (l.nivel === "Município") {
                                var n = EJA.of(l.i, "n_esc_eja", o());
                                return n === null ? "sem dado" : (n === 0 ? "sim" : "não");
                        }
                        return fmt.n(EJA.of(l.i, "n_mun", o()) - EJA.of(l.i, "n_mun_com_eja", o())) + " de " +
                                fmt.n(EJA.of(l.i, "n_mun", o()));
                }
                var linhas = [
                        ["Demanda potencial" + daEtapa(), function (l) {
                                return fmt.n(EJA.v(l.i, "demanda", o()));
                        }],
                        ["A até 30 minutos a pé de uma escola com EJA", function (l) {
                                return fmt.pct(EJA.v(l.i, "p_ate30", o()), 0);
                        }],
                        ["Metade da demanda está a até", function (l) {
                                return fmt.min(EJA.tempoMediano(l.i, o()));
                        }],
                        ["Pessoas a mais de 30 minutos a pé", function (l) {
                                var p = EJA.v(l.i, "p_ate30", o());
                                return p === null ? "sem dado" : fmt.n((1 - p) * EJA.v(l.i, "demanda", o()));
                        }],
                        ["Escolas com EJA", function (l) {
                                return fmt.n(EJA.of(l.i, "n_esc_eja", o()));
                        }],
                        ["Escolas públicas", function (l) {
                                return fmt.n(EJA.of(l.i, "n_esc_pub", o()));
                        }],
                        ["Municípios sem escola com EJA" + daEtapa(), semEja],
                        ["Matrículas de EJA (presenciais, semipresenciais ou a distância)", function (l) {
                                return fmt.n(EJA.of(l.i, "mat_eja", o()));
                        }],
                        ["Taxa de atendimento (matrículas para cada 100 pessoas da demanda)", function (l) {
                                return fmt.dec(100 * EJA.of(l.i, "taxa", o()), 1);
                        }],
                        ["Longe de estrada, perto de rio", function (l) {
                                return fmt.pct(EJA.v(l.i, "dec_fluvial", o()));
                        }]
                ];
                var tab = el("table", {classe: "tabela tabela-comparar"}, [
                        el("caption", {texto: "Os números de cada lugar, " + est.ano + ", " +
                                               EJA.rotulos.etapaFrase[est.etapa]}),
                        el("thead", null, el("tr", null, [el("th", {scope: "col", texto: "Medida"})].concat(
                                ls.map(function (l, k) {
                                        return el("th", {scope: "col", classe: "num"}, [
                                                el("span", {classe: "chave", style: "--cor:" + cor(k),
                                                            "aria-hidden": "true"}),
                                                " " + nome(l)
                                        ]);
                                })))),
                        el("tbody", null, linhas.map(function (ln) {
                                return el("tr", null, [el("th", {scope: "row", texto: ln[0]})].concat(
                                        ls.map(function (l) {
                                                return el("td", {classe: "num", texto: ln[1](l)});
                                        })));
                        }))
                ]);
                c.appendChild(el("div", {classe: "tabela-rolagem"}, tab));
                var temBrasil = ls.some(function (l) {
                        return l.nivel === "Brasil";
                });
                c.appendChild(el("p", {classe: "nota",
                                       texto: (temBrasil ? EJA.frasePresidio() : EJA.FRASE_PRESIDIO_LUGAR) +
                                               " A taxa de atendimento compara as matrículas de um ano com a população do Censo: não diz quanto da demanda está na escola."}));
        }

        // 5. A página -----------------------------------------------------------------------
        function mudou() {
                endereco();
                desenharFichas();
                desenharGraficos();
                desenharTabela();
        }
        function montar() {
                EJA.limpar(alvo);
                partes.fichas = el("ul", {classe: "fichas-lugares", "aria-label": "Lugares na comparação"});
                partes.buscaCaixa = el("div", {classe: "comparar-busca"}, EJA.busca({
                        rotulo: "Pôr outro lugar",
                        dica: "Município, estado ou região",
                        niveis: ["UF", "Região", "Brasil"],
                        aoEscolher: function (l) {
                                if (est.codigos.indexOf(l.codigo) < 0 && est.codigos.length < MAXIMO) {
                                        est.codigos.push(l.codigo);
                                }
                                mudou();
                        }
                }));
                partes.cheio = el("p", {classe: "nota",
                                        texto: "São seis lugares, o máximo. Tire um para pôr outro."});
                partes.graficos = el("div", {classe: "comparar-graficos"});
                partes.tabela = el("div", {classe: "comparar-tabela"});
                alvo.appendChild(el("section", {classe: "abertura abertura-texto-so", "aria-labelledby": "t-comparar"},
                        el("div", {classe: "largura"}, [
                                el("p", {classe: "sobretitulo", texto: "Comparar"}),
                                el("h1", {id: "t-comparar", texto: "Lugares lado a lado"}),
                                el("p", {classe: "lead",
                                         texto: "Escolha até seis lugares: municípios, estados, grandes regiões ou o Brasil. Os gráficos e a tabela mostram os mesmos números para todos."}),
                                partes.fichas,
                                partes.buscaCaixa,
                                partes.cheio
                        ])));
                alvo.appendChild(el("div", {classe: "lugar-controles"},
                        el("div", {classe: "largura lugar-controles-grade"}, [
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
                        ])));
                alvo.appendChild(el("section", {classe: "bloco", "aria-label": "Gráficos"},
                        el("div", {classe: "largura comparar-grade"}, partes.graficos)));
                alvo.appendChild(el("section", {classe: "bloco bloco-alt", "aria-labelledby": "t-comparar-numeros"},
                        el("div", {classe: "largura"}, [
                                el("h2", {id: "t-comparar-numeros", texto: "Os números"}),
                                el("div", {classe: "bloco-corpo"}, partes.tabela)
                        ])));
                mudou();
        }

        EJA.paginas.comparar = {
                mostrar: function (p) {
                        var cods = (p[0] || "").split(",").filter(function (c) {
                                return c && EJA.lugarPorCodigo(c);
                        }).map(function (c) {
                                return EJA.lugarPorCodigo(c).codigo;
                        });
                        // Sem repetir e no máximo seis
                        est.codigos = cods.filter(function (c, k) {
                                return cods.indexOf(c) === k;
                        }).slice(0, MAXIMO);
                        if (!est.codigos.length) {
                                est.codigos = padrao();
                        }
                        est.ano = EJA.ANOS.indexOf(Number(p[1])) >= 0 ? Number(p[1]) : EJA.ANO_FINAL;
                        est.etapa = EJA.ETAPAS.indexOf(p[2]) >= 0 ? p[2] : "total";
                        montar();
                        return "Comparar";
                },
                redesenhar: function () {
                        if (alvo.firstChild) {
                                desenharGraficos();
                        }
                }
        };
})();
