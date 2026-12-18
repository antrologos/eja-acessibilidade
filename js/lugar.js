/* =============================================================================
   lugar.js

   A página de um lugar: um município (#/lugar/<código IBGE>), um estado
   (#/lugar/<sigla>) ou uma grande região (#/lugar/<nome>), com /<ano>/
   <etapa> opcionais. De cima para baixo:

     1. o caminho (Brasil › região › estado), o nome e os botões do ano e da
        etapa (presos no alto da tela enquanto a página rola, numa linha só);
     2. o número principal: a parte da demanda potencial a até 30 minutos a
        pé de uma escola com EJA;
     3. seis cartões: demanda, tempo, área rural ou municípios sem EJA,
        escolas, matrículas e taxa de atendimento;
     4. a comparação com os lugares acima (estado, grande região, Brasil),
        hoje e desde 2010; na grande região, com as outras quatro;
     5. o tempo de caminhada: no município, as faixas de tempo; no estado e
        na grande região, a curva de 0 a 120 minutos com a régua;
     6. as cinco situações;
     7. o mapa: no município, os hexágonos e as escolas; no estado e na
        grande região, os municípios;
     8. no estado e na grande região, os municípios (e, na grande região,
        os estados) com mais gente longe ou com a menor parte perto;
     9. no município, as escolas públicas sem EJA mais próximas de quem está
        longe e as escolas com EJA com mais gente por perto;
    10. se houver, a demanda longe de estrada, perto de rio, e a das ilhas
        sem ligação por terra.

   A troca do ano ou da etapa redesenha os números e os gráficos; o mapa só
   troca as cores. Sem código no endereço (#/buscar), a página mostra só a
   busca.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var G = EJA.graficos;
        var M = EJA.mapas;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var B = EJA.BRASIL;
        var alvo = EJA.$("lugar-conteudo");
        var lugar = null;       // o lugar da página
        var acima = [];         // os lugares acima dele, do Brasil para baixo
        var est = {ano: EJA.ANO_FINAL, etapa: "total", ordem: "longe", minuto: 30};
        var partes = {};        // os elementos de cada bloco
        var mapa = null;        // o mapa (M.hexagonos ou M.municipios)
        var mapaRio = null;     // o mapa dos hexágonos pela distância pelo rio
        var situacoes = null;

        function eMun() {
                return lugar.nivel === "Município";
        }
        function o(extra) {
                var r = {ano: est.ano, etapa: est.etapa};
                Object.keys(extra || {}).forEach(function (k) {
                        r[k] = extra[k];
                });
                return r;
        }
        // "de ensino fundamental", "de ensino médio" ou nada
        function daEtapa() {
                return est.etapa === "total" ? "" : " de " + EJA.rotulos.etapaFrase[est.etapa];
        }
        function censo() {
                return est.ano === 2010 ? "Censo 2010" : "Censo 2022";
        }
        // "em Breves", "no Pará", "no Norte"
        function emLugar(l) {
                if (l.nivel === "UF") {
                        return EJA.ufEm(l.codigo);
                }
                return (l.nivel === "Município" ? "em " : "no ") + l.nome;
        }
        function maiuscula(t) {
                return t.charAt(0).toUpperCase() + t.slice(1);
        }
        var pessoas = fmt.pessoas;
        // Um bloco da página: o sobretítulo, o título e o corpo
        function bloco(id, sobre, titulo, classe) {
                var corpo = el("div", {classe: "bloco-corpo"});
                var t = el("h2", {id: "t-" + id, texto: titulo});
                var sec = el("section", {classe: "bloco" + (classe ? " " + classe : ""),
                                         "aria-labelledby": "t-" + id},
                             el("div", {classe: "largura"}, [
                                     sobre ? el("p", {classe: "sobretitulo", texto: sobre}) : null,
                                     t, corpo
                             ]));
                partes[id] = {sec: sec, corpo: corpo, titulo: t};
                return sec;
        }
        // Os municípios do estado ou da grande região
        var municipios = [];

        // As pessoas longe de estrada, perto de rio, no ano escolhido, todas
        // as etapas: o número exato da tabela (Brasil, estados e municípios
        // com 100 pessoas ou mais nessa situação; na grande região, a soma
        // dos estados); sem ele, null (vale a proporção vezes a demanda)
        function rioLinha() {
                var ls = EJA.linhasDiag("fluvial", function (x) {
                        if (x.ano !== est.ano) {
                                return false;
                        }
                        if (lugar.nivel === "Município") {
                                return x.nivel === "Município" && String(x.code_muni) === lugar.codigo;
                        }
                        if (lugar.nivel === "UF") {
                                return x.nivel === "UF" && x.uf === lugar.codigo;
                        }
                        return x.nivel === "UF" && EJA.dados.meta.regiao_uf[x.uf] === lugar.codigo;
                });
                if (!ls.length) {
                        return null;
                }
                return ls.reduce(function (s, x) {
                        return s + x.demanda_fluvial;
                }, 0);
        }

        // 1. O número principal ---------------------------------------------------
        function desenharDestaque() {
                var c = EJA.limpar(partes.destaque);
                var p = EJA.v(lugar.i, "p_ate30", o());
                var d = EJA.v(lugar.i, "demanda", o());
                c.appendChild(el("p", {classe: "sobretitulo",
                                       texto: est.ano + " · " + EJA.rotulos.etapaFrase[est.etapa]}));
                if (p === null || !(d > 0)) {
                        c.appendChild(el("p", {classe: "achado-titulo"},
                                         el("span", {classe: "frase",
                                                     texto: "Não há demanda potencial medida " + emLugar(lugar) +
                                                             " neste ano."})));
                        return;
                }
                c.appendChild(el("p", {classe: "achado-titulo"}, [
                        el("span", {classe: "numero", texto: fmt.pct(p, 0)}),
                        el("span", {classe: "frase",
                                    texto: "da demanda potencial" + daEtapa() + " " + EJA.deLugar(lugar) +
                                            " mora a até 30 minutos a pé de uma escola com EJA" +
                                            daEtapa() + "."})
                ]));
                // A frase de apoio, com os casos de ninguém perto e de todos perto
                if (Math.round(p * d) === 0) {
                        c.appendChild(el("p", {classe: "achado-apoio"}, [
                                el("strong", {texto: "Nenhuma"}), " das " + fmt.curto(d) +
                                " pessoas da demanda potencial está perto."
                        ]));
                } else if (Math.round((1 - p) * d) === 0) {
                        c.appendChild(el("p", {classe: "achado-apoio"}, [
                                "São ", el("strong", {texto: "todas"}), " as " + fmt.curto(d) +
                                " pessoas da demanda potencial."
                        ]));
                } else {
                        c.appendChild(el("p", {classe: "achado-apoio"}, [
                                "São ", el("strong", {texto: pessoas(p * d)}), ", de um total de " + fmt.curto(d) +
                                ". As outras " + fmt.curto((1 - p) * d) + " estão mais longe."
                        ]));
                }
                // Sem nenhuma escola com EJA: o município; no estado e na
                // grande região, quantos municípios
                var nEsc = EJA.of(lugar.i, "n_esc_eja", o());
                if (eMun() && nEsc === 0) {
                        c.appendChild(el("p", {classe: "alerta"}, [
                                el("strong", {texto: "Em " + est.ano + ", nenhuma escola pública de " +
                                                      lugar.nome + " tinha EJA" + daEtapa() + "."}),
                                p > 0 ? " Quem está perto tem uma escola com EJA de um município vizinho a até 30 minutos a pé." :
                                        " Ninguém tem uma escola com EJA de município vizinho a até 30 minutos a pé."
                        ]));
                }
                if (!eMun()) {
                        var nMun = EJA.of(lugar.i, "n_mun", o());
                        var nSem = nMun - EJA.of(lugar.i, "n_mun_com_eja", o());
                        if (nSem > 0) {
                                c.appendChild(el("p", {classe: "alerta"}, [
                                        el("strong", {texto: "Em " + est.ano + ", " + fmt.n(nSem) + " dos " +
                                                              fmt.n(nMun) + " municípios " + EJA.deLugar(lugar) +
                                                              (nSem === 1 ? " não tinha" : " não tinham") +
                                                              " nenhuma escola com EJA" + daEtapa() + "."})
                                ]));
                        }
                }
                c.appendChild(el("p", {classe: "nota",
                                       texto: "Escolas das redes estadual e municipal com matrícula de EJA em " +
                                               est.ano + "; moradia pelo " + censo() + ". " +
                                               EJA.FRASE_PRESIDIO_LUGAR}));
        }

        // 2. Os cartões -----------------------------------------------------------
        function cartao(rotulo, valor, apoio) {
                return el("div", {classe: "cartao-numero"}, [
                        el("span", {classe: "rotulo", texto: rotulo}),
                        el("span", {classe: "valor", texto: valor}),
                        el("span", {classe: "apoio", texto: apoio})
                ]);
        }
        function desenharCartoes() {
                var c = EJA.limpar(partes.cartoes);
                var d = EJA.v(lugar.i, "demanda", o());
                var dRural = EJA.v(lugar.i, "demanda", o({situacao: "Rural"}));
                var pop = EJA.v(lugar.i, "pop15", o());
                var t = EJA.tempoMediano(lugar.i, o());
                var nEja = EJA.of(lugar.i, "n_esc_eja", o());
                var nPub = EJA.of(lugar.i, "n_esc_pub", o());
                var mat = EJA.of(lugar.i, "mat_eja", o());
                var taxa = EJA.of(lugar.i, "taxa", o());
                c.appendChild(cartao("Demanda potencial" + daEtapa(),
                        d === null ? "sem dado" : fmt.curto(d),
                        (d > 0 && pop > 0 ? fmt.pct(d / pop, 0) + " da população de 15 anos ou mais · " : "") +
                        censo()));
                c.appendChild(cartao(t === Infinity ? "Metade da demanda está a" : "Metade da demanda está a até",
                        t === null ? "sem dado" : fmt.min(t),
                        "a pé da escola com EJA" + daEtapa() + " mais próxima"));
                if (eMun()) {
                        c.appendChild(cartao("Na área rural",
                                d > 0 ? fmt.pct((dRural || 0) / d, 0) : "sem dado",
                                "da demanda potencial" + daEtapa() + " mora na área rural"));
                } else {
                        var nMun = EJA.of(lugar.i, "n_mun", o());
                        var nSem = nMun - EJA.of(lugar.i, "n_mun_com_eja", o());
                        c.appendChild(cartao("Municípios sem escola com EJA" + daEtapa(),
                                fmt.n(nSem), "de " + fmt.n(nMun) + " municípios, em " + est.ano));
                }
                c.appendChild(cartao("Escolas com EJA" + daEtapa(),
                        nEja === null ? "sem dado" : fmt.n(nEja),
                        nPub === null ? "" : "de " + fmt.n(nPub) + (nPub === 1 ? " escola pública" : " escolas públicas") +
                        " em " + est.ano));
                c.appendChild(cartao("Matrículas de EJA" + daEtapa(),
                        mat === null ? "sem dado" : fmt.n(mat),
                        mat === 0 ? "nenhuma matrícula nas escolas públicas em " + est.ano :
                        "presenciais, semipresenciais ou a distância, em " + est.ano));
                c.appendChild(cartao("Taxa de atendimento",
                        taxa === null || !(d > 0) ? "sem dado" : fmt.dec(100 * taxa, 1),
                        "matrículas de EJA" + daEtapa() + " para cada 100 pessoas da demanda potencial"));
        }

        // 3. A comparação com os lugares acima ----------------------------------------
        function comparar(a, b) {
                if (Math.round(100 * a) === Math.round(100 * b)) {
                        return "igual à";
                }
                return a > b ? "maior que a" : "menor que a";
        }
        // Os lugares da comparação: o da página, forte, e os de cima (na
        // grande região, as cinco e o Brasil). nome: o rótulo nas barras
        function lugaresComparados() {
                var lista = [];
                if (lugar.nivel === "Região") {
                        EJA.dados.meta.regioes.forEach(function (r) {
                                var l = EJA.lugar("Região", r);
                                lista.push({l: l, nome: l.nome, forte: l.codigo === lugar.codigo});
                        });
                        lista.push({l: EJA.lugar("Brasil", "Brasil"), nome: "Brasil"});
                        return lista;
                }
                lista.push({l: lugar, nome: EJA.nomeLista(lugar), forte: true});
                acima.slice().reverse().forEach(function (l) {
                        // No município, o estado e o Brasil; no estado, a
                        // grande região e o Brasil
                        if (eMun() && l.nivel === "Região") {
                                return;
                        }
                        lista.push({l: l, nome: l.nivel === "UF" ? EJA.nomeLista(l) : l.nome});
                });
                // O município com o nome do estado (São Paulo, Rio de Janeiro)
                if (eMun() && lista[1] && lista[1].l.nome === lugar.nome) {
                        lista[0].nome = lugar.nome + " (município)";
                        lista[1].nome = lugar.nome + " (estado)";
                }
                return lista;
        }
        function desenharComparacao() {
                var c = EJA.limpar(partes.comparacao.corpo);
                var lista = lugaresComparados();
                var pm = EJA.v(lugar.i, "p_ate30", o());
                if (pm === null) {
                        c.appendChild(el("p", {classe: "nota", texto: "Sem dado para este ano."}));
                        return;
                }
                var frase;
                if (lugar.nivel === "Região") {
                        partes.comparacao.titulo.textContent = "O " + lugar.nome + ", as outras grandes regiões e o Brasil";
                        var pb = EJA.v(B, "p_ate30", o());
                        frase = maiuscula(emLugar(lugar)) + ", a parte da demanda perto da escola com EJA" + daEtapa() +
                                " (" + fmt.pct(pm, 0) + ") é " + comparar(pm, pb) + " do Brasil (" + fmt.pct(pb, 0) + ").";
                } else {
                        var a = lista[1];
                        var b = lista[2];
                        var pa = EJA.v(a.l.i, "p_ate30", o());
                        var pb2 = EJA.v(b.l.i, "p_ate30", o());
                        var deA = a.l.nivel === "UF" ? (a.nome.indexOf("(estado)") > 0 ? "do estado" : EJA.ufDe(a.l.codigo)) :
                                "do " + a.l.nome;
                        partes.comparacao.titulo.textContent = lista.map(function (x) {
                                return x.nome;
                        }).join(", ").replace(/, ([^,]*)$/, " e $1");
                        // Quando as duas comparações vão no mesmo sentido, a
                        // segunda não repete o "menor que" ("e a do Brasil")
                        var cA = comparar(pm, pa);
                        var cB = comparar(pm, pb2);
                        if (cA === cB) {
                                cB = cA === "igual à" ? "à" : "a";
                        }
                        frase = maiuscula(emLugar(lugar)) + ", a parte da demanda perto da escola com EJA" + daEtapa() +
                                " (" + fmt.pct(pm, 0) + ") é " + cA + " " + deA + " (" + fmt.pct(pa, 0) +
                                ") e " + cB + " do Brasil (" + fmt.pct(pb2, 0) + ").";
                }
                c.appendChild(el("p", {classe: "bloco-frase", texto: frase}));
                var grade = el("div", {classe: "duas-colunas"});
                c.appendChild(grade);
                // As barras do ano escolhido
                var fig1 = el("figure", {classe: "figura"}, [
                        el("figcaption", {classe: "figura-titulo",
                                          texto: "A até 30 minutos a pé de uma escola com EJA" + daEtapa() +
                                                  ", " + est.ano})
                ]);
                var caixa1 = el("div", {classe: "grafico"});
                fig1.appendChild(caixa1);
                grade.appendChild(fig1);
                var linhas = lista.map(function (x) {
                        var p = EJA.v(x.l.i, "p_ate30", o());
                        var d = EJA.v(x.l.i, "demanda", o());
                        return {nome: x.nome, valor: p, texto: fmt.pct(p, 0),
                                cor: x.forte ? EJA.cores.verdeMedio : "#a9bcab", fraca: !x.forte,
                                href: x.forte || x.l.nivel === "Brasil" ? null : EJA.enderecoLugar(x.l.codigo),
                                apoio: [{valor: fmt.curto(p * d), rotulo: "de " + fmt.curto(d) + " pessoas"}]};
                });
                G.barras(caixa1, linhas, {max: 1, unidade: "a até 30 minutos a pé",
                                          rotulo: "Comparação com os lugares acima"});
                // As linhas desde 2010
                var fig2 = el("figure", {classe: "figura"}, [
                        el("figcaption", {classe: "figura-titulo", texto: "Desde 2010"})
                ]);
                var cores = [EJA.cores.verdeMedio, EJA.cores.malvaClara, "#bfa35c", EJA.cores.azul, "#da6f4a",
                             EJA.cores.malva];
                var series = lista.map(function (x, k) {
                        var cor = lugar.nivel === "Região" ? (x.forte ? EJA.cores.verdeMedio :
                                (x.l.nivel === "Brasil" ? EJA.cores.malva : "#c9c2c5")) : cores[k];
                        return {nome: x.nome, cor: cor, forte: x.forte, forma: "linha",
                                valores: EJA.ANOS.map(function (an) {
                                        return EJA.v(x.l.i, "p_ate30", {ano: an, etapa: est.etapa});
                                })};
                });
                // Na grande região, a legenda só nomeia ela e o Brasil
                fig2.appendChild(G.legenda(lugar.nivel === "Região" ? series.filter(function (s) {
                        return s.forte || s.nome === "Brasil";
                }).concat([{nome: "Outras grandes regiões", cor: "#c9c2c5", forma: "linha"}]) : series));
                var caixa2 = el("div", {classe: "grafico"});
                fig2.appendChild(caixa2);
                grade.appendChild(fig2);
                G.linhas(caixa2, series, {rotulo: "Demanda potencial a até 30 minutos a pé de uma escola com EJA, de 2010 a 2025"});
                c.appendChild(G.tabela("Demanda potencial" + daEtapa() + " a até 30 minutos a pé de uma escola com EJA",
                        ["Ano"].concat(series.map(function (s) {
                                return s.nome;
                        })),
                        EJA.ANOS.map(function (an, k) {
                                return [String(an)].concat(series.map(function (s) {
                                        return fmt.pct(s.valores[k], 0);
                                }));
                        })));
        }

        // 4. O tempo de caminhada -------------------------------------------------------
        function desenharTempo() {
                var c = EJA.limpar(partes.tempo.corpo);
                var areas = [["Total", eMun() ? "Todo o município" : "Total"], ["Urbana", "Área urbana"],
                             ["Rural", "Área rural"]];
                // No estado e na grande região, a curva de 0 a 120 minutos
                if (!eMun() && EJA.curva(lugar.i, o())) {
                        var cores = [EJA.cores.malva, EJA.cores.verdeMedio, "#bfa35c"];
                        var series = areas.map(function (a, k) {
                                return {nome: a[1], cor: cores[k], forte: k === 0,
                                        valores: EJA.curva(lugar.i, o({situacao: a[0]}))};
                        }).filter(function (s) {
                                return s.valores && EJA.v(lugar.i, "demanda", o({situacao: s.nome === "Área urbana" ?
                                        "Urbana" : (s.nome === "Área rural" ? "Rural" : "Total")})) > 0;
                        });
                        c.appendChild(el("p", {classe: "bloco-frase",
                                               texto: "Mova a régua para ver a parte da demanda potencial" + daEtapa() +
                                                       " a até cada tempo de caminhada da escola com EJA" + daEtapa() +
                                                       " mais próxima."}));
                        c.appendChild(G.legenda(series.map(function (s) {
                                return {nome: s.nome, cor: s.cor, forma: "linha"};
                        })));
                        var caixaC = el("div", {classe: "grafico grafico-medio"});
                        c.appendChild(caixaC);
                        G.curva(caixaC, series, {
                                minuto: est.minuto,
                                rotulo: "Parte da demanda potencial a até cada tempo a pé " + EJA.deLugar(lugar),
                                aoMudar: function (m) {
                                        est.minuto = m;
                                }
                        });
                        c.appendChild(G.tabela("Parte da demanda potencial" + daEtapa() + " a até cada tempo a pé, " + est.ano,
                                ["Tempo a pé"].concat(series.map(function (s) {
                                        return s.nome;
                                })),
                                [15, 30, 45, 60, 90, 120].map(function (t) {
                                        return ["a até " + t + " minutos"].concat(series.map(function (s) {
                                                return fmt.pct(s.valores[t], 0);
                                        }));
                                })));
                        return;
                }
                var linhas = areas.map(function (s) {
                        var d = EJA.v(lugar.i, "demanda", o({situacao: s[0]}));
                        return {nome: s[1], valores: EJA.faixas(lugar.i, o({situacao: s[0]})), demanda: d,
                                base: d > 0 ? "de " + pessoas(d) : null};
                }).filter(function (l) {
                        return l.valores && l.demanda > 0;
                });
                if (!linhas.length) {
                        c.appendChild(el("p", {classe: "nota", texto: "Sem dado para este ano."}));
                        return;
                }
                linhas.forEach(function (l) {
                        l.nome = l.nome + " · " + pessoas(l.demanda);
                });
                c.appendChild(el("p", {classe: "bloco-frase",
                                       texto: "Cada barra reparte a demanda potencial" + daEtapa() +
                                               " pelo tempo de caminhada até a escola com EJA" + daEtapa() +
                                               " mais próxima."}));
                c.appendChild(G.legenda(EJA.FAIXAS));
                var caixa = el("div", {classe: "grafico"});
                c.appendChild(caixa);
                G.empilhadas(caixa, linhas, EJA.FAIXAS, {rotulo: "Faixas de tempo a pé até a escola com EJA"});
                c.appendChild(G.tabela("Demanda potencial" + daEtapa() + " por tempo a pé até a escola com EJA, " + est.ano,
                        ["Área"].concat(EJA.FAIXAS.map(function (f) {
                                return f.nome;
                        })),
                        linhas.map(function (l) {
                                return [l.nome].concat(l.valores.map(function (v) {
                                        return fmt.pct(v, 0);
                                }));
                        })));
        }

        // 5. As cinco situações ----------------------------------------------------
        function desenharSituacoes() {
                var c = EJA.limpar(partes.situacoes.corpo);
                var p = EJA.v(lugar.i, "p_longe", o());
                var d = EJA.v(lugar.i, "demanda", o());
                if (p === null || !(d > 0)) {
                        c.appendChild(el("p", {classe: "nota", texto: "Sem dado para este ano."}));
                        return;
                }
                c.appendChild(el("p", {classe: "bloco-frase",
                                       texto: p * d < 0.5 ? "Toda a demanda potencial" + daEtapa() +
                                               " está a até 30 minutos a pé de uma escola com EJA." :
                                               maiuscula(pessoas(p * d)) + " (" + fmt.pct(p) + ") " +
                                               (Math.round(p * d) === 1 ? "está" : "estão") +
                                               " a mais de 30 minutos a pé. Cada pessoa da demanda potencial está numa das cinco situações abaixo; toque numa delas para destacá-la."}));
                var caixa = el("div", {classe: "grafico"});
                c.appendChild(caixa);
                situacoes = G.situacoes(caixa, function () {
                        var exato = est.etapa === "total" ? rioLinha() : null;
                        return {valores: EJA.situacoes(lugar.i, o()), demanda: EJA.v(lugar.i, "demanda", o()),
                                pessoas: [null, null, null, null, exato]};
                }, {rotulo: "As cinco situações da demanda potencial" + daEtapa() + " " + EJA.deLugar(lugar) +
                            ", " + est.ano});
        }

        // 6. O mapa ---------------------------------------------------------------------
        function montarMapa() {
                var c = EJA.limpar(partes.mapa.corpo);
                var caixa = el("div");
                if (eMun()) {
                        c.appendChild(el("p", {classe: "bloco-frase",
                                               texto: "Cada hexágono é um pedaço do município onde mora alguém. A cor mostra o tempo a pé até a escola com EJA mais próxima; os pontos pretos são as escolas com EJA."}));
                        c.appendChild(caixa);
                        mapa = M.hexagonos(caixa, {
                                codigo: lugar.codigo, ano: est.ano, etapa: est.etapa, modo: "tempo",
                                rotulo: "Mapa dos hexágonos de " + lugar.nome + " pelo tempo a pé até a escola com EJA"
                        });
                        return;
                }
                partes.mapa.titulo.textContent = "Os municípios " + EJA.deLugar(lugar) + " no mapa";
                c.appendChild(el("p", {classe: "bloco-frase",
                                       texto: "A cor de cada município mostra a parte da demanda potencial a até 30 minutos a pé de uma escola com EJA. Toque num município para ver o número dele."}));
                c.appendChild(caixa);
                var dentro = function (l) {
                        return lugar.nivel === "UF" ? l.uf === lugar.codigo :
                                EJA.dados.meta.regiao_uf[l.uf] === lugar.codigo;
                };
                var mm = M.municipios(caixa, {
                        rotulo: "Mapa dos municípios " + EJA.deLugar(lugar) +
                                " pela parte da demanda potencial a até 30 minutos a pé de uma escola com EJA",
                        filtro: dentro,
                        valor: function (i) {
                                return EJA.v(i, "p_ate30", o());
                        },
                        limites: [0.2, 0.4, 0.6, 0.8],
                        cores: EJA.cores.prop5,
                        rotulos: ["até 20%", "20 a 40%", "40 a 60%", "60 a 80%", "mais de 80%"],
                        tituloLegenda: function () {
                                return "Parte da demanda potencial" + daEtapa() +
                                        " a até 30 minutos a pé de uma escola com EJA, " + est.ano;
                        },
                        dica: function (l, v) {
                                return {titulo: l.nome + " (" + l.uf + ")",
                                        linhas: [{valor: fmt.pct(v, 0), rotulo: "a até 30 minutos a pé, " + est.ano}]};
                        },
                        info: function (l, v) {
                                var d = EJA.v(l.i, "demanda", o());
                                return el("div", {classe: "mapa-info-caixa"}, [
                                        el("p", null, el("strong", {texto: l.nome + " (" + l.uf + ")"})),
                                        el("p", null, v === null ? "Sem dado neste ano." :
                                           fmt.pct(v, 0) + " da demanda potencial" + daEtapa() + " (" + pessoas(d) +
                                           ") mora a até 30 minutos a pé de uma escola com EJA, em " + est.ano + "."),
                                        el("p", null, el("a", {classe: "botao botao-pequeno",
                                                               href: EJA.enderecoLugar(l.codigo)},
                                                         "Abrir a página de " + l.nome))
                                ]);
                        }
                });
                mapa = mm;
        }

        // 7. Os municípios (e, na grande região, os estados) ---------------------------
        function desenharMunicipios() {
                var c = EJA.limpar(partes.municipios.corpo);
                // Na grande região, os estados primeiro
                if (lugar.nivel === "Região") {
                        var ufs = EJA.dentro(lugar, "UF").map(function (u) {
                                var p = EJA.v(u.i, "p_ate30", o());
                                return {nome: u.nome, valor: p, texto: fmt.pct(p, 0), cor: EJA.cores.verdeMedio,
                                        href: EJA.enderecoLugar(u.codigo)};
                        }).sort(function (a, b) {
                                return b.valor - a.valor;
                        });
                        var figU = el("figure", {classe: "figura figura-estados"}, [
                                el("figcaption", {classe: "figura-titulo",
                                                  texto: "Os estados: a parte da demanda potencial" + daEtapa() +
                                                          " a até 30 minutos a pé, " + est.ano})
                        ]);
                        var caixaU = el("div", {classe: "grafico"});
                        figU.appendChild(caixaU);
                        c.appendChild(figU);
                        G.barras(caixaU, ufs, {max: 1, rotulo: "Os estados da grande região"});
                }
                var lista = municipios.map(function (m) {
                        var p = EJA.v(m.i, "p_ate30", o());
                        var d = EJA.v(m.i, "demanda", o());
                        return {m: m, p: p, d: d, longe: p === null || d === null ? null : (1 - p) * d,
                                esc: EJA.of(m.i, "n_esc_eja", o())};
                }).filter(function (x) {
                        return x.p !== null && x.d > 0;
                });
                c.appendChild(el("div", {classe: "controles"}, EJA.botoes("Ordem dos municípios", [
                        {valor: "longe", texto: "Mais gente longe"},
                        {valor: "perto", texto: "Menor parte perto"}
                ], est.ordem, function (v) {
                        est.ordem = v;
                        desenharMunicipios();
                })));
                var sel;
                if (est.ordem === "longe") {
                        sel = lista.slice().sort(function (a, b) {
                                return b.longe - a.longe;
                        }).slice(0, 10);
                } else {
                        sel = lista.filter(function (x) {
                                return x.d >= 1000;
                        }).sort(function (a, b) {
                                return a.p - b.p || b.d - a.d;
                        }).slice(0, 10);
                }
                var caixa = el("div", {classe: "grafico"});
                c.appendChild(caixa);
                var porLonge = est.ordem === "longe";
                G.barras(caixa, sel.map(function (x) {
                        return {nome: x.m.nome + (lugar.nivel === "Região" ? " (" + x.m.uf + ")" : "") + " · " +
                                        (porLonge ? fmt.pct(1 - x.p, 0) + " da demanda está longe" :
                                                    "demanda de " + pessoas(x.d)),
                                valor: porLonge ? x.longe : x.p,
                                texto: porLonge ? fmt.curto(x.longe) : fmt.pct(x.p, 0),
                                cor: porLonge ? EJA.cores.laranja : EJA.cores.verdeMedio,
                                href: EJA.enderecoLugar(x.m.codigo)};
                }), {max: porLonge ? null : 1,
                     rotulo: porLonge ? "Municípios com mais pessoas a mais de 30 minutos a pé" :
                             "Municípios com a menor parte da demanda a até 30 minutos a pé"});
                c.appendChild(el("p", {classe: "nota",
                                       texto: porLonge ? "Pessoas da demanda potencial" + daEtapa() +
                                               " a mais de 30 minutos a pé de uma escola com EJA, " + est.ano +
                                               ". Toque num município para abrir a página dele." :
                                               "Municípios com mil pessoas ou mais na demanda potencial" + daEtapa() +
                                               ". Toque num município para abrir a página dele."}));
                // A lista completa, em tabela, por nome
                var tab = lista.slice().sort(function (a, b) {
                        return a.m.nome.localeCompare(b.m.nome, "pt-BR");
                });
                var todos = G.tabela("Os " + fmt.n(tab.length) + " municípios " + EJA.deLugar(lugar) +
                                     ", " + est.ano + ", " + EJA.rotulos.etapaFrase[est.etapa],
                        ["Município", "Demanda potencial", "A até 30 minutos a pé", "Pessoas a mais de 30 minutos",
                         "Escolas com EJA"],
                        tab.map(function (x) {
                                return [x.m.nome + (lugar.nivel === "Região" ? " (" + x.m.uf + ")" : ""),
                                        fmt.n(x.d), fmt.pct(x.p, 0), fmt.n(x.longe), fmt.n(x.esc)];
                        }));
                todos.querySelector("summary").textContent = "Ver todos os municípios em tabela";
                c.appendChild(todos);
        }

        // 8. As escolas do município ---------------------------------------------------
        function listaEscolas(itens, valorDe, textoDe) {
                var max = Math.max.apply(null, itens.map(valorDe)) || 1;
                return el("ol", {classe: "escolas"}, itens.map(function (e) {
                        return el("li", null, [
                                el("span", {classe: "escola-nome", texto: M.nomeEscola(e.nome)}),
                                el("span", {classe: "escola-meta",
                                            texto: "Rede " + e.rede + " · área " +
                                                    String(e.loc || "").toLowerCase()}),
                                el("span", {classe: "escola-medidor", "aria-hidden": "true"},
                                   el("span", {style: "width:" + (100 * valorDe(e) / max).toFixed(1) + "%"})),
                                el("span", {classe: "escola-valor", texto: textoDe(e)})
                        ]);
                }));
        }
        function desenharEscolas() {
                var c = EJA.limpar(partes.escolas.corpo);
                c.appendChild(el("p", {classe: "nota", texto: "Carregando as escolas…"}));
                EJA.carregar("dados/escolas_destaque.js", function () {
                        EJA.limpar(c);
                        var cod = Number(lugar.codigo);
                        var S = EJA.destaque.sem;
                        var E = EJA.destaque.eja;
                        var sem = [];
                        var eja = [];
                        var k;
                        for (k = 0; k < S.cod.length; k++) {
                                if (S.mun[k] === cod) {
                                        sem.push({nome: S.nome[k], rede: S.rede[k], loc: S.loc[k],
                                                  longe: S.longe[k]});
                                }
                        }
                        for (k = 0; k < E.cod.length; k++) {
                                if (E.mun[k] === cod) {
                                        eja.push({nome: E.nome[k], rede: E.rede[k], loc: E.loc[k],
                                                  mat: E.mat[k], prox30: E.prox30[k]});
                                }
                        }
                        if (sem.length) {
                                c.appendChild(el("p", {classe: "bloco-frase",
                                                       texto: "Estas escolas públicas não tinham EJA em 2025. Cada uma é a escola pública mais próxima de pessoas da demanda potencial que estão a mais de 30 minutos a pé de uma escola com EJA; o número ao lado diz quantas."}));
                                c.appendChild(listaEscolas(sem.slice(0, 5), function (e) {
                                        return e.longe;
                                }, function (e) {
                                        return pessoas(e.longe);
                                }));
                                c.appendChild(el("p", {classe: "nota",
                                                       texto: "Dados de 2025, todas as etapas; não mudam com os botões do ano e da etapa."}));
                        } else {
                                c.appendChild(el("p", {classe: "bloco-frase",
                                                       texto: "Nos dados de 2025, nenhuma escola pública sem EJA é a mais próxima de quem está a mais de 30 minutos a pé de uma escola com EJA."}));
                        }
                        if (eja.length) {
                                c.appendChild(el("details", {classe: "dados-tabela"}, [
                                        el("summary", {texto: "Ver as escolas com EJA com mais gente por perto"}),
                                        listaEscolas(eja.slice(0, 5), function (e) {
                                                return e.prox30;
                                        }, function (e) {
                                                return pessoas(e.prox30) + " a até 30 min · " + fmt.n(e.mat) +
                                                        (e.mat === 1 ? " matrícula" : " matrículas");
                                        }),
                                        el("p", {classe: "nota",
                                                 texto: "Pessoas da demanda potencial a até 30 minutos a pé que têm esta escola como a escola com EJA mais próxima, e matrículas de EJA da escola. Dados de 2025."})
                                ]));
                        }
                }, function () {
                        EJA.limpar(c).appendChild(el("p", {classe: "nota",
                                                           texto: "Não foi possível carregar as escolas."}));
                });
        }

        // 9. Longe de estrada, perto de rio ----------------------------------------
        function desenharRio() {
                var c = EJA.limpar(partes.rio.corpo);
                var p = EJA.v(lugar.i, "dec_fluvial", o({etapa: "total"}));
                var d = EJA.v(lugar.i, "demanda", o({etapa: "total"}));
                var ilha = EJA.v(lugar.i, "p_ilha_sem_ligacao", o({etapa: "total"}));
                // Só com 100 pessoas ou mais (o mesmo corte da página dos
                // rios): poucas pessoas perto de um lago ou represa, longe de
                // estrada, não fazem do município um lugar do acesso pelo rio
                var temRio = p > 0 && p * d >= 100;
                var temIlha = ilha > 0 && ilha * d >= 100;
                var tem = temRio || temIlha;
                partes.rio.sec.hidden = !tem;
                if (!tem) {
                        return;
                }
                var km = EJA.v(lugar.i, "km_porto_mediano", o({etapa: "total"}));
                var cartoes = el("div", {classe: "cartoes cartoes-3"});
                if (temRio) {
                        var exato = rioLinha();
                        cartoes.appendChild(cartao("Moram longe de estrada e perto de rio",
                                                   fmt.curto(exato === null ? p * d : exato),
                                                   "pessoas · " + fmt.pct(p) + " da demanda potencial, " + est.ano));
                        if (km !== null) {
                                cartoes.appendChild(cartao("Metade delas está a até", fmt.km(km),
                                                           "do porto, pelo rio"));
                        }
                }
                if (temIlha) {
                        cartoes.appendChild(cartao("Em ilhas sem ligação por terra", fmt.curto(ilha * d),
                                                   "pessoas, em ilhas sem escola com EJA"));
                }
                c.appendChild(cartoes);
                c.appendChild(el("p", {classe: "nota",
                                       texto: "Moram no campo, sem estrada a até 1,6 km, com rio a até 1 km e sem escola com EJA a até 30 minutos a pé. O porto é o ponto do rio de onde se chega a pé, em até 30 minutos, a uma escola com EJA; a distância é medida pelo rio. Todas as etapas."}));
                c.appendChild(el("p", {classe: "bloco-acao"}, el("a", {classe: "botao botao-claro", href: "#/rios"},
                                               "Ler: a Amazônia e os rios →")));
                // No município, o mapa dos hexágonos pela distância pelo rio
                // até o porto, com o satélite por baixo (feito uma vez só:
                // não muda com o ano)
                if (eMun() && temRio && !partes.rioMapa) {
                        var caixa = el("div");
                        partes.rioMapa = el("div", {classe: "bloco-corpo", id: "mapa-rio-municipio"}, [
                                el("p", {classe: "bloco-frase",
                                         texto: "No mapa, com o satélite por baixo, os hexágonos onde a estrada não chega vão do amarelo (o porto da escola com EJA fica perto, pelo rio) à terracota escura (fica a mais de 100 km). Em verde, quem já tem escola com EJA a até 30 minutos a pé; em cinza-claro, quem está longe da escola, mas tem caminho por terra. Toque num hexágono para ver a distância e quantas pessoas moram nele (" + EJA.ANO_FINAL + ")."}),
                                caixa
                        ]);
                        partes.rio.corpo.parentNode.appendChild(partes.rioMapa);
                        // (o M.hexagonos só pede os hexágonos quando o mapa
                        // chega perto da tela)
                        mapaRio = M.hexagonos(caixa, {
                                codigo: lugar.codigo, ano: EJA.ANO_FINAL, etapa: "total", modo: "rio",
                                rotulo: "Mapa de " + lugar.nome + ": os hexágonos pela distância pelo rio até o porto"
                        });
                }
                if (partes.rioMapa) {
                        partes.rioMapa.hidden = !temRio;
                }
        }

        // 9b. Quem mora em presídio ---------------------------------------------------
        // Do Censo 2022 (moradia) e do Censo Escolar 2025 (escolas nas
        // unidades); não muda com o ano nem com a etapa
        function desenharPresidio() {
                partes.presidio.sec.hidden = true;
                EJA.carregar("dados/prioridades.js", function () {
                        var P = EJA.prioridade.presidio;
                        var dem = 0;
                        var com = 0;
                        var esc = 0;
                        for (var k = 0; k < P.mun.length; k++) {
                                var l = eMun() ? null : EJA.lugar("Município", String(P.mun[k]));
                                var dentro = eMun() ? String(P.mun[k]) === String(lugar.codigo) :
                                        l && (lugar.nivel === "UF" ? l.uf === lugar.codigo :
                                              EJA.dados.meta.regiao_uf[l.uf] === lugar.codigo);
                                if (dentro) {
                                        dem += P.dem[k];
                                        com += P.com[k];
                                        esc += P.esc[k] || 0;
                                }
                        }
                        if (dem < 1) {
                                return;
                        }
                        var c = EJA.limpar(partes.presidio.corpo);
                        c.appendChild(el("div", {classe: "cartoes cartoes-3"}, [
                                cartao("Demanda potencial que mora em presídio", fmt.curto(dem),
                                       "pessoas, Censo 2022"),
                                cartao("Em presídio com escola com EJA", fmt.pct(com / dem),
                                       fmt.curto(com) + " pessoas"),
                                cartao("Escolas com EJA em unidades prisionais ou socioeducativas", fmt.n(esc),
                                       "em 2025")
                        ]));
                        c.appendChild(el("p", {classe: "nota",
                                               texto: "Pessoas da demanda potencial que moravam em estabelecimento penal no Censo 2022. Estão na demanda potencial, mas fora das medidas de caminhada: a escola delas é a da própria unidade. \"Com escola com EJA\": o presídio tem escola com EJA dentro dele em 2025."}));
                        partes.presidio.sec.hidden = false;
                });
        }

        // 10. A página -----------------------------------------------------------------
        function atualizar() {
                desenharDestaque();
                desenharCartoes();
                desenharComparacao();
                desenharTempo();
                desenharSituacoes();
                if (!eMun()) {
                        desenharMunicipios();
                }
                desenharRio();
        }
        function endereco() {
                var h = "#/lugar/" + encodeURIComponent(lugar.codigo) + "/" + est.ano + "/" + est.etapa;
                if (window.history && history.replaceState) {
                        history.replaceState(null, "", h);
                }
        }
        function mudou() {
                endereco();
                atualizar();
                // Os hexágonos do município trocam de ano e etapa; os
                // municípios do estado ou da região, só de cor
                if (mapa && mapa.definir) {
                        mapa.definir(est);
                } else if (mapa) {
                        mapa.pintar();
                }
        }
        function subtitulo() {
                if (eMun()) {
                        return "Município " + EJA.ufDe(lugar.uf) + " · região " + EJA.dados.meta.regiao_uf[lugar.uf];
                }
                if (lugar.nivel === "UF") {
                        return "Estado da região " + EJA.dados.meta.regiao_uf[lugar.codigo] + " · " +
                                fmt.n(municipios.length) + " municípios";
                }
                return "Grande região · " + fmt.n(EJA.dentro(lugar, "UF").length) + " estados e " +
                        fmt.n(municipios.length) + " municípios";
        }
        function montar() {
                M.desfazer(mapa);
                M.desfazer(mapaRio);
                mapa = null;
                mapaRio = null;
                EJA.limpar(alvo);
                partes = {};
                acima = EJA.acima(lugar);
                municipios = eMun() ? [] : EJA.dentro(lugar, "Município");
                var migalhas = [el("a", {href: "#/", texto: "Brasil"})];
                acima.slice(1).forEach(function (l) {
                        migalhas.push(el("span", {"aria-hidden": "true", texto: " › "}));
                        migalhas.push(el("a", {href: EJA.enderecoLugar(l.codigo), texto: l.nome}));
                });
                migalhas.push(el("span", {"aria-hidden": "true", texto: " › "}));
                migalhas.push(el("span", {"aria-current": "page", texto: lugar.nome}));
                var controles = el("div", {classe: "lugar-controles"},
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
                        ]));
                partes.destaque = el("div", {classe: "largura lugar-destaque"});
                partes.cartoes = el("div", {classe: "largura cartoes cartoes-6"});
                var blocos = [
                        el("header", {classe: "lugar-topo"}, el("div", {classe: "largura"}, [
                                el("nav", {classe: "migalhas", "aria-label": "Você está em"}, migalhas),
                                el("h1", null, lugar.nome),
                                el("p", {classe: "lugar-sub", texto: subtitulo()})
                        ])),
                        controles,
                        el("section", {classe: "bloco bloco-destaque", "aria-label": "Número principal"},
                           [partes.destaque, partes.cartoes]),
                        bloco("comparacao", "Comparação", ""),
                        bloco("tempo", "Tempo de caminhada", "Quanto tempo até a escola com EJA", "bloco-alt"),
                        bloco("situacoes", "Quem está longe", "As cinco situações"),
                        bloco("mapa", "No mapa", eMun() ? "Onde mora a demanda, e a que distância da escola" : "",
                              "bloco-alt")
                ];
                if (eMun()) {
                        blocos.push(bloco("escolas", "Escolas", "As escolas públicas sem EJA mais próximas de quem está longe"));
                } else {
                        blocos.push(bloco("municipios", "Os municípios", "Onde há mais gente longe da escola com EJA"));
                }
                blocos.push(bloco("rio", "Onde a estrada não chega", "Quem depende do rio para chegar à escola", "bloco-rio"));
                blocos.push(bloco("presidio", "Presídios", "Quem mora em presídio"));
                blocos.push(el("section", {classe: "bloco bloco-alt", "aria-labelledby": "t-outro"},
                        el("div", {classe: "largura texto-estreito"}, [
                                el("h2", {id: "t-outro", texto: "Ver outro lugar"}),
                                EJA.busca({rotulo: "Nome do município ou do estado"}),
                                el("p", {classe: "bloco-acao"}, el("a", {classe: "link-seta",
                                        href: "#/comparar/" + encodeURIComponent(lugar.codigo) + "," +
                                              encodeURIComponent(eMun() ? lugar.uf : (lugar.nivel === "UF" ?
                                                      EJA.dados.meta.regiao_uf[lugar.codigo] : "Brasil"))},
                                        "Comparar com outros lugares"))
                        ])));
                alvo.appendChild(el("article", {classe: "lugar"}, blocos));
                atualizar();
                montarMapa();
                desenharPresidio();
                if (eMun()) {
                        EJA.aoEntrar(partes.escolas.sec, desenharEscolas);
                }
        }
        // A tela só da busca (#/buscar) e a do código que não existe
        function telaBusca(aviso) {
                EJA.limpar(alvo);
                var busca = EJA.busca({grande: true});
                alvo.appendChild(el("section", {classe: "abertura abertura-busca-so"},
                        el("div", {classe: "largura texto-estreito"}, [
                                el("p", {classe: "sobretitulo", texto: "Página do lugar"}),
                                el("h1", {texto: aviso || "Ache o seu município"}),
                                el("p", {classe: "lead",
                                         texto: "Cada município, cada estado e cada grande região tem uma página com os números, o mapa e a comparação com os lugares acima dele."}),
                                busca
                        ])));
                return busca;
        }

        EJA.paginas.lugar = {
                mostrar: function (p) {
                        if (!p[0]) {
                                lugar = null;
                                telaBusca();
                                return "Ache o seu município";
                        }
                        var novo = EJA.lugarPorCodigo(p[0]);
                        if (!novo || (novo.nivel !== "Município" && novo.nivel !== "UF" && novo.nivel !== "Região")) {
                                lugar = null;
                                telaBusca("Lugar não encontrado");
                                return "Lugar não encontrado";
                        }
                        lugar = novo;
                        est.ano = EJA.ANOS.indexOf(Number(p[1])) >= 0 ? Number(p[1]) : EJA.ANO_FINAL;
                        est.etapa = EJA.ETAPAS.indexOf(p[2]) >= 0 ? p[2] : "total";
                        montar();
                        return eMun() ? lugar.nome + " (" + lugar.uf + ")" : lugar.nome;
                },
                redesenhar: function () {
                        if (lugar) {
                                atualizar();
                        }
                }
        };
})();
