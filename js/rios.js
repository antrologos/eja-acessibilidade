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

   O passo a passo "Como medimos" (seção .rolagem): os quadros em PNG feitos
   pelo 2_Scripts/site_quadros/quadros_rios.R, que também grava os números da
   janela de cada quadro em dados/quadros_rios.js (EJA.quadrosRios); os
   números do Brasil (barragens, cachoeiras, correnteza, seca) vêm de
   dados/rios.js (EJA.rios, seção 5c do 10). Cada número do texto tem o
   atributo data-q="caminho|formato".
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
                // As camadas dos rios entram quando o mapa e os dados ficam prontos
                var espera = setInterval(function () {
                        if (mapaMun && mapaMun.pronto && EJA.rios) {
                                clearInterval(espera);
                                camadasRios(mapaMun.map);
                        }
                }, 300);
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
        // 4. O passo a passo que rola ----------------------------------------------
        // Uma tabela de dados/rios.js vem em colunas; as linhas são objetos
        function linhas(t) {
                var chaves = Object.keys(t);
                return t[chaves[0]].map(function (_, i) {
                        var l = {};
                        chaves.forEach(function (k) {
                                l[k] = t[k][i];
                        });
                        return l;
                });
        }
        function horas(m) {
                var h = Math.floor(m / 60);
                var r = Math.round(m - 60 * h);
                return h + (h === 1 ? " hora" : " horas") + (r > 0 ? " e " + r + " minutos" : "");
        }
        // O tempo curto, para cartões e gráficos: "89 min"; "9 h 41 min"
        function tempoCurto(m) {
                if (m < 120) {
                        return fmt.min(m);
                }
                var h = Math.floor(m / 60);
                var r = Math.round(m - 60 * h);
                return h + " h" + (r > 0 ? " " + r + " min" : "");
        }
        // Os números do texto: os da janela de cada quadro e os do Brasil
        function numerosPassos(raiz) {
                var q = EJA.quadrosRios;
                var R = EJA.rios;
                var v = {a: q.a, a2: q.a2, c: q.c,
                         e: {isolada: q.e.isolada, municipio: q.e.municipios[0]},
                         r: {}, t: {}, s: {}};
                if (R) {
                        v.r.n_barragens = R.barreiras.classe.filter(function (c) {
                                return c === "barreira";
                        }).length;
                        v.r.n_naturais = R.barreiras.classe.filter(function (c) {
                                return c === "natural";
                        }).length;
                        var tp = linhas(R.tempo).filter(function (l) {
                                return l.nivel === "Amazônia Legal" && l.estacao === "cheia";
                        });
                        var la = tp.filter(function (l) {
                                return l.barco === "lancha_escolar";
                        })[0];
                        var ra = tp.filter(function (l) {
                                return l.barco === "rabeta";
                        })[0];
                        v.t = {p_desce: la.p_km_desce, p_sobe: la.p_km_sobe,
                               lancha_ida: la.ida_mediana, rabeta_ida: ra.ida_mediana,
                               rabeta_volta_p90: ra.volta_p90};
                        var sb = linhas(R.seca).filter(function (l) {
                                return l.uf === "Brasil";
                        });
                        v.s = {min: Math.min.apply(null, sb.map(function (l) {
                                       return l.isolada_seca;
                               })),
                               max: Math.max.apply(null, sb.map(function (l) {
                                       return l.isolada_seca;
                               }))};
                }
                raiz.querySelectorAll("[data-q]").forEach(function (no) {
                        var p = no.getAttribute("data-q").split("|");
                        var c = p[0].split(".");
                        var x = v[c[0]] ? v[c[0]][c.slice(1).join(".")] : undefined;
                        if (x === undefined || x === null) {
                                return;
                        }
                        no.textContent = p[1] === "n" ? fmt.n(x) :
                                p[1] === "pct" ? fmt.pct(x, 0) :
                                p[1] === "dec1" ? fmt.dec(x, 1) :
                                p[1] === "horas" ? horas(x) : String(x);
                });
        }
        // O quadro que vale é o do passo que cruza a linha de leitura: o meio
        // da tela larga, ou três quartos da tela no celular, onde o quadro
        // ocupa o alto
        function ligarRolagem() {
                var sec = pagina.querySelector(".rolagem");
                var imgs = sec.querySelectorAll(".rolagem-quadro img");
                var passos = sec.querySelectorAll(".rolagem-passo");
                var contador = EJA.$("rolagem-contador");
                function ativar(k) {
                        imgs.forEach(function (im) {
                                im.classList.toggle("ativo", im.getAttribute("data-quadro") === k);
                        });
                        passos.forEach(function (p) {
                                p.classList.toggle("ativo", p.getAttribute("data-quadro") === k);
                        });
                        contador.textContent = k + " de " + passos.length;
                }
                // As imagens só baixam quando a seção chega perto da tela
                EJA.aoEntrar(sec, function () {
                        imgs.forEach(function (im) {
                                if (im.getAttribute("data-src")) {
                                        im.src = im.getAttribute("data-src");
                                        im.removeAttribute("data-src");
                                }
                        });
                });
                var largo = window.matchMedia("(min-width: 900px)");
                var obs = null;
                function observar() {
                        if (obs) {
                                obs.disconnect();
                        }
                        obs = new IntersectionObserver(function (es) {
                                es.forEach(function (e) {
                                        if (e.isIntersecting) {
                                                ativar(e.target.getAttribute("data-quadro"));
                                        }
                                });
                        }, {rootMargin: largo.matches ? "-50% 0px -49% 0px" : "-74% 0px -25% 0px"});
                        passos.forEach(function (p) {
                                obs.observe(p);
                        });
                }
                observar();
                if (largo.addEventListener) {
                        largo.addEventListener("change", observar);
                }
                EJA.carregar("dados/quadros_rios.js", function () {
                        numerosPassos(sec);
                        EJA.carregar("dados/rios.js", function () {
                                numerosPassos(sec);
                                numerosRios();
                                grafTempo();
                                grafSeca();
                        }, function () {});
                }, function () {});
        }

        // 5. Os resultados do módulo do acesso fluvial (dados/rios.js) ---------------
        // O tempo de barco, a seca e o registro de uso de barco, em 2025
        function numerosRios() {
                var R = EJA.rios;
                var tp = linhas(R.tempo);
                function tempo(recorte, barco) {
                        return tp.filter(function (l) {
                                return l.recorte === recorte && l.barco === barco && l.estacao === "cheia";
                        })[0];
                }
                var la = tempo("Amazônia Legal", "lancha_escolar");
                var ra = tempo("Amazônia Legal", "rabeta");
                var sb = linhas(R.seca).filter(function (l) {
                        return l.uf === "Brasil";
                });
                var pb = linhas(R.prova).filter(function (l) {
                        return l.uf === "Brasil";
                })[0];
                EJA.preencher(pagina, {
                        r_rabeta_ida: fmt.n(ra.ida_mediana),
                        r_rabeta_ida_min: fmt.min(ra.ida_mediana),
                        r_lancha_ida: fmt.min(la.ida_mediana),
                        r_rabeta_volta_p90: tempoCurto(ra.volta_p90),
                        r_seca_min: fmt.n(Math.min.apply(null, sb.map(function (l) {
                                return l.isolada_seca;
                        }))),
                        r_seca_max: fmt.n(Math.max.apply(null, sb.map(function (l) {
                                return l.isolada_seca;
                        }))),
                        r_prova_pct: fmt.pct(pb.prova / pb.demanda, 0),
                        r_prova_so_uma: fmt.n(pb.so_censo + pb.so_pnate + pb.so_ce),
                        r_prova_censo: fmt.pct(pb.censo / pb.demanda, 0),
                        r_prova_pnate: fmt.pct(pb.pnate / pb.demanda, 0),
                        r_prova_ce: fmt.pct(pb.ce / pb.demanda, 0)
                });
        }
        // O tempo de rabeta até o porto, por estado (mil pessoas ou mais)
        function grafTempo() {
                var alvo = EJA.limpar(EJA.$("g-rios-tempo"));
                if (!EJA.rios) {
                        return;
                }
                var tp = linhas(EJA.rios.tempo).filter(function (l) {
                        return l.nivel === "UF" && l.estacao === "cheia";
                });
                var ra = tp.filter(function (l) {
                        return l.barco === "rabeta" && l.demanda >= 1000;
                }).sort(function (a, b) {
                        return b.demanda - a.demanda;
                });
                function lancha(uf) {
                        return tp.filter(function (l) {
                                return l.recorte === uf && l.barco === "lancha_escolar";
                        })[0];
                }
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.barras(caixa, ra.map(function (l) {
                        return {nome: EJA.nomeUf(l.recorte) + " · " + fmt.curto(l.demanda) + " pessoas",
                                valor: l.ida_mediana, texto: tempoCurto(l.ida_mediana), cor: AZUL,
                                apoio: [{valor: tempoCurto(lancha(l.recorte).ida_mediana), rotulo: "de lancha escolar"},
                                        {valor: tempoCurto(l.volta_p90), rotulo: "ou mais na volta de rabeta, para um em cada dez"}]};
                }), {unidade: "de canoa com rabeta até o porto (metade chega em até este tempo)",
                     rotulo: "Tempo de rabeta até o porto, por estado"});
                alvo.appendChild(el("p", {classe: "nota",
                        texto: "Estados com mil pessoas ou mais longe de estrada e perto de rio e com porto alcançável. Cheia de 2025, com a correnteza; sem a espera pelo barco."}));
                alvo.appendChild(G.tabela("Tempo de barco até o porto, por estado, cheia de " + A,
                        ["Estado", "Pessoas", "Rabeta, ida", "Rabeta, volta", "Lancha escolar, ida", "Rabeta, volta (um em cada dez)"],
                        ra.map(function (l) {
                                var lc = lancha(l.recorte);
                                return [EJA.nomeUf(l.recorte), fmt.n(l.demanda), tempoCurto(l.ida_mediana),
                                        tempoCurto(l.volta_mediana), tempoCurto(lc.ida_mediana), tempoCurto(l.volta_p90)];
                        })));
        }
        // A seca, por estado: as duas estimativas (rios estreitos mantidos ou
        // cortados); a barra vai até a maior
        function grafSeca() {
                var alvo = EJA.limpar(EJA.$("g-rios-seca"));
                if (!EJA.rios) {
                        return;
                }
                var sc = linhas(EJA.rios.seca);
                var porUf = {};
                sc.forEach(function (l) {
                        if (l.uf.length !== 2) {
                                return;
                        }
                        porUf[l.uf] = porUf[l.uf] || {uf: l.uf, dem: l.demanda_fluvial};
                        porUf[l.uf][l.estreito] = l.isolada_seca;
                });
                var ls = Object.keys(porUf).map(function (k) {
                        return porUf[k];
                }).filter(function (l) {
                        return l.cortado >= 100;
                }).sort(function (a, b) {
                        return b.cortado - a.cortado;
                });
                var caixa = el("div");
                alvo.appendChild(caixa);
                G.barras(caixa, ls.map(function (l) {
                        return {nome: EJA.nomeUf(l.uf), valor: l.cortado,
                                texto: fmt.n(l.mantido) + " a " + fmt.n(l.cortado), cor: AZUL,
                                apoio: [{valor: fmt.pct(l.mantido / l.dem, 0) + " a " + fmt.pct(l.cortado / l.dem, 0),
                                         rotulo: "das pessoas longe de estrada e perto de rio do estado"}]};
                }), {rotulo: "Pessoas sem rio navegável no mês mais seco, por estado"});
                alvo.appendChild(el("p", {classe: "nota",
                        texto: "Estados com 100 pessoas ou mais na maior estimativa. A barra vai até a maior estimativa."}));
                alvo.appendChild(G.tabela("Pessoas sem rio navegável no mês mais seco de " + A + ", por estado",
                        ["Estado", "Longe de estrada e perto de rio", "Rios estreitos navegáveis", "Rios estreitos secos"],
                        ls.map(function (l) {
                                return [EJA.nomeUf(l.uf), fmt.n(l.dem), fmt.n(l.mantido), fmt.n(l.cortado)];
                        })));
        }
        // As camadas do mapa dos municípios: os rios navegáveis, as linhas de
        // barco, as barragens e as cachoeiras e corredeiras. Os traços vêm em
        // graus × 10^4, cada ponto como diferença do anterior; os pontos das
        // barreiras, em graus × 10^5
        function camadasRios(map) {
                var R = EJA.rios;
                var tela = L.canvas({padding: 0.3});
                function traco(g) {
                        var r = [];
                        var x = 0;
                        var y = 0;
                        for (var k = 0; k < g.length; k += 2) {
                                x += g[k];
                                y += g[k + 1];
                                r.push([y / 1e4, x / 1e4]);
                        }
                        return r;
                }
                var rios = L.polyline(R.rios.g.map(traco), {renderer: tela, color: "#3c6e8f", weight: 1.1,
                                                           opacity: 0.85, interactive: false});
                function linhasDe(teste, cor) {
                        return L.polyline(R.linhas.g.filter(function (_, i) {
                                return teste(R.linhas.fonte[i]);
                        }).map(traco), {renderer: tela, color: cor, weight: 2, opacity: 0.9, interactive: false});
                }
                var antaq = linhasDe(function (f) {
                        return f.indexOf("ANTAQ") === 0;
                }, "#c0392b");
                var balsas = linhasDe(function (f) {
                        return f.indexOf("ANTAQ") !== 0;
                }, "#e0a040");
                var barragens = L.layerGroup();
                var naturais = L.layerGroup();
                var B = R.barreiras;
                B.classe.forEach(function (c, i) {
                        var nat = c === "natural";
                        var m = L.circleMarker([B.lat[i] / 1e5, B.lon[i] / 1e5], {
                                renderer: tela, radius: nat ? 3 : 4.5, weight: 1, color: "#fff",
                                fillColor: nat ? "#e0a040" : "#c0392b", fillOpacity: 1
                        });
                        var tipo = {usina: "Usina", barragem: "Barragem", cachoeira: "Cachoeira",
                                    corredeira: "Corredeira"}[B.tipo[i]] || (nat ? "Cachoeira ou corredeira" : "Barragem");
                        m.bindTooltip(tipo + (B.nome[i] ? ": " + B.nome[i] : "") +
                                      (nat ? " (não corta a rede)" : " (corta a rede de barco)"));
                        m.addTo(nat ? naturais : barragens);
                });
                rios.addTo(map);
                antaq.addTo(map);
                balsas.addTo(map);
                barragens.addTo(map);
                L.control.layers(null, {
                        "Rios navegáveis": rios,
                        "Linhas regulares de barco (ANTAQ)": antaq,
                        "Barcos e balsas (OpenStreetMap)": balsas,
                        "Barragens e usinas (cortam a rede)": barragens,
                        "Cachoeiras e corredeiras": naturais
                }, {position: "topright", collapsed: window.innerWidth < 900}).addTo(map);
        }

        function desenhar() {
                grafTempo();
                grafSeca();
                grafUf();
                grafKm();
                grafMun();
        }

        function montar() {
                numeros();
                desenhar();
                ligarRolagem();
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
