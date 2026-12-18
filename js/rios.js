/* =============================================================================
   rios.js

   A página "A Amazônia e os rios" (#/rios): a demanda potencial que mora no
   campo, longe de estrada e perto de rio. O texto fixo está no index.html;
   aqui se calculam os números e se desenham os gráficos e os mapas.

   De onde vem cada número (dados/base.js, ano de 2025, todas as etapas):
     - pessoas nessa situação, a parte com registro de uso de barco, a
       distância pelo rio até o porto (a metade, um em cada dez, a até
       10 km, sem porto): tabela diag.fluvial, linhas do Brasil, dos estados
       e dos municípios com 100 pessoas ou mais;
     - a parte da demanda de cada município ou estado: medida dec_fluvial;
     - ilhas sem ligação por terra: medida p_ilha_sem_ligacao × demanda,
       somada nos municípios (a proporção do Brasil tem poucas casas);
     - beira de rio com estrada: tabela diag.ribeirinhos, linha do Brasil.
   O exemplo é Breves (PA, código 1501808).
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var G = EJA.graficos;
        var M = EJA.mapas;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var B = EJA.BRASIL;
        var A = EJA.ANO_FINAL;
        var pagina = EJA.$("pagina-rios");
        var BREVES = "1501808";
        var AZUL = EJA.cores.azul;
        var montada = false;
        var estado = {ordem: "pessoas"};
        var mapaMun = null;

        // 1. As tabelas ---------------------------------------------------------
        var brasil = EJA.linhasDiag("fluvial", function (l) {
                return l.nivel === "Brasil" && l.ano === A;
        })[0];
        var ufs = EJA.linhasDiag("fluvial", function (l) {
                return l.nivel === "UF" && l.ano === A && l.demanda_fluvial > 0;
        }).sort(function (a, b) {
                return b.demanda_fluvial - a.demanda_fluvial;
        });
        var muns = EJA.linhasDiag("fluvial", function (l) {
                return l.nivel === "Município" && l.ano === A;
        });
        muns.forEach(function (l) {
                l.lugar = EJA.lugar("Município", l.code_muni);
        });
        var ribeirinhos = EJA.linhasDiag("ribeirinhos", function (l) {
                return l.nivel === "Brasil";
        })[0];
        var NORTE = EJA.dados.meta.ufs.filter(function (u) {
                return EJA.dados.meta.regiao_uf[u] === "Norte";
        });
        function somaUf(siglas) {
                return ufs.reduce(function (s, l) {
                        return s + (siglas.indexOf(l.uf) >= 0 ? l.demanda_fluvial : 0);
                }, 0);
        }

        // 2. Os números das frases ------------------------------------------------
        function numeros() {
                var total = brasil.demanda_fluvial;
                var foraNorte = ufs.filter(function (l) {
                        return NORTE.indexOf(l.uf) < 0;
                }).slice(0, 3).map(function (l) {
                        return EJA.ufEm(l.uf);
                });
                // As ilhas: soma dos municípios (proporção × demanda)
                var ilha = 0;
                EJA.municipios.forEach(function (m) {
                        ilha += (EJA.v(m.i, "p_ilha_sem_ligacao") || 0) * m.demanda;
                });
                var bi = EJA.lugar("Município", BREVES).i;
                var breves = muns.filter(function (l) {
                        return String(l.code_muni) === BREVES;
                })[0];
                EJA.preencher(pagina, {
                        r_total: fmt.curto(total),
                        r_prova_em100: String(Math.round(100 * brasil.demanda_fluvial_prova / total)),
                        r_prova: fmt.curto(brasil.demanda_fluvial_prova),
                        r_sem_prova: fmt.curto(total - brasil.demanda_fluvial_prova),
                        r_am_rural: fmt.pct(EJA.v(EJA.porChave["UF|AM"], "dec_fluvial", {situacao: "Rural"}), 0),
                        r_n_mun: fmt.n(muns.length),
                        r_pa_am: fmt.pct(somaUf(["PA", "AM"]) / total, 0),
                        r_norte: fmt.pct(somaUf(NORTE) / total, 0),
                        r_fora_norte: EJA.enumerar(foraNorte),
                        r_km_mediano: fmt.km(brasil.km_porto_mediano),
                        r_km_10: fmt.pct(brasil.p_ate_10km, 0),
                        r_km_p90: fmt.km(brasil.km_porto_p90),
                        r_sem_porto: fmt.pct(brasil.p_sem_porto, 0),
                        r_breves_pct: fmt.pct(EJA.v(bi, "dec_fluvial"), 0),
                        r_breves_n: fmt.curto(breves.demanda_fluvial),
                        r_breves_km: fmt.km(breves.km_porto_mediano),
                        r_breves_urb: fmt.pct(EJA.v(bi, "p_ate30", {situacao: "Urbana"}), 0),
                        r_breves_rur: fmt.pct(EJA.v(bi, "p_ate30", {situacao: "Rural"})),
                        r_ilha: fmt.curto(ilha),
                        r_ribeirinhos: fmt.curto(ribeirinhos.demanda)
                });
        }

        // 3. Os gráficos -----------------------------------------------------------
        // As pessoas por estado: os seis maiores e os demais juntos
        function grafUf() {
                var alvo = EJA.limpar(EJA.$("g-rios-uf"));
                var topo = ufs.slice(0, 6);
                var resto = brasil.demanda_fluvial - topo.reduce(function (s, l) {
                        return s + l.demanda_fluvial;
                }, 0);
                var linhas = topo.map(function (l) {
                        var rural = EJA.v(EJA.porChave["UF|" + l.uf], "dec_fluvial", {situacao: "Rural"});
                        return {nome: EJA.nomeUf(l.uf), valor: l.demanda_fluvial,
                                texto: fmt.curto(l.demanda_fluvial), cor: AZUL,
                                apoio: [{valor: fmt.pct(rural), rotulo: "da demanda rural do estado"}]};
                });
                linhas.push({nome: "Outros " + (ufs.length - topo.length) + " estados", valor: resto,
                             texto: fmt.curto(resto), cor: EJA.cores.azulClaro, fraca: true});
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.barras(caixa, linhas, {unidade: "pessoas",
                                         rotulo: "Pessoas longe de estrada e perto de rio, por estado"});
                alvo.appendChild(G.tabela("Demanda potencial longe de estrada e perto de rio, por estado, " + A,
                        ["Estado", "Pessoas", "Parte da demanda rural"],
                        ufs.map(function (l) {
                                return [EJA.nomeUf(l.uf), fmt.n(l.demanda_fluvial),
                                        fmt.pct(EJA.v(EJA.porChave["UF|" + l.uf], "dec_fluvial",
                                                      {situacao: "Rural"}), 1)];
                        })));
        }
        // A distância até o porto, por estado: os que têm mil pessoas ou
        // mais, do que tem mais gente para o que tem menos (a ordem pela
        // distância poria na frente estados com pouca gente)
        function grafKm() {
                var alvo = EJA.limpar(EJA.$("g-rios-km"));
                var sel = ufs.filter(function (l) {
                        return l.demanda_fluvial >= 1000 && l.km_porto_mediano !== null;
                }).sort(function (a, b) {
                        return b.demanda_fluvial - a.demanda_fluvial;
                });
                var linhas = sel.map(function (l) {
                        return {nome: EJA.nomeUf(l.uf) + " · " + fmt.curto(l.demanda_fluvial) + " pessoas",
                                valor: l.km_porto_mediano,
                                texto: fmt.km(l.km_porto_mediano), cor: AZUL,
                                apoio: [{valor: fmt.curto(l.demanda_fluvial), rotulo: "pessoas nessa situação"},
                                        {valor: fmt.km(l.km_porto_p90), rotulo: "um em cada dez está mais longe que isso"}]};
                });
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.barras(caixa, linhas, {unidade: "pelo rio até o porto (metade está a até esta distância)",
                                         rotulo: "Distância pelo rio até o porto, por estado"});
                alvo.appendChild(el("p", {classe: "nota",
                                          texto: "Estados com mil pessoas ou mais nessa situação, do que tem mais gente para o que tem menos. A distância conta só quem tem porto alcançável."}));
                alvo.appendChild(G.tabela("Distância pelo rio até o porto, por estado, " + A,
                        ["Estado", "Metade está a até", "Um em cada dez está a mais de", "A até 10 km", "Sem porto"],
                        sel.map(function (l) {
                                return [EJA.nomeUf(l.uf), fmt.km(l.km_porto_mediano), fmt.km(l.km_porto_p90),
                                        fmt.pct(l.p_ate_10km, 0), fmt.pct(l.p_sem_porto, 0)];
                        })));
        }
        // Os dez municípios com mais gente, ou com o porto mais longe
        function grafMun() {
                var controles = EJA.limpar(EJA.$("rios-lista-controles"));
                controles.appendChild(EJA.botoes("Ordem da lista", [
                        {valor: "pessoas", texto: "Mais gente"},
                        {valor: "km", texto: "Porto mais longe"}
                ], estado.ordem, function (v) {
                        estado.ordem = v;
                        grafMun();
                }));
                var alvo = EJA.limpar(EJA.$("g-rios-mun"));
                var porKm = estado.ordem === "km";
                var sel = muns.filter(function (l) {
                        return l.lugar && (!porKm || l.km_porto_mediano !== null);
                }).sort(function (a, b) {
                        return porKm ? b.km_porto_mediano - a.km_porto_mediano :
                                b.demanda_fluvial - a.demanda_fluvial;
                }).slice(0, 10);
                var linhas = sel.map(function (l) {
                        return {nome: l.lugar.nome + " (" + l.lugar.uf + ") · " +
                                        (porKm ? fmt.curto(l.demanda_fluvial) + " pessoas" :
                                         fmt.km(l.km_porto_mediano) + " até o porto"),
                                valor: porKm ? l.km_porto_mediano : l.demanda_fluvial,
                                texto: porKm ? fmt.km(l.km_porto_mediano) : fmt.curto(l.demanda_fluvial),
                                cor: AZUL, href: EJA.enderecoLugar(l.lugar.codigo)};
                });
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.barras(caixa, linhas, {rotulo: porKm ? "Municípios com o porto mais longe" :
                                                 "Municípios com mais gente longe de estrada e perto de rio"});
                alvo.appendChild(G.tabela("Municípios com 100 pessoas ou mais longe de estrada e perto de rio, " + A,
                        ["Município", "Pessoas", "Metade está a até (pelo rio, do porto)"],
                        muns.filter(function (l) {
                                return l.lugar;
                        }).sort(function (a, b) {
                                return b.demanda_fluvial - a.demanda_fluvial;
                        }).map(function (l) {
                                return [l.lugar.nome + " (" + l.lugar.uf + ")", fmt.n(l.demanda_fluvial),
                                        fmt.km(l.km_porto_mediano)];
                        })));
        }
        // O mapa dos municípios pela parte da demanda nessa situação
        function mapaMunicipios() {
                function valor(i) {
                        return EJA.v(i, "dec_fluvial");
                }
                mapaMun = M.municipios(EJA.$("mapa-rios"), {
                        rotulo: "Mapa dos municípios pela parte da demanda potencial longe de estrada e perto de rio",
                        valor: valor,
                        limites: [0.01, 0.05, 0.15, 0.3],
                        cores: EJA.cores.km5,
                        rotulos: ["até 1%", "1 a 5%", "5 a 15%", "15 a 30%", "mais de 30%"],
                        corVazia: "#e9e6e1",
                        nomeVazia: "Ninguém nessa situação",
                        uf: NORTE,
                        tituloLegenda: function () {
                                return "Parte da demanda potencial longe de estrada e perto de rio, " + A;
                        },
                        dica: function (l, v) {
                                return {titulo: l.nome + " (" + l.uf + ")",
                                        linhas: [{valor: fmt.pct(v), rotulo: "da demanda potencial"}]};
                        },
                        info: function (l, v) {
                                var d = EJA.v(l.i, "demanda");
                                return el("div", {classe: "mapa-info-caixa"}, [
                                        el("p", null, [el("strong", {texto: l.nome + " (" + l.uf + ")"}),
                                                       v > 0 ? ": " + fmt.pct(v) + " da demanda potencial, cerca de " +
                                                               fmt.curto(v * d) + " pessoas, longe de estrada e perto de rio." :
                                                               ": ninguém nessa situação."]),
                                        el("p", null, el("a", {classe: "botao botao-pequeno",
                                                               href: EJA.enderecoLugar(l.codigo)},
                                                         "Abrir a página de " + l.nome))
                                ]);
                        }
                });
        }
        function desenhar() {
                grafUf();
                grafKm();
                grafMun();
        }

        function montar() {
                numeros();
                desenhar();
                pagina.querySelectorAll(".capitulo").forEach(function (sec) {
                        EJA.aoEntrar(sec);
                });
                EJA.aoEntrar(EJA.$("mapa-rios"), mapaMunicipios);
                EJA.aoEntrar(EJA.$("mapa-breves"), function () {
                        M.hexagonos(EJA.$("mapa-breves"), {
                                codigo: BREVES, ano: A, etapa: "total", modo: "rio",
                                rotulo: "Mapa de Breves: os hexágonos pela distância pelo rio até o porto"
                        });
                });
        }

        EJA.paginas.rios = {
                mostrar: function () {
                        if (!montada) {
                                montada = true;
                                montar();
                        } else {
                                desenhar();
                                if (mapaMun && mapaMun.map) {
                                        mapaMun.map.invalidateSize();
                                }
                        }
                        return "A Amazônia e os rios";
                },
                redesenhar: desenhar
        };
})();
