/* =============================================================================
   graficos.js

   Os gráficos do site, desenhados em SVG, sem biblioteca: cada função recebe
   o elemento onde desenhar e os dados, mede a largura disponível e desenha
   nessa largura (a letra fica sempre do mesmo tamanho, no celular e no
   computador). Ao mudar a largura da janela, a página chama de novo.

     G.quadrados   100 quadradinhos (de cada 100 pessoas, quantas)
     G.barras      barras horizontais, com o nome acima e o valor na ponta
     G.segmentada  uma barra só, repartida (as cinco situações)
     G.empilhadas  várias barras repartidas (as faixas de tempo)
     G.linhas      linhas no tempo (2010, 2022, 2025)
     G.situacoes   as cinco situações: a barra repartida e a lista
     G.curva       a curva acumulada (0 a 120 minutos), com a régua do
                   minuto escolhido
     G.cascata     de um valor a outro, em passos (a mudança de 2010 a
                   2025)
     G.legenda     a legenda, em HTML
     G.tabela      a alternativa em tabela, recolhida embaixo do gráfico

   Regras comuns: o texto fica sempre na cor do texto (a cor é da marca ao
   lado, nunca da letra); o valor vai escrito na ponta ou dentro da marca;
   toda marca responde ao toque, ao mouse e ao teclado com uma dica; todo
   gráfico tem a tabela dos mesmos números.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var el = EJA.el;
        var svg = EJA.svg;
        var G = EJA.graficos = {};
        var LETRA = "\"Source Sans 3\", \"Segoe UI\", Arial, sans-serif";

        // A largura de um texto na tela, em pixels (para saber se cabe)
        var tela = document.createElement("canvas").getContext("2d");
        function largura(texto, px, peso) {
                tela.font = (peso || 400) + " " + px + "px " + LETRA;
                return tela.measureText(texto).width;
        }
        function larguraDe(alvo) {
                return Math.max(220, Math.floor(alvo.getBoundingClientRect().width));
        }
        // Quebra um texto em linhas que cabem numa largura
        function quebrar(texto, px, peso, max) {
                var palavras = String(texto).split(" ");
                var linhas = [];
                var atual = "";
                palavras.forEach(function (p) {
                        var tenta = atual ? atual + " " + p : p;
                        if (atual && largura(tenta, px, peso) > max) {
                                linhas.push(atual);
                                atual = p;
                        } else {
                                atual = tenta;
                        }
                });
                if (atual) {
                        linhas.push(atual);
                }
                return linhas;
        }
        // Um retângulo com as pontas da direita arredondadas (a ponta do
        // dado) e a base reta
        function barraPonta(x, y, w, h, r) {
                r = Math.min(r, w, h / 2);
                return "M" + x + "," + y + "h" + (w - r) + "a" + r + "," + r + " 0 0 1 " + r + "," + r +
                        "v" + (h - 2 * r) + "a" + r + "," + r + " 0 0 1 " + (-r) + "," + r +
                        "h" + (-(w - r)) + "z";
        }

        // A legenda: uma lista com a cor e o nome de cada série.
        // itens: [{nome, cor, forma ("quadro" | "linha" | "ponto" | "anel")}]
        G.legenda = function (itens, classe) {
                return el("ul", {classe: "legenda" + (classe ? " " + classe : "")},
                        itens.map(function (it) {
                                return el("li", null, [
                                        el("span", {classe: "chave chave-" + (it.forma || "quadro"),
                                                    style: "--cor:" + it.cor, "aria-hidden": "true"}),
                                        el("span", {texto: it.nome})
                                ]);
                        }));
        };

        // A alternativa em tabela: os mesmos números do gráfico, recolhidos.
        // cabecalho: [textos]; linhas: [[textos]], a primeira coluna é o nome
        G.tabela = function (titulo, cabecalho, linhas) {
                var tab = el("table", {classe: "tabela"}, [
                        el("caption", {texto: titulo}),
                        el("thead", null, el("tr", null, cabecalho.map(function (c, k) {
                                return el("th", {scope: "col", classe: k ? "num" : null, texto: c});
                        }))),
                        el("tbody", null, linhas.map(function (l) {
                                return el("tr", null, l.map(function (c, k) {
                                        return k === 0 ? el("th", {scope: "row", texto: c}) :
                                                el("td", {classe: "num", texto: c});
                                }));
                        }))
                ]);
                return el("details", {classe: "dados-tabela"}, [
                        el("summary", {texto: "Ver os dados em tabela"}),
                        el("div", {classe: "tabela-rolagem"}, tab)
                ]);
        };

        // 1. Cem quadradinhos ------------------------------------------------
        // partes: [{nome, n (quantos dos 100), cor, apoio (texto da dica)}]
        G.quadrados = function (alvo, partes, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                // Vinte colunas de cinco, preenchidas coluna a coluna: cabe
                // inteiro na tela do celular e se lê como uma barra
                var W = Math.min(larguraDe(alvo), 560);
                var vao = 3;
                var lado = Math.floor((W - 19 * vao) / 20);
                var tam = 20 * lado + 19 * vao;
                var alt = 5 * lado + 4 * vao;
                var s = svg("svg", {width: tam, height: alt, viewBox: "0 0 " + tam + " " + alt,
                                    classe: "g g-quadrados", role: "img",
                                    "aria-label": opc.rotulo || null});
                var k = 0;
                partes.forEach(function (p, j) {
                        var grupo = svg("g", {classe: "g-parte", tabindex: "0", role: "img",
                                              "aria-label": p.n + " de cada 100: " + p.nome});
                        for (var q = 0; q < p.n && k < 100; q++, k++) {
                                grupo.appendChild(svg("rect", {
                                        x: Math.floor(k / 5) * (lado + vao),
                                        y: (k % 5) * (lado + vao),
                                        width: lado,
                                        height: lado,
                                        rx: 3,
                                        fill: p.cor,
                                        classe: "g-surge",
                                        style: "transition-delay:" + (k * 9) + "ms"
                                }));
                        }
                        EJA.comDica(grupo, function () {
                                return {titulo: p.n + " de cada 100",
                                        linhas: [{valor: p.apoio || "", rotulo: p.nome, cor: p.cor}]};
                        }, function (sim) {
                                s.classList.toggle("g-realce", sim);
                                grupo.classList.toggle("g-ativa", sim);
                        });
                        s.appendChild(grupo);
                        void j;
                });
                alvo.appendChild(s);
        };

        // 2. Barras horizontais ----------------------------------------------
        // linhas: [{nome, valor, texto (o valor escrito), cor, apoio: [{valor,
        // rotulo}] (linhas a mais na dica), href (a linha vira um link),
        // fraca (barra de comparação, mais clara)}]
        // opc: {max, rotulo (para o leitor de tela)}
        G.barras = function (alvo, linhas, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var W = larguraDe(alvo);
                var max = opc.max || Math.max.apply(null, linhas.map(function (l) {
                        return l.valor || 0;
                })) || 1;
                var reserva = Math.max.apply(null, linhas.map(function (l) {
                        return largura(l.texto, 16, 700);
                })) + 12;
                var util = W - reserva;
                var hNome = 22;
                var hBarra = 20;
                var passo = hNome + hBarra + 16;
                var H = linhas.length * passo - 12;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    classe: "g g-barras", role: "group",
                                    "aria-label": opc.rotulo || null});
                linhas.forEach(function (l, k) {
                        var y = k * passo;
                        var w = l.valor > 0 ? Math.max(3, util * l.valor / max) : 0;
                        var filhos = [
                                svg("text", {x: 0, y: y + 15, classe: "g-rotulo" + (l.fraca ? "" : " g-forte"),
                                             texto: l.nome}),
                                svg("rect", {x: 0, y: y + hNome, width: util, height: hBarra,
                                             classe: "g-trilho"}),
                                w > 0 ? svg("path", {d: barraPonta(0, y + hNome, w, hBarra, 4),
                                                     fill: l.cor, classe: "g-cresce"}) : null,
                                svg("text", {x: w + 8, y: y + hNome + hBarra / 2 + 5.5, classe: "g-valor",
                                             texto: l.texto}),
                                // A área de toque: a linha inteira
                                svg("rect", {x: 0, y: y, width: W, height: passo - 4,
                                             fill: "transparent"})
                        ];
                        var rot = l.nome + ": " + l.texto;
                        var grupo;
                        if (l.href) {
                                grupo = svg("a", {href: l.href, classe: "g-linha g-link",
                                                  "aria-label": rot + ". Abrir a página deste lugar"},
                                            filhos);
                        } else {
                                grupo = svg("g", {classe: "g-linha", tabindex: "0", role: "img",
                                                  "aria-label": rot}, filhos);
                                EJA.comDica(grupo, function () {
                                        return {titulo: l.nome,
                                                linhas: [{valor: l.texto, rotulo: opc.unidade || "",
                                                          cor: l.cor}].concat(l.apoio || [])};
                                });
                        }
                        s.appendChild(grupo);
                });
                alvo.appendChild(s);
        };

        // As posições das partes de uma barra repartida: 2 px de vão entre
        // elas; a parte maior que zero tem pelo menos 4 px, para se ver
        function repartir(valores, W) {
                var vao = 2;
                var minimo = 4;
                var vivos = valores.filter(function (v) {
                        return v > 0;
                }).length;
                var util = W - vao * Math.max(0, vivos - 1);
                var soma = valores.reduce(function (a, b) {
                        return a + Math.max(0, b || 0);
                }, 0) || 1;
                var larg = valores.map(function (v) {
                        return v > 0 ? util * v / soma : 0;
                });
                // O que as partes pequenas ganham sai da maior
                var falta = 0;
                larg = larg.map(function (w) {
                        if (w > 0 && w < minimo) {
                                falta += minimo - w;
                                return minimo;
                        }
                        return w;
                });
                var maior = larg.indexOf(Math.max.apply(null, larg));
                larg[maior] -= falta;
                var x = 0;
                return larg.map(function (w) {
                        var r = {x: x, w: w};
                        if (w > 0) {
                                x += w + vao;
                        }
                        return r;
                });
        }

        // 3. Uma barra repartida ---------------------------------------------
        // partes: [{nome, valor (0 a 1), cor, claro (texto branco dentro),
        // apoio: [{valor, rotulo}]}]. opc: {altura, rotulo, aoTocar(k)}.
        // Devolve {atualizar(valores, apoios), destacar(k)}: a largura de
        // cada parte desliza até o valor novo
        G.segmentada = function (alvo, partes, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var W = larguraDe(alvo);
                var H = opc.altura || 40;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    classe: "g g-segmentada", role: "group",
                                    "aria-label": opc.rotulo || null});
                var nos = partes.map(function (p, k) {
                        var ret = svg("rect", {y: 0, height: H, rx: 4, fill: p.cor,
                                               classe: "g-seg"});
                        var txt = svg("text", {y: H / 2 + 5.5,
                                               classe: "g-dentro" + (p.claro ? " g-dentro-claro" : "")});
                        var grupo = svg("g", {classe: "g-parte", tabindex: "0", role: "img"},
                                        [ret, txt]);
                        EJA.comDica(grupo, function () {
                                return {titulo: p.nome,
                                        linhas: [{valor: EJA.fmt.pct(p.valor), rotulo: "da demanda potencial",
                                                  cor: p.cor}].concat(p.apoio || [])};
                        }, function (sim) {
                                if (opc.aoTocar) {
                                        opc.aoTocar(sim ? k : null);
                                }
                        });
                        s.appendChild(grupo);
                        return {grupo: grupo, ret: ret, txt: txt};
                });
                function colocar() {
                        var pos = repartir(partes.map(function (p) {
                                return p.valor;
                        }), W);
                        partes.forEach(function (p, k) {
                                var n = nos[k];
                                var rot = EJA.fmt.pct(p.valor);
                                // O atributo vale em todo navegador; o estilo,
                                // onde existe, faz a largura deslizar
                                n.ret.setAttribute("x", pos[k].x);
                                n.ret.setAttribute("width", pos[k].w);
                                n.ret.style.x = pos[k].x + "px";
                                n.ret.style.width = pos[k].w + "px";
                                n.grupo.setAttribute("aria-label", p.nome + ": " + rot);
                                n.grupo.style.display = pos[k].w > 0 ? "" : "none";
                                var cabe = largura(rot, 15, 700) + 14 <= pos[k].w;
                                n.txt.textContent = cabe ? rot : "";
                                n.txt.setAttribute("x", pos[k].x + 7);
                        });
                }
                colocar();
                alvo.appendChild(s);
                return {
                        atualizar: function (valores, apoios) {
                                partes.forEach(function (p, k) {
                                        p.valor = valores[k];
                                        if (apoios) {
                                                p.apoio = apoios[k];
                                        }
                                });
                                colocar();
                        },
                        destacar: function (k) {
                                s.classList.toggle("g-realce", k !== null && k !== undefined);
                                nos.forEach(function (n, j) {
                                        n.grupo.classList.toggle("g-ativa", j === k);
                                });
                        }
                };
        };

        // 4. Várias barras repartidas ----------------------------------------
        // linhas: [{nome, valores: [...], base (texto da dica: de quantas
        // pessoas)}]; defs: [{nome, cor, claro}] (as partes, na ordem)
        G.empilhadas = function (alvo, linhas, defs, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var W = larguraDe(alvo);
                var hNome = 22;
                var hBarra = 28;
                var passo = hNome + hBarra + 16;
                var H = linhas.length * passo - 16;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    classe: "g g-empilhadas", role: "group",
                                    "aria-label": opc.rotulo || null});
                linhas.forEach(function (l, j) {
                        var y = j * passo;
                        s.appendChild(svg("text", {x: 0, y: y + 15, classe: "g-rotulo g-forte",
                                                   texto: l.nome}));
                        var pos = repartir(l.valores, W);
                        l.valores.forEach(function (v, k) {
                                if (!(v > 0)) {
                                        return;
                                }
                                var rot = EJA.fmt.pct(v);
                                var cabe = largura(rot, 14, 700) + 10 <= pos[k].w;
                                var grupo = svg("g", {classe: "g-parte", tabindex: "0", role: "img",
                                                      "aria-label": l.nome + ", " + defs[k].nome + ": " + rot}, [
                                        svg("rect", {x: pos[k].x, y: y + hNome, width: pos[k].w, height: hBarra,
                                                     rx: 3, fill: defs[k].cor, classe: "g-surge",
                                                     style: "transition-delay:" + (k * 70) + "ms"}),
                                        cabe ? svg("text", {x: pos[k].x + 5, y: y + hNome + hBarra / 2 + 5,
                                                            classe: "g-dentro g-dentro-menor" +
                                                                    (defs[k].claro ? " g-dentro-claro" : ""),
                                                            texto: rot}) : null
                                ]);
                                EJA.comDica(grupo, function () {
                                        return {titulo: l.nome,
                                                linhas: [{valor: rot, rotulo: defs[k].nome, cor: defs[k].cor}],
                                                nota: l.base || null};
                                }, function (sim) {
                                        s.classList.toggle("g-realce", sim);
                                        grupo.classList.toggle("g-ativa", sim);
                                });
                                s.appendChild(grupo);
                        });
                });
                alvo.appendChild(s);
        };

        // 5. Linhas no tempo ---------------------------------------------------
        // series: [{nome, cor, valores: [um por ano, 0 a 1 ou null], forte}]
        // opc: {anos, rotulo}. O eixo vertical vai sempre de 0 a 100%; os
        // anos ficam na distância certa entre si (2022 e 2025 são vizinhos).
        // O valor de cada série vai escrito no fim da linha; os demais, na
        // dica de cada ano (toque, mouse ou setas do teclado)
        G.linhas = function (alvo, series, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var anos = opc.anos || EJA.ANOS;
                var W = larguraDe(alvo);
                var H = Math.round(Math.min(300, Math.max(220, W * 0.6)));
                var m = {esq: 40, dir: 52, cima: 14, baixo: 28};
                var a0 = anos[0];
                var a1 = anos[anos.length - 1];
                function px(ano) {
                        return m.esq + (W - m.esq - m.dir) * (ano - a0) / (a1 - a0);
                }
                function py(v) {
                        return m.cima + (H - m.cima - m.baixo) * (1 - v);
                }
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    classe: "g g-linhas", tabindex: "0", role: "img",
                                    "aria-label": (opc.rotulo || "Gráfico de linhas") +
                                            ". Use as setas para ler cada ano."});
                // A grade e o eixo vertical: 0, 25, 50, 75 e 100%
                [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
                        s.appendChild(svg("line", {x1: m.esq, x2: W - m.dir, y1: py(v), y2: py(v),
                                                   classe: v === 0 ? "g-base" : "g-grade"}));
                        s.appendChild(svg("text", {x: m.esq - 8, y: py(v) + 4.5, classe: "g-eixo",
                                                   "text-anchor": "end", texto: EJA.fmt.pct(v, 0)}));
                });
                anos.forEach(function (a, k) {
                        // 2022 e 2025 ficam juntos: o rótulo de 2022 vai um
                        // pouco para a esquerda quando a tela é estreita
                        var ancora = k === 0 ? "start" : (k === anos.length - 1 ? "end" : "middle");
                        var x = px(a);
                        if (k === anos.length - 2 && px(a1) - x < 46) {
                                ancora = "end";
                                x += 6;
                        }
                        if (k === 0) {
                                x -= 4;
                        }
                        if (k === anos.length - 1) {
                                x += 16;
                        }
                        s.appendChild(svg("text", {x: x, y: H - 6, classe: "g-eixo g-eixo-ano",
                                                   "text-anchor": ancora, texto: String(a)}));
                });
                // A linha vertical do ano escolhido
                var fio = svg("line", {y1: m.cima, y2: H - m.baixo, classe: "g-fio",
                                       visibility: "hidden"});
                s.appendChild(fio);
                // As linhas: primeiro as de comparação, por cima a principal
                var ordem = series.slice().sort(function (a, b) {
                        return (a.forte ? 1 : 0) - (b.forte ? 1 : 0);
                });
                ordem.forEach(function (se) {
                        var pts = [];
                        anos.forEach(function (a, k) {
                                if (se.valores[k] !== null && se.valores[k] !== undefined) {
                                        pts.push([px(a), py(se.valores[k])]);
                                }
                        });
                        if (!pts.length) {
                                return;
                        }
                        s.appendChild(svg("polyline", {
                                points: pts.map(function (p) {
                                        return p[0].toFixed(1) + "," + p[1].toFixed(1);
                                }).join(" "),
                                fill: "none", stroke: se.cor, "stroke-width": se.forte ? 3 : 2,
                                "stroke-linejoin": "round", "stroke-linecap": "round",
                                classe: "g-traco", pathLength: 1
                        }));
                        // O ponto da série principal é maior e tem aro branco;
                        // os das séries de comparação são pequenos, para não
                        // se cobrirem quando os valores ficam próximos
                        pts.forEach(function (p) {
                                s.appendChild(svg("circle", {cx: p[0], cy: p[1], r: se.forte ? 5 : 3,
                                                             fill: se.cor,
                                                             classe: "g-ponto" + (se.forte ? "" : " g-ponto-fraco")}));
                        });
                });
                // O valor no fim de cada linha; se dois ficam a menos de 18 px
                // um do outro, afastam-se
                var fins = [];
                series.forEach(function (se) {
                        var v = se.valores[anos.length - 1];
                        if (v !== null && v !== undefined) {
                                fins.push({se: se, y: py(v) + 5, texto: EJA.fmt.pct(v, 0)});
                        }
                });
                fins.sort(function (a, b) {
                        return a.y - b.y;
                });
                for (var volta = 0; volta < 4; volta++) {
                        for (var k = 1; k < fins.length; k++) {
                                var falta = 18 - (fins[k].y - fins[k - 1].y);
                                if (falta > 0) {
                                        fins[k - 1].y -= falta / 2;
                                        fins[k].y += falta / 2;
                                }
                        }
                }
                fins.forEach(function (f) {
                        s.appendChild(svg("text", {x: W - m.dir + 12, y: f.y,
                                                   classe: "g-valor" + (f.se.forte ? "" : " g-valor-fraco"),
                                                   texto: f.texto}));
                });
                // O valor inicial da série principal, ao lado do primeiro ponto:
                // acima ou abaixo dele, onde sobra mais espaço entre o texto e
                // as linhas (a dela e as outras), medido nos primeiros 40 px
                function alturaEm(se, x) {
                        // A altura da linha de uma série na posição x (null
                        // se a série não tem os dois primeiros valores)
                        var v0 = se.valores[0];
                        var v1 = se.valores[1];
                        if (v0 === null || v0 === undefined) {
                                return null;
                        }
                        if (v1 === null || v1 === undefined) {
                                return py(v0);
                        }
                        var t = (x - px(anos[0])) / (px(anos[1]) - px(anos[0]));
                        return py(v0) + (py(v1) - py(v0)) * t;
                }
                series.forEach(function (se) {
                        var v = se.valores[0];
                        if (!se.forte || v === null || v === undefined) {
                                return;
                        }
                        // O texto ocupa 16 px de altura, a partir da linha de base
                        var opcoes = [py(v) - 12, py(v) + 25];
                        var folgas = opcoes.map(function (base) {
                                var topo = base - 15;
                                var folga = Infinity;
                                if (topo < 2 || base > H - m.baixo - 2) {
                                        return -1;
                                }
                                series.forEach(function (outra) {
                                        [0, 10, 20, 30, 40].forEach(function (dx) {
                                                var y = alturaEm(outra, px(a0) + dx);
                                                if (y === null) {
                                                        return;
                                                }
                                                var d = y < topo ? topo - y : (y > base ? y - base : 0);
                                                folga = Math.min(folga, d);
                                        });
                                });
                                return folga;
                        });
                        var base = folgas[1] > folgas[0] ? opcoes[1] : opcoes[0];
                        s.appendChild(svg("text", {x: px(a0) + 2, y: base,
                                                   classe: "g-valor", texto: EJA.fmt.pct(v, 0)}));
                });
                // A dica de um ano: todas as séries
                var atual = -1;
                function mostrar(k, clientX, clientY) {
                        atual = k;
                        fio.setAttribute("x1", px(anos[k]));
                        fio.setAttribute("x2", px(anos[k]));
                        fio.setAttribute("visibility", "visible");
                        var r = s.getBoundingClientRect();
                        EJA.dica.mostrar({
                                titulo: String(anos[k]),
                                linhas: series.map(function (se) {
                                        return {valor: EJA.fmt.pct(se.valores[k], 0), rotulo: se.nome,
                                                cor: se.cor};
                                })
                        }, clientX === undefined ? r.left + px(anos[k]) : clientX,
                           clientY === undefined ? r.top + m.cima : clientY, s);
                }
                function esconder() {
                        atual = -1;
                        fio.setAttribute("visibility", "hidden");
                        EJA.dica.esconder();
                }
                function anoDe(ev) {
                        var r = s.getBoundingClientRect();
                        var x = ev.clientX - r.left;
                        var melhor = 0;
                        anos.forEach(function (a, k) {
                                if (Math.abs(px(a) - x) < Math.abs(px(anos[melhor]) - x)) {
                                        melhor = k;
                                }
                        });
                        return melhor;
                }
                s.addEventListener("pointermove", function (ev) {
                        if (ev.pointerType === "mouse") {
                                mostrar(anoDe(ev), ev.clientX, ev.clientY);
                        }
                });
                s.addEventListener("pointerleave", function (ev) {
                        if (ev.pointerType === "mouse") {
                                esconder();
                        }
                });
                s.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        mostrar(anoDe(ev), ev.clientX, ev.clientY);
                });
                s.addEventListener("keydown", function (ev) {
                        if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
                                ev.preventDefault();
                                var k = atual < 0 ? (ev.key === "ArrowRight" ? 0 : anos.length - 1) :
                                        Math.max(0, Math.min(anos.length - 1,
                                                             atual + (ev.key === "ArrowRight" ? 1 : -1)));
                                mostrar(k);
                        }
                });
                s.addEventListener("blur", esconder);
                alvo.appendChild(s);
        };
        // O toque fora do gráfico esconde a linha vertical do ano
        document.addEventListener("click", function () {
                document.querySelectorAll(".g-fio").forEach(function (fio) {
                        fio.setAttribute("visibility", "hidden");
                });
        });

        // 6. As cinco situações: a barra repartida, a lista e a tabela --------
        // obter() devolve {valores: [cinco proporções], demanda: pessoas,
        // pessoas: [números exatos, opcional]} ou null. A lista embaixo da barra é a legenda: cada situação com a
        // cor, a parte, as pessoas e o que a define; o toque numa
        // linha (ou numa parte da barra) destaca a situação. Devolve
        // {atualizar()}: a barra desliza até os valores novos de obter()
        G.situacoes = function (alvo, obter, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var dados = obter();
                if (!dados) {
                        alvo.appendChild(el("p", {classe: "nota", texto: "Sem dado para este recorte."}));
                        return {atualizar: function () {}};
                }
                var caixaBarra = el("div", {classe: "situacoes-barra"});
                var lista = el("ol", {classe: "situacoes"});
                var caixaTabela = el("div");
                alvo.appendChild(caixaBarra);
                alvo.appendChild(lista);
                alvo.appendChild(caixaTabela);
                var fixo = null;        // a situação escolhida por toque
                var itens = [];
                // As pessoas de uma situação: a proporção vezes a demanda ou,
                // se obter() trouxer, o número exato (dados.pessoas[k]); a
                // proporção vem com quatro casas, e o produto perde precisão
                // nas partes pequenas
                function pessoas(k) {
                        if (dados.pessoas && dados.pessoas[k] !== null && dados.pessoas[k] !== undefined &&
                            dados.valores[k] > 0) {
                                return dados.pessoas[k];
                        }
                        return dados.valores[k] * dados.demanda;
                }
                function textoPessoas(k) {
                        return EJA.fmt.pessoas(pessoas(k));
                }
                function apoio(k) {
                        return [{valor: textoPessoas(k), rotulo: ""}];
                }
                function destacar(k) {
                        barra.destacar(k);
                        itens.forEach(function (it, j) {
                                it.li.classList.toggle("ativa", j === k);
                        });
                }
                var barra = G.segmentada(caixaBarra, EJA.SITUACOES.map(function (s, k) {
                        return {nome: s.nome, valor: dados.valores[k], cor: s.cor, claro: s.claro,
                                apoio: apoio(k)};
                }), {rotulo: opc.rotulo || "As cinco situações da demanda potencial",
                     aoTocar: function (k) {
                             destacar(k === null ? fixo : k);
                     }});
                EJA.SITUACOES.forEach(function (s, k) {
                        var pct = el("span", {classe: "situacao-pct"});
                        var n = el("span", {classe: "situacao-n"});
                        var botao = el("button", {type: "button", classe: "situacao",
                                                 "aria-pressed": "false"}, [
                                el("span", {classe: "situacao-cor", style: "background:" + s.cor,
                                            "aria-hidden": "true"}),
                                el("span", {classe: "situacao-corpo"}, [
                                        el("span", {classe: "situacao-linha"}, [
                                                el("span", {classe: "situacao-nome", texto: s.nome}),
                                                pct
                                        ]),
                                        el("span", {classe: "situacao-texto",
                                                    texto: s.texto}),
                                        n
                                ])
                        ]);
                        botao.addEventListener("click", function (ev) {
                                ev.stopPropagation();
                                fixo = fixo === k ? null : k;
                                itens.forEach(function (it, j) {
                                        it.botao.setAttribute("aria-pressed", String(j === fixo));
                                });
                                destacar(fixo);
                        });
                        var li = el("li", null, botao);
                        lista.appendChild(li);
                        itens.push({li: li, botao: botao, pct: pct, n: n});
                });
                function escrever() {
                        EJA.SITUACOES.forEach(function (s, k) {
                                itens[k].pct.textContent = EJA.fmt.pct(dados.valores[k]);
                                itens[k].n.textContent = textoPessoas(k);
                                itens[k].li.classList.toggle("zerada", !(dados.valores[k] > 0));
                        });
                        EJA.limpar(caixaTabela).appendChild(G.tabela(
                                opc.rotulo || "As cinco situações da demanda potencial",
                                ["Situação", "Parte da demanda", "Pessoas"],
                                EJA.SITUACOES.map(function (s, k) {
                                        return [s.nome, EJA.fmt.pct(dados.valores[k], 1),
                                                EJA.fmt.n(pessoas(k))];
                                })));
                }
                escrever();
                return {
                        atualizar: function () {
                                var novo = obter();
                                if (!novo) {
                                        return;
                                }
                                dados = novo;
                                barra.atualizar(dados.valores, EJA.SITUACOES.map(function (s, k) {
                                        return apoio(k);
                                }));
                                escrever();
                        }
                };
        };

        // 7. A curva acumulada, com o minuto escolhido --------------------------
        // series: [{nome, cor, valores: [121 partes, de 0 a 120 minutos, de 0
        // a 1], forte}]. opc: {minuto (o inicial; 30), rotulo, aoMudar(m)}.
        // Desenha as linhas, a faixa dos primeiros 30 minutos e a linha
        // vertical do minuto escolhido; embaixo, a régua (que o dedo arrasta
        // e o teclado move) e a leitura de cada série nesse minuto. O toque
        // ou o clique no gráfico também escolhe o minuto.
        // Devolve {definir(minuto)}
        G.curva = function (alvo, series, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var minuto = opc.minuto || 30;
                var W = larguraDe(alvo);
                var H = Math.round(Math.min(300, Math.max(210, W * 0.55)));
                var m = {esq: 42, dir: 14, cima: 12, baixo: 30};
                function px(t) {
                        return m.esq + (W - m.esq - m.dir) * t / 120;
                }
                function py(v) {
                        return m.cima + (H - m.cima - m.baixo) * (1 - v);
                }
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    classe: "g g-curva", role: "img",
                                    "aria-label": (opc.rotulo || "Curva acumulada") +
                                            ". Use a régua abaixo do gráfico para escolher o tempo."});
                // A faixa dos primeiros 30 minutos, a medida principal
                s.appendChild(svg("rect", {x: px(0), y: m.cima, width: px(30) - px(0),
                                           height: H - m.cima - m.baixo, classe: "g-faixa30"}));
                [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
                        s.appendChild(svg("line", {x1: m.esq, x2: W - m.dir, y1: py(v), y2: py(v),
                                                   classe: v === 0 ? "g-base" : "g-grade"}));
                        s.appendChild(svg("text", {x: m.esq - 8, y: py(v) + 4.5, classe: "g-eixo",
                                                   "text-anchor": "end", texto: EJA.fmt.pct(v, 0)}));
                });
                [0, 15, 30, 45, 60, 90, 120].forEach(function (t) {
                        s.appendChild(svg("text", {x: px(t), y: H - 8, classe: "g-eixo",
                                                   "text-anchor": t === 0 ? "start" : (t === 120 ? "end" : "middle"),
                                                   texto: t === 120 ? "120 min" : String(t)}));
                });
                var ordem = series.slice().sort(function (a, b) {
                        return (a.forte ? 1 : 0) - (b.forte ? 1 : 0);
                });
                ordem.forEach(function (se) {
                        var pts = [];
                        se.valores.forEach(function (v, t) {
                                if (v !== null && v !== undefined && t <= 120) {
                                        pts.push(px(t).toFixed(1) + "," + py(v).toFixed(1));
                                }
                        });
                        s.appendChild(svg("polyline", {points: pts.join(" "), fill: "none", stroke: se.cor,
                                                       "stroke-width": se.forte ? 3 : 2,
                                                       "stroke-linejoin": "round", classe: "g-traco",
                                                       pathLength: 1}));
                });
                var fio = svg("line", {y1: m.cima, y2: H - m.baixo, classe: "g-fio g-fio-curva"});
                s.appendChild(fio);
                var pontos = series.map(function (se) {
                        var c = svg("circle", {r: se.forte ? 5.5 : 4.5, fill: se.cor, classe: "g-ponto"});
                        s.appendChild(c);
                        return c;
                });
                // A régua e a leitura
                var idRegua = "regua-" + Math.random().toString(36).slice(2, 8);
                var valorRegua = el("strong", {classe: "regua-valor"});
                var regua = el("input", {type: "range", id: idRegua, min: "1", max: "120", step: "1",
                                         value: String(minuto), classe: "regua"});
                var leitura = el("ul", {classe: "curva-leitura", "aria-live": "polite"});
                var nos = series.map(function (se) {
                        var v = el("strong");
                        leitura.appendChild(el("li", null, [
                                el("span", {classe: "chave chave-linha", style: "--cor:" + se.cor,
                                            "aria-hidden": "true"}),
                                el("span", {texto: se.nome}),
                                v
                        ]));
                        return v;
                });
                function definir(t) {
                        minuto = Math.max(1, Math.min(120, Math.round(t)));
                        fio.setAttribute("x1", px(minuto));
                        fio.setAttribute("x2", px(minuto));
                        series.forEach(function (se, k) {
                                var v = se.valores[minuto];
                                pontos[k].setAttribute("cx", px(minuto));
                                pontos[k].setAttribute("cy", py(v || 0));
                                pontos[k].style.display = v === null || v === undefined ? "none" : "";
                                nos[k].textContent = EJA.fmt.pct(v, 0);
                        });
                        valorRegua.textContent = minuto + (minuto === 1 ? " minuto" : " minutos");
                        regua.value = String(minuto);
                        regua.setAttribute("aria-valuetext", minuto + " minutos");
                        if (opc.aoMudar) {
                                opc.aoMudar(minuto);
                        }
                }
                regua.addEventListener("input", function () {
                        definir(Number(regua.value));
                });
                function doPonteiro(ev) {
                        var r = s.getBoundingClientRect();
                        definir((ev.clientX - r.left - m.esq) / (W - m.esq - m.dir) * 120);
                }
                s.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        doPonteiro(ev);
                });
                s.addEventListener("pointermove", function (ev) {
                        if (ev.pointerType === "mouse" && ev.buttons === 1) {
                                doPonteiro(ev);
                        }
                });
                alvo.appendChild(s);
                alvo.appendChild(el("div", {classe: "regua-caixa"}, [
                        el("label", {for: idRegua, classe: "regua-rotulo"}, ["A até ", valorRegua, " a pé"]),
                        regua
                ]));
                alvo.appendChild(leitura);
                definir(minuto);
                return {definir: definir};
        };

        // 8. A cascata: de um valor a outro, em passos ---------------------------
        // passos: [{nome, de, ate, total (verdadeiro: a barra vai de 0 até
        // "ate")}], de 0 a 1. As barras de total são escuras; os passos,
        // terracota quando o valor cai e verdes quando sobe, com o valor em
        // pontos percentuais na ponta. opc: {rotulo}
        G.cascata = function (alvo, passos, opc) {
                opc = opc || {};
                EJA.limpar(alvo);
                var W = larguraDe(alvo);
                var max = Math.max.apply(null, passos.map(function (p) {
                        return Math.max(p.de || 0, p.ate);
                })) * 1.04;
                var textos = passos.map(function (p) {
                        return p.total ? EJA.fmt.pct(p.ate, 0) : EJA.fmt.pp(p.ate - p.de);
                });
                var reserva = Math.max.apply(null, textos.map(function (t) {
                        return largura(t, 16, 700);
                })) + 12;
                var util = W - reserva;
                function x(v) {
                        return util * v / max;
                }
                var hNome = 22;
                var hBarra = 20;
                var passo = hNome + hBarra + 14;
                var H = passos.length * passo - 10;
                var s = svg("svg", {width: W, height: H, viewBox: "0 0 " + W + " " + H,
                                    classe: "g g-cascata", role: "group",
                                    "aria-label": opc.rotulo || null});
                passos.forEach(function (p, k) {
                        var y = k * passo;
                        var a = p.total ? 0 : Math.min(p.de, p.ate);
                        var b = p.total ? p.ate : Math.max(p.de, p.ate);
                        var cor = p.total ? EJA.cores.malva : (p.ate < p.de ? EJA.cores.terracota : EJA.cores.verdeMedio);
                        // A linha que liga o fim de um passo ao começo do seguinte
                        if (k > 0) {
                                s.appendChild(svg("line", {x1: x(passos[k - 1].ate), x2: x(passos[k - 1].ate),
                                                           y1: y - 14 + 0, y2: y + hNome,
                                                           classe: "g-liga"}));
                        }
                        var grupo = svg("g", {classe: "g-linha", tabindex: "0", role: "img",
                                              "aria-label": p.nome + ": " + textos[k]}, [
                                svg("text", {x: 0, y: y + 15, classe: "g-rotulo" + (p.total ? " g-forte" : ""),
                                             texto: p.nome}),
                                svg("rect", {x: x(a), y: y + hNome, width: Math.max(2, x(b) - x(a)),
                                             height: hBarra, rx: 3, fill: cor, classe: "g-cresce"}),
                                svg("text", {x: x(b) + 8, y: y + hNome + hBarra / 2 + 5.5, classe: "g-valor",
                                             texto: textos[k]}),
                                svg("rect", {x: 0, y: y, width: W, height: passo - 4, fill: "transparent"})
                        ]);
                        EJA.comDica(grupo, function () {
                                return {titulo: p.nome,
                                        linhas: [{valor: textos[k], cor: cor,
                                                  rotulo: p.total ? "da demanda potencial a até 30 minutos a pé" :
                                                          "na parte a até 30 minutos"}],
                                        nota: p.nota || null};
                        });
                        s.appendChild(grupo);
                });
                alvo.appendChild(s);
        };

        G.quebrar = quebrar;
        G.largura = largura;
})();
