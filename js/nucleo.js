/* =============================================================================
   nucleo.js

   A base do site: lê os dados gravados pelo 10_site.R (dados/base.js,
   carregado antes deste arquivo), formata os números à brasileira, monta os
   elementos das páginas, mostra a dica ao tocar ou passar o mouse, faz a
   busca de municípios, carrega sob demanda os arquivos de dados pesados e
   troca de página pelo endereço:
     #/                      início
     #/lugar/<código>        página de um município (código do IBGE), de um
                             estado (sigla) ou de uma grande região (nome);
                             opcionais: /<ano>/<etapa>
     #/buscar                só a busca
     #/rios                  a Amazônia e os rios
     #/mapa                  explorar o mapa (opcionais: /<medida>/<ano>/
                             <etapa>/<código do lugar a enquadrar>)
     #/comparar              comparar lugares (opcional: /<códigos separados
                             por vírgula>)
     #/dados                 baixar os dados
     #/metodo                como se mede

   Os dados vêm em colunas (uma lista por medida). Cada lugar ocupa 27
   posições nas medidas de acesso (situação > ano > etapa), 9 na oferta
   (ano > etapa) e 1 na mudança de 2010 para 2022. As proporções vêm
   multiplicadas por 10.000 e os km por 10 (dados.meta.escala). Posição
   vazia = sem dado.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var D = EJA.dados;

        // 1. Constantes ------------------------------------------------------
        EJA.SITS = D.meta.situacoes;      // Total, Urbana, Rural
        EJA.ANOS = D.meta.anos;           // 2010, 2022, 2025
        EJA.ETAPAS = D.meta.etapas;       // total, fund, medio
        EJA.ANO_FINAL = EJA.ANOS[EJA.ANOS.length - 1];
        EJA.ANO_INICIAL = EJA.ANOS[0];

        // A demanda potencial das pessoas que moram em presídios. Ela fica
        // fora das medidas de caminhada e NÃO está em dados/base.js: os três
        // números abaixo vêm da tabela 3_Output/tabelas/acesso.csv, coluna
        // demanda_presidio, linha do Brasil, situação Total, ano 2022 (igual
        // em 2025), etapas total, fund e medio. Em 2010 não há esse número.
        // Se a tabela mudar, estes números têm de ser trocados à mão, até o
        // 10_site.R gravar a coluna em dados/base.js.
        EJA.PRESIDIO = {total: 380785, fund: 250934, medio: 129851};

        // As cores são as do relatório (cabeçalho do 07_mapas.R e
        // documentos/relatorio/_figuras.R): verde é a escola perto; amarelo e
        // laranja, mais longe; terracota, a ausência; azul, o rio; malva, as
        // quantidades de pessoas
        EJA.cores = {
                texto: "#1e1e1e",
                texto2: "#5c5c5c",
                grade: "#e6e3dd",
                fundo: "#ffffff",
                malva: "#3c3135",
                malvaMedia: "#5e4e54",
                malvaClara: "#9a858e",
                malvaMuitoClara: "#d9cfd3",
                verde: "#384b3c",
                verdeMedio: "#536857",
                verdeClaro: "#819984",
                amarelo: "#f0d685",
                laranja: "#f0855e",
                terracota: "#9d4333",
                terracotaEscura: "#4a1f18",
                azul: "#3c6e8f",
                azulClaro: "#a9b8c4",
                // Proporção da demanda perto: da terracota (pouca) ao verde
                prop5: ["#9d4333", "#f0855e", "#f0d685", "#819984", "#384b3c"],
                // Km pelo rio até o porto: do amarelo (perto) à terracota
                // escura (muito longe), as cores de "pior" do site
                km5: ["#f0d685", "#f0a868", "#da6f4a", "#9d4333", "#4a1f18"]
        };
        // Faixas de tempo a pé nas barras (base: toda a demanda; a última
        // inclui quem passa de 120 minutos, o limite do cálculo, e quem não
        // tem caminho a pé). claro: a cor do texto dentro da faixa
        EJA.FAIXAS = [
                {nome: "até 15 min", cor: "#384b3c", claro: true},
                {nome: "15 a 30 min", cor: "#819984", claro: false},
                {nome: "30 a 45 min", cor: "#f0d685", claro: false},
                {nome: "45 a 60 min", cor: "#f0855e", claro: false},
                {nome: "mais de 60 min ou sem caminho a pé", cor: "#9d4333", claro: true}
        ];
        // Faixas de tempo dos hexágonos do mapa (o tempo exato é conhecido)
        EJA.FAIXAS_CEL = [
                {nome: "até 15 min", cor: "#384b3c"},
                {nome: "15 a 30 min", cor: "#819984"},
                {nome: "30 a 45 min", cor: "#f0d685"},
                {nome: "45 a 60 min", cor: "#f0855e"},
                {nome: "1 a 2 horas", cor: "#9d4333"},
                {nome: "mais de 2 horas ou sem caminho a pé", cor: "#4a1f18"}
        ];
        // As cinco situações da demanda potencial (somam 100%). A quinta
        // junta as duas partes que os dados trazem (com e sem registro de
        // uso de barco). chave: a medida do acesso.csv
        EJA.SITUACOES = [
                {chave: "p_ate30", cor: "#536857", claro: true,
                 nome: "Perto de escola com EJA",
                 curto: "Perto",
                 texto: "Há escola com EJA a até 30 minutos a pé."},
                {chave: "dec_escola_sem_eja", cor: "#f0d685", claro: false,
                 nome: "Perto de escola pública sem EJA",
                 curto: "Escola pública sem EJA perto",
                 texto: "A escola com EJA está a mais de 30 minutos a pé, mas há escola pública sem EJA a até 30 minutos."},
                {chave: "dec_sem_escola", cor: "#f0855e", claro: false,
                 nome: "Sem escola pública perto",
                 curto: "Sem escola perto",
                 texto: "Não há nenhuma escola pública a até 30 minutos a pé."},
                {chave: "dec_mun_sem_eja", cor: "#9d4333", claro: true,
                 nome: "Município sem escola com EJA",
                 curto: "Município sem EJA",
                 texto: "Nenhuma escola pública do município tem EJA."},
                {chave: "dec_fluvial", cor: "#3c6e8f", claro: true,
                 nome: "Longe de estrada, perto de rio",
                 curto: "Perto de rio",
                 texto: "No campo, sem estrada a até 1,6 km e com rio a até 1 km."}
        ];
        // As cores de cada lugar quando vários aparecem juntos (Comparar)
        EJA.CORES_LUGARES = ["#3c3135", "#536857", "#3c6e8f", "#da6f4a", "#bfa35c", "#9a858e"];
        EJA.rotulos = {
                etapa: {total: "Todas as etapas", fund: "Fundamental", medio: "Médio"},
                etapaFrase: {
                        total: "todas as etapas",
                        fund: "ensino fundamental",
                        medio: "ensino médio"
                },
                situacao: {Total: "Total", Urbana: "Área urbana", Rural: "Área rural"}
        };
        EJA.semMovimento = window.matchMedia &&
                window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        // 2. Lugares ---------------------------------------------------------
        var Lg = D.lugares;
        var N_AC = EJA.SITS.length * EJA.ANOS.length * EJA.ETAPAS.length;
        var N_OF = EJA.ANOS.length * EJA.ETAPAS.length;
        EJA.porChave = {};
        Lg.nivel.forEach(function (nv, i) {
                EJA.porChave[nv + "|" + Lg.codigo[i]] = i;
        });
        EJA.BRASIL = EJA.porChave["Brasil|Brasil"];
        // O lugar de um nível e código (null se não existe)
        EJA.lugar = function (nivel, codigo) {
                var i = EJA.porChave[nivel + "|" + codigo];
                if (i === undefined) {
                        return null;
                }
                return {i: i, nivel: nivel, codigo: Lg.codigo[i], nome: Lg.nome[i],
                        uf: Lg.uf[i] || "", pai: Lg.pai[i]};
        };
        EJA.nomeUf = function (sigla) {
                return D.meta.nomes_uf[sigla] || sigla;
        };
        // O lugar de um código, sem dizer o nível: município (7 dígitos),
        // estado (sigla), grande região (nome) ou o Brasil
        EJA.lugarPorCodigo = function (codigo) {
                var c = String(codigo || "");
                return EJA.lugar("Município", c) || EJA.lugar("UF", c.toUpperCase()) ||
                        EJA.lugar("Região", c) || EJA.lugar("Brasil", c);
        };
        // Os lugares acima de um lugar, do Brasil para baixo: a grande
        // região e o estado de um município; a grande região de um estado
        EJA.acima = function (lugar) {
                var r = [EJA.lugar("Brasil", "Brasil")];
                if (lugar.nivel === "Município" || lugar.nivel === "UF") {
                        r.push(EJA.lugar("Região", D.meta.regiao_uf[lugar.uf]));
                }
                if (lugar.nivel === "Município") {
                        r.push(EJA.lugar("UF", lugar.uf));
                }
                return r;
        };
        // Os municípios de um estado ou de uma grande região, ou os estados
        // de uma grande região
        EJA.dentro = function (lugar, nivel) {
                var r = [];
                Lg.nivel.forEach(function (nv, i) {
                        if (nv !== nivel) {
                                return;
                        }
                        var uf = Lg.uf[i];
                        if (lugar.nivel === "Brasil" || (lugar.nivel === "UF" && uf === lugar.codigo) ||
                            (lugar.nivel === "Região" && D.meta.regiao_uf[uf] === lugar.codigo)) {
                                r.push(EJA.lugar(nivel, Lg.codigo[i]));
                        }
                });
                return r;
        };

        // O nome de cada estado com a preposição certa: "no Pará", "em
        // Goiás"; "do Pará", "de Goiás"
        var ARTIGO = {AC: "o", AL: "", AM: "o", AP: "o", BA: "a", CE: "o", DF: "o",
                      ES: "o", GO: "", MA: "o", MG: "", MS: "", MT: "", PA: "o",
                      PB: "a", PE: "", PI: "o", PR: "o", RJ: "o", RN: "o", RO: "",
                      RR: "", RS: "o", SC: "", SE: "", SP: "", TO: "o"};
        EJA.ufEm = function (sigla) {
                var a = ARTIGO[sigla];
                return (a ? "n" + a : "em") + " " + EJA.nomeUf(sigla);
        };
        EJA.ufDe = function (sigla) {
                var a = ARTIGO[sigla];
                return (a ? "d" + a : "de") + " " + EJA.nomeUf(sigla);
        };
        EJA.ufO = function (sigla) {
                var a = ARTIGO[sigla];
                return (a ? a + " " : "") + EJA.nomeUf(sigla);
        };
        // O nome de qualquer lugar com a preposição: "de Breves", "do Pará",
        // "do Norte", "do Brasil"
        EJA.deLugar = function (lugar) {
                if (lugar.nivel === "UF") {
                        return EJA.ufDe(lugar.codigo);
                }
                return (lugar.nivel === "Município" ? "de " : "do ") + lugar.nome;
        };
        // O nome de um lugar numa lista em que podem aparecer um município e
        // um estado de mesmo nome (São Paulo, Rio de Janeiro)
        EJA.nomeLista = function (lugar) {
                if (lugar.nivel === "Município") {
                        return lugar.nome + " (" + lugar.uf + ")";
                }
                if (lugar.nivel === "UF" && EJA.municipios.some(function (m) {
                        return m.nome === lugar.nome;
                })) {
                        return lugar.nome + " (estado)";
                }
                return lugar.nome;
        };
        // Junta nomes numa frase: "a, b e c"
        EJA.enumerar = function (nomes) {
                if (nomes.length < 2) {
                        return nomes.join("");
                }
                return nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1];
        };
        // As linhas de uma tabela de diagnóstico (dados.diag.<nome>, em
        // colunas) que passam no filtro, como objetos
        EJA.linhasDiag = function (nome, filtro) {
                var T = D.diag[nome];
                var colunas = Object.keys(T);
                var n = T[colunas[0]].length;
                var r = [];
                for (var k = 0; k < n; k++) {
                        var o = {};
                        for (var c = 0; c < colunas.length; c++) {
                                o[colunas[c]] = T[colunas[c]][k];
                        }
                        if (!filtro || filtro(o)) {
                                r.push(o);
                        }
                }
                return r;
        };

        // 3. Valores ---------------------------------------------------------
        // Uma medida do acesso (sem dado: null). o: {situacao, ano, etapa}
        EJA.v = function (i, medida, o) {
                o = o || {};
                if (medida === "p_longe") {
                        var p = EJA.v(i, "p_ate30", o);
                        return p === null ? null : 1 - p;
                }
                var pos = i * N_AC +
                        EJA.SITS.indexOf(o.situacao || "Total") * 9 +
                        EJA.ANOS.indexOf(o.ano || EJA.ANO_FINAL) * 3 +
                        EJA.ETAPAS.indexOf(o.etapa || "total");
                var x = D.acesso[medida][pos];
                if (x === undefined || x === null) {
                        return null;
                }
                var esc = D.meta.escala[medida];
                return esc ? x / esc : x;
        };
        // Uma medida da oferta (escolas, matrículas; sem situação)
        EJA.of = function (i, medida, o) {
                o = o || {};
                var pos = i * N_OF + EJA.ANOS.indexOf(o.ano || EJA.ANO_FINAL) * 3 +
                        EJA.ETAPAS.indexOf(o.etapa || "total");
                var x = D.oferta[medida][pos];
                if (x === undefined || x === null) {
                        return null;
                }
                var esc = D.meta.escala[medida];
                return esc ? x / esc : x;
        };
        // A mudança de 2010 para 2022 (todas as etapas, áreas urbana e rural)
        EJA.mud = function (i, medida) {
                var x = D.mudanca[medida][i];
                return x === undefined || x === null ? null : x / 1e4;
        };
        // As faixas de tempo a pé de um lugar: cinco partes que somam 1
        EJA.faixas = function (i, o) {
                var p15 = EJA.v(i, "p_ate15", o);
                var p30 = EJA.v(i, "p_ate30", o);
                var p45 = EJA.v(i, "p_ate45", o);
                var p60 = EJA.v(i, "p_ate60", o);
                if (p15 === null || p30 === null || p45 === null || p60 === null) {
                        return null;
                }
                return [p15, p30 - p15, p45 - p30, p60 - p45, 1 - p60];
        };
        // As cinco situações de um lugar, na ordem de EJA.SITUACOES
        EJA.situacoes = function (i, o) {
                var r = EJA.SITUACOES.map(function (s) {
                        return EJA.v(i, s.chave, o);
                });
                return r[0] === null ? null : r;
        };
        // A curva acumulada de um lugar (só o Brasil, as grandes regiões e
        // os estados a têm): a parte da demanda a até 0, 1, ..., 120
        // minutos a pé, de 0 a 1. As 27 curvas de cada lugar estão na mesma
        // ordem das medidas (situação > ano > etapa). Sem curva: null
        EJA.curva = function (i, o) {
                o = o || {};
                var c = D.curvas[Lg.nivel[i] + "|" + Lg.codigo[i]];
                if (!c) {
                        return null;
                }
                var k = EJA.SITS.indexOf(o.situacao || "Total") * 9 +
                        EJA.ANOS.indexOf(o.ano || EJA.ANO_FINAL) * 3 +
                        EJA.ETAPAS.indexOf(o.etapa || "total");
                if (!c[k]) {
                        return null;
                }
                return c[k].map(function (x) {
                        return x === null || x === undefined ? null : x / 1e4;
                });
        };

        // 4. Formatação (vírgula decimal, ponto de milhar, sinal de menos) --
        var formatos = {};
        function nf(d) {
                if (!formatos[d]) {
                        formatos[d] = new Intl.NumberFormat("pt-BR", {
                                minimumFractionDigits: d,
                                maximumFractionDigits: d
                        });
                }
                return formatos[d];
        }
        function vazio(x) {
                return x === null || x === undefined || (typeof x === "number" && isNaN(x));
        }
        EJA.fmt = {
                n: function (x) {
                        return vazio(x) ? "sem dado" : nf(0).format(Math.round(x)).replace("-", "−");
                },
                dec: function (x, d) {
                        return vazio(x) ? "sem dado" : nf(d).format(x).replace("-", "−");
                },
                // Porcentagem: sem casas; com uma casa abaixo de 1%
                pct: function (x, d) {
                        if (vazio(x)) {
                                return "sem dado";
                        }
                        if (d === undefined) {
                                d = (x > 0 && x < 0.00995) ? 1 : 0;
                        }
                        if (x > 0 && d === 1 && x < 0.0005) {
                                return "menos de 0,1%";
                        }
                        return nf(d).format(100 * x).replace("-", "−") + "%";
                },
                // Pontos percentuais, com sinal
                pp: function (x) {
                        if (vazio(x)) {
                                return "sem dado";
                        }
                        var s = nf(0).format(Math.abs(Math.round(100 * x)));
                        return (x < 0 ? "−" : "+") + s + (s === "1" ? " ponto" : " pontos");
                },
                min: function (x) {
                        if (vazio(x)) {
                                return "sem dado";
                        }
                        if (x === Infinity) {
                                return "mais de 2 horas";
                        }
                        return nf(0).format(x) + " min";
                },
                km: function (x) {
                        if (vazio(x)) {
                                return "sem dado";
                        }
                        return nf(x < 10 ? 1 : 0).format(x) + " km";
                },
                // Quantidade em palavras curtas: 68,3 milhões; 324 mil;
                // 44,0 mil; 5.724
                curto: function (x) {
                        if (vazio(x)) {
                                return "sem dado";
                        }
                        if (x >= 999500) {
                                return nf(1).format(x / 1e6) + (x < 1.95e6 ? " milhão" : " milhões");
                        }
                        if (x >= 99950) {
                                return nf(0).format(x / 1e3) + " mil";
                        }
                        if (x >= 10000) {
                                return nf(1).format(x / 1e3) + " mil";
                        }
                        return nf(0).format(Math.round(x));
                },
                // Pessoas, com a palavra: ninguém; 1 pessoa; 5.724 pessoas;
                // 44,0 mil pessoas; 39,8 milhões de pessoas
                pessoas: function (x) {
                        if (vazio(x)) {
                                return "sem dado";
                        }
                        if (x < 0.5) {
                                return "ninguém";
                        }
                        if (Math.round(x) === 1) {
                                return "1 pessoa";
                        }
                        return EJA.fmt.curto(x) + (x >= 999500 ? " de pessoas" : " pessoas");
                },
                data: function (iso) {
                        return String(iso).split("-").reverse().join("/");
                }
        };
        // O tempo mediano: null quando não há demanda; Infinity quando mais
        // da metade da demanda está a mais de 120 minutos ou sem caminho
        EJA.tempoMediano = function (i, o) {
                var t = EJA.v(i, "tempo_mediano", o);
                if (t !== null) {
                        return t;
                }
                return EJA.v(i, "demanda", o) > 0 ? Infinity : null;
        };

        // 5. Elementos da página ---------------------------------------------
        // el("div", {classe: "x", texto: "y", onclick: f}, [filhos]): o texto
        // entra sempre como texto (nunca como HTML)
        EJA.el = function (tag, atrib, filhos) {
                var e = document.createElement(tag);
                atribuir(e, atrib);
                anexar(e, filhos);
                return e;
        };
        EJA.svg = function (tag, atrib, filhos) {
                var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
                atribuir(e, atrib);
                anexar(e, filhos);
                return e;
        };
        function atribuir(e, atrib) {
                if (!atrib) {
                        return;
                }
                Object.keys(atrib).forEach(function (k) {
                        var v = atrib[k];
                        if (v === null || v === undefined || v === false) {
                                return;
                        }
                        if (k === "texto") {
                                e.textContent = v;
                        } else if (k === "classe") {
                                e.setAttribute("class", v);
                        } else if (k.indexOf("on") === 0) {
                                e.addEventListener(k.slice(2), v);
                        } else {
                                e.setAttribute(k, v === true ? "" : v);
                        }
                });
        }
        function anexar(e, filhos) {
                if (filhos === null || filhos === undefined) {
                        return;
                }
                (Array.isArray(filhos) ? filhos : [filhos]).forEach(function (f) {
                        if (f === null || f === undefined || f === false) {
                                return;
                        }
                        e.appendChild(typeof f === "string" ?
                                document.createTextNode(f) : f);
                });
        }
        EJA.limpar = function (e) {
                while (e.firstChild) {
                        e.removeChild(e.firstChild);
                }
                return e;
        };
        EJA.$ = function (id) {
                return document.getElementById(id);
        };
        // Preenche os lugares marcados com data-n="chave" dentro de raiz
        EJA.preencher = function (raiz, valores) {
                raiz.querySelectorAll("[data-n]").forEach(function (no) {
                        var k = no.getAttribute("data-n");
                        if (valores[k] !== undefined) {
                                no.textContent = valores[k];
                        }
                });
        };

        // 6. Dica (ao tocar, passar o mouse ou chegar pelo teclado) ---------
        // conteudo: {titulo, linhas: [{valor, rotulo, cor}], nota}
        var dica = EJA.$("dica");
        var donoDica = null;
        EJA.dica = {
                mostrar: function (conteudo, x, y, dono) {
                        EJA.limpar(dica);
                        if (conteudo.titulo) {
                                dica.appendChild(EJA.el("div", {classe: "dica-titulo",
                                                                texto: conteudo.titulo}));
                        }
                        (conteudo.linhas || []).forEach(function (l) {
                                dica.appendChild(EJA.el("div", {classe: "dica-linha"}, [
                                        l.cor ? EJA.el("span", {classe: "dica-chave",
                                                                style: "background:" + l.cor}) : null,
                                        EJA.el("span", {classe: "dica-valor", texto: l.valor}),
                                        l.rotulo ? EJA.el("span", {classe: "dica-rotulo",
                                                                   texto: l.rotulo}) : null
                                ]));
                        });
                        if (conteudo.nota) {
                                dica.appendChild(EJA.el("div", {classe: "dica-nota",
                                                                texto: conteudo.nota}));
                        }
                        dica.hidden = false;
                        donoDica = dono || null;
                        // Dentro da janela: à direita e abaixo do ponto; se
                        // não couber, à esquerda ou acima
                        var w = dica.offsetWidth;
                        var h = dica.offsetHeight;
                        var px = x + 14;
                        var py = y + 14;
                        if (px + w > window.innerWidth - 8) {
                                px = Math.max(8, Math.min(x - w - 14, window.innerWidth - w - 8));
                                if (x - w - 14 < 8) {
                                        px = Math.max(8, window.innerWidth - w - 8);
                                }
                        }
                        if (py + h > window.innerHeight - 8) {
                                py = Math.max(8, y - h - 14);
                        }
                        dica.style.left = px + "px";
                        dica.style.top = py + "px";
                },
                esconder: function () {
                        dica.hidden = true;
                        donoDica = null;
                }
        };
        // Liga a dica a um elemento: o mouse mostra ao passar; o toque e o
        // clique, ao tocar (outro toque fora esconde); o teclado, ao focar.
        // aoAtivar(true|false) deixa o gráfico realçar a marca
        EJA.comDica = function (no, conteudoFn, aoAtivar) {
                function ativar(sim) {
                        if (aoAtivar) {
                                aoAtivar(sim);
                        }
                }
                no.addEventListener("pointermove", function (ev) {
                        if (ev.pointerType !== "mouse") {
                                return;
                        }
                        EJA.dica.mostrar(conteudoFn(ev), ev.clientX, ev.clientY, no);
                        ativar(true);
                });
                no.addEventListener("pointerleave", function (ev) {
                        if (ev.pointerType !== "mouse") {
                                return;
                        }
                        EJA.dica.esconder();
                        ativar(false);
                });
                no.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        if (donoDica === no && ev.detail !== 0 && !dica.hidden &&
                            window.matchMedia("(hover: none)").matches) {
                                EJA.dica.esconder();
                                ativar(false);
                                return;
                        }
                        EJA.dica.mostrar(conteudoFn(ev), ev.clientX, ev.clientY, no);
                        ativar(true);
                });
                no.addEventListener("focus", function () {
                        var r = no.getBoundingClientRect();
                        EJA.dica.mostrar(conteudoFn(null), r.left + r.width / 2, r.bottom, no);
                        ativar(true);
                });
                no.addEventListener("blur", function () {
                        EJA.dica.esconder();
                        ativar(false);
                });
        };
        document.addEventListener("click", function () {
                EJA.dica.esconder();
        });
        document.addEventListener("keydown", function (ev) {
                if (ev.key === "Escape") {
                        EJA.dica.esconder();
                }
        });
        window.addEventListener("scroll", function () {
                if (!dica.hidden) {
                        EJA.dica.esconder();
                }
        }, {passive: true});

        // 7. Arquivos de dados sob demanda -----------------------------------
        // Um <script> novo (o navegador não deixa ler arquivos do disco de
        // outro jeito quando a página é aberta com duplo clique). Cada
        // arquivo é pedido uma vez só; quem pede de novo entra na fila
        // O index.html pede os contornos (dados/geo.js) junto com os dados
        // principais, para o mapa da abertura não esperar: o que ele pediu
        // está em EJA.pre[src] = {pronto, falhou, fila}
        var pedidos = {};
        EJA.carregar = function (src, pronto, erro) {
                var antes = EJA.pre && EJA.pre[src];
                if (antes && !antes.falhou) {
                        if (antes.pronto) {
                                pronto();
                        } else {
                                antes.fila.push({pronto: pronto, erro: erro});
                        }
                        return;
                }
                var p = pedidos[src];
                if (p && p.estado === "pronto") {
                        pronto();
                        return;
                }
                if (p && p.estado === "carregando") {
                        p.fila.push({pronto: pronto, erro: erro});
                        return;
                }
                p = pedidos[src] = {estado: "carregando", fila: [{pronto: pronto, erro: erro}]};
                var s = document.createElement("script");
                s.src = src;
                s.charset = "utf-8";
                s.onload = function () {
                        p.estado = "pronto";
                        p.fila.forEach(function (f) {
                                f.pronto();
                        });
                        p.fila = [];
                };
                s.onerror = function () {
                        delete pedidos[src];
                        p.fila.forEach(function (f) {
                                if (f.erro) {
                                        f.erro();
                                }
                        });
                };
                document.head.appendChild(s);
        };

        // 8. Controles -------------------------------------------------------
        // Um grupo de botões em que só um fica escolhido (ano, etapa, área).
        // opcoes: [{valor, texto, rotulo (para o leitor de tela)}]
        EJA.botoes = function (rotulo, opcoes, atual, aoMudar) {
                var grupo = EJA.el("div", {classe: "botoes", role: "group",
                                          "aria-label": rotulo});
                opcoes.forEach(function (o) {
                        var b = EJA.el("button", {
                                type: "button",
                                "aria-pressed": String(o.valor === atual),
                                "aria-label": o.rotulo || null,
                                texto: o.texto
                        });
                        b.addEventListener("click", function () {
                                if (b.getAttribute("aria-pressed") === "true") {
                                        return;
                                }
                                grupo.querySelectorAll("button").forEach(function (x) {
                                        x.setAttribute("aria-pressed", String(x === b));
                                });
                                aoMudar(o.valor);
                        });
                        grupo.appendChild(b);
                });
                return grupo;
        };
        // Uma lista de escolha (o <select> do navegador), com o rótulo
        // visível ou só para o leitor de tela (escondido: true).
        // opcoes: [{valor, texto}]. aoMudar recebe o valor original (número
        // ou texto), e não o texto do <select>
        var contadorSeletor = 0;
        EJA.seletor = function (rotulo, opcoes, atual, aoMudar, escondido) {
                contadorSeletor += 1;
                var id = "seletor-" + contadorSeletor;
                var s = EJA.el("select", {id: id});
                opcoes.forEach(function (o, k) {
                        s.appendChild(EJA.el("option", {value: String(k), texto: o.texto,
                                                        selected: o.valor === atual ? true : null}));
                });
                s.addEventListener("change", function () {
                        aoMudar(opcoes[Number(s.value)].valor);
                });
                return EJA.el("div", {classe: "seletor"}, [
                        EJA.el("label", {for: id, classe: escondido ? "so-leitor" : "seletor-rotulo",
                                         texto: rotulo}),
                        s
                ]);
        };

        // 9. Busca de municípios ---------------------------------------------
        // Sem acentos, em minúsculas e sem pontuação: "Sao joao del-rei" acha
        // "São João del Rei". Os sinais diacríticos combinantes (U+0300 a
        // U+036F) saem depois da decomposição NFD
        var diacriticos = new RegExp("[" + String.fromCharCode(0x300) + "-" +
                                     String.fromCharCode(0x36f) + "]", "g");
        var naoLetra = new RegExp("[^a-z0-9]+", "g");
        EJA.normalizar = function (s) {
                return String(s).normalize("NFD").replace(diacriticos, "")
                        .toLowerCase().replace(naoLetra, " ").trim();
        };
        // Os municípios, com o nome normalizado e a demanda (os maiores
        // aparecem primeiro entre os que casam do mesmo jeito), e os outros
        // lugares com página própria: os estados e as grandes regiões
        EJA.municipios = [];
        EJA.outrosLugares = [];
        Lg.nivel.forEach(function (nv, i) {
                if (nv !== "Município" && nv !== "UF" && nv !== "Região" && nv !== "Brasil") {
                        return;
                }
                var item = {
                        i: i,
                        nivel: nv,
                        codigo: Lg.codigo[i],
                        nome: Lg.nome[i],
                        uf: Lg.uf[i] || "",
                        chave: EJA.normalizar(Lg.nome[i]),
                        demanda: EJA.v(i, "demanda") || 0
                };
                // O que aparece ao lado do nome na lista da busca
                item.onde = nv === "Município" ? EJA.nomeUf(item.uf) :
                        (nv === "UF" ? "estado" : (nv === "Região" ? "grande região" : "país"));
                if (nv === "Município") {
                        EJA.municipios.push(item);
                } else {
                        EJA.outrosLugares.push(item);
                }
        });
        // Os lugares que casam com o texto: 0, o nome começa com o texto;
        // 1, cada palavra do texto começa uma palavra do nome (ou é a sigla
        // do estado: "breves pa"); 2, o texto aparece no meio do nome.
        // niveis: os níveis que entram além dos municípios (por exemplo,
        // ["UF", "Região"]); sem ele, só os municípios
        EJA.buscar = function (texto, maximo, niveis) {
                var q = EJA.normalizar(texto);
                if (q.length < 2) {
                        return [];
                }
                var palavras = q.split(" ");
                var achados = [];
                var onde = EJA.municipios;
                if (niveis && niveis.length) {
                        onde = EJA.outrosLugares.filter(function (x) {
                                return niveis.indexOf(x.nivel) >= 0;
                        }).concat(EJA.municipios);
                }
                onde.forEach(function (m) {
                        var nota = -1;
                        if (m.chave.indexOf(q) === 0) {
                                nota = m.chave === q ? -0.5 : 0;
                        } else {
                                var nomes = m.chave.split(" ");
                                var uf = m.uf.toLowerCase();
                                var todas = palavras.every(function (p) {
                                        return p === uf || nomes.some(function (n) {
                                                return n.indexOf(p) === 0;
                                        });
                                });
                                if (todas) {
                                        nota = 1;
                                } else if (m.chave.indexOf(q) > 0) {
                                        nota = 2;
                                } else {
                                        return;
                                }
                        }
                        achados.push({m: m, nota: nota});
                });
                achados.sort(function (a, b) {
                        return a.nota - b.nota || b.m.demanda - a.m.demanda;
                });
                return achados.slice(0, maximo || 8).map(function (a) {
                        return a.m;
                });
        };
        EJA.enderecoLugar = function (codigo) {
                return "#/lugar/" + encodeURIComponent(codigo);
        };
        // A caixa de busca com a lista de sugestões (setas, Enter, Esc).
        // Nenhuma sugestão vem marcada: a seta para baixo marca a primeira,
        // e o Enter sem nada marcado abre a primeira.
        // opc: {rotulo, grande (letra maior, na abertura), dica (o texto
        //       dentro da caixa vazia), niveis (os níveis além do município;
        //       o padrão é estados e grandes regiões), aoEscolher(lugar) (o
        //       padrão é abrir a página do lugar)}
        var contadorBusca = 0;
        EJA.busca = function (opc) {
                opc = opc || {};
                contadorBusca += 1;
                var id = "busca-" + contadorBusca;
                var entrada = EJA.el("input", {
                        type: "search",
                        id: id,
                        role: "combobox",
                        "aria-autocomplete": "list",
                        "aria-expanded": "false",
                        "aria-controls": id + "-lista",
                        autocomplete: "off",
                        autocapitalize: "words",
                        spellcheck: "false",
                        enterkeyhint: "search",
                        placeholder: opc.dica || "Município ou estado"
                });
                var niveis = opc.niveis || ["UF", "Região"];
                var lista = EJA.el("ul", {id: id + "-lista", role: "listbox",
                                         classe: "busca-lista", hidden: true,
                                         "aria-label": "Lugares encontrados"});
                var achados = [];
                var ativo = -1;
                function fechar() {
                        lista.hidden = true;
                        entrada.setAttribute("aria-expanded", "false");
                        entrada.removeAttribute("aria-activedescendant");
                        ativo = -1;
                }
                function escolher(m) {
                        fechar();
                        entrada.value = "";
                        entrada.blur();
                        if (opc.aoEscolher) {
                                opc.aoEscolher(m);
                        } else {
                                location.hash = EJA.enderecoLugar(m.codigo);
                        }
                }
                function marcar(k) {
                        ativo = k;
                        Array.prototype.forEach.call(lista.children, function (li, j) {
                                li.setAttribute("aria-selected", String(j === k));
                        });
                        if (k >= 0) {
                                entrada.setAttribute("aria-activedescendant", id + "-op" + k);
                        }
                }
                function atualizar() {
                        var texto = entrada.value.trim();
                        EJA.limpar(lista);
                        if (EJA.normalizar(texto).length < 2) {
                                fechar();
                                return;
                        }
                        achados = EJA.buscar(texto, 8, niveis);
                        achados.forEach(function (m, k) {
                                var li = EJA.el("li", {id: id + "-op" + k, role: "option",
                                                      "aria-selected": "false"}, [
                                        EJA.el("span", {classe: "busca-nome", texto: m.nome}),
                                        EJA.el("span", {classe: "busca-uf", texto: m.onde})
                                ]);
                                // O mousedown não tira o foco da caixa; o
                                // clique escolhe (no toque, só o clique chega)
                                li.addEventListener("mousedown", function (ev) {
                                        ev.preventDefault();
                                });
                                li.addEventListener("click", function () {
                                        escolher(m);
                                });
                                lista.appendChild(li);
                        });
                        if (!achados.length) {
                                lista.appendChild(EJA.el("li", {classe: "busca-vazia", role: "option",
                                                                "aria-disabled": "true",
                                                                texto: "Nenhum lugar com esse nome. Confira a grafia."}));
                        }
                        lista.hidden = false;
                        entrada.setAttribute("aria-expanded", "true");
                        marcar(-1);
                }
                entrada.addEventListener("input", atualizar);
                entrada.addEventListener("focus", function () {
                        if (entrada.value.trim()) {
                                atualizar();
                        }
                        // No celular, o teclado cobre meia tela: a caixa sobe
                        // para a lista caber
                        if (window.matchMedia("(max-width: 767px)").matches) {
                                setTimeout(function () {
                                        caixa.scrollIntoView({block: "start",
                                                              behavior: EJA.semMovimento ? "auto" : "smooth"});
                                }, 250);
                        }
                });
                entrada.addEventListener("keydown", function (ev) {
                        if (ev.key === "Escape") {
                                fechar();
                                return;
                        }
                        if (lista.hidden || !achados.length) {
                                return;
                        }
                        if (ev.key === "ArrowDown") {
                                ev.preventDefault();
                                marcar(Math.min(achados.length - 1, ativo + 1));
                        } else if (ev.key === "ArrowUp") {
                                ev.preventDefault();
                                marcar(Math.max(0, ativo - 1));
                        } else if (ev.key === "Enter") {
                                ev.preventDefault();
                                escolher(achados[Math.max(0, ativo)]);
                        }
                });
                entrada.addEventListener("blur", function () {
                        setTimeout(fechar, 200);
                });
                var caixa = EJA.el("div", {classe: "busca" + (opc.grande ? " busca-grande" : "")}, [
                        EJA.el("label", {for: id, classe: "busca-rotulo",
                                         texto: opc.rotulo || "Ache o seu município"}),
                        EJA.el("div", {classe: "busca-campo"}, [
                                EJA.el("span", {classe: "busca-lupa", "aria-hidden": "true"}),
                                entrada,
                                lista
                        ])
                ]);
                caixa.focar = function () {
                        entrada.focus();
                };
                return caixa;
        };

        // 10. Entrada na tela e contagem dos números grandes -------------------
        // Chama fn uma vez, quando o elemento entra na tela, e marca o
        // elemento com a classe "entrou" (o CSS anima a partir dela)
        var observador = null;
        var esperando = [];
        if ("IntersectionObserver" in window) {
                observador = new IntersectionObserver(function (itens) {
                        itens.forEach(function (it) {
                                if (!it.isIntersecting) {
                                        return;
                                }
                                observador.unobserve(it.target);
                                // Primeiro tira da fila, depois chama: a função
                                // pode pôr outro elemento na fila (o mapa que
                                // espera chegar à tela), e ele não pode se perder
                                var agora = esperando.filter(function (e) {
                                        return e.no === it.target;
                                });
                                esperando = esperando.filter(function (e) {
                                        return e.no !== it.target;
                                });
                                agora.forEach(entrar);
                        });
                }, {rootMargin: "0px 0px -12% 0px", threshold: 0.05});
        }
        function entrar(e) {
                e.no.classList.add("entrou");
                if (e.fn) {
                        e.fn();
                }
        }
        EJA.aoEntrar = function (no, fn) {
                var e = {no: no, fn: fn};
                if (!observador) {
                        entrar(e);
                        return;
                }
                esperando.push(e);
                observador.observe(no);
        };
        // Conta de zero até o número, em 0,9 segundo; sem movimento, escreve
        // o número de uma vez. formatar(x) devolve o texto de cada passo
        EJA.contar = function (no, valor, formatar) {
                var fim = formatar(valor);
                if (EJA.semMovimento || !window.requestAnimationFrame) {
                        no.textContent = fim;
                        return;
                }
                var inicio = null;
                var dur = 900;
                function passo(t) {
                        if (inicio === null) {
                                inicio = t;
                        }
                        var p = Math.min(1, (t - inicio) / dur);
                        var suave = 1 - Math.pow(1 - p, 3);
                        no.textContent = p < 1 ? formatar(valor * suave) : fim;
                        if (p < 1) {
                                requestAnimationFrame(passo);
                        }
                }
                requestAnimationFrame(passo);
        };

        // 11. Páginas e endereços ---------------------------------------------
        // Cada página registra {mostrar(partes), redesenhar()} em EJA.paginas
        EJA.paginas = {};
        var primeira = true;
        // Os endereços antigos das páginas que ainda não existiam
        var ANTIGAS = {mapa: "mapa", comparar: "comparar", dados: "dados", metodo: "metodo"};
        function rota() {
                var h = location.hash.replace(/^#\/?/, "");
                var partes = h.split("/").map(function (p) {
                        return decodeURIComponent(p);
                });
                var nome = partes[0] || "inicio";
                if (nome === "em-breve" && ANTIGAS[partes[1]]) {
                        nome = ANTIGAS[partes[1]];
                        partes = [nome];
                }
                var pagina = nome;
                if (nome === "buscar") {
                        pagina = "lugar";
                        partes = ["lugar"];
                } else if (nome === "lugar" && partes[1] === "Brasil") {
                        // A página do Brasil é a página inicial
                        pagina = "inicio";
                        partes = ["inicio"];
                } else if (!EJA.paginas[nome]) {
                        pagina = "inicio";
                        partes = ["inicio"];
                }
                document.querySelectorAll(".pagina").forEach(function (s) {
                        s.hidden = s.id !== "pagina-" + pagina;
                });
                document.querySelectorAll("#menu a").forEach(function (a) {
                        if (a.getAttribute("data-pagina") === pagina) {
                                a.setAttribute("aria-current", "page");
                        } else {
                                a.removeAttribute("aria-current");
                        }
                });
                EJA.dica.esconder();
                fecharMenu();
                EJA.paginaAtual = pagina;
                // A página do mapa ocupa a tela: o rodapé sai
                document.body.classList.toggle("pagina-do-mapa", pagina === "mapa");
                var titulo = "Acessibilidade a pé às escolas com EJA";
                var t = EJA.paginas[pagina].mostrar(partes.slice(1));
                if (t) {
                        titulo = t + " · " + titulo;
                }
                document.title = titulo;
                // Ao trocar de página, a tela volta ao topo e o foco vai ao
                // título (leitor de tela)
                if (!primeira) {
                        window.scrollTo(0, 0);
                        var h1 = document.querySelector("#pagina-" + pagina + " h1");
                        if (h1) {
                                h1.setAttribute("tabindex", "-1");
                                h1.focus({preventScroll: true});
                        }
                }
                primeira = false;
        }
        // "Como se mede" é só texto e figuras (está no index.html)
        EJA.paginas.metodo = {
                mostrar: function () {
                        return "Como se mede";
                }
        };

        // O menu do celular: abre e fecha no botão; fecha com Esc e ao
        // escolher uma página
        var menuBotao = EJA.$("menu-botao");
        var menu = EJA.$("menu");
        function fecharMenu() {
                menu.classList.remove("aberto");
                menuBotao.setAttribute("aria-expanded", "false");
        }
        menuBotao.addEventListener("click", function (ev) {
                ev.stopPropagation();
                var abrir = !menu.classList.contains("aberto");
                menu.classList.toggle("aberto", abrir);
                menuBotao.setAttribute("aria-expanded", String(abrir));
        });
        document.addEventListener("click", function (ev) {
                if (!menu.contains(ev.target)) {
                        fecharMenu();
                }
        });
        document.addEventListener("keydown", function (ev) {
                if (ev.key === "Escape" && menu.classList.contains("aberto")) {
                        fecharMenu();
                        menuBotao.focus();
                }
        });
        // O atalho "Ir para o conteúdo" não é um endereço de página
        document.querySelector(".pular").addEventListener("click", function (ev) {
                ev.preventDefault();
                var alvo = EJA.$("conteudo");
                alvo.setAttribute("tabindex", "-1");
                alvo.focus();
        });
        // Os links do sumário de "Como se mede" levam a uma parte da mesma
        // página: rolam até ela sem trocar o endereço (que é o da página)
        document.querySelectorAll(".sumario a").forEach(function (a) {
                a.addEventListener("click", function (ev) {
                        ev.preventDefault();
                        var alvo = EJA.$(a.getAttribute("href").slice(1));
                        alvo.setAttribute("tabindex", "-1");
                        alvo.scrollIntoView({behavior: EJA.semMovimento ? "auto" : "smooth", block: "start"});
                        alvo.focus({preventScroll: true});
                });
        });

        // A frase que acompanha as medidas de caminhada do Brasil: a base das
        // proporções e as pessoas que moram em presídios, contadas à parte
        EJA.frasePresidio = function () {
                return "As proporções de caminhada consideram " +
                        EJA.fmt.curto(EJA.v(EJA.BRASIL, "demanda")) +
                        " de pessoas da demanda potencial; os " + EJA.fmt.curto(EJA.PRESIDIO.total) +
                        " moradores de presídio são contados à parte.";
        };
        // A mesma ideia, nas páginas de um município, estado ou grande
        // região (os dados não trazem as pessoas presas de cada lugar)
        EJA.FRASE_PRESIDIO_LUGAR = "As medidas de caminhada não incluem as pessoas que moram em presídios, contadas à parte.";

        EJA.iniciar = function () {
                // Os números que aparecem em mais de uma página: a data dos
                // dados; a demanda potencial do Brasil com as pessoas presas
                // (g_demanda), a que entra nas medidas de caminhada
                // (g_demanda_base) e a das pessoas presas (g_presidio)
                var base = EJA.v(EJA.BRASIL, "demanda");
                var gerais = {
                        gerado: EJA.fmt.data(D.meta.gerado),
                        g_demanda: EJA.fmt.curto(base + EJA.PRESIDIO.total),
                        g_demanda_pct: EJA.fmt.pct((base + EJA.PRESIDIO.total) / EJA.v(EJA.BRASIL, "pop15"), 0),
                        g_demanda_base: EJA.fmt.curto(base),
                        g_presidio: EJA.fmt.curto(EJA.PRESIDIO.total),
                        g_frase_presidio: EJA.frasePresidio(),
                        g_n_mun: EJA.fmt.n(EJA.municipios.length),
                        g_ano: String(D.meta.gerado).slice(0, 4),
                        // Na página "Como se mede": a demanda do Censo 2010,
                        // as escolas de 2025 e os hexágonos com morador
                        g_demanda_2010: EJA.fmt.curto(EJA.v(EJA.BRASIL, "demanda", {ano: EJA.ANO_INICIAL})),
                        g_esc_eja: EJA.fmt.n(EJA.of(EJA.BRASIL, "n_esc_eja")),
                        g_esc_pub: EJA.fmt.n(EJA.of(EJA.BRASIL, "n_esc_pub")),
                        g_n_origens: EJA.fmt.curto(D.meta.n_origens)
                };
                Object.keys(gerais).forEach(function (k) {
                        document.querySelectorAll("[data-n='" + k + "']").forEach(function (e) {
                                e.textContent = gerais[k];
                        });
                });
                window.addEventListener("hashchange", rota);
                // Ao mudar a largura da janela, a página redesenha os gráficos
                var espera = null;
                var largura = window.innerWidth;
                window.addEventListener("resize", function () {
                        if (window.innerWidth === largura) {
                                return;
                        }
                        largura = window.innerWidth;
                        clearTimeout(espera);
                        espera = setTimeout(function () {
                                var p = EJA.paginas[EJA.paginaAtual];
                                if (p && p.redesenhar) {
                                        p.redesenhar();
                                }
                        }, 200);
                });
                rota();
        };
        // O site começa depois que todos os programas da pasta js/ (que
        // registram as páginas) foram lidos: os <script defer> rodam antes
        // deste evento
        document.addEventListener("DOMContentLoaded", EJA.iniciar);
})();
