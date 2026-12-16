/* =============================================================================
   paginas.js

   As páginas do site (o texto fixo está no index.html; aqui, o que vem dos
   dados):
     inicio    os números principais de cada território e o mapa dos
               municípios
     lugar     o painel de um lugar (Brasil, grande região, UF, região
               imediata, concentração urbana, município), com as migalhas de
               navegação e os lugares de dentro
     comparar  lugares lado a lado e o ranking ordenável
     tabela    todas as medidas, com filtros e o download em CSV (gerado no
               navegador)
     sobre     o método, as limitações e as fontes; aqui, as tabelas de
               diagnóstico: acesso à malha, acesso fluvial, comunidades
               ribeirinhas na malha, destino só presencial e relevo
   O mapa ("Explorar o mapa") está em mapa.js.

   Base das proporções: toda a demanda potencial da etapa (a do Censo 2010
   em 2010; a do Censo 2022 em 2022 e 2025). Quem passa de 120 minutos, o
   limite do cálculo, ou não tem caminho a pé entra na base e fica fora das
   partes perto.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var G = EJA.graf;
        var D = EJA.dados;
        var ULTIMO = EJA.ANOS[EJA.ANOS.length - 1];
        var PRIMEIRO = EJA.ANOS[0];

        // 1. Funções comuns às páginas ------------------------------------------
        function o() {
                return {ano: EJA.estado.ano, etapa: EJA.estado.etapa, situacao: EJA.estado.situacao};
        }
        function contexto(semSituacao) {
                return EJA.contexto(o(), false, semSituacao);
        }
        var ETC = EJA.rotulos.etapaCurta;
        var SITC = EJA.rotulos.situacaoCurta;
        // As cinco faixas de tempo de um lugar (base: toda a demanda; a
        // última junta quem passa de 60 minutos e quem não tem caminho)
        function faixas(i, op) {
                var p15 = EJA.v(i, "p_ate15", op);
                var p30 = EJA.v(i, "p_ate30", op);
                var p45 = EJA.v(i, "p_ate45", op);
                var p60 = EJA.v(i, "p_ate60", op);
                if (p30 === null) {
                        return null;
                }
                return [p15, p30 - p15, p45 - p30, p60 - p45, 1 - p60];
        }
        function decomp(i, op) {
                var v = EJA.DECOMP.map(function (d) {
                        return EJA.v(i, d.chave, op);
                });
                return v[0] === null ? null : v;
        }
        // Os municípios (códigos) que estão dentro de um lugar
        function municipiosDe(l) {
                var s = {};
                EJA.lugares.forEach(function (x) {
                        if (x.nivel !== "Município") {
                                return;
                        }
                        var dentro = false;
                        if (l.nivel === "Município") {
                                dentro = x.codigo === l.codigo;
                        } else if (l.nivel === "Região imediata") {
                                dentro = x.pai === l.codigo;
                        } else if (l.nivel === "Unidade") {
                                dentro = x.cu === l.codigo;
                        } else if (l.nivel === "UF") {
                                dentro = x.uf === l.codigo;
                        } else if (l.nivel === "Região") {
                                dentro = D.meta.regiao_uf[x.uf] === l.codigo;
                        } else {
                                dentro = true;
                        }
                        if (dentro) {
                                s[x.codigo] = true;
                        }
                });
                return s;
        }
        // O nome de um município pelo código
        var nomeMun = {};
        EJA.lugares.forEach(function (x) {
                if (x.nivel === "Município") {
                        nomeMun[x.codigo] = x.nome;
                }
        });
        // Um número grande com rótulo (cartão de número)
        function cartaoNumero(rotulo, valor, sub, extra) {
                return el("div", {classe: "kpi"}, [
                        el("div", {classe: "kpi-rotulo", texto: rotulo}),
                        el("div", {classe: "kpi-valor", texto: valor}),
                        sub ? el("div", {classe: "kpi-sub", texto: sub}) : null,
                        extra ? el("div", {classe: "kpi-sub", texto: extra}) : null
                ]);
        }
        function cartao(alvo, classe) {
                var c = el("section", {classe: "cartao" + (classe ? " " + classe : "")});
                alvo.appendChild(c);
                return c;
        }
        // Filtros que redesenham a página inteira ao mudar
        function linhaFiltros(alvo, quais, aoMudar) {
                EJA.limpar(alvo).appendChild(EJA.filtros(quais, aoMudar));
        }
        // As linhas de uma tabela de diagnóstico (D.diag.<nome>, em colunas)
        // que passam no teste
        function linhasDiag(t, teste) {
                var cols = Object.keys(t);
                var n = cols.length ? t[cols[0]].length : 0;
                var r = [];
                for (var k = 0; k < n; k++) {
                        var x = {};
                        cols.forEach(function (c) {
                                x[c] = t[c][k];
                        });
                        if (!teste || teste(x)) {
                                r.push(x);
                        }
                }
                return r;
        }
        // O nome de uma linha de diagnóstico (UF, Brasil ou município)
        function nomeDiag(x) {
                if (x.nivel === "Município") {
                        return (nomeMun[String(x.code_muni)] || String(x.code_muni)) + " (" + x.uf + ")";
                }
                if (x.uf === "Brasil") {
                        return "Brasil";
                }
                return D.meta.nomes_uf[x.uf] || x.uf;
        }

        // 2. Início -------------------------------------------------------------------
        var mapaInicio = null;
        EJA.paginas.inicio = {
                mostrar: function () {
                        desenharInicio();
                        if (!mapaInicio) {
                                mapaInicio = EJA.mapa.mapaInicio(EJA.$("inicio-mapa"), EJA.$("inicio-mapa-legenda"));
                        } else {
                                mapaInicio.map.invalidateSize();
                        }
                },
                redesenhar: function () {
                        desenharInicio();
                        if (mapaInicio) {
                                mapaInicio.map.invalidateSize();
                        }
                }
        };
        function desenharInicio() {
                var op = {ano: ULTIMO, etapa: "total", situacao: "Total"};
                var op0 = {ano: PRIMEIRO, etapa: "total", situacao: "Total"};
                var ufs = EJA.lugares.filter(function (l) {
                        return l.nivel === "UF";
                });
                var dem = 0;
                var esc = 0;
                ufs.forEach(function (u) {
                        dem += EJA.v(u.i, "demanda", op) || 0;
                        esc += EJA.of(u.i, "n_esc_eja", op) || 0;
                });
                var onde = D.meta.brasil ? "o Brasil (as 27 unidades da federação)" :
                        (ufs.length === 1 ? "uma unidade da federação" : ufs.length + " unidades da federação") +
                        " (" + ufs.map(function (u) {
                                return u.nome;
                        }).join(", ") + ")";
                var resumo = EJA.limpar(EJA.$("inicio-resumo"));
                resumo.appendChild(document.createTextNode(
                        "Resultados para " + onde + ": " + fmt.curto(dem) + (dem >= 1e6 ? " de pessoas" : " pessoas") +
                        " formam a demanda potencial por EJA no Censo 2022, e " +
                        fmt.n(esc) + " escolas das redes estadual e municipal tinham matrícula de EJA em " + ULTIMO + "."));

                var num = EJA.limpar(EJA.$("inicio-numeros"));
                EJA.destaques.forEach(function (t) {
                        var p = EJA.v(t.i, "p_ate30", op);
                        var p0 = EJA.v(t.i, "p_ate30", op0);
                        var ef = EJA.mud(t.i, "efeito_escolas");
                        var ep = EJA.mud(t.i, "efeito_populacao");
                        var art = el("article", {classe: "destaque-territorio"}, [
                                el("h2", {texto: t.nome}),
                                el("div", {classe: "destaque-principal"}, [
                                        el("p", {classe: "numero-grande", texto: fmt.pct(p, 0)}),
                                        el("p", {classe: "numero-frase",
                                                 texto: "da demanda potencial mora a até 30 minutos a pé de uma escola com EJA (" + ULTIMO + ")"}),
                                        el("p", {classe: "numero-delta",
                                                 texto: (p0 === null || p === null ? "" : fmt.pp(p - p0) + " em relação a " + PRIMEIRO +
                                                         " (escolas e demanda de " + PRIMEIRO + ")")}),
                                        ef === null || ep === null ? null :
                                                el("p", {classe: "numero-delta",
                                                         texto: "De 2010 a 2022: " + fmt.pp(ef) + " pela mudança das escolas, " +
                                                                 fmt.pp(ep) + " pela de onde mora a demanda"})
                                ]),
                                el("dl", {classe: "numeros-menores"}, [
                                        el("dt", {texto: "Demanda potencial (Censo 2022)"}),
                                        el("dd", {texto: fmt.n(EJA.v(t.i, "demanda", op))}),
                                        el("dt", {texto: "Tempo mediano a pé"}),
                                        el("dd", {texto: fmt.min(EJA.tempoMediano(t.i, op))}),
                                        el("dt", {texto: "Escolas com EJA (" + ULTIMO + ")"}),
                                        el("dd", {texto: fmt.n(EJA.of(t.i, "n_esc_eja", op))}),
                                        el("dt", {texto: "Fora da malha viária"}),
                                        el("dd", {texto: fmt.pct(EJA.v(t.i, "p_fora_malha", op), 1) + " da demanda"}),
                                        el("dt", {texto: "Acesso fluvial (com prova de uso de barco)"}),
                                        el("dd", {texto: fmt.pct(EJA.v(t.i, "dec_fluvial_prova", op), 1) + " da demanda"})
                                ]),
                                el("a", {href: EJA.endereco(t), classe: "botao", texto: "Abrir o painel",
                                          "aria-label": "Abrir o painel: " + t.nome})
                        ]);
                        num.appendChild(art);
                });

                var dc = EJA.limpar(EJA.$("inicio-decomp"));
                G.barras100(dc, {
                        titulo: "Onde está a demanda potencial em relação à escola com EJA, " + ULTIMO,
                        frase: "Decomposição a 30 minutos a pé: cada pessoa da demanda potencial cai numa só categoria. As do meio indicam ações diferentes: abrir EJA numa escola pública que já existe perto, levar escola a quem não tem nenhuma perto, levar EJA a municípios que não a têm ou chegar pelo rio a quem mora longe das vias.",
                        categorias: EJA.DECOMP,
                        linhas: EJA.destaques.map(function (t) {
                                return {rotulo: t.nome, partes: decomp(t.i, op) || [], base: EJA.v(t.i, "demanda", op)};
                        })
                });
        }

        // 3. Lugares ----------------------------------------------------------------
        var lugarAtual = null;
        EJA.paginas.lugar = {
                mostrar: function (partes) {
                        var l = partes.length >= 2 ? EJA.lugar(partes[0], partes[1]) : null;
                        lugarAtual = l;
                        if (!l) {
                                escolherLugar(partes.length >= 2);
                        } else {
                                painel(l);
                        }
                },
                redesenhar: function () {
                        if (lugarAtual) {
                                corpoPainel(lugarAtual);
                        }
                }
        };
        function escolherLugar(naoAchou) {
                var r = EJA.limpar(EJA.$("lugar-conteudo"));
                r.appendChild(el("h1", {texto: "Lugares"}));
                r.appendChild(el("p", {classe: "lead", texto: "O painel de cada lugar reúne o tempo a pé até a escola com EJA, a decomposição da demanda, a mudança de 2010 a 2025, o acesso à malha viária e o acesso fluvial, a oferta e a comparação com os lugares de que ele faz parte. Escolha um território ou busque pelo nome."}));
                if (naoAchou) {
                        r.appendChild(el("p", {classe: "aviso", texto: "Esse lugar não está nos dados do site."}));
                }
                r.appendChild(EJA.busca(function (l) {
                        location.hash = EJA.endereco(l);
                }, "Buscar lugar"));
                var g = el("div", {classe: "grade-territorios"});
                EJA.destaques.forEach(function (t) {
                        var c = el("section", {classe: "cartao"}, [
                                el("h2", {}, el("a", {href: EJA.endereco(t), texto: t.nome})),
                                el("p", {classe: "nota", texto: EJA.rotulos.nivel[t.nivel]})
                        ]);
                        // Os lugares de dentro, por nível (grandes regiões, UFs,
                        // regiões imediatas, concentrações urbanas)
                        var grupos = {};
                        t.filhos.forEach(function (k) {
                                var f = EJA.lugares[k];
                                (grupos[f.nivel] = grupos[f.nivel] || []).push(f);
                        });
                        ["Região", "UF", "Região imediata", "Unidade"].forEach(function (nv) {
                                if (!grupos[nv]) {
                                        return;
                                }
                                c.appendChild(el("h3", {classe: "lista-titulo", texto: EJA.rotulos.nivelPlural[nv]}));
                                var ul = el("ul", {classe: "lista-links"});
                                grupos[nv].sort(function (a, b) {
                                        return a.nome.localeCompare(b.nome, "pt-BR");
                                }).forEach(function (f) {
                                        ul.appendChild(el("li", null, el("a", {href: EJA.endereco(f), texto: f.nome})));
                                });
                                c.appendChild(ul);
                        });
                        g.appendChild(c);
                });
                r.appendChild(g);
        }
        function painel(l) {
                var r = EJA.limpar(EJA.$("lugar-conteudo"));
                // Migalhas: do território de cima até o lugar
                var ol = el("ol");
                ol.appendChild(el("li", null, el("a", {href: "#/lugar", texto: "Lugares"})));
                EJA.cadeia(l).forEach(function (x) {
                        ol.appendChild(el("li", null, x === l ?
                                el("span", {"aria-current": "page", texto: x.nome}) :
                                el("a", {href: EJA.endereco(x), texto: x.nome + (x.nivel === "Região imediata" ? " (região imediata)" : "")})));
                });
                if (l.cuI !== undefined) {
                        var cu = EJA.lugares[l.cuI];
                        ol.appendChild(el("li", {classe: "migalha-extra"}, [
                                "na concentração urbana ",
                                el("a", {href: EJA.endereco(cu), texto: cu.nome})
                        ]));
                }
                r.appendChild(el("nav", {classe: "migalhas", "aria-label": "Você está em"}, ol));
                var nMun = Object.keys(municipiosDe(l)).length;
                r.appendChild(el("div", {classe: "cabecalho-lugar"}, [
                        el("div", null, [
                                el("h1", {texto: l.nome}),
                                el("p", {classe: "subtitulo", texto: EJA.rotulos.nivel[l.nivel] +
                                         (EJA.semUf(l) ? "" : " · " + l.uf) +
                                         (l.nivel === "Município" ? "" : " · " + fmt.n(nMun) + (nMun === 1 ? " município" : " municípios"))})
                        ]),
                        el("div", {classe: "acoes"}, [
                                el("button", {type: "button", classe: "botao secundario", texto: "Ver no mapa",
                                              onclick: function () {
                                                      EJA.estado.focoMapa = l;
                                                      location.hash = "#/mapa";
                                              }}),
                                el("button", {type: "button", classe: "botao secundario", texto: "Adicionar à comparação",
                                              onclick: function (ev) {
                                                      if (EJA.estado.comparar.indexOf(l.i) < 0) {
                                                              EJA.estado.comparar.push(l.i);
                                                      }
                                                      ev.target.textContent = "Na comparação ✓";
                                              }})
                        ])
                ]));
                r.appendChild(el("p", {classe: "lead", texto: "Este painel mostra a que distância a pé da escola com EJA mora a demanda potencial deste lugar, como isso mudou de 2010 a 2025 e o que explica a distância. Escolha o ano, a etapa e a situação do domicílio: todos os gráficos seguem a escolha. Em 2010, as escolas e a demanda são as de 2010; em 2022 e 2025, a demanda é a do Censo 2022."}));
                var filtros = el("div", {id: "lugar-filtros"});
                r.appendChild(filtros);
                r.appendChild(el("div", {id: "lugar-corpo"}));
                linhaFiltros(filtros, ["ano", "etapa", "situacao"], function () {
                        corpoPainel(l);
                });
                corpoPainel(l);
        }
        function corpoPainel(l) {
                var op = o();
                var c = EJA.limpar(EJA.$("lugar-corpo"));
                var i = l.i;
                var censo = EJA.censo(op.ano);
                if (EJA.v(i, "demanda", op) === null) {
                        c.appendChild(el("p", {classe: "aviso", texto: "Não há demanda potencial na situação escolhida (" +
                                               SITC[op.situacao] + ") neste lugar. Escolha outra situação do domicílio."}));
                }
                // Números principais
                var p30 = EJA.v(i, "p_ate30", op);
                var p30a = EJA.v(i, "p_ate30", {ano: PRIMEIRO, etapa: op.etapa, situacao: op.situacao});
                var kp = el("div", {classe: "kpis"});
                kp.appendChild(cartaoNumero("Demanda potencial" + (op.etapa === "total" ? "" : " (" + ETC[op.etapa] + ")") +
                                            ", " + censo,
                                            fmt.n(EJA.v(i, "demanda", op)),
                                            op.etapa === "total" ? "fundamental " + fmt.n(EJA.v(i, "demanda", {etapa: "fund"})) +
                                                    " · médio " + fmt.n(EJA.v(i, "demanda", {etapa: "medio"})) : null,
                                            op.situacao === "Total" ? null : SITC[op.situacao]));
                kp.appendChild(cartaoNumero("A até 30 min a pé de escola com EJA, " + op.ano, fmt.pct(p30, 0),
                                            "da demanda potencial",
                                            op.ano !== PRIMEIRO && p30a !== null && p30 !== null ?
                                                    fmt.pp(p30 - p30a) + " em relação a " + PRIMEIRO : null));
                kp.appendChild(cartaoNumero("Tempo mediano a pé, " + op.ano, fmt.min(EJA.tempoMediano(i, op)),
                                            "a metade da demanda está a até esse tempo"));
                kp.appendChild(cartaoNumero("Escolas com EJA, " + op.ano, fmt.n(EJA.of(i, "n_esc_eja", op)),
                                            "de " + fmt.n(EJA.of(i, "n_esc_pub", op)) + " escolas públicas (redes estadual e municipal)"));
                var tx = EJA.of(i, "taxa", op);
                var txp = EJA.of(i, "taxa_pres", op);
                kp.appendChild(cartaoNumero("Taxa de atendimento, " + op.ano, fmt.pct(tx, 1),
                                            "matrículas de EJA (presencial, semipresencial ou a distância) ÷ demanda potencial do " + censo,
                                            txp !== null ? "presencial: " + fmt.pct(txp, 1) : null));
                c.appendChild(kp);
                c.appendChild(el("p", {classe: "nota", texto: "A taxa de atendimento compara as matrículas de um ano (fluxo) com a demanda potencial do Censo Demográfico (estoque: a do Censo 2010 em 2010; a do Censo 2022 em 2022 e 2025): não mede quanto da demanda é atendida. As matrículas são contadas pela localização da escola; a demanda, pela residência."}));

                var grade = el("div", {classe: "grade-graficos"});
                c.appendChild(grade);

                // a. Faixas de tempo por situação do domicílio
                var lf = EJA.SITS.map(function (s) {
                        var opS = {ano: op.ano, etapa: op.etapa, situacao: s};
                        return {rotulo: EJA.rotulos.situacao[s], partes: faixas(i, opS),
                                base: EJA.v(i, "demanda", opS)};
                }).filter(function (x) {
                        return x.partes && x.base > 0;
                });
                G.barras100(cartao(grade), {
                        titulo: "Tempo a pé até a escola com EJA mais próxima",
                        frase: "Parte da demanda potencial em cada faixa de tempo de caminhada, " + op.ano + ", " +
                                ETC[op.etapa] + ". Base: toda a demanda; a última faixa inclui quem passa de 120 minutos ou não tem caminho a pé.",
                        categorias: EJA.FAIXAS,
                        linhas: lf
                });

                // b. Decomposição por ano
                var ld = EJA.ANOS.map(function (a) {
                        var opA = {ano: a, etapa: op.etapa, situacao: op.situacao};
                        return {rotulo: String(a), partes: decomp(i, opA), base: EJA.v(i, "demanda", opA)};
                }).filter(function (x) {
                        return x.partes;
                });
                G.barras100(cartao(grade), {
                        titulo: "Decomposição da demanda a 30 minutos, por ano",
                        frase: "Quem está a mais de 30 minutos da escola com EJA: perto de escola pública sem EJA, sem escola pública perto, em município sem escola com EJA, ou longe de via mapeada e perto de rio, com prova de uso de barco (o acesso fluvial) ou sem ela. A demanda é a do Censo 2010 em 2010 e a do Censo 2022 em 2022 e 2025.",
                        categorias: EJA.DECOMP,
                        linhas: ld
                });

                // c. Evolução por etapa
                var anosSer = EJA.ANOS.map(function (a) {
                        return {chave: a, nome: String(a), cor: EJA.cores.anos[a]};
                });
                G.pontos(cartao(grade), {
                        titulo: "Demanda a até 30 minutos de escola com EJA, 2010, 2022 e 2025",
                        frase: "Por etapa, " + SITC[op.situacao] + ". Cada etapa é medida até a escola com EJA da mesma etapa; base: toda a demanda da etapa.",
                        series: anosSer,
                        linhas: EJA.ETAPAS.map(function (e) {
                                var v = {};
                                EJA.ANOS.forEach(function (a) {
                                        v[a] = EJA.v(i, "p_ate30", {ano: a, etapa: e, situacao: op.situacao});
                                });
                                return {rotulo: EJA.rotulos.etapa[e], valores: v};
                        })
                });

                // d. Curva acumulada (UF, grande região e Brasil)
                var curvas = EJA.ANOS.map(function (a) {
                        return {nome: String(a), cor: EJA.cores.anos[a],
                                valores: EJA.curva(l, {ano: a, etapa: op.etapa, situacao: op.situacao})};
                }).filter(function (s) {
                        return s.valores;
                });
                if (curvas.length) {
                        G.curvas(cartao(grade), {
                                titulo: "Demanda acumulada por minuto de caminhada",
                                frase: "Parte da demanda potencial que mora a até cada tempo a pé da escola com EJA mais próxima (" +
                                        ETC[op.etapa] + ", " + SITC[op.situacao] +
                                        "). Passe o mouse ou use as setas do teclado.",
                                series: curvas,
                                referencias: [15, 30, 60]
                        });
                }

                // e. Mudança de 2010 para 2022: as escolas e onde mora a demanda
                var m10 = EJA.mud(i, "p30_e10_d10");
                if (m10 !== null) {
                        var cm = cartao(grade);
                        cm.appendChild(el("h3", {classe: "grafico-titulo", texto: "Mudança de 2010 para 2022: as escolas e onde mora a demanda"}));
                        cm.appendChild(el("p", {classe: "grafico-frase", texto: "Demanda a até 30 minutos de escola com EJA, todas as etapas, áreas urbana e rural, combinando as escolas de um ano com a demanda de um Censo."}));
                        cm.appendChild(G.tabelaSimples(["Demanda", "Escolas de 2010", "Escolas de 2022", "Escolas de 2025"], [
                                ["Censo 2010", fmt.pct(m10, 1), "–", "–"],
                                ["Censo 2022", fmt.pct(EJA.mud(i, "p30_e10_d22"), 1), fmt.pct(EJA.mud(i, "p30_e22_d22"), 1),
                                 fmt.pct(EJA.mud(i, "p30_e25_d22"), 1)]
                        ], "Demanda a até 30 minutos por ano das escolas e da demanda"));
                        var ef = EJA.mud(i, "efeito_escolas");
                        var ep = EJA.mud(i, "efeito_populacao");
                        cm.appendChild(el("p", {classe: "nota", texto: "De 2010 para 2022, a parte a até 30 minutos foi de " +
                                fmt.pct(m10, 1) + " a " + fmt.pct(EJA.mud(i, "p30_e22_d22"), 1) + " (" +
                                fmt.pp(ef + ep) + "). Com as escolas de 2010, a mudança de onde mora a demanda responde por " +
                                fmt.pp(ep) + "; com a demanda de 2022, a mudança das escolas responde por " + fmt.pp(ef)}));
                }

                // f. Oferta
                var co = cartao(grade);
                co.appendChild(el("h3", {classe: "grafico-titulo", texto: "Oferta: escolas e matrículas de EJA"}));
                co.appendChild(el("p", {classe: "grafico-frase", texto: "Redes estadual e municipal, pela localização da escola, " +
                                        ETC[op.etapa] + ". Matrículas presenciais, semipresenciais ou a distância."}));
                var dois = el("div", {classe: "lado-a-lado"});
                co.appendChild(dois);
                var c1 = el("div");
                var c2 = el("div");
                dois.appendChild(c1);
                dois.appendChild(c2);
                G.colunas(c1, {
                        titulo: "Escolas com EJA",
                        nivelTitulo: "h4",
                        itens: EJA.ANOS.map(function (a) {
                                return {rotulo: String(a), valor: EJA.of(i, "n_esc_eja", {ano: a, etapa: op.etapa})};
                        }),
                        nomeValor: "Escolas com EJA",
                        cor: EJA.cores.malva.media
                });
                G.colunas(c2, {
                        titulo: "Matrículas de EJA",
                        nivelTitulo: "h4",
                        itens: EJA.ANOS.map(function (a) {
                                return {rotulo: String(a), valor: EJA.of(i, "mat_eja", {ano: a, etapa: op.etapa})};
                        }),
                        nomeValor: "Matrículas de EJA",
                        cor: EJA.cores.malva.media
                });
                var dl = el("dl", {classe: "lista-dados"});
                EJA.ANOS.forEach(function (a) {
                        dl.appendChild(el("dt", {texto: "Taxa de atendimento, " + a + " (demanda do " + EJA.censo(a) + ")"}));
                        dl.appendChild(el("dd", {texto: fmt.pct(EJA.of(i, "taxa", {ano: a, etapa: op.etapa}), 1)}));
                });
                EJA.ANOS.forEach(function (a) {
                        var tp = EJA.of(i, "taxa_pres", {ano: a, etapa: op.etapa});
                        if (tp !== null) {
                                dl.appendChild(el("dt", {texto: "Taxa de atendimento presencial, " + a}));
                                dl.appendChild(el("dd", {texto: fmt.pct(tp, 1) + " (" + fmt.n(EJA.of(i, "mat_pres", {ano: a, etapa: op.etapa})) +
                                                       " matrículas presenciais)"}));
                        }
                });
                co.appendChild(dl);
                co.appendChild(el("p", {classe: "nota", texto: "A matrícula presencial existe no total das etapas em 2010 e 2025 e, por etapa, só em 2025."}));

                // g. Sensibilidade da parte a até 30 minutos. Os cartões de
                // meia largura vão aos pares: são cinco, mais a curva (UF,
                // grande região e Brasil) e a mudança de 2010 para 2022 (sem
                // ela na região imediata); com número ímpar, este ocupa a
                // linha inteira
                var meios = 5 + (curvas.length ? 1 : 0) + (m10 !== null ? 1 : 0);
                var sens = [
                        ["p_ate30", "Medida principal (3,6 km/h)"],
                        ["p_ate30_v30", "A 3,0 km/h"],
                        ["p_ate30_v48", "A 4,8 km/h"],
                        ["p_ate30_ligacao_reta", "Trecho até a via em linha reta"],
                        ["p_ate30_so_malha", "Só a demanda na malha viária"]
                ];
                G.pontos(cartao(grade, meios % 2 ? "largo" : null), {
                        titulo: "Sensibilidade: demanda a até 30 minutos com outras regras",
                        frase: ETC[op.etapa].charAt(0).toUpperCase() + ETC[op.etapa].slice(1) + ", " + SITC[op.situacao] +
                                "; base: toda a demanda. Passe o mouse para ver os anos.",
                        series: anosSer,
                        linhas: sens.map(function (s) {
                                var v = {};
                                EJA.ANOS.forEach(function (a) {
                                        v[a] = EJA.v(i, s[0], {ano: a, etapa: op.etapa, situacao: op.situacao});
                                });
                                return {rotulo: s[1], valores: v};
                        }),
                        nota: "3,0 km/h: a velocidade das pessoas idosas (o mesmo que 25 minutos a 3,6 km/h); 4,8 km/h: a velocidade confortável dos adultos (40 minutos a 3,6 km/h). Linha reta: toda residência com via a até 1,6 km chega a ela em linha reta a 3,6 km/h, sem o atrito da cobertura do solo. Só a malha: a parte da demanda que está na malha viária e a até 30 minutos."
                });

                // h. Acesso à malha viária e acesso fluvial
                acessoMalha(grade, l, op);

                // i. Comparação com os lugares do mesmo nível
                comparacao(grade, l, op);

                // j. Os lugares de dentro
                var filhos = l.filhos.map(function (k) {
                        return EJA.lugares[k];
                });
                var gruposF = {};
                filhos.forEach(function (f) {
                        (gruposF[f.nivel] = gruposF[f.nivel] || []).push(f);
                });
                Object.keys(gruposF).forEach(function (nv) {
                        var cf = cartao(grade, "largo");
                        cf.appendChild(el("h3", {classe: "grafico-titulo", texto: EJA.rotulos.nivelPlural[nv] + " · " + l.nome}));
                        cf.appendChild(el("p", {classe: "grafico-frase", texto: "Clique no nome para abrir o painel; clique no título de uma coluna para ordenar. " + contexto()}));
                        var alvo = el("div");
                        cf.appendChild(alvo);
                        tabelaLugares(alvo, gruposF[nv], op);
                });

                // k. Escolas em destaque (arquivo carregado na primeira vez)
                var ce = cartao(grade, "largo");
                ce.appendChild(el("h3", {classe: "grafico-titulo", texto: "Escolas em destaque, 2025"}));
                var corpoE = el("div", {texto: "Carregando as escolas..."});
                ce.appendChild(corpoE);
                if (EJA.destaque) {
                        escolasDestaque(corpoE, l);
                } else {
                        EJA.carregar("dados/escolas_destaque.js", function () {
                                if (lugarAtual === l) {
                                        escolasDestaque(corpoE, l);
                                }
                        });
                }
        }
        // O cartão do acesso à malha viária: as três partes por situação do
        // domicílio, a nota com as sensibilidades e, no município, na UF e
        // no Brasil, o acesso fluvial e as comunidades ribeirinhas na malha
        function acessoMalha(grade, l, op) {
                var i = l.i;
                var la = EJA.SITS.map(function (s) {
                        var opS = {ano: op.ano, etapa: op.etapa, situacao: s};
                        var fm = EJA.v(i, "p_fora_malha", opS);
                        var flp = EJA.v(i, "dec_fluvial_prova", opS) || 0;
                        var fls = EJA.v(i, "dec_fluvial_sem_prova", opS) || 0;
                        if (fm === null) {
                                return null;
                        }
                        return {rotulo: EJA.rotulos.situacao[s], partes: [1 - fm, fm - flp - fls, flp, fls],
                                base: EJA.v(i, "demanda", opS)};
                }).filter(function (x) {
                        return x && x.base > 0;
                });
                var fm = EJA.v(i, "p_fora_malha", op);
                var fl = EJA.v(i, "dec_fluvial", op);
                var p30 = EJA.v(i, "p_ate30", op);
                var nota = [];
                if (fm !== null) {
                        nota.push(SITC[op.situacao].charAt(0).toUpperCase() + SITC[op.situacao].slice(1) + ", " + op.ano + ", " +
                                  ETC[op.etapa] + ": " + fmt.pct(fm, 1) + " da demanda está fora da malha viária. " +
                                  "Só com a demanda na malha, a parte a até 30 minutos seria " +
                                  fmt.pct(EJA.v(i, "p_ate30_so_malha", op), 1) + ", em vez de " + fmt.pct(p30, 1) + ".");
                }
                if (fl > 0) {
                        var km = EJA.v(i, "km_porto_mediano", op);
                        nota.push("Longe de via mapeada, perto de rio: " + fmt.pct(fl, 1) + ", dos quais " +
                                  fmt.pct(EJA.v(i, "dec_fluvial_prova", op), 1) + " com prova de uso de barco (o acesso fluvial) e " +
                                  fmt.pct(EJA.v(i, "dec_fluvial_sem_prova", op), 1) + " sem ela (com a rede de barco a até 500 m, " +
                                  fmt.pct(EJA.v(i, "p_fluvial_500", op), 1) + "; com qualquer rio a até 1 km, " +
                                  fmt.pct(EJA.v(i, "p_fluvial_qualquer", op), 1) + ")" +
                                  (km !== null ? "; a metade dessa demanda está a até " + fmt.km(km) + " do porto mais próximo pela rede de barco." : "."));
                } else if (fl !== null) {
                        nota.push("Nenhuma parte da demanda está longe de via mapeada e perto de rio na escolha feita.");
                }
                var ca = cartao(grade, "largo");
                G.barras100(ca, {
                        titulo: "Acesso à malha viária e acesso fluvial, " + op.ano,
                        frase: "Na malha, o tempo é o do caminho pelas vias (via a até 100 m, sem água no caminho); fora dela, o da caminhada pela superfície de atrito da cobertura do solo até a malha. Longe de via mapeada, perto de rio é a parte da área rural sem via a até 1,6 km, a até 1 km da rede de barco e sem escola com EJA a até 30 minutos a pé; só a parte com prova de uso de barco é acesso fluvial. " +
                                ETC[op.etapa].charAt(0).toUpperCase() + ETC[op.etapa].slice(1) + "; base: toda a demanda.",
                        categorias: EJA.ACESSO,
                        linhas: la,
                        nota: nota.join(" ")
                });
                // O acesso fluvial e as comunidades ribeirinhas na malha
                // (tabelas do script 06: município com 100 pessoas ou mais no
                // acesso fluvial, UF e Brasil; todas as etapas)
                var cod = l.nivel === "Município" ? Number(l.codigo) : null;
                function deste(x) {
                        if (l.nivel === "Município") {
                                return x.nivel === "Município" && Number(x.code_muni) === cod;
                        }
                        if (l.nivel === "UF") {
                                return x.nivel === "UF" && x.uf === l.codigo;
                        }
                        return l.nivel === "Brasil" && x.nivel === "Brasil";
                }
                var fx = linhasDiag(D.diag.fluvial, deste);
                if (fx.length) {
                        ca.appendChild(el("h4", {classe: "grafico-titulo", texto: "Longe de via mapeada, perto de rio: km pela rede de barco até o porto"}));
                        ca.appendChild(el("p", {classe: "grafico-frase", texto: "Todas as etapas, áreas urbana e rural. Porto: ponto da rede de barco a até 30 minutos a pé de escola com EJA do ano. Só a demanda com prova de uso de barco tem acesso fluvial."}));
                        ca.appendChild(G.tabelaSimples(["Ano", "Demanda longe de via mapeada, perto de rio", "Com prova de uso de barco",
                                                        "Km mediano", "Km (percentil 90)", "A até 10 km", "Sem porto alcançável"],
                                fx.sort(function (a, b) {
                                        return a.ano - b.ano;
                                }).map(function (x) {
                                        return [String(x.ano), fmt.n(x.demanda_fluvial), fmt.n(x.demanda_fluvial_prova),
                                                fmt.km(x.km_porto_mediano), fmt.km(x.km_porto_p90), fmt.pct(x.p_ate_10km, 0),
                                                fmt.pct(x.p_sem_porto, 0)];
                                }), "Longe de via mapeada, perto de rio, por ano"));
                }
                var rb = linhasDiag(D.diag.ribeirinhos, deste);
                if (rb.length) {
                        var x = rb[0];
                        ca.appendChild(el("p", {classe: "nota", texto: "Comunidades ribeirinhas na malha viária, 2025: " +
                                fmt.n(x.demanda) + " pessoas de demanda moram na área rural, com via a até 1,6 km, a até 1 km de rio navegável e sem escola com EJA a até 30 minutos a pé. Elas têm caminho por terra e ficam fora da categoria longe de via mapeada, perto de rio; pela rede de barco, a metade está a até " +
                                fmt.km(x.km_porto_mediano) + " do porto, e " + fmt.n(x.demanda_porto_2km) + " pessoas a até 2 km."}));
                }
        }
        // A tabela dos lugares de um nível (painel e ranking)
        function tabelaLugares(alvo, lista, op, extra) {
                var cols = [
                        {titulo: "Lugar", valor: function (x) {
                                return x.nome;
                        }, link: function (x) {
                                return EJA.endereco(x);
                        }},
                        {titulo: "Demanda potencial", num: true, valor: function (x) {
                                return EJA.v(x.i, "demanda", op);
                        }, texto: function (x) {
                                return fmt.n(EJA.v(x.i, "demanda", op));
                        }},
                        {titulo: "A até 30 min de escola com EJA", num: true, barra: {max: 1},
                         dica: "Base: toda a demanda",
                         valor: function (x) {
                                 return EJA.v(x.i, "p_ate30", op);
                         }, texto: function (x) {
                                 return fmt.pct(EJA.v(x.i, "p_ate30", op), 0);
                         }},
                        {titulo: "Tempo mediano", num: true, valor: function (x) {
                                var t = EJA.tempoMediano(x.i, op);
                                return t === Infinity ? 999 : t;
                        }, texto: function (x) {
                                return fmt.min(EJA.tempoMediano(x.i, op));
                        }},
                        {titulo: "Sem escola pública a até 30 min", num: true, dica: "Base: toda a demanda",
                         valor: function (x) {
                                 return EJA.v(x.i, "dec_sem_escola", op);
                         }, texto: function (x) {
                                 return fmt.pct(EJA.v(x.i, "dec_sem_escola", op), 0);
                         }},
                        {titulo: "Acesso fluvial (com prova de uso de barco)", num: true, dica: "Base: toda a demanda",
                         valor: function (x) {
                                 return EJA.v(x.i, "dec_fluvial_prova", op);
                         }, texto: function (x) {
                                 return fmt.pct(EJA.v(x.i, "dec_fluvial_prova", op), 0);
                         }},
                        {titulo: "Longe de via mapeada, perto de rio, sem prova de uso de barco", num: true, dica: "Não é acesso de barco. Base: toda a demanda",
                         valor: function (x) {
                                 return EJA.v(x.i, "dec_fluvial_sem_prova", op);
                         }, texto: function (x) {
                                 return fmt.pct(EJA.v(x.i, "dec_fluvial_sem_prova", op), 0);
                         }},
                        {titulo: "Escolas com EJA", num: true, valor: function (x) {
                                return EJA.of(x.i, "n_esc_eja", op);
                        }, texto: function (x) {
                                return fmt.n(EJA.of(x.i, "n_esc_eja", op));
                        }}
                ];
                EJA.tabela(alvo, cols.concat(extra || []), lista, {ordem: 1, desc: true, porPagina: 25});
        }
        // Faixa com os lugares do mesmo nível e a tabela de comparação com os
        // lugares de cima (região imediata, UF, grande região, Brasil)
        function comparacao(grade, l, op) {
                var irmaos = EJA.lugares.filter(function (x) {
                        if (x.nivel !== l.nivel) {
                                return false;
                        }
                        if (l.nivel === "Município" || l.nivel === "Região imediata") {
                                return x.uf === l.uf;
                        }
                        return true;
                });
                var cima = EJA.cadeia(l).slice(0, -1).reverse();
                // Sem outro lugar do mesmo nível nem lugar de cima (uma UF
                // só no site, ou o Brasil), não há o que comparar
                if (irmaos.length < 2 && !cima.length) {
                        return;
                }
                var alvo = cartao(grade, "largo");
                var nomeUf = (EJA.lugar("UF", l.uf) || {nome: l.uf}).nome;
                var nomePontos = {
                        "Município": "Municípios da mesma UF (" + nomeUf + ")",
                        "Região imediata": "Regiões imediatas da mesma UF (" + nomeUf + ")",
                        "Unidade": "Concentrações urbanas do site",
                        "UF": "UFs do site",
                        "Região": "Grandes regiões",
                        "Brasil": "Brasil"
                }[l.nivel];
                if (irmaos.length >= 2) {
                        G.faixa(alvo, {
                                titulo: "Comparação: demanda a até 30 minutos de escola com EJA",
                                frase: nomePontos + ", " + contexto() + ". O ponto escuro é " + l.nome + "; os traços, os lugares de que ele faz parte.",
                                pontos: irmaos.map(function (x) {
                                        return {nome: EJA.nomeLongo(x), valor: EJA.v(x.i, "p_ate30", op)};
                                }),
                                destaque: {nome: l.nome, valor: EJA.v(l.i, "p_ate30", op)},
                                referencias: cima.slice(0, 2).map(function (x) {
                                        return {nome: x.nome + (x.nivel === "Região imediata" ? " (região imediata)" : ""),
                                                valor: EJA.v(x.i, "p_ate30", op)};
                                }),
                                nomeMedida: "Demanda a até 30 min",
                                nomePontos: nomePontos
                        });
                }
                if (!cima.length) {
                        return;
                }
                var lugaresT = [l].concat(cima);
                var nomesT = lugaresT.map(function (x) {
                        return x.nome + (x.nivel === "Região imediata" ? " (região imediata)" : "");
                });
                var medidas = [
                        ["Demanda potencial (" + EJA.censo(op.ano) + ")", function (x) {
                                return fmt.n(EJA.v(x.i, "demanda", op));
                        }],
                        ["A até 30 min de escola com EJA", function (x) {
                                return fmt.pct(EJA.v(x.i, "p_ate30", op), 1);
                        }],
                        ["Tempo mediano", function (x) {
                                return fmt.min(EJA.tempoMediano(x.i, op));
                        }]
                ].concat(EJA.DECOMP.slice(1).map(function (d) {
                        return ["Decomposição: " + d.nome.charAt(0).toLowerCase() + d.nome.slice(1), function (x) {
                                return fmt.pct(EJA.v(x.i, d.chave, op), 1);
                        }];
                })).concat([
                        ["Fora da malha viária", function (x) {
                                return fmt.pct(EJA.v(x.i, "p_fora_malha", op), 1);
                        }],
                        ["Taxa de atendimento (presencial, semipresencial ou a distância)", function (x) {
                                return fmt.pct(EJA.of(x.i, "taxa", op), 1);
                        }]
                ]);
                var t = G.tabelaSimples([""].concat(nomesT), medidas.map(function (m) {
                        return [m[0]].concat(lugaresT.map(function (x) {
                                return m[1](x);
                        }));
                }), "Comparação com os lugares de que este faz parte");
                alvo.appendChild(el("h4", {classe: "grafico-titulo", texto: "Este lugar e os lugares de que ele faz parte"}));
                alvo.appendChild(el("p", {classe: "grafico-frase", texto: contexto() + "; proporções sobre toda a demanda."}));
                alvo.appendChild(t);
        }
        function escolasDestaque(alvo, l) {
                EJA.limpar(alvo);
                var mun = municipiosDe(l);
                var S = EJA.destaque.sem;
                var sem = [];
                S.cod.forEach(function (c, k) {
                        if (mun[String(S.mun[k])]) {
                                sem.push(k);
                        }
                });
                sem.sort(function (a, b) {
                        return S.longe[b] - S.longe[a];
                });
                sem = sem.slice(0, 10);
                var E = EJA.destaque.eja;
                var eja = [];
                E.cod.forEach(function (c, k) {
                        if (mun[String(E.mun[k])]) {
                                eja.push(k);
                        }
                });
                eja.sort(function (a, b) {
                        return (E.prox30[b] || 0) - (E.prox30[a] || 0);
                });
                eja = eja.slice(0, 10);
                alvo.appendChild(el("h4", {texto: "Escolas públicas sem EJA mais próximas da demanda longe da EJA"}));
                alvo.appendChild(el("p", {classe: "grafico-frase", texto: "Para cada escola pública sem EJA, a demanda potencial que está a mais de 30 minutos de qualquer escola com EJA e tem nessa escola, a até 30 minutos, a escola pública sem EJA mais próxima: onde abrir turmas de EJA alcançaria mais gente."}));
                if (sem.length) {
                        alvo.appendChild(G.tabelaSimples(["Escola", "Município", "Rede", "Localização", "Demanda longe da EJA", "fundamental", "médio"],
                                sem.map(function (k) {
                                        return [S.nome[k] || ("Escola " + S.cod[k]), nomeMun[String(S.mun[k])] || "", S.rede[k], S.loc[k],
                                                fmt.n(S.longe[k]), fmt.n(S.fund[k]), fmt.n(S.medio[k])];
                                }), "Escolas públicas sem EJA", 4));
                } else {
                        alvo.appendChild(el("p", {classe: "nota", texto: "Nenhuma escola pública sem EJA tem demanda longe da EJA a até 30 minutos neste lugar."}));
                }
                alvo.appendChild(el("h4", {texto: "Escolas com EJA com mais demanda por perto"}));
                alvo.appendChild(el("p", {classe: "grafico-frase", texto: "A demanda potencial a até 30 minutos que tem a escola como a escola com EJA mais próxima, ao lado das matrículas de EJA da escola em 2025 (presenciais, semipresenciais ou a distância, e só as presenciais)."}));
                if (eja.length) {
                        alvo.appendChild(G.tabelaSimples(["Escola", "Município", "Rede", "Localização", "Demanda a até 30 min", "Matrículas de EJA", "presenciais"],
                                eja.map(function (k) {
                                        return [E.nome[k] || ("Escola " + E.cod[k]), nomeMun[String(E.mun[k])] || "", E.rede[k], E.loc[k],
                                                fmt.n(E.prox30[k]), fmt.n(E.mat[k]), fmt.n(E.pres[k])];
                                }), "Escolas com EJA", 4));
                } else {
                        alvo.appendChild(el("p", {classe: "nota", texto: "Nenhuma escola com EJA neste lugar em 2025."}));
                }
                alvo.appendChild(el("p", {classe: "nota", texto: "Lista limitada às dez escolas de maior demanda de cada município; nos lugares maiores, as dez maiores entre elas."}));
        }

        // 4. Comparar ----------------------------------------------------------------
        var rank = {nivel: "Município", uf: "", medida: "p_ate30"};
        EJA.paginas.comparar = {
                mostrar: function () {
                        if (!EJA.estado.comparar.length) {
                                EJA.estado.comparar = EJA.destaques.map(function (t) {
                                        return t.i;
                                });
                                // E as três regiões imediatas de maior demanda
                                EJA.lugares.filter(function (x) {
                                        return x.nivel === "Região imediata";
                                }).sort(function (a, b) {
                                        return (EJA.v(b.i, "demanda", {}) || 0) - (EJA.v(a.i, "demanda", {}) || 0);
                                }).slice(0, Math.max(0, Math.min(3, 8 - EJA.estado.comparar.length))).forEach(function (x) {
                                        EJA.estado.comparar.push(x.i);
                                });
                        }
                        linhaFiltros(EJA.$("comparar-filtros"), ["ano", "etapa", "situacao"], desenharComparar);
                        desenharComparar();
                },
                redesenhar: function () {
                        desenharComparar();
                }
        };
        function desenharComparar() {
                var op = o();
                var sel = EJA.limpar(EJA.$("comparar-selecao"));
                sel.appendChild(EJA.busca(function (l) {
                        if (EJA.estado.comparar.indexOf(l.i) < 0 && EJA.estado.comparar.length < 8) {
                                EJA.estado.comparar.push(l.i);
                        }
                        desenharComparar();
                        var b = EJA.$("comparar-selecao").querySelector("input");
                        if (b) {
                                b.focus();
                        }
                }, "Adicionar lugar (até 8)"));
                var chips = el("ul", {classe: "fichas", "aria-label": "Lugares na comparação"});
                EJA.estado.comparar.forEach(function (k) {
                        var l = EJA.lugares[k];
                        var b = el("button", {type: "button", classe: "ficha-remover", "aria-label": "Tirar " + l.nome + " da comparação", texto: "×"});
                        b.addEventListener("click", function () {
                                EJA.estado.comparar = EJA.estado.comparar.filter(function (x) {
                                        return x !== k;
                                });
                                desenharComparar();
                        });
                        chips.appendChild(el("li", {classe: "ficha"}, [el("a", {href: EJA.endereco(l), texto: EJA.nomeLongo(l)}), b]));
                });
                sel.appendChild(chips);

                var gr = EJA.limpar(EJA.$("comparar-graficos"));
                var lista = EJA.estado.comparar.map(function (k) {
                        return EJA.lugares[k];
                });
                if (!lista.length) {
                        gr.appendChild(el("p", {classe: "nota", texto: "Adicione lugares pela busca acima."}));
                } else {
                        var grade = el("div", {classe: "grade-graficos"});
                        gr.appendChild(grade);
                        G.barras100(cartao(grade), {
                                titulo: "Tempo a pé até a escola com EJA mais próxima",
                                frase: contexto() + ". Base: toda a demanda.",
                                categorias: EJA.FAIXAS,
                                linhas: lista.map(function (l) {
                                        return {rotulo: l.nome, partes: faixas(l.i, op) || [], base: EJA.v(l.i, "demanda", op)};
                                })
                        });
                        G.barras100(cartao(grade), {
                                titulo: "Decomposição da demanda a 30 minutos",
                                frase: contexto() + ". Base: toda a demanda.",
                                categorias: EJA.DECOMP,
                                linhas: lista.map(function (l) {
                                        return {rotulo: l.nome, partes: decomp(l.i, op) || [], base: EJA.v(l.i, "demanda", op)};
                                })
                        });
                        G.pontos(cartao(grade, "largo"), {
                                titulo: "Demanda a até 30 minutos de escola com EJA, 2010, 2022 e 2025",
                                frase: EJA.contexto(op, true) + ". Base: toda a demanda; a do Censo 2010 em 2010.",
                                series: EJA.ANOS.map(function (a) {
                                        return {chave: a, nome: String(a), cor: EJA.cores.anos[a]};
                                }),
                                linhas: lista.map(function (l) {
                                        var v = {};
                                        EJA.ANOS.forEach(function (a) {
                                                v[a] = EJA.v(l.i, "p_ate30", {ano: a, etapa: op.etapa, situacao: op.situacao});
                                        });
                                        return {rotulo: l.nome, valores: v};
                                })
                        });
                        var ct = cartao(grade, "largo");
                        ct.appendChild(el("h3", {classe: "grafico-titulo", texto: "Todas as medidas, lado a lado"}));
                        ct.appendChild(el("p", {classe: "grafico-frase", texto: contexto() + ". A oferta não depende da situação do domicílio; a variação vai de 2010 a 2025; a mudança de 2010 a 2022 é de todas as etapas, áreas urbana e rural."}));
                        var chaves = Object.keys(EJA.MEDIDAS);
                        ct.appendChild(G.tabelaSimples([""].concat(lista.map(function (l) {
                                return l.nome;
                        })), chaves.map(function (ch) {
                                var md = EJA.MEDIDAS[ch];
                                var nomeM = md.grupo === "Decomposição a 30 min" ? "Decomposição: " + md.nome.charAt(0).toLowerCase() + md.nome.slice(1) : md.nome;
                                return [nomeM].concat(lista.map(function (l) {
                                        return EJA.formatar(ch, EJA.valor(l.i, ch, op));
                                }));
                        }), "Medidas dos lugares escolhidos"));
                }
                desenharRanking();
        }
        var ORDEM_NIVEIS = ["Município", "Região imediata", "Unidade", "UF", "Região", "Brasil"];
        function desenharRanking() {
                var op = o();
                var ctr = EJA.limpar(EJA.$("ranking-controles"));
                // O Brasil sozinho não tem o que ordenar
                var niveis = ORDEM_NIVEIS.filter(function (nv) {
                        return nv !== "Brasil" && EJA.lugares.some(function (x) {
                                return x.nivel === nv;
                        });
                });
                ctr.appendChild(EJA.lista("Nível", niveis.map(function (nv) {
                        return {valor: nv, texto: EJA.rotulos.nivelPlural[nv]};
                }), rank.nivel, function (v) {
                        rank.nivel = v;
                        desenharRanking();
                }, "ranking-nivel"));
                ctr.appendChild(EJA.lista("UF", [{valor: "", texto: "Todas"}].concat(D.meta.ufs.map(function (u) {
                        return {valor: u, texto: D.meta.nomes_uf[u] || u};
                })), rank.uf, function (v) {
                        rank.uf = v;
                        desenharRanking();
                }, "ranking-uf"));
                ctr.appendChild(EJA.lista("Medida", Object.keys(EJA.MEDIDAS).map(function (k) {
                        return {valor: k, texto: EJA.MEDIDAS[k].nome, grupo: EJA.MEDIDAS[k].grupo};
                }), rank.medida, function (v) {
                        rank.medida = v;
                        desenharRanking();
                }, "ranking-medida"));
                var lista = EJA.lugares.filter(function (x) {
                        return x.nivel === rank.nivel && (!rank.uf || x.uf.split("/").indexOf(rank.uf) >= 0 ||
                                                          (x.nivel === "Região" && D.meta.regiao_uf[rank.uf] === x.codigo));
                });
                var m = EJA.MEDIDAS[rank.medida];
                var vals = lista.map(function (x) {
                        return EJA.valor(x.i, rank.medida, op);
                }).filter(function (v) {
                        return v !== null && isFinite(v);
                });
                var max = m.tipo === "prop" ? Math.max(1, Math.max.apply(null, vals.concat([0]))) :
                        Math.max.apply(null, vals.map(Math.abs).concat([1]));
                EJA.$("ranking-nota").textContent = m.nome + " · " + EJA.contextoMedida(rank.medida, op) +
                        (m.nota ? ". " + m.nota.charAt(0).toUpperCase() + m.nota.slice(1) + "." : "");
                EJA.tabela(EJA.$("ranking-tabela"), [
                        {titulo: "Lugar", valor: function (x) {
                                return x.nome;
                        }, link: function (x) {
                                return EJA.endereco(x);
                        }},
                        {titulo: "UF", valor: function (x) {
                                return x.uf;
                        }},
                        {titulo: "Demanda potencial", num: true, valor: function (x) {
                                return EJA.v(x.i, "demanda", op);
                        }, texto: function (x) {
                                return fmt.n(EJA.v(x.i, "demanda", op));
                        }},
                        {titulo: m.nome, num: true, barra: m.tipo === "pp" ? null : {max: m.tipo === "min" ? 120 : max},
                         valor: function (x) {
                                 var v = EJA.valor(x.i, rank.medida, op);
                                 return v === Infinity ? 999 : v;
                         }, texto: function (x) {
                                 return EJA.formatar(rank.medida, EJA.valor(x.i, rank.medida, op));
                         }}
                ], lista, {ordem: 3, desc: m.tipo !== "min" && m.tipo !== "km", porPagina: 50});
        }

        // 5. Tabela -------------------------------------------------------------------
        // As colunas: as do acesso.csv e, ao lado, as do oferta.csv (como no
        // banco de dados em planilha); o nome da coluna no CSV é o mesmo.
        // Tipos: n (quantidade), p (proporção), k (km, uma casa decimal)
        var BASE_T = "Base: toda a demanda potencial";
        var COLS = [
                {id: "nivel", titulo: "Nível", texto: function (r) {
                        return EJA.rotulos.nivel[r.l.nivel];
                }},
                {id: "codigo", titulo: "Código", texto: function (r) {
                        return r.l.codigo;
                }},
                {id: "nome", titulo: "Nome", texto: function (r) {
                        return r.l.nome;
                }},
                {id: "uf_sigla", titulo: "UF", texto: function (r) {
                        return r.l.uf;
                }},
                {id: "situacao", titulo: "Situação", texto: function (r) {
                        return r.s;
                }},
                {id: "ano", titulo: "Ano", texto: function (r) {
                        return String(r.a);
                }},
                {id: "etapa", titulo: "Etapa", texto: function (r) {
                        return EJA.rotulos.etapa[r.e];
                }},
                {id: "pop15", titulo: "População de 15 anos ou mais", tipo: "n", dica: "Censo 2010 em 2010; Censo 2022 em 2022 e 2025"},
                {id: "demanda", titulo: "Demanda potencial", tipo: "n", dica: "Censo 2010 em 2010; Censo 2022 em 2022 e 2025"},
                {id: "p_ate15", titulo: "A até 15 min", tipo: "p", dica: BASE_T},
                {id: "p_ate30", titulo: "A até 30 min", tipo: "p", dica: BASE_T},
                {id: "p_ate45", titulo: "A até 45 min", tipo: "p", dica: BASE_T},
                {id: "p_ate60", titulo: "A até 60 min", tipo: "p", dica: BASE_T},
                {id: "p_alem60", titulo: "A mais de 60 min ou sem caminho", tipo: "p", dica: "Inclui quem passa de 120 minutos ou não tem caminho a pé; " + BASE_T.toLowerCase()},
                {id: "p_fora_malha", titulo: "Fora da malha viária", tipo: "p", dica: "Via a mais de 100 m, nenhuma via ou água no caminho: tempo pela superfície de atrito; " + BASE_T.toLowerCase()},
                {id: "p_ate30_so_malha", titulo: "A até 30 min, só na malha", tipo: "p", dica: "A demanda na malha viária e a até 30 minutos; " + BASE_T.toLowerCase()},
                {id: "dec_perto", titulo: "Dec.: escola com EJA a até 30 min", tipo: "p", dica: "Decomposição (igual à proporção a até 30 min); " + BASE_T.toLowerCase()},
                {id: "dec_fluvial", titulo: "Dec.: longe de via mapeada, perto de rio (com e sem prova)", tipo: "p", dica: "Decomposição: rural, sem via a até 1,6 km, rede de barco a até 1 km, sem escola com EJA a até 30 min; soma das duas partes seguintes; " + BASE_T.toLowerCase()},
                {id: "dec_fluvial_prova", titulo: "Dec.: acesso fluvial (com prova de uso de barco)", tipo: "p", dica: "Decomposição: a parte com prova de uso de barco (Censo 2022, PNATE aquaviário ou Censo Escolar); " + BASE_T.toLowerCase()},
                {id: "dec_fluvial_sem_prova", titulo: "Dec.: longe de via mapeada, perto de rio, sem prova de uso de barco", tipo: "p", dica: "Decomposição: não é acesso de barco; " + BASE_T.toLowerCase()},
                {id: "p_ilha_sem_ligacao", titulo: "Em ilha sem EJA e sem ligação por terra", tipo: "p", dica: "Marca ao lado da decomposição; " + BASE_T.toLowerCase()},
                {id: "dec_mun_sem_eja", titulo: "Dec.: município sem escola com EJA", tipo: "p", dica: "Decomposição; " + BASE_T.toLowerCase()},
                {id: "dec_escola_sem_eja", titulo: "Dec.: escola pública a até 30 min, sem EJA", tipo: "p", dica: "Decomposição; " + BASE_T.toLowerCase()},
                {id: "dec_sem_escola", titulo: "Dec.: sem escola pública a até 30 min", tipo: "p", dica: "Decomposição; " + BASE_T.toLowerCase()},
                {id: "p_fluvial_500", titulo: "Longe de via mapeada, perto de rio: rede de barco a até 500 m", tipo: "p", dica: "Sensibilidade, com e sem prova de uso de barco; " + BASE_T.toLowerCase()},
                {id: "p_fluvial_qualquer", titulo: "Longe de via mapeada, perto de rio: qualquer rio a até 1 km", tipo: "p", dica: "Sensibilidade, com e sem prova de uso de barco: qualquer linha de rio do OpenStreetMap, navegável ou não; " + BASE_T.toLowerCase()},
                {id: "p_ate30_v30", titulo: "A até 30 min a 3,0 km/h", tipo: "p", dica: "Sensibilidade: velocidade das pessoas idosas; " + BASE_T.toLowerCase()},
                {id: "p_ate30_v48", titulo: "A até 30 min a 4,8 km/h", tipo: "p", dica: "Sensibilidade: velocidade confortável dos adultos; " + BASE_T.toLowerCase()},
                {id: "p_ate30_ligacao_reta", titulo: "A até 30 min, trecho até a via em linha reta", tipo: "p", dica: "Sensibilidade: o trecho até a via a 3,6 km/h, sem o atrito da cobertura do solo; " + BASE_T.toLowerCase()},
                {id: "km_porto_mediano", titulo: "Km pela rede de barco até o porto (mediana)", tipo: "k", dica: "Na demanda longe de via mapeada e perto de rio, com e sem prova de uso de barco; porto: ponto da rede a até 30 minutos a pé de escola com EJA"},
                {id: "km_porto_prova_mediano", titulo: "Km pela rede de barco até o porto, acesso fluvial (mediana)", tipo: "k", dica: "Só na demanda com prova de uso de barco"},
                {id: "tempo_mediano", titulo: "Tempo mediano (min)", tipo: "n", dica: "Vazio quando mais da metade está a mais de 120 minutos ou sem caminho"},
                {id: "n_mun", titulo: "Municípios", tipo: "n", oferta: true},
                {id: "n_mun_com_eja", titulo: "Municípios com EJA", tipo: "n", oferta: true},
                {id: "n_esc_eja", titulo: "Escolas com EJA", tipo: "n", oferta: true},
                {id: "n_esc_pub", titulo: "Escolas públicas", tipo: "n", oferta: true},
                {id: "mat_eja", titulo: "Matrículas de EJA", tipo: "n", oferta: true, dica: "Presencial, semipresencial ou a distância"},
                {id: "mat_pres", titulo: "Matrículas presenciais", tipo: "n", oferta: true, dica: "Total em 2010 e 2025; por etapa, só em 2025"},
                {id: "taxa", titulo: "Taxa de atendimento", tipo: "p", oferta: true, dica: "Matrículas de EJA (presencial, semipresencial ou a distância) ÷ demanda potencial do Censo 2010 (em 2010) ou do Censo 2022 (em 2022 e 2025)"},
                {id: "taxa_pres", titulo: "Taxa de atendimento presencial", tipo: "p", oferta: true, dica: "Total em 2010 e 2025; por etapa, só em 2025"}
        ];
        COLS.forEach(function (c) {
                if (!c.tipo) {
                        return;
                }
                c.num = true;
                c.valor = function (r) {
                        var v = c.oferta ? EJA.of(r.l.i, c.id, {ano: r.a, etapa: r.e}) :
                                EJA.v(r.l.i, c.id, {situacao: r.s, ano: r.a, etapa: r.e});
                        return v;
                };
                c.texto = function (r) {
                        var v = c.valor(r);
                        if (v === null) {
                                return "";
                        }
                        if (c.tipo === "p") {
                                return fmt.pct(v, c.oferta ? 2 : 1);
                        }
                        return c.tipo === "k" ? fmt.dec(v, 1) : fmt.n(v);
                };
        });
        COLS.forEach(function (c) {
                if (!c.valor) {
                        c.valor = c.texto;
                }
        });
        var filtroT = {nivel: "", uf: "", situacao: "Total", ano: String(ULTIMO), etapa: "total", busca: ""};
        var linhasT = [];
        EJA.paginas.tabela = {
                mostrar: function () {
                        controlesTabela();
                        desenharTabela();
                },
                redesenhar: function () {}
        };
        function controlesTabela() {
                var c = EJA.limpar(EJA.$("tabela-controles"));
                var niveis = ORDEM_NIVEIS.slice().reverse().filter(function (nv) {
                        return EJA.lugares.some(function (x) {
                                return x.nivel === nv;
                        });
                });
                function lista(rot, chave, todos, itens) {
                        c.appendChild(EJA.lista(rot, [{valor: "", texto: todos}].concat(itens), filtroT[chave], function (v) {
                                filtroT[chave] = v;
                                desenharTabela();
                        }, "tabela-" + chave));
                }
                lista("Nível", "nivel", "Todos", niveis.map(function (nv) {
                        return {valor: nv, texto: EJA.rotulos.nivelPlural[nv]};
                }));
                lista("UF", "uf", "Todas", D.meta.ufs.map(function (u) {
                        return {valor: u, texto: D.meta.nomes_uf[u] || u};
                }));
                lista("Situação", "situacao", "Todas", EJA.SITS.map(function (s) {
                        return {valor: s, texto: s};
                }));
                lista("Ano", "ano", "Todos", EJA.ANOS.map(function (a) {
                        return {valor: String(a), texto: String(a)};
                }));
                lista("Etapa", "etapa", "Todas", EJA.ETAPAS.map(function (e) {
                        return {valor: e, texto: EJA.rotulos.etapa[e]};
                }));
                var busca = el("input", {type: "search", id: "tabela-busca", value: filtroT.busca,
                                         placeholder: "Parte do nome"});
                var espera = null;
                busca.addEventListener("input", function () {
                        clearTimeout(espera);
                        espera = setTimeout(function () {
                                filtroT.busca = busca.value;
                                desenharTabela();
                        }, 250);
                });
                c.appendChild(el("label", {classe: "controle"}, [el("span", {classe: "controle-rotulo", texto: "Nome"}), busca]));
        }
        function desenharTabela() {
                var q = EJA.normalizar(filtroT.busca.trim());
                linhasT = [];
                EJA.lugares.forEach(function (l) {
                        if (filtroT.nivel && l.nivel !== filtroT.nivel) {
                                return;
                        }
                        // Com uma UF escolhida, ficam os lugares dela, a grande
                        // região dela e o Brasil
                        if (filtroT.uf && l.uf.split("/").indexOf(filtroT.uf) < 0 &&
                            !(l.nivel === "Região" && D.meta.regiao_uf[filtroT.uf] === l.codigo) &&
                            l.nivel !== "Brasil") {
                                return;
                        }
                        if (q && EJA.normalizar(l.nome).indexOf(q) < 0) {
                                return;
                        }
                        EJA.SITS.forEach(function (s) {
                                if (filtroT.situacao && s !== filtroT.situacao) {
                                        return;
                                }
                                EJA.ANOS.forEach(function (a) {
                                        if (filtroT.ano && String(a) !== filtroT.ano) {
                                                return;
                                        }
                                        EJA.ETAPAS.forEach(function (e) {
                                                if (filtroT.etapa && e !== filtroT.etapa) {
                                                        return;
                                                }
                                                if (EJA.v(l.i, "demanda", {situacao: s, ano: a, etapa: e}) === null) {
                                                        return;
                                                }
                                                linhasT.push({l: l, s: s, a: a, e: e});
                                        });
                                });
                        });
                });
                EJA.$("tabela-contagem").textContent = fmt.n(linhasT.length) + " linhas com os filtros escolhidos.";
                EJA.tabela(EJA.$("tabela-tabela"), COLS, linhasT, {ordem: 2, desc: false, porPagina: 50,
                                                                    classe: "tabela-larga", cabecalhoLinha: false});
        }
        // CSV gerado no navegador: separador ";" e vírgula decimal (Excel em
        // português) ou "," e ponto decimal; proporções como fração (0 a 1)
        function baixarCsv(br) {
                var sep = br ? ";" : ",";
                var linhas = [COLS.map(function (c) {
                        return c.id;
                }).join(sep)];
                linhasT.forEach(function (r) {
                        linhas.push(COLS.map(function (c) {
                                var v;
                                if (c.id === "nivel") {
                                        v = r.l.nivel;
                                } else if (c.id === "etapa") {
                                        v = r.e;
                                } else if (!c.tipo) {
                                        v = c.texto(r);
                                } else {
                                        var x = c.valor(r);
                                        if (x === null || x === undefined) {
                                                return "";
                                        }
                                        v = c.tipo === "p" ? x.toFixed(4) : (c.tipo === "k" ? x.toFixed(1) : String(Math.round(x)));
                                        if (br) {
                                                v = v.replace(".", ",");
                                        }
                                        return v;
                                }
                                v = String(v);
                                return /[";,\n]/.test(v) ? "\"" + v.replace(/"/g, "\"\"") + "\"" : v;
                        }).join(sep));
                });
                var blob = new Blob([String.fromCharCode(0xFEFF) + linhas.join("\r\n")], {type: "text/csv;charset=utf-8"});
                var a = el("a", {href: URL.createObjectURL(blob),
                                 download: "acessibilidade_eja" + (br ? "_excel" : "") + ".csv"});
                document.body.appendChild(a);
                a.click();
                setTimeout(function () {
                        URL.revokeObjectURL(a.href);
                        a.remove();
                }, 1000);
        }

        // 6. Sobre ------------------------------------------------------------------
        // As tabelas de diagnóstico do script 06, por UF (e grande região e
        // Brasil, quando há), na situação do domicílio escolhida
        var sitSobre = "Total";
        EJA.paginas.sobre = {
                mostrar: function () {
                        EJA.$("sobre-ufs").textContent = D.meta.ufs.map(function (u) {
                                return D.meta.nomes_uf[u] || u;
                        }).join(", ") + (D.meta.regioes.length ? " (e as grandes regiões " + D.meta.regioes.join(", ") + ")" : "") +
                                (D.meta.brasil ? ", e o Brasil" : "");
                        EJA.$("sobre-origens").textContent = fmt.n(D.meta.n_origens) + " (" +
                                fmt.n(D.meta.n_origens_2010) + " povoadas no Censo 2010 e " +
                                fmt.n(D.meta.n_origens_2022) + " no Censo 2022)";
                        EJA.$("sobre-ano").textContent = D.meta.gerado.slice(0, 4);
                        var f = EJA.limpar(EJA.$("sobre-filtro"));
                        f.appendChild(EJA.botoes("Situação do domicílio", EJA.SITS.map(function (s) {
                                return {valor: s, texto: s};
                        }), sitSobre, function (v) {
                                sitSobre = v;
                                tabelasSobre();
                        }));
                        tabelasSobre();
                }
        };
        function tabelasSobre() {
                var s = sitSobre;
                // As UFs em ordem alfabética, e o Brasil por último
                function porUf(a, b) {
                        var ba = a.uf === "Brasil" ? 1 : 0;
                        var bb = b.uf === "Brasil" ? 1 : 0;
                        return ba - bb || (a.uf || a.codigo).localeCompare(b.uf || b.codigo);
                }
                // a. Acesso à malha viária (demanda do Censo 2022)
                var da = linhasDiag(D.diag.acesso, function (x) {
                        return x.situacao === s;
                }).sort(porUf);
                EJA.limpar(EJA.$("sobre-diag")).appendChild(G.tabelaSimples(
                        ["UF", "Demanda potencial", "Na malha viária", "Fora da malha", "Sem via a até 1,6 km, rede de barco a até 1 km",
                         "Fora da malha, sem tempo na superfície", "Distância mediana até a via (origens na malha)",
                         "Na malha, via a mais de 300 m", "Na malha, via a mais de 1 km",
                         "Minutos médios do atrito no trecho até a via"],
                        da.map(function (x) {
                                var t = x.demanda;
                                return [D.meta.nomes_uf[x.uf] || x.uf, fmt.n(t), fmt.pct(x.demanda_rede / t, 1),
                                        fmt.pct(x.demanda_fora_malha / t, 1), fmt.pct(x.demanda_fora_rio_1km / t, 1),
                                        fmt.pct(x.demanda_fora_sem_superficie / t, 2),
                                        x.dist_rua_mediana === null ? "–" : fmt.n(x.dist_rua_mediana) + " m",
                                        fmt.pct(x.demanda_rua_300m / t, 1), fmt.pct(x.demanda_rua_1km / t, 1),
                                        fmt.dec(x.minutos_solo_media, 1)];
                        }), "Acesso da demanda potencial à malha viária, por UF"));
                // b. Acesso fluvial (UF e Brasil; todas as etapas, as duas
                // áreas: a situação não se aplica)
                var dfl = linhasDiag(D.diag.fluvial, function (x) {
                        return x.nivel !== "Município";
                }).sort(function (a, b) {
                        return porUf(a, b) || a.ano - b.ano;
                });
                var top = linhasDiag(D.diag.fluvial, function (x) {
                        return x.nivel === "Município" && x.ano === ULTIMO;
                }).sort(function (a, b) {
                        return b.demanda_fluvial - a.demanda_fluvial;
                }).slice(0, 15);
                function linhaFl(x, comAno) {
                        return [nomeDiag(x)].concat(comAno ? [String(x.ano)] : []).concat([
                                fmt.n(x.demanda_fluvial), fmt.n(x.demanda_fluvial_prova), fmt.km(x.km_porto_mediano),
                                fmt.km(x.km_porto_p90), fmt.pct(x.p_ate_10km, 0), fmt.pct(x.p_sem_porto, 0)]);
                }
                var af = EJA.limpar(EJA.$("sobre-fluvial"));
                af.appendChild(G.tabelaSimples(["Lugar", "Ano", "Demanda longe de via mapeada, perto de rio",
                                                "Com prova de uso de barco (acesso fluvial)", "Km mediano até o porto",
                                                "Km (percentil 90)", "A até 10 km", "Sem porto alcançável"],
                                               dfl.map(function (x) {
                                                       return linhaFl(x, true);
                                               }), "Longe de via mapeada, perto de rio, por UF e ano", 2));
                if (top.length) {
                        af.appendChild(el("h3", {texto: "Os municípios com mais demanda longe de via mapeada e perto de rio, " + ULTIMO}));
                        af.appendChild(G.tabelaSimples(["Município", "Demanda longe de via mapeada, perto de rio",
                                                        "Com prova de uso de barco (acesso fluvial)", "Km mediano até o porto",
                                                        "Km (percentil 90)", "A até 10 km", "Sem porto alcançável"],
                                                       top.map(function (x) {
                                                               return linhaFl(x, false);
                                                       }), "Municípios com mais demanda longe de via mapeada e perto de rio"));
                }
                // c. Comunidades ribeirinhas na malha (2025)
                var dr = linhasDiag(D.diag.ribeirinhos, function (x) {
                        return x.nivel !== "Município";
                }).sort(porUf);
                var topR = linhasDiag(D.diag.ribeirinhos, function (x) {
                        return x.nivel === "Município";
                }).sort(function (a, b) {
                        return b.demanda - a.demanda;
                }).slice(0, 15);
                function linhaR(x) {
                        return [nomeDiag(x), fmt.n(x.origens), fmt.n(x.demanda), fmt.km(x.km_porto_mediano),
                                fmt.n(x.demanda_porto_2km), fmt.n(x.demanda_sem_porto)];
                }
                var cabR = ["Lugar", "Células", "Demanda", "Km mediano até o porto", "Demanda a até 2 km do porto",
                            "Demanda sem porto no mesmo rio"];
                var ar = EJA.limpar(EJA.$("sobre-ribeirinhos"));
                ar.appendChild(G.tabelaSimples(cabR, dr.map(linhaR), "Comunidades ribeirinhas na malha viária, por UF"));
                if (topR.length) {
                        ar.appendChild(el("h3", {texto: "Os municípios com mais demanda ribeirinha na malha"}));
                        ar.appendChild(G.tabelaSimples(cabR, topR.map(linhaR), "Municípios com mais demanda ribeirinha na malha"));
                }
                // d. Destino só presencial (2010 e 2025)
                var dp = linhasDiag(D.diag.presencial, function (x) {
                        return x.situacao === s;
                }).sort(function (a, b) {
                        return porUf(a, b) || a.ano - b.ano;
                });
                EJA.limpar(EJA.$("sobre-presencial")).appendChild(G.tabelaSimples(
                        ["UF", "Ano", "Demanda potencial", "A até 30 min de escola com EJA (qualquer mediação)",
                         "A até 30 min de escola com EJA presencial", "Diferença"],
                        dp.map(function (x) {
                                return [nomeDiag(x), String(x.ano), fmt.n(x.demanda), fmt.pct(x.p_ate30_eja, 1),
                                        fmt.pct(x.p_ate30_eja_pres, 1), fmt.pp(x.p_ate30_eja_pres - x.p_ate30_eja)];
                        }), "Destino só presencial, por UF", 2));
                // e. Relevo (2025)
                var dv = linhasDiag(D.diag.relevo, function (x) {
                        return x.situacao === s;
                }).sort(function (a, b) {
                        var na = {"UF": 0, "Região": 1, "Brasil": 2}[a.nivel];
                        var nb = {"UF": 0, "Região": 1, "Brasil": 2}[b.nivel];
                        return na - nb || a.codigo.localeCompare(b.codigo);
                });
                EJA.limpar(EJA.$("sobre-relevo")).appendChild(G.tabelaSimples(
                        ["Lugar", "Demanda com tempo nas duas redes", "Diferença média (min)",
                         "Diferença de 2 min ou mais", "Diferença de 5 min ou mais", "Percentil 95 (min)",
                         "Passa de 120 min só pelo relevo"],
                        dv.map(function (x) {
                                var nome = x.nivel === "UF" ? (D.meta.nomes_uf[x.codigo] || x.codigo) : x.codigo;
                                return [nome, fmt.n(x.demanda_com_tempo), fmt.dec(x.dif_media, 2), fmt.pct(x.p_dif_2, 1),
                                        fmt.pct(x.p_dif_5, 1), fmt.dec(x.dif_p95, 0), fmt.n(x.demanda_alem120_so_relevo)];
                        }), "Efeito do relevo no tempo a pé"));
        }

        // 7. Início do site -------------------------------------------------------
        EJA.$("baixar-csv-br").addEventListener("click", function () {
                baixarCsv(true);
        });
        EJA.$("baixar-csv").addEventListener("click", function () {
                baixarCsv(false);
        });
        EJA.iniciar();
})();
