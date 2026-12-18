/* =============================================================================
   agir.js

   A página "Onde agir" (#/agir/<estado>): as cinco situações da demanda
   potencial longe da escola com EJA, em ordem de prioridade, cada uma com o
   que se pode fazer, quem age e onde ela está (Brasil ou um estado, 2025).

     1. A escola existe, falta a turma: as escolas públicas sem EJA com mais
        demanda longe da EJA à sua volta (lista e mapa; dados/prioridades.js)
     2. O município não tem nenhuma escola com EJA: os municípios com mais
        demanda nessa situação
     3. Não há escola pública perto: os municípios com mais gente assim
     4. Longe de estrada, perto de rio
     5. Quem mora em presídio (dados/prioridades.js)

   Depois, por que a proximidade não basta: a taxa de atendimento do lugar.
   As medidas vêm de dados/base.js (EJA.v e EJA.of), as escolas e os
   presídios de dados/prioridades.js, pedido quando a página abre.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var M = EJA.mapas;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var D = EJA.dados;
        var alvo = EJA.$("agir-conteudo");
        var ANO = EJA.ANO_FINAL;
        var est = {uf: ""};
        var partes = {};
        var mapa = null;
        var montada = false;

        function lugarSel() {
                return est.uf ? EJA.lugarPorCodigo(est.uf) : EJA.lugarPorCodigo("Brasil");
        }
        function noLugar() {
                return est.uf ? EJA.deLugar(lugarSel()) : "do Brasil";
        }
        // Pessoas de um lugar numa situação (a parte vezes a demanda)
        function pessoas(i, chave) {
                var p = EJA.v(i, chave, {ano: ANO});
                var d = EJA.v(i, "demanda", {ano: ANO});
                return p === null || d === null ? 0 : p * d;
        }
        // "8,5 milhões de pessoas", "321 mil pessoas"
        function nPessoas(n) {
                var t = fmt.curto(n);
                return t + (/milh/.test(t) ? " de pessoas" : " pessoas");
        }
        function linkLugar(l) {
                return el("a", {href: EJA.enderecoLugar(l.codigo)}, l.nome + " (" + l.uf + ")");
        }
        // Lista com medidor: itens [{titulo (nó ou texto), meta, valor, texto}]
        function lista(itens) {
                var max = Math.max.apply(null, itens.map(function (e) {
                        return e.valor;
                }).concat([1]));
                return el("ol", {classe: "escolas"}, itens.map(function (e) {
                        return el("li", null, [
                                el("span", {classe: "escola-nome"}, e.titulo),
                                el("span", {classe: "escola-meta", texto: e.meta}),
                                el("span", {classe: "escola-medidor", "aria-hidden": "true"},
                                   el("span", {style: "width:" + (100 * e.valor / max).toFixed(1) + "%"})),
                                el("span", {classe: "escola-valor", texto: e.texto})
                        ]);
                }));
        }
        function bloco(id, sobre, titulo, classe) {
                var corpo = el("div", {classe: "bloco-corpo"});
                var t = el("h2", {id: "t-agir-" + id, texto: titulo});
                var sec = el("section", {classe: "bloco" + (classe ? " " + classe : ""),
                                         "aria-labelledby": "t-agir-" + id},
                             el("div", {classe: "largura texto-estreito"}, [
                                     el("p", {classe: "sobretitulo", texto: sobre}), t, corpo
                             ]));
                partes[id] = {sec: sec, corpo: corpo, titulo: t};
                return sec;
        }
        function frase(texto) {
                return el("p", {classe: "bloco-frase", texto: texto});
        }
        function nota(texto) {
                return el("p", {classe: "nota", texto: texto});
        }
        // Os municípios do lugar, do maior para o menor valor, os n primeiros
        function municipiosPor(valorDe, n) {
                return EJA.dentro(lugarSel(), "Município").map(function (l) {
                        return {l: l, v: valorDe(l)};
                }).filter(function (x) {
                        return x.v >= 1;
                }).sort(function (a, b) {
                        return b.v - a.v;
                }).slice(0, n);
        }

        // 1. A ordem das prioridades ---------------------------------------------
        var PASSOS = [
                {chave: "dec_escola_sem_eja", id: "escola",
                 titulo: "A escola existe, falta a turma",
                 fazer: "Abrir turmas de EJA na escola pública que já está perto: o prédio, as salas e os professores existem.",
                 quem: "A rede dona da escola (municipal ou estadual)."},
                {chave: "dec_mun_sem_eja", id: "municipio",
                 titulo: "O município não tem nenhuma escola com EJA",
                 fazer: "Criar a oferta no município, em escola que já existe.",
                 quem: "As redes municipal e estadual, em acordo, com apoio técnico e financeiro da União."},
                {chave: "dec_sem_escola", id: "semescola",
                 titulo: "Não há escola pública perto",
                 fazer: "Transporte até a escola com EJA, turmas em espaços da comunidade, oferta itinerante ou em alternância.",
                 quem: "As redes, com os programas de transporte escolar."},
                {chave: "dec_fluvial", id: "rio",
                 titulo: "Longe de estrada, perto de rio",
                 fazer: "Transporte por barco e calendário ajustado à cheia e à seca.",
                 quem: "As redes da Amazônia, com o transporte escolar fluvial."}
        ];
        function desenharOrdem() {
                var i = lugarSel().i;
                var d = EJA.v(i, "demanda", {ano: ANO});
                var c = EJA.limpar(partes.ordem.corpo);
                c.appendChild(frase("Das " + nPessoas(d) + " da demanda potencial " + noLugar() +
                                    ", " + fmt.pct(EJA.v(i, "p_ate30", {ano: ANO})) +
                                    " moram a até 30 minutos a pé de uma escola com EJA. As demais estão em quatro situações, aqui na ordem em que a ação é mais simples e mais barata: primeiro onde a escola já existe."));
                c.appendChild(el("ol", {classe: "agir-passos"}, PASSOS.map(function (s, k) {
                        var n = pessoas(i, s.chave);
                        return el("li", {classe: "agir-passo"}, [
                                el("span", {classe: "agir-numero", "aria-hidden": "true", texto: String(k + 1)}),
                                el("div", null, [
                                        el("h3", null, el("a", {href: "#t-agir-" + s.id, "data-rolar": s.id},
                                                          s.titulo)),
                                        el("p", {classe: "agir-pessoas"}, [
                                                el("strong", {texto: fmt.curto(n)}),
                                                (/milh/.test(fmt.curto(n)) ? " de pessoas · " : " pessoas · ") +
                                                fmt.pct(d ? n / d : 0) + " da demanda"
                                        ]),
                                        el("p", null, [el("strong", {texto: "O que fazer: "}), s.fazer]),
                                        el("p", null, [el("strong", {texto: "Quem age: "}), s.quem])
                                ])
                        ]);
                })));
                c.appendChild(nota("Demanda potencial do Censo 2022, sem os moradores de presídio (abaixo); escolas das redes estadual e municipal em " +
                                   ANO + ". As quatro situações e a parte perto da escola com EJA somam 100%."));
                c.querySelectorAll("a[data-rolar]").forEach(function (a) {
                        a.addEventListener("click", function (ev) {
                                ev.preventDefault();
                                partes[a.getAttribute("data-rolar")].sec.scrollIntoView({block: "start"});
                        });
                });
        }

        // 2. A escola existe, falta a turma --------------------------------------
        function desenharEscola() {
                var c = EJA.limpar(partes.escola.corpo);
                var P = EJA.prioridade.sem;
                var itens = [];
                for (var k = 0; k < P.cod.length; k++) {
                        if (!est.uf || P.uf[k] === est.uf) {
                                itens.push(k);
                        }
                }
                if (!itens.length) {
                        c.appendChild(frase("Nenhuma escola pública sem EJA é a mais próxima de quem está longe da escola com EJA."));
                        return;
                }
                var mun = function (k) {
                        return EJA.lugar("Município", String(P.mun[k]));
                };
                c.appendChild(frase("Cada escola abaixo não tinha EJA em " + ANO +
                                    " e é a escola pública mais próxima de pessoas da demanda potencial que estão a mais de 30 minutos a pé de uma escola com EJA; o número diz quantas. Abrir uma turma nas primeiras alcança mais gente." +
                                    (est.uf ? "" : " No Brasil, " + fmt.n(EJA.prioridade.n_sem) +
                                             " escolas estão nessa condição, com " +
                                             nPessoas(EJA.prioridade.dem_sem) + ".")));
                c.appendChild(lista(itens.slice(0, 15).map(function (k) {
                        var l = mun(k);
                        return {
                                titulo: [M.nomeEscola(P.nome[k]), el("br"),
                                         l ? linkLugar(l) : String(P.mun[k])],
                                meta: "Rede " + P.rede[k] + " · área " + String(P.loc[k] || "").toLowerCase(),
                                valor: P.longe[k],
                                texto: fmt.n(P.longe[k]) + " pessoas"
                        };
                })));
                var caixa = el("div");
                c.appendChild(frase("No mapa, as " + fmt.n(Math.min(itens.length, est.uf ? 60 : 300)) +
                                    " primeiras; o tamanho do círculo é o número de pessoas. Toque num círculo para ver a escola."));
                c.appendChild(caixa);
                M.desfazer(mapa);
                mapa = M.pontos(caixa, itens.slice(0, est.uf ? 60 : 300).map(function (k) {
                        var l = mun(k);
                        return {
                                lat: P.lat[k] / 1e5, lon: P.lon[k] / 1e5, valor: P.longe[k],
                                titulo: M.nomeEscola(P.nome[k]),
                                detalhe: (l ? l.nome + " (" + l.uf + ") · " : "") + "rede " + P.rede[k] + " · " +
                                        fmt.n(P.longe[k]) + " pessoas longe da EJA"
                        };
                }), {rotulo: "Mapa das escolas públicas sem EJA com mais demanda longe da EJA à sua volta"});
                c.appendChild(nota("Dados de " + ANO + ", todas as etapas. A lista completa, com todas as escolas, está no banco de dados (página \"Baixar os dados\")."));
        }

        // 3. Os municípios ---------------------------------------------------------
        function desenharMunicipio() {
                var c = EJA.limpar(partes.municipio.corpo);
                var todos = EJA.dentro(lugarSel(), "Município").filter(function (l) {
                        return EJA.of(l.i, "n_esc_eja", {ano: ANO}) === 0 &&
                                EJA.v(l.i, "demanda", {ano: ANO}) >= 1;
                });
                if (!todos.length) {
                        c.appendChild(frase("Em " + ANO + ", todos os municípios " + noLugar() +
                                            " tinham ao menos uma escola pública com EJA."));
                        return;
                }
                var soma = todos.reduce(function (a, l) {
                        return a + EJA.v(l.i, "demanda", {ano: ANO});
                }, 0);
                c.appendChild(frase("Em " + ANO + ", " + fmt.n(todos.length) +
                                    (todos.length === 1 ? " município " : " municípios ") + noLugar() +
                                    " não tinham nenhuma escola pública com EJA, com " + nPessoas(soma) +
                                    " da demanda potencial. A lacuna não é de distância, é de oferta. Os maiores:"));
                var top = municipiosPor(function (l) {
                        return EJA.of(l.i, "n_esc_eja", {ano: ANO}) === 0 ? EJA.v(l.i, "demanda", {ano: ANO}) : 0;
                }, 15);
                c.appendChild(lista(top.map(function (x) {
                        var npub = EJA.of(x.l.i, "n_esc_pub", {ano: ANO});
                        return {titulo: linkLugar(x.l),
                                meta: npub === null ? "" : fmt.n(npub) + (npub === 1 ? " escola pública" : " escolas públicas") + ", nenhuma com EJA",
                                valor: x.v, texto: fmt.n(x.v) + " pessoas"};
                })));
        }
        function desenharSemEscola() {
                var c = EJA.limpar(partes.semescola.corpo);
                c.appendChild(frase("Abrir turma não basta, porque não há escola pública a até 30 minutos a pé. A distância deste estudo é a pé: com transporte, a escola com EJA que se alcança fica mais longe. Os municípios com mais gente nessa situação:"));
                var top = municipiosPor(function (l) {
                        return pessoas(l.i, "dec_sem_escola");
                }, 15);
                c.appendChild(lista(top.map(function (x) {
                        var rur = EJA.v(x.l.i, "dec_sem_escola", {ano: ANO, situacao: "Rural"});
                        var dr = EJA.v(x.l.i, "demanda", {ano: ANO, situacao: "Rural"});
                        var pr = rur !== null && dr ? rur * dr / x.v : null;
                        return {titulo: linkLugar(x.l),
                                meta: pr === null ? "" : fmt.pct(Math.min(pr, 1)) + " delas no campo",
                                valor: x.v, texto: fmt.n(x.v) + " pessoas"};
                })));
        }
        function desenharRio() {
                var c = EJA.limpar(partes.rio.corpo);
                var top = municipiosPor(function (l) {
                        return pessoas(l.i, "dec_fluvial");
                }, 10);
                partes.rio.sec.hidden = !top.length;
                if (!top.length) {
                        return;
                }
                c.appendChild(frase("No campo, sem estrada a até 1,6 km e com rio a até 1 km, a escola com EJA fica a quilômetros pelo rio. Na página de cada município, o mapa mostra a distância pelo rio até o porto, com o satélite por baixo. Os municípios com mais gente nessa situação:"));
                c.appendChild(lista(top.map(function (x) {
                        var km = EJA.v(x.l.i, "km_porto_mediano", {ano: ANO, etapa: "total"});
                        return {titulo: linkLugar(x.l),
                                meta: km === null ? "" : "metade a até " + fmt.km(km) + " do porto, pelo rio",
                                valor: x.v, texto: fmt.n(x.v) + " pessoas"};
                })));
                c.appendChild(el("p", {classe: "bloco-acao"}, el("a", {classe: "botao botao-claro", href: "#/rios"},
                                                               "Ler: a Amazônia e os rios →")));
        }
        function desenharPresidio() {
                var c = EJA.limpar(partes.presidio.corpo);
                var P = EJA.prioridade.presidio;
                var linhas = [];
                var dem = 0;
                var com = 0;
                for (var k = 0; k < P.mun.length; k++) {
                        var l = EJA.lugar("Município", String(P.mun[k]));
                        if (l && (!est.uf || l.uf === est.uf)) {
                                linhas.push({l: l, v: P.dem[k], com: P.com[k], esc: P.esc[k] || 0});
                                dem += P.dem[k];
                                com += P.com[k];
                        }
                }
                partes.presidio.sec.hidden = !linhas.length;
                if (!linhas.length) {
                        return;
                }
                c.appendChild(frase(nPessoas(dem) + " da demanda potencial " + noLugar() +
                                    " moravam em presídio no Censo 2022; " + fmt.pct(com / dem) +
                                    " delas em presídio que tinha escola com EJA em " + ANO +
                                    ". Elas estão fora das medidas de caminhada: a escola possível é a da unidade. Os municípios com mais gente assim:"));
                linhas.sort(function (a, b) {
                        return b.v - a.v;
                });
                c.appendChild(lista(linhas.slice(0, 10).map(function (x) {
                        return {titulo: linkLugar(x.l),
                                meta: fmt.pct(x.com / x.v) + " em presídio com escola com EJA · " + fmt.n(x.esc) +
                                        (x.esc === 1 ? " escola com EJA" : " escolas com EJA") + " em unidade prisional ou socioeducativa",
                                valor: x.v, texto: fmt.n(x.v) + " pessoas"};
                })));
        }
        function desenharPorque() {
                var i = lugarSel().i;
                var taxa = EJA.of(i, "taxa", {ano: ANO});
                var c = EJA.limpar(partes.porque.corpo);
                c.appendChild(frase("A distância é uma barreira, mas não a única. " +
                                    (taxa === null ? "" : "Em " + ANO + ", as matrículas de EJA " + noLugar() +
                                     " equivaliam a " + fmt.pct(taxa, 1) + " da demanda potencial (taxa de atendimento). ") +
                                    "Mesmo perto da escola com EJA, poucos se matriculam: o horário das turmas, o formato do curso, o trabalho, o cuidado com a família, o transporte à noite e a segurança no caminho também pesam, e este estudo não os mede. A proximidade é condição necessária, não suficiente: onde a escola com EJA está perto, é preciso também que a oferta caiba na vida de quem estuda."));
        }

        // 4. A página --------------------------------------------------------------
        function atualizar() {
                partes.titulo.textContent = est.uf ? "Onde agir " + EJA.deLugar(lugarSel()) : "Onde agir";
                desenharOrdem();
                desenharMunicipio();
                desenharSemEscola();
                desenharRio();
                desenharPorque();
                var c = partes.escola.corpo;
                EJA.limpar(c).appendChild(nota("Carregando as escolas…"));
                EJA.limpar(partes.presidio.corpo);
                EJA.carregar("dados/prioridades.js", function () {
                        desenharEscola();
                        desenharPresidio();
                }, function () {
                        EJA.limpar(c).appendChild(nota("Não foi possível carregar as escolas."));
                });
        }
        function montar() {
                var ufs = [{valor: "", texto: "Brasil inteiro"}].concat(D.meta.ufs.map(function (u) {
                        return {valor: u, texto: EJA.nomeUf(u)};
                }).sort(function (a, b) {
                        return a.texto.localeCompare(b.texto, "pt-BR");
                }));
                partes.titulo = el("h1", {id: "t-agir", texto: "Onde agir"});
                partes.seletor = EJA.seletor("Estado", ufs, est.uf, function (v) {
                        est.uf = v;
                        if (window.history && history.replaceState) {
                                history.replaceState(null, "", "#/agir" + (v ? "/" + v : ""));
                        }
                        atualizar();
                });
                alvo.appendChild(el("section", {classe: "abertura abertura-texto-so", "aria-labelledby": "t-agir"},
                        el("div", {classe: "largura texto-estreito"}, [
                                el("p", {classe: "sobretitulo", texto: "Prioridades"}),
                                partes.titulo,
                                el("p", {classe: "lead",
                                         texto: "Quem está longe da escola com EJA não está longe do mesmo jeito. Esta página ordena as situações pelo que é mais simples de fazer, começando pelas escolas que já existem, e mostra onde cada uma pesa mais."}),
                                el("div", {classe: "dados-controles agir-controles"}, partes.seletor)
                        ])));
                alvo.appendChild(bloco("ordem", "A ordem", "Quatro situações, quatro tipos de ação"));
                alvo.appendChild(bloco("escola", "Prioridade 1", "A escola existe, falta a turma", "bloco-alt"));
                alvo.appendChild(bloco("municipio", "Prioridade 2", "Municípios sem nenhuma escola com EJA"));
                alvo.appendChild(bloco("semescola", "Prioridade 3", "Longe de qualquer escola pública", "bloco-alt"));
                alvo.appendChild(bloco("rio", "Prioridade 4", "Longe de estrada, perto de rio", "bloco-rio"));
                alvo.appendChild(bloco("presidio", "À parte", "Quem mora em presídio", "bloco-alt"));
                alvo.appendChild(bloco("porque", "Além da distância", "Por que a matrícula não acontece mesmo perto"));
        }

        EJA.paginas.agir = {
                mostrar: function (p) {
                        var uf = p[0] && D.meta.ufs.indexOf(p[0]) >= 0 ? p[0] : "";
                        if (!montada) {
                                montada = true;
                                est.uf = uf;
                                montar();
                                atualizar();
                        } else if (uf !== est.uf) {
                                est.uf = uf;
                                partes.seletor.querySelector("select").value =
                                        String(uf ? 1 + D.meta.ufs.slice().sort(function (a, b) {
                                                return EJA.nomeUf(a).localeCompare(EJA.nomeUf(b), "pt-BR");
                                        }).indexOf(uf) : 0);
                                atualizar();
                        }
                        return est.uf ? "Onde agir " + EJA.deLugar(lugarSel()) : "Onde agir";
                }
        };
})();
