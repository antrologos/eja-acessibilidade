/* =============================================================================
   graficos.js

   Os gráficos do site, em SVG desenhado aqui mesmo (sem biblioteca):
     barras100   barras horizontais empilhadas que somam 100% (faixas de
                 tempo, decomposição, acesso à malha): uma barra por linha
     pontos      um ponto por série em cada linha, ligados por um traço
                 (evolução 2010-2022-2025, um ponto por ano)
     curvas      linhas da proporção acumulada da demanda por minuto de
                 caminhada, com a linha vertical que acompanha o mouse
     colunas     colunas de uma série (escolas e matrículas por ano)
     faixa       distribuição dos lugares de um mesmo nível numa reta, com
                 o lugar escolhido em destaque e a referência (a UF)

   Regras (as do guia de visualização): marcas finas; 2 px de espaço em
   branco entre partes vizinhas e anel branco em volta dos pontos; grade e
   eixos em linha fina e clara; rótulo de valor só onde cabe; legenda
   sempre que há duas séries ou mais; a dica (mouse ou teclado) completa,
   e cada gráfico tem a sua tabela com os mesmos números ("Ver os números").
   O texto usa as cores de texto, nunca a cor da série.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var el = EJA.el;
        var svg = EJA.svg;
        var G = EJA.graf = {};
        var COR_TEXTO = "#1e1e1e";
        var COR_TEXTO2 = "#5c5c5c";
        var COR_GRADE = "#e6e3dd";

        // 1. Utilidades ------------------------------------------------------
        var ctxMedida = document.createElement("canvas").getContext("2d");
        // Largura de um texto, em pixels, na letra do site
        G.largura = function (texto, tamanho, peso) {
                ctxMedida.font = (peso || 400) + " " + tamanho +
                        "px 'Source Sans 3', 'Segoe UI', sans-serif";
                return ctxMedida.measureText(texto).width;
        };
        function luminancia(hex) {
                var c = [1, 3, 5].map(function (k) {
                        var v = parseInt(hex.substr(k, 2), 16) / 255;
                        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
                });
                return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        }
        // O texto sobre um preenchimento: branco ou quase preto, o de maior
        // contraste
        G.textoSobre = function (hex) {
                var l = luminancia(hex);
                var cBranco = 1.05 / (l + 0.05);
                var cPreto = (l + 0.05) / (luminancia(COR_TEXTO) + 0.05);
                return cBranco >= cPreto ? "#ffffff" : COR_TEXTO;
        };
        // Largura útil de um elemento já na página
        function larguraDe(alvo) {
                return Math.max(280, Math.floor(alvo.getBoundingClientRect().width));
        }

        // A moldura de um gráfico: título, frase, área do desenho, legenda e
        // a tabela com os mesmos números (aberta pelo botão)
        G.moldura = function (alvo, opc) {
                var fig = el("figure", {classe: "grafico"});
                if (opc.titulo) {
                        fig.appendChild(el(opc.nivelTitulo || "h3", {classe: "grafico-titulo",
                                                                    texto: opc.titulo}));
                }
                if (opc.frase) {
                        fig.appendChild(el("p", {classe: "grafico-frase", texto: opc.frase}));
                }
                var area = el("div", {classe: "grafico-area"});
                fig.appendChild(area);
                var leg = el("div", {classe: "legenda"});
                fig.appendChild(leg);
                if (opc.tabela) {
                        var tab = G.tabelaSimples(opc.tabela.cab, opc.tabela.linhas,
                                                  opc.titulo);
                        tab.hidden = true;
                        var botao = el("button", {type: "button", classe: "ver-tabela",
                                                  "aria-expanded": "false",
                                                  texto: "Ver os números"});
                        botao.addEventListener("click", function () {
                                tab.hidden = !tab.hidden;
                                botao.setAttribute("aria-expanded", String(!tab.hidden));
                                botao.textContent = tab.hidden ? "Ver os números" :
                                        "Esconder os números";
                        });
                        fig.appendChild(el("div", {classe: "grafico-rodape"}, [botao]));
                        fig.appendChild(tab);
                }
                if (opc.nota) {
                        fig.appendChild(el("p", {classe: "grafico-nota", texto: opc.nota}));
                }
                alvo.appendChild(fig);
                return {fig: fig, area: area, leg: leg};
        };
        // (nTexto: quantas colunas do começo são texto, alinhadas à
        // esquerda; as demais são números, alinhados à direita)
        G.tabelaSimples = function (cab, linhas, legenda, nTexto) {
                var nt = nTexto || 1;
                var t = el("table", {classe: "tabela tabela-numeros"});
                if (legenda) {
                        t.appendChild(el("caption", {classe: "so-leitor", texto: legenda}));
                }
                t.appendChild(el("thead", null, el("tr", null, cab.map(function (c, k) {
                        return el("th", {scope: "col", classe: k >= nt ? "num" : null, texto: c});
                }))));
                t.appendChild(el("tbody", null, linhas.map(function (l) {
                        return el("tr", null, l.map(function (c, k) {
                                return k === 0 ? el("th", {scope: "row", texto: c}) :
                                        el("td", {classe: k >= nt ? "num" : null, texto: c});
                        }));
                })));
                return el("div", {classe: "tabela-rolagem"}, t);
        };
        // Legenda: itens com a marca (retângulo para barras e áreas, traço
        // para linhas, ponto para pontos) e o nome em cor de texto
        G.legenda = function (alvo, itens) {
                EJA.limpar(alvo);
                var ul = el("ul", {classe: "legenda-lista"});
                itens.forEach(function (it) {
                        ul.appendChild(el("li", null, [
                                el("span", {classe: "legenda-marca " + (it.forma || "rect"),
                                            "aria-hidden": "true",
                                            style: it.forma === "vazado" ? "border-color:" + it.cor :
                                                    "background:" + it.cor}),
                                el("span", {texto: it.nome})
                        ]));
                });
                alvo.appendChild(ul);
        };
        // Retângulo com cantos arredondados só na ponta (a base fica reta)
        function colunaArredondada(x, y, w, h, r) {
                r = Math.min(r, h, w / 2);
                return "M" + x + "," + (y + h) + "V" + (y + r) +
                        "Q" + x + "," + y + " " + (x + r) + "," + y +
                        "H" + (x + w - r) +
                        "Q" + (x + w) + "," + y + " " + (x + w) + "," + (y + r) +
                        "V" + (y + h) + "Z";
        }
        // Eixo horizontal de 0 a 100% (grade vertical fina e rótulos)
        function eixoX(g, x0, larg, y0, y1, marcas, fmtMarca) {
                marcas.forEach(function (m) {
                        var x = x0 + m * larg;
                        g.appendChild(svg("line", {x1: x, x2: x, y1: y0, y2: y1,
                                                   stroke: COR_GRADE, "stroke-width": 1}));
                        g.appendChild(svg("text", {x: x, y: y1 + 14, "text-anchor": m === 0 ? "start" :
                                                           (m === 1 ? "end" : "middle"),
                                                   classe: "eixo-texto", texto: fmtMarca(m)}));
                });
        }

        // 2. Barras empilhadas de 100% ----------------------------------------
        // opc: {titulo, frase, categorias: [{nome, cor}], linhas: [{rotulo,
        // partes: [proporções na ordem das categorias], base (pessoas)}],
        // baseNome, nota}
        G.barras100 = function (alvo, opc) {
                var cab = [""].concat(opc.categorias.map(function (c) {
                        return c.nome;
                }));
                var m = G.moldura(alvo, {
                        titulo: opc.titulo, frase: opc.frase, nota: opc.nota,
                        tabela: {cab: cab, linhas: opc.linhas.map(function (l) {
                                return [l.rotulo].concat(l.partes.map(function (v) {
                                        return EJA.fmt.pct(v, 1);
                                }));
                        })}
                });
                var W = larguraDe(m.area);
                var rotW = Math.min(W * 0.4, 12 + Math.max.apply(null, opc.linhas.map(function (l) {
                        return G.largura(l.rotulo, 13, 400);
                })));
                var barW = W - rotW - 6;
                var altBarra = 28;
                var passo = 38;
                var H = opc.linhas.length * passo + 22;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    role: "img", "aria-label": (opc.titulo || "") +
                                    ". Os números estão na tabela abaixo do gráfico."});
                var grade = svg("g");
                s.appendChild(grade);
                eixoX(grade, rotW, barW, 0, opc.linhas.length * passo - 6,
                      [0, 0.25, 0.5, 0.75, 1], function (x) {
                              return EJA.fmt.pct(x, 0);
                      });
                opc.linhas.forEach(function (l, k) {
                        var y = k * passo + 2;
                        var g = svg("g", {classe: "barra-linha", tabindex: 0,
                                          "aria-label": l.rotulo + ": " + opc.categorias.map(function (c, j) {
                                                  return c.nome + " " + EJA.fmt.pct(l.partes[j], 1);
                                          }).join("; ")});
                        g.appendChild(svg("text", {x: rotW - 10, y: y + altBarra / 2,
                                                   "text-anchor": "end", "dominant-baseline": "central",
                                                   classe: "rotulo-linha", texto: l.rotulo}));
                        var soma = l.partes.reduce(function (a, b) {
                                return a + (b || 0);
                        }, 0);
                        if (!(soma > 0)) {
                                g.appendChild(svg("text", {x: rotW, y: y + altBarra / 2,
                                                           "dominant-baseline": "central",
                                                           classe: "eixo-texto", texto: "sem demanda"}));
                        }
                        var x = rotW;
                        var partesG = [];
                        l.partes.forEach(function (v, j) {
                                v = v || 0;
                                var w = v * barW;
                                if (w < 0.5) {
                                        partesG.push(null);
                                        return;
                                }
                                var cor = opc.categorias[j].cor;
                                var wDes = Math.max(0.5, w - 2);
                                var r = svg("rect", {x: x, y: y, width: wDes, height: altBarra,
                                                     rx: Math.min(4, wDes / 2), fill: cor,
                                                     classe: "marca"});
                                g.appendChild(r);
                                partesG.push(r);
                                var txt = EJA.fmt.pct(v, 0);
                                if (wDes >= G.largura(txt, 12, 600) + 12) {
                                        g.appendChild(svg("text", {x: x + 6, y: y + altBarra / 2,
                                                                   "dominant-baseline": "central",
                                                                   fill: G.textoSobre(cor),
                                                                   classe: "rotulo-dentro",
                                                                   texto: txt}));
                                }
                                x += w;
                        });
                        // A dica mostra todas as partes da barra; a parte sob o
                        // mouse vem em negrito
                        var sob = -1;
                        function conteudo() {
                                return {
                                        titulo: l.rotulo + (l.base !== undefined && l.base !== null ?
                                                " · " + EJA.fmt.n(l.base) + " " + (opc.baseNome || "pessoas") : ""),
                                        linhas: opc.categorias.map(function (c, j) {
                                                var v = l.partes[j] || 0;
                                                return {
                                                        valor: EJA.fmt.pct(v, 1),
                                                        rotulo: c.nome + (l.base ? " (" + EJA.fmt.n(v * l.base) + ")" : ""),
                                                        cor: c.cor,
                                                        forma: "rect",
                                                        forte: j === sob
                                                };
                                        })
                                };
                        }
                        partesG.forEach(function (r, j) {
                                if (r) {
                                        r.addEventListener("pointerenter", function () {
                                                sob = j;
                                        });
                                }
                        });
                        EJA.comDica(g, conteudo, function (ativo) {
                                g.classList.toggle("ativa", ativo);
                                if (!ativo) {
                                        sob = -1;
                                }
                        });
                        s.appendChild(g);
                });
                m.area.appendChild(s);
                G.legenda(m.leg, opc.categorias.map(function (c) {
                        return {nome: c.nome, cor: c.cor, forma: "rect"};
                }));
                return m;
        };

        // 3. Pontos por linha (evolução por ano) -------------------------------
        // opc: {titulo, frase, series: [{chave, nome, cor}], linhas: [{rotulo,
        // valores: {chave: valor}}], formato, nota}. O valor da última série
        // vem escrito ao lado do ponto
        G.pontos = function (alvo, opc) {
                var fmtV = opc.formato || function (v) {
                        return EJA.fmt.pct(v, 0);
                };
                var m = G.moldura(alvo, {
                        titulo: opc.titulo, frase: opc.frase, nota: opc.nota,
                        tabela: {
                                cab: [""].concat(opc.series.map(function (s) {
                                        return s.nome;
                                })),
                                linhas: opc.linhas.map(function (l) {
                                        return [l.rotulo].concat(opc.series.map(function (s) {
                                                return fmtV(l.valores[s.chave]);
                                        }));
                                })
                        }
                });
                var W = larguraDe(m.area);
                var rotW = Math.min(W * 0.35, 12 + Math.max.apply(null, opc.linhas.map(function (l) {
                        return G.largura(l.rotulo, 13, 400);
                })));
                var dir = 40;
                var larg = W - rotW - dir;
                var passo = 40;
                var H = opc.linhas.length * passo + 24;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img",
                                    "aria-label": (opc.titulo || "") + ". Os números estão na tabela abaixo do gráfico."});
                var grade = svg("g");
                s.appendChild(grade);
                eixoX(grade, rotW, larg, 0, opc.linhas.length * passo, [0, 0.25, 0.5, 0.75, 1],
                      function (x) {
                              return EJA.fmt.pct(x, 0);
                      });
                var ultima = opc.series[opc.series.length - 1];
                opc.linhas.forEach(function (l, k) {
                        var y = k * passo + passo / 2;
                        var g = svg("g", {classe: "barra-linha", tabindex: 0,
                                          "aria-label": l.rotulo + ": " + opc.series.map(function (sr) {
                                                  return sr.nome + " " + fmtV(l.valores[sr.chave]);
                                          }).join("; ")});
                        g.appendChild(svg("text", {x: rotW - 10, y: y, "text-anchor": "end",
                                                   "dominant-baseline": "central",
                                                   classe: "rotulo-linha", texto: l.rotulo}));
                        var xs = opc.series.map(function (sr) {
                                var v = l.valores[sr.chave];
                                return v === null || v === undefined ? null : rotW + v * larg;
                        }).filter(function (x) {
                                return x !== null;
                        });
                        if (xs.length > 1) {
                                g.appendChild(svg("line", {x1: Math.min.apply(null, xs),
                                                           x2: Math.max.apply(null, xs), y1: y, y2: y,
                                                           stroke: COR_GRADE, "stroke-width": 6,
                                                           "stroke-linecap": "round"}));
                        }
                        // Faixa transparente: o alvo do mouse é a linha inteira
                        g.appendChild(svg("rect", {x: rotW, y: y - passo / 2, width: larg,
                                                   height: passo, fill: "transparent"}));
                        opc.series.forEach(function (sr) {
                                var v = l.valores[sr.chave];
                                if (v === null || v === undefined) {
                                        return;
                                }
                                g.appendChild(svg("circle", {cx: rotW + v * larg, cy: y, r: 6,
                                                             fill: sr.cor, stroke: "#ffffff",
                                                             "stroke-width": 2, classe: "marca"}));
                        });
                        var vu = l.valores[ultima.chave];
                        if (vu !== null && vu !== undefined) {
                                var xu = rotW + vu * larg;
                                var txt = fmtV(vu);
                                var tw = G.largura(txt, 12, 600);
                                var outros = xs.filter(function (x) {
                                        return Math.abs(x - xu) > 0.5;
                                });
                                // À direita do ponto, se os outros pontos estão
                                // todos à esquerda; à esquerda, se estão todos à
                                // direita; senão, acima (o rótulo nunca fica
                                // sobre o traço que liga os pontos)
                                var direita = outros.every(function (x) {
                                        return x < xu;
                                }) && xu + tw + 12 < W;
                                var esquerda = !direita && outros.every(function (x) {
                                        return x > xu;
                                }) && xu - tw - 12 > rotW;
                                var aoLado = direita || esquerda;
                                g.appendChild(svg("text", {
                                        x: direita ? xu + 10 : (esquerda ? xu - 10 : xu),
                                        y: aoLado ? y : y - 12,
                                        "text-anchor": direita ? "start" : (esquerda ? "end" : "middle"),
                                        "dominant-baseline": aoLado ? "central" : "auto",
                                        classe: "rotulo-valor", texto: txt
                                }));
                        }
                        EJA.comDica(g, function () {
                                return {
                                        titulo: l.rotulo,
                                        linhas: opc.series.map(function (sr) {
                                                return {valor: fmtV(l.valores[sr.chave]), rotulo: sr.nome,
                                                        cor: sr.cor, forma: "ponto"};
                                        })
                                };
                        }, function (ativo) {
                                g.classList.toggle("ativa", ativo);
                        });
                        s.appendChild(g);
                });
                m.area.appendChild(s);
                G.legenda(m.leg, opc.series.map(function (sr) {
                        return {nome: sr.nome, cor: sr.cor, forma: "ponto"};
                }));
                return m;
        };

        // 4. Curvas acumuladas ----------------------------------------------
        // opc: {titulo, frase, series: [{nome, cor, valores: [121]}],
        // referencias: [15, 30, 60], nota}
        G.curvas = function (alvo, opc) {
                var linhasTab = [15, 30, 45, 60, 90, 120].map(function (mi) {
                        return ["até " + mi + " min"].concat(opc.series.map(function (sr) {
                                return EJA.fmt.pct(sr.valores[mi], 1);
                        }));
                });
                var m = G.moldura(alvo, {
                        titulo: opc.titulo, frase: opc.frase, nota: opc.nota,
                        tabela: {cab: ["Minutos a pé"].concat(opc.series.map(function (sr) {
                                return sr.nome;
                        })), linhas: linhasTab}
                });
                var W = larguraDe(m.area);
                var H = 270;
                var mg = {esq: 46, dir: 48, topo: 18, base: 40};
                var lx = W - mg.esq - mg.dir;
                var ly = H - mg.topo - mg.base;
                function X(mi) {
                        return mg.esq + mi / 120 * lx;
                }
                function Y(p) {
                        return mg.topo + (1 - p) * ly;
                }
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img",
                                    "aria-label": (opc.titulo || "") + ". Os números estão na tabela abaixo do gráfico."});
                [0, 0.25, 0.5, 0.75, 1].forEach(function (p) {
                        s.appendChild(svg("line", {x1: mg.esq, x2: mg.esq + lx, y1: Y(p), y2: Y(p),
                                                   stroke: COR_GRADE, "stroke-width": 1}));
                        s.appendChild(svg("text", {x: mg.esq - 8, y: Y(p), "text-anchor": "end",
                                                   "dominant-baseline": "central", classe: "eixo-texto",
                                                   texto: EJA.fmt.pct(p, 0)}));
                });
                (opc.referencias || []).forEach(function (mi) {
                        s.appendChild(svg("line", {x1: X(mi), x2: X(mi), y1: mg.topo, y2: mg.topo + ly,
                                                   stroke: "#cfc9bf", "stroke-width": 1}));
                        s.appendChild(svg("text", {x: X(mi) + 4, y: mg.topo - 4, classe: "eixo-texto",
                                                   texto: mi + " min"}));
                });
                [0, 15, 30, 45, 60, 75, 90, 105, 120].forEach(function (mi) {
                        s.appendChild(svg("text", {x: X(mi), y: mg.topo + ly + 16, "text-anchor": "middle",
                                                   classe: "eixo-texto", texto: String(mi)}));
                });
                s.appendChild(svg("text", {x: mg.esq + lx / 2, y: H - 4, "text-anchor": "middle",
                                           classe: "eixo-titulo",
                                           texto: "minutos a pé até a escola com EJA mais próxima"}));
                s.appendChild(svg("line", {x1: mg.esq, x2: mg.esq + lx, y1: Y(0), y2: Y(0),
                                           stroke: "#bdb6ab", "stroke-width": 1}));
                opc.series.forEach(function (sr) {
                        var d = "";
                        sr.valores.forEach(function (v, mi) {
                                if (v === null || v === undefined) {
                                        return;
                                }
                                d += (d ? "L" : "M") + X(mi).toFixed(1) + "," + Y(v).toFixed(1);
                        });
                        s.appendChild(svg("path", {d: d, fill: "none", stroke: sr.cor, "stroke-width": 2,
                                                   "stroke-linejoin": "round", "stroke-linecap": "round"}));
                });
                // Nome de cada série na ponta direita, se as pontas estão
                // afastadas (senão, só a legenda)
                var pontas = opc.series.map(function (sr) {
                        return Y(sr.valores[120] || 0);
                }).sort(function (a, b) {
                        return a - b;
                });
                var afastadas = pontas.every(function (y, k) {
                        return k === 0 || y - pontas[k - 1] >= 13;
                });
                if (afastadas) {
                        opc.series.forEach(function (sr) {
                                s.appendChild(svg("text", {x: mg.esq + lx + 6, y: Y(sr.valores[120] || 0),
                                                           "dominant-baseline": "central",
                                                           classe: "rotulo-valor", texto: sr.nome}));
                        });
                }
                // A linha vertical que acompanha o mouse (ou as setas do
                // teclado) e a dica com o valor de cada série no minuto
                var cruz = svg("g", {visibility: "hidden", "pointer-events": "none"});
                var linhaV = svg("line", {y1: mg.topo, y2: mg.topo + ly, stroke: COR_TEXTO2,
                                          "stroke-width": 1});
                cruz.appendChild(linhaV);
                var bolas = opc.series.map(function (sr) {
                        var c = svg("circle", {r: 4.5, fill: sr.cor, stroke: "#ffffff", "stroke-width": 2});
                        cruz.appendChild(c);
                        return c;
                });
                s.appendChild(cruz);
                var alvoMouse = svg("rect", {x: mg.esq, y: mg.topo, width: lx, height: ly,
                                             fill: "transparent", tabindex: 0, classe: "alvo-curva",
                                             "aria-label": "Use as setas para percorrer os minutos"});
                s.appendChild(alvoMouse);
                var minuto = 30;
                function mostrar(mi, cx, cy) {
                        minuto = Math.max(0, Math.min(120, mi));
                        linhaV.setAttribute("x1", X(minuto));
                        linhaV.setAttribute("x2", X(minuto));
                        opc.series.forEach(function (sr, k) {
                                var v = sr.valores[minuto];
                                bolas[k].setAttribute("cx", X(minuto));
                                bolas[k].setAttribute("cy", Y(v || 0));
                        });
                        cruz.setAttribute("visibility", "visible");
                        EJA.dica.mostrar({
                                titulo: "A até " + minuto + " minutos a pé",
                                linhas: opc.series.map(function (sr) {
                                        return {valor: EJA.fmt.pct(sr.valores[minuto], 1), rotulo: sr.nome,
                                                cor: sr.cor, forma: "traco"};
                                })
                        }, cx, cy);
                }
                function esconder() {
                        cruz.setAttribute("visibility", "hidden");
                        EJA.dica.esconder();
                }
                alvoMouse.addEventListener("pointermove", function (ev) {
                        var r = s.getBoundingClientRect();
                        var mi = Math.round((ev.clientX - r.left - mg.esq) / lx * 120);
                        mostrar(mi, ev.clientX, ev.clientY);
                });
                alvoMouse.addEventListener("pointerleave", esconder);
                alvoMouse.addEventListener("blur", esconder);
                function porTeclado() {
                        var r = s.getBoundingClientRect();
                        mostrar(minuto, r.left + X(minuto), r.top + mg.topo + 10);
                }
                alvoMouse.addEventListener("focus", porTeclado);
                alvoMouse.addEventListener("keydown", function (ev) {
                        var passo = ev.shiftKey ? 5 : 1;
                        if (ev.key === "ArrowRight") {
                                minuto += passo;
                        } else if (ev.key === "ArrowLeft") {
                                minuto -= passo;
                        } else {
                                return;
                        }
                        ev.preventDefault();
                        minuto = Math.max(0, Math.min(120, minuto));
                        porTeclado();
                });
                m.area.appendChild(s);
                G.legenda(m.leg, opc.series.map(function (sr) {
                        return {nome: sr.nome, cor: sr.cor, forma: "linha"};
                }));
                return m;
        };

        // 5. Colunas de uma série ----------------------------------------------
        // opc: {titulo, frase, itens: [{rotulo, valor}], cor, formato, nota,
        // nomeValor}
        G.colunas = function (alvo, opc) {
                var fmtV = opc.formato || EJA.fmt.n;
                var m = G.moldura(alvo, {
                        titulo: opc.titulo, frase: opc.frase, nota: opc.nota,
                        tabela: {cab: ["", opc.nomeValor || "Valor"],
                                 linhas: opc.itens.map(function (it) {
                                         return [it.rotulo, fmtV(it.valor)];
                                 })}
                });
                var W = Math.min(larguraDe(m.area), 420);
                var H = 170;
                var mg = {topo: 22, base: 24};
                var ly = H - mg.topo - mg.base;
                var max = Math.max.apply(null, opc.itens.map(function (it) {
                        return it.valor || 0;
                })) || 1;
                var banda = W / opc.itens.length;
                var cw = Math.min(24, banda * 0.5);
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img",
                                    "aria-label": (opc.titulo || "") + ": " + opc.itens.map(function (it) {
                                            return it.rotulo + " " + fmtV(it.valor);
                                    }).join("; ")});
                s.appendChild(svg("line", {x1: 0, x2: W, y1: mg.topo + ly, y2: mg.topo + ly,
                                           stroke: "#bdb6ab", "stroke-width": 1}));
                opc.itens.forEach(function (it, k) {
                        var cx = banda * k + banda / 2;
                        var v = it.valor || 0;
                        var h = v / max * ly;
                        var g = svg("g", {tabindex: 0, classe: "barra-linha",
                                          "aria-label": it.rotulo + ": " + fmtV(it.valor)});
                        g.appendChild(svg("rect", {x: cx - banda / 2, y: mg.topo, width: banda,
                                                   height: ly, fill: "transparent"}));
                        if (h > 0) {
                                g.appendChild(svg("path", {d: colunaArredondada(cx - cw / 2, mg.topo + ly - h, cw, h, 4),
                                                           fill: opc.cor || EJA.cores.malva.media,
                                                           classe: "marca"}));
                        }
                        g.appendChild(svg("text", {x: cx, y: mg.topo + ly - h - 6, "text-anchor": "middle",
                                                   classe: "rotulo-valor", texto: fmtV(it.valor)}));
                        g.appendChild(svg("text", {x: cx, y: H - 6, "text-anchor": "middle",
                                                   classe: "eixo-texto", texto: it.rotulo}));
                        EJA.comDica(g, function () {
                                return {titulo: it.rotulo, linhas: [{valor: fmtV(it.valor),
                                                                     rotulo: opc.nomeValor || ""}]};
                        }, function (ativo) {
                                g.classList.toggle("ativa", ativo);
                        });
                        s.appendChild(g);
                });
                m.area.appendChild(s);
                return m;
        };

        // 6. Faixa: os lugares de um nível numa reta ----------------------------
        // opc: {titulo, frase, pontos: [{nome, valor}], destaque: {nome,
        // valor}, referencias: [{nome, valor}], formato, nomeMedida, nota}
        G.faixa = function (alvo, opc) {
                var fmtV = opc.formato || function (v) {
                        return EJA.fmt.pct(v, 0);
                };
                var validos = opc.pontos.filter(function (p) {
                        return p.valor !== null && p.valor !== undefined && !isNaN(p.valor);
                });
                var linhasTab = [];
                if (opc.destaque) {
                        linhasTab.push([opc.destaque.nome, fmtV(opc.destaque.valor)]);
                }
                (opc.referencias || []).forEach(function (r) {
                        linhasTab.push([r.nome, fmtV(r.valor)]);
                });
                var ordenados = validos.map(function (p) {
                        return p.valor;
                }).sort(function (a, b) {
                        return a - b;
                });
                if (ordenados.length) {
                        linhasTab.push(["Menor valor entre os " + validos.length, fmtV(ordenados[0])]);
                        linhasTab.push(["Mediana", fmtV(ordenados[Math.floor((ordenados.length - 1) / 2)])]);
                        linhasTab.push(["Maior valor", fmtV(ordenados[ordenados.length - 1])]);
                }
                var m = G.moldura(alvo, {
                        titulo: opc.titulo, frase: opc.frase, nota: opc.nota,
                        tabela: {cab: ["", opc.nomeMedida || "Valor"], linhas: linhasTab}
                });
                var W = larguraDe(m.area);
                var mg = {esq: 14, dir: 14};
                var lx = W - mg.esq - mg.dir;
                var yP = 46;
                function X(v) {
                        return mg.esq + Math.max(0, Math.min(1, v)) * lx;
                }
                // Referências: traço vertical e o nome embaixo; se dois nomes
                // se encostam, o segundo desce uma linha. As posições vêm
                // antes do desenho, porque o eixo fica abaixo da última linha
                var ocupado = [];
                (opc.referencias || []).forEach(function (r) {
                        if (r.valor === null || r.valor === undefined) {
                                return;
                        }
                        var x = X(r.valor);
                        var txt = r.nome + ": " + fmtV(r.valor);
                        var tw = G.largura(txt, 12, 400);
                        var x0 = Math.max(0, Math.min(W - tw, x - tw / 2));
                        var linha = 0;
                        while (ocupado.some(function (o) {
                                return o.linha === linha && x0 < o.x1 + 8 && x0 + tw > o.x0 - 8;
                        })) {
                                linha += 1;
                        }
                        ocupado.push({x: x, x0: x0, x1: x0 + tw, linha: linha, txt: txt});
                });
                var nLinhas = ocupado.reduce(function (a, o) {
                        return Math.max(a, o.linha + 1);
                }, 0);
                var yEixo = yP + 22 + nLinhas * 14;
                var H = yEixo + 22;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img",
                                    "aria-label": (opc.titulo || "") + ". Os números estão na tabela abaixo do gráfico."});
                eixoX(s, mg.esq, lx, 18, yEixo, [0, 0.25, 0.5, 0.75, 1], function (x) {
                        return EJA.fmt.pct(x, 0);
                });
                validos.forEach(function (p, k) {
                        s.appendChild(svg("circle", {cx: X(p.valor), cy: yP + ((k * 7) % 5 - 2) * 3, r: 3.5,
                                                     fill: EJA.cores.malva.clara, "fill-opacity": 0.55}));
                });
                ocupado.forEach(function (o) {
                        s.appendChild(svg("line", {x1: o.x, x2: o.x, y1: yP - 14, y2: yP + 14,
                                                   stroke: COR_TEXTO, "stroke-width": 2}));
                        s.appendChild(svg("text", {x: o.x0, y: yP + 30 + o.linha * 14, classe: "eixo-texto",
                                                   texto: o.txt}));
                });
                if (opc.destaque && opc.destaque.valor !== null && opc.destaque.valor !== undefined) {
                        var xd = X(opc.destaque.valor);
                        s.appendChild(svg("circle", {cx: xd, cy: yP, r: 7, fill: EJA.cores.malva.escura,
                                                     stroke: "#ffffff", "stroke-width": 2}));
                        var td = opc.destaque.nome + ": " + fmtV(opc.destaque.valor);
                        var twd = G.largura(td, 12, 600);
                        s.appendChild(svg("text", {x: Math.max(0, Math.min(W - twd, xd - twd / 2)),
                                                   y: yP - 16, classe: "rotulo-valor", texto: td}));
                }
                // Dica: o lugar mais próximo do mouse na horizontal
                var alvoM = svg("rect", {x: 0, y: 18, width: W, height: 58, fill: "transparent"});
                alvoM.addEventListener("pointermove", function (ev) {
                        var r = s.getBoundingClientRect();
                        var px = ev.clientX - r.left;
                        var melhor = null;
                        var dist = 10;
                        validos.forEach(function (p) {
                                var dd = Math.abs(X(p.valor) - px);
                                if (dd < dist) {
                                        dist = dd;
                                        melhor = p;
                                }
                        });
                        if (melhor) {
                                EJA.dica.mostrar({titulo: melhor.nome,
                                                  linhas: [{valor: fmtV(melhor.valor),
                                                            rotulo: opc.nomeMedida || ""}]},
                                                 ev.clientX, ev.clientY);
                        } else {
                                EJA.dica.esconder();
                        }
                });
                alvoM.addEventListener("pointerleave", function () {
                        EJA.dica.esconder();
                });
                s.appendChild(alvoM);
                m.area.appendChild(s);
                var itensLeg = [{nome: (opc.nomePontos || "Cada lugar do mesmo nível"),
                                 cor: EJA.cores.malva.clara, forma: "ponto"}];
                if (opc.destaque) {
                        itensLeg.unshift({nome: opc.destaque.nome, cor: EJA.cores.malva.escura,
                                          forma: "ponto"});
                }
                if ((opc.referencias || []).length) {
                        itensLeg.push({nome: "Referência (traço)", cor: COR_TEXTO, forma: "linha"});
                }
                G.legenda(m.leg, itensLeg);
                return m;
        };

        // 7. Barra segmentada fina (sem texto), para listas e o mapa --------------
        G.barraFina = function (partes, rotulo) {
                var b = el("div", {classe: "barra-fina", role: "img", "aria-label": rotulo});
                partes.forEach(function (p) {
                        if (!(p.valor > 0)) {
                                return;
                        }
                        b.appendChild(el("span", {style: "flex-grow:" + p.valor + ";background:" + p.cor}));
                });
                return b;
        };
})();
