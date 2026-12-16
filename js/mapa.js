/* =============================================================================
   mapa.js

   Os mapas do site, com a biblioteca Leaflet (copiada para lib/leaflet/).
   O fundo padrão é o contorno dos municípios e das UFs (dados/geo.js),
   para abrir sem internet. Os mapas de fundo de ruas e de satélite e os
   nomes de lugares são opcionais (botão de camadas) e precisam de conexão.

   - Contornos: em dados/geo.js, cada anel é uma lista de inteiros
     (décimos de milésimo de grau), o primeiro ponto inteiro e os demais
     como diferença do anterior; aqui viram latitude e longitude.
   - Coroplético: municípios, regiões imediatas ou UFs, coloridos pela
     medida escolhida, com as classes e as cores dos mapas do relatório.
   - Células e escolas: desenhadas numa tela (canvas) própria, porque são
     dezenas de milhares de pontos. As células são os hexágonos do H3 das
     origens (resolução 9 ou 10), com os vértices calculados no R (script
     10). Cada região imediata tem o seu arquivo
     (dados/celulas/<código>.js), carregado quando o mapa está aproximado
     e a região aparece na tela. A célula entra no mapa dos anos do Censo
     em que é povoada (2010; 2022 e 2025), colorida pelo tempo a pé até a
     escola com EJA mais próxima ou pelo acesso à malha viária (na malha,
     fora dela, acesso fluvial), pela mesma regra do script 06.
   - Página "Explorar o mapa" (seção 5) e mapa da página inicial (seção 6).
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var el = EJA.el;
        var M = EJA.mapa = {};
        // Tela estreita (celular): a lista de mapas de fundo fica fechada no
        // botão de camadas e a legenda do mapa grande abre recolhida, para
        // não cobrir o mapa
        var ESTREITA = window.matchMedia("(max-width: 640px)");

        // 1. Contornos ---------------------------------------------------------
        function decodificar(feicao) {
                return feicao.map(function (pol) {
                        return pol.map(function (anel) {
                                var r = [];
                                var x = 0;
                                var y = 0;
                                for (var k = 0; k < anel.length; k += 2) {
                                        x += anel[k];
                                        y += anel[k + 1];
                                        r.push([y / 1e4, x / 1e4]);
                                }
                                return r;
                        });
                });
        }
        var cacheGeo = {};
        M.contornos = function (tipo) {
                if (!cacheGeo[tipo]) {
                        var g = EJA.geo[tipo];
                        cacheGeo[tipo] = g.cod.map(function (c, k) {
                                return {cod: String(c), ll: decodificar(g.g[k])};
                        });
                }
                return cacheGeo[tipo];
        };

        // 2. Classes de cor de cada medida ---------------------------------------
        // As mesmas faixas dos mapas do relatório (07_mapas.R): proporção perto
        // em cinco classes, do terracota ao verde; variação divergente com
        // neutro cinza; partes da demanda e quantidades em tons de malva; km
        // pelo rio até o porto em azul
        function arred2(x) {
                if (x <= 0) {
                        return 0;
                }
                var p = Math.pow(10, Math.floor(Math.log(x) / Math.LN10) - 1);
                return Math.round(x / p) * p;
        }
        M.classes = function (chave, valores) {
                var m = EJA.MEDIDAS[chave];
                var c5 = EJA.cores.prop5;
                var dv = EJA.cores.diverg5;
                var mv = EJA.cores.malva6;
                var km = EJA.cores.km5;
                var cs;
                if (m.escala === "prop5") {
                        cs = [
                                {nome: "menos de 25%", cor: c5[0], max: 0.25},
                                {nome: "25% a 50%", cor: c5[1], max: 0.5},
                                {nome: "50% a 75%", cor: c5[2], max: 0.75},
                                {nome: "75% a 90%", cor: c5[3], max: 0.9},
                                {nome: "90% ou mais", cor: c5[4], max: Infinity}
                        ];
                } else if (m.escala === "tempo") {
                        cs = EJA.FAIXAS_CEL.map(function (f, k) {
                                return {nome: k === 5 ? "mais de 120 min" : f.nome, cor: f.cor,
                                        max: [15.5, 30.5, 45.5, 60.5, 120.5, Infinity][k]};
                        });
                } else if (m.escala === "diverg") {
                        cs = [
                                {nome: "queda de mais de 10 p.p.", cor: dv[0], max: -0.1},
                                {nome: "queda de 2 a 10 p.p.", cor: dv[1], max: -0.02},
                                {nome: "variação de menos de 2 p.p.", cor: dv[2], max: 0.02},
                                {nome: "aumento de 2 a 10 p.p.", cor: dv[3], max: 0.1},
                                {nome: "aumento de mais de 10 p.p.", cor: dv[4], max: Infinity}
                        ];
                } else if (m.escala === "parte") {
                        cs = [
                                {nome: "nenhuma", cor: mv[0], max: 0.00005},
                                {nome: "até 5%", cor: mv[1], max: 0.05},
                                {nome: "5% a 15%", cor: mv[2], max: 0.15},
                                {nome: "15% a 30%", cor: mv[3], max: 0.3},
                                {nome: "30% a 50%", cor: mv[4], max: 0.5},
                                {nome: "50% ou mais", cor: mv[5], max: Infinity}
                        ];
                } else if (m.escala === "taxa") {
                        cs = [
                                {nome: "zero", cor: mv[0], max: 0.00005},
                                {nome: "até 1%", cor: mv[1], max: 0.01},
                                {nome: "1% a 2,5%", cor: mv[2], max: 0.025},
                                {nome: "2,5% a 5%", cor: mv[3], max: 0.05},
                                {nome: "5% a 10%", cor: mv[4], max: 0.1},
                                {nome: "10% ou mais", cor: mv[5], max: Infinity}
                        ];
                } else if (m.escala === "km") {
                        // As classes do mapa dos km até o porto (07_mapas.R)
                        cs = [
                                {nome: "até 5 km", cor: km[0], max: 5},
                                {nome: "5 a 20 km", cor: km[1], max: 20},
                                {nome: "20 a 50 km", cor: km[2], max: 50},
                                {nome: "50 a 100 km", cor: km[3], max: 100},
                                {nome: "mais de 100 km", cor: km[4], max: Infinity}
                        ];
                } else {
                        // Quantidades: cinco classes pelos quantis, em números
                        // redondos (dois algarismos)
                        var pos = valores.filter(function (v) {
                                return v !== null && v > 0;
                        }).sort(function (a, b) {
                                return a - b;
                        });
                        var cortes = [];
                        [0.2, 0.4, 0.6, 0.8].forEach(function (q) {
                                if (!pos.length) {
                                        return;
                                }
                                var c = arred2(pos[Math.floor(q * (pos.length - 1))]);
                                if (c > 0 && cortes.indexOf(c) < 0 && c < pos[pos.length - 1]) {
                                        cortes.push(c);
                                }
                        });
                        cs = [{nome: "zero", cor: mv[0], max: 0.5}];
                        var ini = 0;
                        cortes.forEach(function (c, k) {
                                cs.push({nome: (k === 0 ? "até " : EJA.fmt.n(ini) + " a ") + EJA.fmt.n(c),
                                         cor: mv[k + 1], max: c + 0.5});
                                ini = c;
                        });
                        cs.push({nome: (cortes.length ? "mais de " + EJA.fmt.n(ini) : "1 ou mais"),
                                 cor: mv[Math.min(5, cortes.length + 1)], max: Infinity});
                }
                return {
                        classes: cs,
                        classe: function (v) {
                                if (v === null || v === undefined || (typeof v === "number" && isNaN(v))) {
                                        return -1;
                                }
                                for (var k = 0; k < cs.length; k++) {
                                        if (v < cs[k].max || (k === cs.length - 1)) {
                                                return k;
                                        }
                                }
                                return cs.length - 1;
                        }
                };
        };
        var COR_SEM_DADO = "#ffffff";

        // 3. Mapa base -------------------------------------------------------------
        // Camadas, de baixo para cima: o mapa de fundo da internet (ruas ou
        // satélite, opcional), o fundo (UFs fora do site), o coroplético, as
        // células, os contornos e o realce, os nomes de lugares (opcional) e
        // as escolas. opc.camadasAbertas: a lista de mapas de fundo já
        // aberta (no mapa grande); senão, fica no botão de camadas
        M.criar = function (container, opc) {
                opc = opc || {};
                var map = L.map(container, {
                        preferCanvas: true,
                        minZoom: 3,
                        maxZoom: 18,
                        zoomSnap: 1,
                        attributionControl: true
                });
                map.attributionControl.setPrefix(false);
                map.attributionControl.addAttribution("Contornos: IBGE, 2022");
                var ordem = {ladrilhos: 200, fundo: 250, coro: 400, celulas: 440, contornos: 460,
                             rotulos: 465, escolas: 470};
                Object.keys(ordem).forEach(function (p) {
                        var pane = map.createPane(p);
                        pane.style.zIndex = ordem[p];
                        if (p !== "coro") {
                                pane.style.pointerEvents = "none";
                        }
                });
                var base = {
                        map: map,
                        rCoro: L.canvas({pane: "coro", padding: 0.2}),
                        rContorno: L.canvas({pane: "contornos", padding: 0.2}),
                        rFundo: L.canvas({pane: "fundo", padding: 0.2})
                };
                M.contornos("fundo").forEach(function (f) {
                        L.polygon(f.ll, {renderer: base.rFundo, interactive: false, fillColor: "#f1efeb",
                                         fillOpacity: 1, color: "#d6d0c6", weight: 0.8}).addTo(map);
                });
                base.ufs = L.featureGroup(M.contornos("uf").map(function (f) {
                        return L.polygon(f.ll, {renderer: base.rContorno, interactive: false, fill: false,
                                                color: "#3d3d3d", weight: 1.4});
                })).addTo(map);
                base.limites = base.ufs.getBounds();
                map.fitBounds(base.limites, {padding: [12, 12]});
                M.mapasDeFundo(base, opc.camadasAbertas === true && !ESTREITA.matches);
                return base;
        };

        // Mapas de fundo da internet, que o usuário liga e alterna: ruas
        // (Esri World Street Map) e satélite (Esri World Imagery), mais os
        // nomes de lugares e as vias por cima dos dados (camadas de
        // referência da Esri). Os servidores da Esri aceitam o pedido de uma
        // página aberta do disco, sem chave; os ladrilhos do OpenStreetMap
        // exigem o endereço da página de origem, e os da CARTO passaram a
        // exigir chave (conferido em 2026-12-09). O padrão é sem fundo: o
        // site abre sem internet, e as imagens só vêm com conexão. Com um
        // mapa de fundo, as UFs de fora do estudo deixam de ser pintadas e
        // os dados ficam translúcidos (controle de opacidade), para que o
        // fundo apareça por baixo
        var ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
        function ladrilhoEsri(servico, painel, atrib) {
                return L.tileLayer(ESRI + servico + "/MapServer/tile/{z}/{y}/{x}", {
                        pane: painel, maxZoom: 18, attribution: atrib
                });
        }
        M.mapasDeFundo = function (base, abertas) {
                var map = base.map;
                var semFundo = L.layerGroup();
                var fundos = {
                        "Sem mapa de fundo (sem internet)": semFundo,
                        "Ruas (Esri)": ladrilhoEsri("World_Street_Map", "ladrilhos",
                                "Ruas: Esri e fornecedores de dados"),
                        "Satélite (Esri)": ladrilhoEsri("World_Imagery", "ladrilhos",
                                "Imagens: Esri, Maxar, Earthstar Geographics e comunidade de usuários GIS")
                };
                var sobre = {
                        "Nomes de lugares e vias": L.layerGroup([
                                ladrilhoEsri("Reference/World_Transportation", "rotulos",
                                        "Vias e nomes: Esri e fornecedores de dados"),
                                ladrilhoEsri("Reference/World_Boundaries_and_Places", "rotulos", "")
                        ])
                };
                semFundo.addTo(map);
                L.control.layers(fundos, sobre, {position: "topright", collapsed: !abertas}).addTo(map);

                // Opacidade dos dados (coroplético e células), com o aviso de
                // falta de conexão quando um ladrilho não chega
                var caixa = L.DomUtil.create("div", "mapa-opacidade leaflet-control");
                var rot = L.DomUtil.create("label", "", caixa);
                rot.appendChild(document.createTextNode("Opacidade dos dados "));
                var faixa = L.DomUtil.create("input", "", rot);
                faixa.type = "range";
                faixa.min = "10";
                faixa.max = "100";
                faixa.step = "5";
                faixa.value = "100";
                faixa.setAttribute("aria-label", "Opacidade dos dados sobre o mapa de fundo");
                var aviso = L.DomUtil.create("div", "aviso", caixa);
                aviso.textContent = "Sem conexão com a internet: o mapa de fundo não carregou.";
                L.DomEvent.disableClickPropagation(caixa);
                L.DomEvent.disableScrollPropagation(caixa);
                var Caixa = L.Control.extend({
                        options: {position: "topright"},
                        onAdd: function () {
                                return caixa;
                        }
                });
                new Caixa().addTo(map);
                function opacidade(v) {
                        faixa.value = String(v);
                        ["coro", "celulas"].forEach(function (p) {
                                map.getPane(p).style.opacity = String(v / 100);
                        });
                }
                L.DomEvent.on(faixa, "input", function () {
                        opacidade(Number(faixa.value));
                });
                function avisar(sem) {
                        L.DomUtil[sem ? "addClass" : "removeClass"](caixa, "sem-conexao");
                }
                // Cada camada de ladrilhos, inclusive as de dentro de um grupo
                var ladrilhos = [];
                Object.keys(fundos).concat(Object.keys(sobre)).forEach(function (k) {
                        var c = fundos[k] || sobre[k];
                        if (c instanceof L.TileLayer) {
                                ladrilhos.push(c);
                        } else {
                                c.eachLayer(function (l) {
                                        ladrilhos.push(l);
                                });
                        }
                });
                ladrilhos.forEach(function (c) {
                        c.on("tileerror", function () {
                                avisar(true);
                        });
                        c.on("tileload", function () {
                                avisar(false);
                        });
                });
                map.on("baselayerchange", function (ev) {
                        var com = ev.layer !== semFundo;
                        map.getPane("fundo").style.display = com ? "none" : "";
                        L.DomUtil[com ? "addClass" : "removeClass"](caixa, "visivel");
                        opacidade(com ? 70 : 100);
                        if (!com) {
                                avisar(false);
                        }
                });
        };
        // O coroplético de um nível (mun: municípios; imed: regiões
        // imediatas; uf: UFs)
        M.coropletico = function (base, tipo, eventos) {
                var camadas = {};
                var grupo = L.featureGroup();
                M.contornos(tipo).forEach(function (f) {
                        var p = L.polygon(f.ll, {renderer: base.rCoro, color: "#ffffff",
                                                 weight: tipo === "uf" ? 1.2 : 0.6,
                                                 fillColor: COR_SEM_DADO, fillOpacity: 1});
                        p.on("mouseover", function () {
                                eventos.passar(f.cod);
                        });
                        p.on("mouseout", function () {
                                eventos.sair(f.cod);
                        });
                        p.on("click", function () {
                                eventos.clicar(f.cod);
                        });
                        camadas[f.cod] = p;
                        grupo.addLayer(p);
                });
                return {grupo: grupo, camadas: camadas, tipo: tipo};
        };
        // O lugar de um polígono
        var NIVEL_TIPO = {mun: "Município", imed: "Região imediata", uf: "UF"};
        M.lugarDe = function (tipo, cod) {
                return EJA.lugar(NIVEL_TIPO[tipo], cod);
        };
        // Pinta o coroplético com uma medida; devolve as classes e a contagem
        M.pintar = function (coro, chave, o, opacidade) {
                var valores = {};
                Object.keys(coro.camadas).forEach(function (cod) {
                        var l = M.lugarDe(coro.tipo, cod);
                        valores[cod] = l ? EJA.valor(l.i, chave, o) : null;
                });
                var cl = M.classes(chave, Object.keys(valores).map(function (k) {
                        return valores[k];
                }));
                var n = cl.classes.map(function () {
                        return 0;
                });
                var semDado = 0;
                Object.keys(coro.camadas).forEach(function (cod) {
                        var k = cl.classe(valores[cod]);
                        if (k < 0) {
                                semDado += 1;
                        } else {
                                n[k] += 1;
                        }
                        coro.camadas[cod].setStyle({
                                fillColor: k < 0 ? COR_SEM_DADO : cl.classes[k].cor,
                                fillOpacity: opacidade === undefined ? 1 : opacidade
                        });
                });
                return {classes: cl.classes, n: n, semDado: semDado, valores: valores};
        };
        // A legenda de um coroplético (classes, com o número de lugares em
        // cada uma, como nos mapas do relatório)
        M.legendaClasses = function (alvo, titulo, subtitulo, pintura, nomeLugares) {
                alvo.appendChild(el("div", {classe: "leg-titulo", texto: titulo}));
                if (subtitulo) {
                        alvo.appendChild(el("div", {classe: "leg-sub", texto: subtitulo}));
                }
                var ul = el("ul", {classe: "leg-classes"});
                pintura.classes.forEach(function (c, k) {
                        ul.appendChild(el("li", null, [
                                el("span", {classe: "leg-cor", style: "background:" + c.cor}),
                                el("span", {texto: c.nome}),
                                el("span", {classe: "leg-n", texto: "(" + EJA.fmt.n(pintura.n[k]) + ")"})
                        ]));
                });
                if (pintura.semDado) {
                        ul.appendChild(el("li", null, [
                                el("span", {classe: "leg-cor sem-dado"}),
                                el("span", {texto: "sem dado"}),
                                el("span", {classe: "leg-n", texto: "(" + EJA.fmt.n(pintura.semDado) + ")"})
                        ]));
                }
                alvo.appendChild(ul);
                if (nomeLugares) {
                        alvo.appendChild(el("div", {classe: "leg-sub", texto: "Entre parênteses, o número de " + nomeLugares + "."}));
                }
        };

        // 4. Camada de tela (canvas) para células e escolas ---------------------
        // A tela cobre o mapa e é redesenhada a cada movimento; durante a
        // animação do zoom, fica escondida
        var CamadaTela = L.Layer.extend({
                initialize: function (opc) {
                        this._opc = opc;
                },
                onAdd: function (map) {
                        this._map = map;
                        this._tela = L.DomUtil.create("canvas", "camada-tela");
                        this._tela.style.pointerEvents = "none";
                        map.getPane(this._opc.pane).appendChild(this._tela);
                        map.on("moveend zoomend resize", this.redesenhar, this);
                        map.on("zoomstart", this._esconder, this);
                        this.redesenhar();
                },
                onRemove: function (map) {
                        map.off("moveend zoomend resize", this.redesenhar, this);
                        map.off("zoomstart", this._esconder, this);
                        L.DomUtil.remove(this._tela);
                },
                _esconder: function () {
                        this._tela.style.visibility = "hidden";
                },
                redesenhar: function () {
                        if (!this._map) {
                                return;
                        }
                        var map = this._map;
                        var tam = map.getSize();
                        var dpr = window.devicePixelRatio || 1;
                        var t = this._tela;
                        t.width = Math.round(tam.x * dpr);
                        t.height = Math.round(tam.y * dpr);
                        t.style.width = tam.x + "px";
                        t.style.height = tam.y + "px";
                        L.DomUtil.setPosition(t, map.containerPointToLayerPoint([0, 0]));
                        var ctx = t.getContext("2d");
                        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                        ctx.clearRect(0, 0, tam.x, tam.y);
                        var z = map.getZoom();
                        var orig = map.getPixelBounds().min;
                        this._opc.desenhar(ctx, {zoom: z, escala: 256 * Math.pow(2, z), ox: orig.x,
                                                 oy: orig.y, w: tam.x, h: tam.y});
                        t.style.visibility = "visible";
                }
        });

        // Uma região imediata recém-carregada: centro e seis vértices de cada
        // hexágono em Mercator (0 a 1), e a largura dele na mesma unidade. O
        // centro vem em milionésimos de grau, como diferença do anterior; os
        // vértices, como o molde da sequência (r.molde: n hexágonos seguidos
        // usam os mesmos doze inteiros, x e y de cada vértice) somado ao centro
        function preparar(r) {
                if (r.pronta) {
                        return;
                }
                var c = r.cel;
                var mo = r.molde;
                var n = c.f.length;
                r.mx = new Float64Array(n);
                r.my = new Float64Array(n);
                r.vx = new Float64Array(6 * n);
                r.vy = new Float64Array(6 * n);
                r.lado = new Float64Array(n);
                var x = 0;
                var y = 0;
                var seq = 0;
                var resta = mo.n[0];
                var mnx = 1;
                var mxx = 0;
                var mny = 1;
                var mxy = 0;
                for (var k = 0; k < n; k++) {
                        x += c.x[k];
                        y += c.y[k];
                        if (resta === 0) {
                                seq += 1;
                                resta = mo.n[seq];
                        }
                        resta -= 1;
                        var s = Math.sin(y / 1e6 * Math.PI / 180);
                        r.mx[k] = (x / 1e6 + 180) / 360;
                        r.my[k] = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
                        var esq = 1;
                        var dir = 0;
                        for (var i = 0; i < 6; i++) {
                                var sv = Math.sin((y + mo.v[12 * seq + 2 * i + 1]) / 1e6 * Math.PI / 180);
                                var vx = ((x + mo.v[12 * seq + 2 * i]) / 1e6 + 180) / 360;
                                var vy = 0.5 - Math.log((1 + sv) / (1 - sv)) / (4 * Math.PI);
                                r.vx[6 * k + i] = vx;
                                r.vy[6 * k + i] = vy;
                                esq = Math.min(esq, vx);
                                dir = Math.max(dir, vx);
                                mny = Math.min(mny, vy);
                                mxy = Math.max(mxy, vy);
                        }
                        r.lado[k] = dir - esq;
                        mnx = Math.min(mnx, esq);
                        mxx = Math.max(mxx, dir);
                }
                var e = r.esc;
                var ne = e.cod.length;
                r.ex = new Float64Array(ne);
                r.ey = new Float64Array(ne);
                for (var j = 0; j < ne; j++) {
                        var la = e.y[j] / 1e5;
                        var sj = Math.sin(la * Math.PI / 180);
                        r.ex[j] = (e.x[j] / 1e5 + 180) / 360;
                        r.ey[j] = 0.5 - Math.log((1 + sj) / (1 - sj)) / (4 * Math.PI);
                        mnx = Math.min(mnx, r.ex[j]);
                        mxx = Math.max(mxx, r.ex[j]);
                        mny = Math.min(mny, r.ey[j]);
                        mxy = Math.max(mxy, r.ey[j]);
                }
                r.caixa = [mnx - 2e-5, mny - 2e-5, mxx + 2e-5, mxy + 2e-5];
                r.cats = {};
                r.pronta = true;
        }

        // O código f de cada célula (script 10): +1 hexágono de resolução 9
        // (senão, 10); +2 rural
        // no Censo 2022; +4 rural no Censo 2010; +8 povoada no Censo 2022;
        // +16 povoada no Censo 2010; +32 fora da malha viária; +64 a até 1 km
        // da rede de barco; +128 sem via a até 1,6 km (cartão J); +256 com
        // prova de uso de barco
        function povoada(f, ano) {
                return (f & (ano === 2010 ? 16 : 8)) !== 0;
        }
        function rural(f, ano) {
                return (f & (ano === 2010 ? 4 : 2)) !== 0;
        }
        // Longe de via mapeada, perto de rio (script 06): área rural no Censo
        // do ano, sem via a até 1,6 km, a até 1 km da rede de barco e sem
        // escola com EJA da etapa a até 30 minutos a pé. Só a parte com prova
        // de uso de barco (+256) é acesso fluvial
        function fluvial(f, ano, t) {
                return rural(f, ano) && (f & 128) !== 0 && (f & 64) !== 0 &&
                        !(t !== undefined && t !== null && t <= 30);
        }
        // A classe de cada célula num ano e numa etapa: no modo "tempo", a
        // faixa de tempo (0 a 5, a ordem de EJA.FAIXAS_CEL); no modo
        // "acesso", 0 na malha, 1 fora da malha, 2 acesso fluvial (com prova
        // de uso de barco), 3 longe de via mapeada, perto de rio, sem prova
        // (a ordem de EJA.ACESSO). 255: célula não povoada no Censo do ano (fora do
        // mapa)
        function categorias(r, etapa, ano, modo) {
                var chave = modo + "_" + etapa + "_" + ano;
                if (r.cats[chave]) {
                        return r.cats[chave];
                }
                var c = r.cel;
                var t = c["t_" + etapa + "_" + ano];
                var n = c.f.length;
                var cat = new Uint8Array(n);
                for (var k = 0; k < n; k++) {
                        var f = c.f[k];
                        var v = t[k];
                        if (!povoada(f, ano)) {
                                cat[k] = 255;
                        } else if (modo === "acesso") {
                                cat[k] = fluvial(f, ano, v) ? ((f & 256) ? 2 : 3) :
                                        ((f & 32) ? 1 : 0);
                        } else if (v === undefined || v === null) {
                                cat[k] = 5;
                        } else if (v <= 15) {
                                cat[k] = 0;
                        } else if (v <= 30) {
                                cat[k] = 1;
                        } else if (v <= 45) {
                                cat[k] = 2;
                        } else if (v <= 60) {
                                cat[k] = 3;
                        } else {
                                cat[k] = 4;
                        }
                }
                r.cats[chave] = cat;
                return cat;
        }
        // Desenha a forma de uma escola: círculo (rede municipal) ou
        // quadrado (rede estadual), cheia (com EJA) ou vazada (sem EJA)
        function forma(ctx, x, y, raio, municipal, cheia, cor) {
                ctx.beginPath();
                if (municipal) {
                        ctx.arc(x, y, raio, 0, 2 * Math.PI);
                } else {
                        ctx.rect(x - raio * 0.9, y - raio * 0.9, raio * 1.8, raio * 1.8);
                }
                if (cheia) {
                        ctx.fillStyle = cor;
                        ctx.fill();
                        ctx.lineWidth = 1.5;
                        ctx.strokeStyle = "#ffffff";
                        ctx.stroke();
                } else {
                        ctx.fillStyle = "#ffffff";
                        ctx.fill();
                        ctx.lineWidth = 1.5;
                        ctx.strokeStyle = cor;
                        ctx.stroke();
                }
        }

        // 5. Página "Explorar o mapa" -------------------------------------------
        var P = null;
        var CEL_MAX = 450000;
        var ZOOM_MIN_CEL = 7;
        var ZOOM_MIN_ESC = 9;
        var REGIOES_MAX = 40;
        var IDX = EJA.dados.regioes_celulas;
        // Os níveis do coroplético (o de UFs, só com mais de uma UF no site)
        var NIVEIS_MAPA = [
                {valor: "mun", texto: "Municípios", plural: "municípios"},
                {valor: "imed", texto: "Regiões imediatas", plural: "regiões imediatas"}
        ];
        if (EJA.dados.meta.ufs.length > 1) {
                NIVEIS_MAPA.push({valor: "uf", texto: "UFs", plural: "UFs"});
        }
        var MODOS_CEL = [
                {valor: "tempo", texto: "Tempo a pé até a escola com EJA"},
                {valor: "acesso", texto: "Malha viária e acesso fluvial"}
        ];

        function iniciarMapa() {
                P = {
                        nivel: "mun",
                        medida: "p_ate30",
                        modo: "tempo",
                        camadas: {celulas: false, escolas: false, semEja: false},
                        sob: null,
                        selecionado: null,
                        regioes: {},
                        visCel: null,
                        visEsc: null
                };
                montarControles();
                P.base = M.criar(EJA.$("mapa-mapa"), {camadasAbertas: true});
                var map = P.base.map;
                var eventos = {
                        passar: function (cod) {
                                P.sob = cod;
                        },
                        sair: function (cod) {
                                if (P.sob === cod) {
                                        P.sob = null;
                                }
                        },
                        clicar: function (cod) {
                                var l = M.lugarDe(P.nivel, cod);
                                if (l) {
                                        selecionar(l, false);
                                }
                        }
                };
                P.coros = {};
                P.linhas = {};
                NIVEIS_MAPA.forEach(function (nv) {
                        P.coros[nv.valor] = M.coropletico(P.base, nv.valor, eventos);
                        // Contornos por cima das células (só quando elas
                        // aparecem); os das UFs já estão sempre por cima
                        P.linhas[nv.valor] = L.featureGroup(nv.valor === "uf" ? [] :
                                M.contornos(nv.valor).map(function (f) {
                                        return L.polygon(f.ll, {renderer: P.base.rContorno, interactive: false,
                                                                fill: false, color: "#5c5c5c", weight: 0.6});
                                }));
                });
                P.coros[P.nivel].grupo.addTo(map);
                P.telaCel = new CamadaTela({pane: "celulas", desenhar: desenharCelulas});
                P.telaEsc = new CamadaTela({pane: "escolas", desenhar: desenharEscolas});
                P.telaCel.addTo(map);
                P.telaEsc.addTo(map);
                // A legenda fica dentro do mapa, no canto inferior esquerdo.
                // O botão "Legenda" (visível só em tela estreita) a abre e
                // recolhe; em tela estreita, ela começa recolhida
                var Legenda = L.Control.extend({
                        options: {position: "bottomleft"},
                        onAdd: function () {
                                var d = L.DomUtil.create("div", "mapa-legenda");
                                var bt = L.DomUtil.create("button", "leg-alternar", d);
                                bt.type = "button";
                                bt.textContent = "Legenda";
                                P.legendaCorpo = L.DomUtil.create("div", "leg-corpo", d);
                                function marcar(recolher) {
                                        d.classList.toggle("recolhida", recolher);
                                        bt.setAttribute("aria-expanded", recolher ? "false" : "true");
                                }
                                marcar(ESTREITA.matches);
                                L.DomEvent.on(bt, "click", function () {
                                        marcar(!d.classList.contains("recolhida"));
                                });
                                L.DomEvent.disableClickPropagation(d);
                                L.DomEvent.disableScrollPropagation(d);
                                return d;
                        }
                });
                P.legenda = new Legenda();
                P.legenda.addTo(map);
                map.on("mousemove", passarMouse);
                map.on("mouseout", function () {
                        EJA.dica.esconder();
                });
                map.on("moveend", atualizarCelulas);
                map.on("movestart", function () {
                        EJA.dica.esconder();
                });
                infoInicial();
                pintar();
        }

        // Os controles acima do mapa, com o estado atual (também ao voltar à
        // página, porque os filtros podem ter mudado em outra)
        function montarControles() {
                var c = EJA.limpar(EJA.$("mapa-controles"));
                c.appendChild(EJA.botoes("Lugares", NIVEIS_MAPA, P.nivel, function (v) {
                        P.base.map.removeLayer(P.coros[P.nivel].grupo);
                        if (P.base.map.hasLayer(P.linhas[P.nivel])) {
                                P.base.map.removeLayer(P.linhas[P.nivel]);
                        }
                        P.nivel = v;
                        P.coros[v].grupo.addTo(P.base.map);
                        P.sob = null;
                        pintar();
                }));
                var itens = Object.keys(EJA.MEDIDAS).map(function (k) {
                        return {valor: k, texto: EJA.MEDIDAS[k].nome, grupo: EJA.MEDIDAS[k].grupo};
                });
                c.appendChild(EJA.lista("Medida", itens, P.medida, function (v) {
                        P.medida = v;
                        pintar();
                }, "mapa-medida"));
                c.appendChild(EJA.filtros(["ano", "etapa", "situacao"], function () {
                        pintar();
                }));
                var camadas = el("fieldset", {classe: "controle camadas"}, [
                        el("legend", {classe: "controle-rotulo", texto: "Camadas (com o mapa aproximado)"})
                ]);
                [["celulas", "Células de origem"], ["escolas", "Escolas com EJA"],
                 ["semEja", "Escolas públicas sem EJA"]].forEach(function (par) {
                        var cx = el("input", {type: "checkbox", id: "camada-" + par[0],
                                              checked: P.camadas[par[0]] ? true : null});
                        cx.addEventListener("change", function () {
                                P.camadas[par[0]] = cx.checked;
                                pintar();
                        });
                        camadas.appendChild(el("label", {classe: "caixa-marcar"}, [cx, " " + par[1]]));
                });
                camadas.appendChild(EJA.lista("Cor das células", MODOS_CEL, P.modo, function (v) {
                        P.modo = v;
                        pintar();
                }, "mapa-modo-cel"));
                c.appendChild(camadas);
        }

        function estado(txt) {
                EJA.$("mapa-estado").textContent = txt;
        }

        // Pinta o coroplético (transparente quando as células aparecem, com
        // os contornos por cima delas) e atualiza as camadas de pontos
        function pintar() {
                var o = {ano: EJA.estado.ano, etapa: EJA.estado.etapa, situacao: EJA.estado.situacao};
                var comCel = P.camadas.celulas && celulasVisiveis();
                P.modoCel = comCel;
                P.pintura = M.pintar(P.coros[P.nivel], P.medida, o, comCel ? 0 : 1);
                var lin = P.linhas[P.nivel];
                if (comCel && !P.base.map.hasLayer(lin)) {
                        lin.addTo(P.base.map);
                } else if (!comCel && P.base.map.hasLayer(lin)) {
                        P.base.map.removeLayer(lin);
                }
                if (P.selecionado) {
                        mostrarInfo(P.selecionado);
                }
                atualizarCelulas();
        }

        // A legenda: as classes do coroplético ou, com as células na tela,
        // as faixas de tempo ou o acesso à malha; as escolas, quando
        // aparecem
        function legenda() {
                var o = {ano: EJA.estado.ano, etapa: EJA.estado.etapa, situacao: EJA.estado.situacao};
                var m = EJA.MEDIDAS[P.medida];
                var comCel = P.modoCel;
                var pintura = P.pintura;
                var leg = EJA.limpar(P.legendaCorpo);
                var partes = [EJA.contextoMedida(P.medida, o)];
                if (m.anos && m.anos.indexOf(o.ano) < 0) {
                        partes.push("sem dado em " + o.ano + " (há em " + m.anos.join(" e ") + ")");
                }
                if (!comCel) {
                        var nv = NIVEIS_MAPA.filter(function (x) {
                                return x.valor === P.nivel;
                        })[0];
                        M.legendaClasses(leg, m.nome, partes.join(" · "), pintura, nv.plural);
                }
                if (comCel) {
                        var acesso = P.modo === "acesso";
                        leg.appendChild(el("div", {classe: "leg-titulo",
                                                   texto: acesso ? "Células: acesso à malha viária" :
                                                           "Células: tempo a pé até a escola com EJA mais próxima"}));
                        leg.appendChild(el("div", {classe: "leg-sub", texto: EJA.contexto(o, false, true) +
                                                   " · demanda do " + EJA.censo(o.ano)}));
                        var ul = el("ul", {classe: "leg-classes"});
                        (acesso ? EJA.ACESSO : EJA.FAIXAS_CEL).forEach(function (f) {
                                ul.appendChild(el("li", null, [el("span", {classe: "leg-cor",
                                                                           style: "background:" + f.cor}),
                                                               el("span", {texto: f.nome})]));
                        });
                        leg.appendChild(ul);
                        leg.appendChild(el("div", {classe: "leg-nota", texto: (acesso ?
                                "Longe de via mapeada, perto de rio muda com o ano e a etapa: área rural, sem via a até 1,6 km, rede de barco a até 1 km e nenhuma escola com EJA a até 30 min a pé. Só a parte com prova de uso de barco é acesso fluvial. " : "") +
                                "Só aparecem as células povoadas no " + EJA.censo(o.ano) + "."}));
                }
                if ((P.camadas.escolas || P.camadas.semEja) && P.base.map.getZoom() >= ZOOM_MIN_ESC) {
                        var ue = el("ul", {classe: "leg-classes leg-escolas"});
                        if (P.camadas.escolas) {
                                ue.appendChild(el("li", null, [el("span", {classe: "leg-forma circulo",
                                                                           style: "background:" + EJA.cores.redes.municipal}),
                                                               el("span", {texto: "Escola com EJA, rede municipal"})]));
                                ue.appendChild(el("li", null, [el("span", {classe: "leg-forma quadrado",
                                                                           style: "background:" + EJA.cores.redes.estadual}),
                                                               el("span", {texto: "Escola com EJA, rede estadual"})]));
                        }
                        if (P.camadas.semEja) {
                                ue.appendChild(el("li", null, [el("span", {classe: "leg-forma circulo vazado"}),
                                                               el("span", {texto: "Escola pública sem EJA (círculo: municipal; quadrado: estadual)"})]));
                        }
                        leg.appendChild(ue);
                }
                if (m.nota && !comCel) {
                        leg.appendChild(el("div", {classe: "leg-nota", texto: m.nota}));
                }
        }

        // As regiões imediatas na tela
        function regioesNaTela() {
                var b = P.base.map.getBounds();
                var vis = [];
                for (var k = 0; k < IDX.codigo.length; k++) {
                        if (IDX.leste[k] >= b.getWest() && IDX.oeste[k] <= b.getEast() &&
                            IDX.norte[k] >= b.getSouth() && IDX.sul[k] <= b.getNorth()) {
                                vis.push(k);
                        }
                }
                return vis;
        }
        function celulasVisiveis() {
                if (!P || P.base.map.getZoom() < ZOOM_MIN_CEL) {
                        return false;
                }
                var vis = regioesNaTela();
                var soma = 0;
                vis.forEach(function (k) {
                        soma += IDX.n[k];
                });
                return soma <= CEL_MAX && vis.length <= REGIOES_MAX;
        }
        // Carrega as regiões que faltam e redesenha as telas
        function atualizarCelulas() {
                // Ao entrar ou sair do modo de células (zoom), repinta tudo
                if ((P.camadas.celulas && celulasVisiveis()) !== P.modoCel) {
                        pintar();
                        return;
                }
                legenda();
                var quer = P.camadas.celulas || P.camadas.escolas || P.camadas.semEja;
                if (!quer) {
                        estado("");
                        P.telaCel.redesenhar();
                        P.telaEsc.redesenhar();
                        return;
                }
                var z = P.base.map.getZoom();
                var vis = regioesNaTela();
                if (!celulasVisiveis()) {
                        estado("Aproxime o mapa (zoom) para ver os hexágonos e as escolas: eles aparecem quando há poucas regiões imediatas na tela.");
                        P.telaCel.redesenhar();
                        P.telaEsc.redesenhar();
                        return;
                }
                var faltam = vis.filter(function (k) {
                        return !P.regioes[IDX.codigo[k]];
                });
                faltam.forEach(function (k) {
                        var cod = IDX.codigo[k];
                        P.regioes[cod] = {estado: "carregando"};
                        P.regioes[cod].script = EJA.carregar("dados/celulas/" + cod + ".js", function () {
                                preparar(EJA.celulas[cod]);
                                P.regioes[cod].estado = "pronta";
                                atualizarCelulas();
                        }, function () {
                                P.regioes[cod].estado = "erro";
                                estado("Não foi possível abrir o arquivo dados/celulas/" + cod + ".js.");
                        });
                });
                var carregando = Object.keys(P.regioes).filter(function (c) {
                        return P.regioes[c].estado === "carregando";
                }).length;
                var agora = Date.now();
                vis.forEach(function (k) {
                        if (P.regioes[IDX.codigo[k]]) {
                                P.regioes[IDX.codigo[k]].uso = agora;
                        }
                });
                // Guarda no máximo 60 regiões; descarta as usadas há mais tempo
                var prontas = Object.keys(P.regioes).filter(function (c) {
                        return P.regioes[c].estado === "pronta";
                });
                if (prontas.length > 60) {
                        prontas.sort(function (a, b) {
                                return P.regioes[a].uso - P.regioes[b].uso;
                        }).slice(0, prontas.length - 60).forEach(function (c) {
                                if (P.regioes[c].script) {
                                        P.regioes[c].script.remove();
                                }
                                delete EJA.celulas[c];
                                delete P.regioes[c];
                        });
                }
                if (carregando) {
                        estado("Carregando os hexágonos de " + carregando +
                               (carregando === 1 ? " região imediata..." : " regiões imediatas..."));
                } else {
                        var nCel = 0;
                        vis.forEach(function (k) {
                                nCel += IDX.n[k];
                        });
                        var txt = [];
                        if (P.camadas.celulas) {
                                txt.push(EJA.fmt.n(nCel) + " hexágonos de origem (2010 e 2022) em " + vis.length +
                                         (vis.length === 1 ? " região imediata" : " regiões imediatas"));
                        }
                        if ((P.camadas.escolas || P.camadas.semEja) && z < ZOOM_MIN_ESC) {
                                txt.push("aproxime mais o mapa para ver as escolas");
                        }
                        estado(txt.length ? txt.join("; ") + ". Passe o mouse sobre um hexágono ou uma escola para ver os números." : "");
                }
                P.telaCel.redesenhar();
                P.telaEsc.redesenhar();
        }

        function regioesProntas() {
                return regioesNaTela().map(function (k) {
                        return EJA.celulas[IDX.codigo[k]];
                }).filter(function (r) {
                        return r && r.pronta;
                });
        }

        function desenharCelulas(ctx, v) {
                P.visCel = null;
                if (!P.camadas.celulas || !celulasVisiveis()) {
                        return;
                }
                var etapa = EJA.estado.etapa;
                var ano = EJA.estado.ano;
                var cores = (P.modo === "acesso" ? EJA.ACESSO : EJA.FAIXAS_CEL).map(function (f) {
                        return f.cor;
                });
                var regs = regioesProntas();
                var total = 0;
                regs.forEach(function (r) {
                        total += r.cel.f.length;
                });
                var vx = new Float32Array(total);
                var vy = new Float32Array(total);
                var vs = new Float32Array(total);
                var vr = new Int32Array(total);
                var vk = new Int32Array(total);
                var vc = new Uint8Array(total);
                var n = 0;
                regs.forEach(function (r, ri) {
                        var cat = categorias(r, etapa, ano, P.modo);
                        for (var k = 0; k < r.mx.length; k++) {
                                if (cat[k] === 255) {
                                        continue;
                                }
                                var s = Math.max(1.2, r.lado[k] * v.escala);
                                var px = r.mx[k] * v.escala - v.ox;
                                var py = r.my[k] * v.escala - v.oy;
                                if (px + s < 0 || py + s < 0 || px - s > v.w || py - s > v.h) {
                                        continue;
                                }
                                vx[n] = px;
                                vy[n] = py;
                                vs[n] = s;
                                vr[n] = ri;
                                vk[n] = k;
                                vc[n] = cat[k];
                                n += 1;
                        }
                });
                // Uma passada por cor, num só caminho: o hexágono com 4 pixels
                // ou mais de largura vai pelos seis vértices; o menor, como um
                // quadrado da mesma largura (de longe, a forma não se vê)
                ctx.globalAlpha = 0.92;
                cores.forEach(function (cor, c) {
                        ctx.fillStyle = cor;
                        ctx.beginPath();
                        for (var j = 0; j < n; j++) {
                                if (vc[j] !== c) {
                                        continue;
                                }
                                if (vs[j] < 4) {
                                        ctx.rect(vx[j] - vs[j] / 2, vy[j] - vs[j] / 2, vs[j], vs[j]);
                                        continue;
                                }
                                var r = regs[vr[j]];
                                var b = 6 * vk[j];
                                ctx.moveTo(r.vx[b] * v.escala - v.ox, r.vy[b] * v.escala - v.oy);
                                for (var i = 1; i < 6; i++) {
                                        ctx.lineTo(r.vx[b + i] * v.escala - v.ox, r.vy[b + i] * v.escala - v.oy);
                                }
                                ctx.closePath();
                        }
                        ctx.fill();
                });
                ctx.globalAlpha = 1;
                P.visCel = {n: n, x: vx, y: vy, s: vs, r: vr, k: vk, regs: regs};
        }

        function desenharEscolas(ctx, v) {
                P.visEsc = null;
                if (!(P.camadas.escolas || P.camadas.semEja) || !celulasVisiveis() ||
                    v.zoom < ZOOM_MIN_ESC) {
                        return;
                }
                var bit = {total: 2, fund: 4, medio: 8}[EJA.estado.etapa];
                var ano = EJA.estado.ano;
                var raio = v.zoom >= 13 ? 6 : (v.zoom >= 11 ? 5 : 4);
                var regs = regioesProntas();
                var lista = [];
                // Primeiro as escolas sem EJA (por baixo), depois as com EJA
                [false, true].forEach(function (comEja) {
                        if ((comEja && !P.camadas.escolas) || (!comEja && !P.camadas.semEja)) {
                                return;
                        }
                        regs.forEach(function (r, ri) {
                                var e = r.esc;
                                var cods = e["c" + ano];
                                for (var k = 0; k < e.cod.length; k++) {
                                        var c = cods[k] || 0;
                                        var tem = (c & bit) !== 0;
                                        if (comEja ? !tem : (tem || (c & 1) === 0)) {
                                                continue;
                                        }
                                        var px = r.ex[k] * v.escala - v.ox;
                                        var py = r.ey[k] * v.escala - v.oy;
                                        if (px < -10 || py < -10 || px > v.w + 10 || py > v.h + 10) {
                                                continue;
                                        }
                                        var mun = e.rede[k] === 1;
                                        var cor = comEja ? (mun ? EJA.cores.redes.municipal : EJA.cores.redes.estadual) :
                                                "#5c5c5c";
                                        forma(ctx, px, py, comEja ? raio : raio - 1, mun, comEja, cor);
                                        lista.push({x: px, y: py, r: r, k: k});
                                }
                        });
                });
                P.visEsc = lista;
        }

        // A dica do mapa: escola, senão célula, senão o polígono
        function passarMouse(ev) {
                var p = ev.containerPoint;
                var oe = ev.originalEvent;
                var esc = null;
                if (P.visEsc) {
                        var melhor = 9;
                        for (var j = P.visEsc.length - 1; j >= 0; j--) {
                                var d = Math.abs(P.visEsc[j].x - p.x) + Math.abs(P.visEsc[j].y - p.y);
                                if (d < melhor) {
                                        melhor = d;
                                        esc = P.visEsc[j];
                                }
                        }
                }
                if (esc) {
                        EJA.dica.mostrar(dicaEscola(esc.r, esc.k), oe.clientX, oe.clientY);
                        return;
                }
                var V = P.visCel;
                // O hexágono de centro mais perto do mouse, a até meia largura
                // dele (ou 3 pixels, se é pequeno)
                if (V) {
                        var achou = -1;
                        var menor = Infinity;
                        for (var i = 0; i < V.n; i++) {
                                var h = Math.max(V.s[i] / 2, 3);
                                var d2 = (V.x[i] - p.x) * (V.x[i] - p.x) + (V.y[i] - p.y) * (V.y[i] - p.y);
                                if (d2 <= h * h && d2 < menor) {
                                        menor = d2;
                                        achou = i;
                                }
                        }
                        if (achou >= 0) {
                                EJA.dica.mostrar(dicaCelula(V.regs[V.r[achou]], V.k[achou]), oe.clientX, oe.clientY);
                                return;
                        }
                }
                if (P.sob) {
                        var l = M.lugarDe(P.nivel, P.sob);
                        if (l) {
                                EJA.dica.mostrar(dicaLugar(l), oe.clientX, oe.clientY);
                                return;
                        }
                }
                EJA.dica.esconder();
        }
        function dicaLugar(l) {
                var o = {ano: EJA.estado.ano, etapa: EJA.estado.etapa, situacao: EJA.estado.situacao};
                var m = EJA.MEDIDAS[P.medida];
                var linhas = [{valor: EJA.formatar(P.medida, EJA.valor(l.i, P.medida, o)), rotulo: m.nome,
                               forte: true}];
                if (P.medida !== "demanda") {
                        linhas.push({valor: EJA.fmt.n(EJA.v(l.i, "demanda", o)), rotulo: "demanda potencial (" +
                                     EJA.rotulos.etapaCurta[o.etapa] + ", " + EJA.censo(o.ano) + ")"});
                }
                return {titulo: EJA.nomeLongo(l), linhas: linhas, nota: "Clique para ver os números do lugar."};
        }
        // A dica de uma célula, no ano e na etapa escolhidos
        function dicaCelula(r, k) {
                var c = r.cel;
                var f = c.f[k];
                var et = EJA.estado.etapa;
                var ano = EJA.estado.ano;
                var a10 = ano === 2010;
                var t = c["t_" + et + "_" + ano][k];
                var tem = t !== undefined && t !== null;
                var fora = (f & 32) !== 0;
                var rio = (f & 64) !== 0;
                var semVia = (f & 128) !== 0;
                var flu = fluvial(f, ano, t);
                var linhas = [];
                linhas.push({valor: tem ? t + " min" : "mais de 120 min ou sem caminho",
                             rotulo: "a pé até a escola com EJA mais próxima (" + ano + ", " +
                                     EJA.rotulos.etapaCurta[et] + ")", forte: true});
                if (flu && (f & 256)) {
                        linhas.push({valor: "Acesso fluvial", cor: EJA.ACESSO[2].cor, forma: "rect",
                                     rotulo: "(com prova de uso de barco; sem via a até 1,6 km, rede de barco a até 1 km)"});
                } else if (flu) {
                        linhas.push({valor: "Longe de via mapeada, perto de rio", cor: EJA.ACESSO[3].cor, forma: "rect",
                                     rotulo: "(sem prova de uso de barco; sem via a até 1,6 km, rede de barco a até 1 km)"});
                } else if (fora) {
                        linhas.push({valor: "Fora da malha viária", cor: EJA.ACESSO[1].cor, forma: "rect",
                                     rotulo: "(tempo pela superfície de atrito)"});
                } else {
                        linhas.push({valor: "Na malha viária", cor: EJA.ACESSO[0].cor, forma: "rect",
                                     rotulo: "(via a até 100 m)"});
                }
                if (semVia && rio) {
                        var km = c[a10 ? "k10" : (ano === 2022 ? "k22" : "k25")][k];
                        linhas.push(km === undefined || km === null ?
                                {valor: "sem porto", rotulo: "alcançável pela rede de barco (porto: ponto da rede a até 30 min a pé de escola com EJA; o caminho não passa por barragem)"} :
                                {valor: EJA.fmt.km(km / 10), rotulo: "pela rede de barco até o porto mais próximo (ponto da rede a até 30 min a pé de escola com EJA)"});
                } else if (rio && !semVia && rural(f, ano) && !(tem && t <= 30)) {
                        linhas.push({valor: "", rotulo: "Rio navegável a até 1 km: comunidade ribeirinha na malha viária, com o tempo do caminho por terra."});
                }
                var dt = (c[a10 ? "d10" : "d22"][k] || 0) / 10;
                var df = (c[a10 ? "f10" : "f22"][k] || 0) / 10;
                linhas.push({valor: EJA.fmt.dec(dt, 1), rotulo: "pessoas de demanda potencial no " + EJA.censo(ano) +
                             " (fundamental " + EJA.fmt.dec(df, 1) + "; médio " +
                             EJA.fmt.dec(Math.max(0, dt - df), 1) + ")"});
                var outros = EJA.ANOS.map(function (a) {
                        if (!povoada(f, a)) {
                                return a + ": não povoada";
                        }
                        var ta = c["t_" + et + "_" + a][k];
                        return a + ": " + (ta === undefined || ta === null ? "mais de 120" : ta) + " min";
                }).join(" · ");
                return {
                        titulo: "Hexágono de " + ((f & 1) ? "resolução 9 (lado de cerca de 200 m)" :
                                                   "resolução 10 (lado de cerca de 76 m)") + ", área " +
                                (rural(f, ano) ? "rural" : "urbana") + " · " + r.mun.nome[c.m[k]],
                        linhas: linhas,
                        nota: "Tempo por ano: " + outros + ". A demanda do hexágono é estimada: a da área de ponderação repartida pelas características dos setores censitários."
                };
        }
        function dicaEscola(r, k) {
                var e = r.esc;
                var ano = EJA.estado.ano;
                var mun = e.rede[k] === 1;
                var c = e["c" + ano][k] || 0;
                var etapas = [];
                if (c & 4) {
                        etapas.push("ensino fundamental");
                }
                if (c & 8) {
                        etapas.push("ensino médio");
                }
                var linhas = [{valor: mun ? "Rede municipal" : "Rede estadual", rotulo: "",
                               cor: mun ? EJA.cores.redes.municipal : EJA.cores.redes.estadual,
                               forma: mun ? "ponto" : "rect"}];
                linhas.push({valor: (c & 2) ? "Com EJA em " + ano : "Sem EJA em " + ano,
                             rotulo: (c & 2) ? (etapas.length ? "(" + etapas.join(" e ") + ")" : "") :
                                     ((c & 1) ? "(escola pública)" : "(não estava em atividade)"),
                             forte: true});
                var mats = EJA.ANOS.map(function (a) {
                        var x = e["m" + a][k];
                        return a + ": " + (x === undefined || x === null ? "0" : EJA.fmt.n(x));
                }).join(" · ");
                linhas.push({valor: "", rotulo: "Matrículas de EJA (presencial, semipresencial ou a distância): " + mats});
                if (e.prox[k] !== undefined && e.prox[k] !== null && (c & 2) &&
                    ano === EJA.ANOS[EJA.ANOS.length - 1]) {
                        linhas.push({valor: EJA.fmt.n(e.prox[k]),
                                     rotulo: "pessoas de demanda a até 30 min têm nela a escola com EJA mais próxima"});
                }
                if (e.longe[k] !== undefined && e.longe[k] !== null && e.longe[k] > 0 && !(c & 2)) {
                        linhas.push({valor: EJA.fmt.n(e.longe[k]),
                                     rotulo: "pessoas longe da EJA (a mais de 30 min) têm nela a escola pública mais próxima (2025)"});
                }
                if (e.prec[k] === 1) {
                        linhas.push({valor: "", rotulo: "Localização aproximada (pelo CEP, pela localidade ou pelo município): o tempo até ela é menos preciso."});
                }
                return {
                        titulo: e.nome[k] || "Escola sem nome no Censo Escolar 2025",
                        linhas: linhas,
                        nota: "Código Inep " + e.cod[k] + " · " + r.mun.nome[e.m[k]]
                };
        }

        // O painel ao lado do mapa: o lugar clicado
        function infoInicial() {
                var a = EJA.limpar(EJA.$("mapa-info"));
                a.appendChild(el("h2", {texto: "Escolha um lugar"}));
                a.appendChild(el("p", {texto: "Clique num lugar do mapa para ver os números ao lado, ou busque pelo nome:"}));
                a.appendChild(EJA.busca(function (l) {
                        focar(l);
                }, "Buscar e aproximar"));
                a.appendChild(el("p", {classe: "nota", texto: "Com o mapa aproximado, marque as camadas para ver os hexágonos de origem, coloridos pelo tempo a pé até a escola com EJA mais próxima ou pelo acesso à malha viária, e as escolas."}));
        }
        // O realce do lugar escolhido: o contorno dele (município, região
        // imediata, UF), os das UFs da grande região ou do Brasil, ou os dos
        // municípios da concentração urbana
        function selecionar(l, aproximar) {
                P.selecionado = l;
                if (P.realce) {
                        P.base.map.removeLayer(P.realce);
                        P.realce = null;
                }
                var tipo = {"Município": "mun", "Região imediata": "imed", "UF": "uf"}[l.nivel];
                var camadas = [];
                function realcar(t, cods, peso) {
                        M.contornos(t).forEach(function (f) {
                                if (cods.indexOf(f.cod) >= 0) {
                                        camadas.push(L.polygon(f.ll, {renderer: P.base.rContorno, interactive: false,
                                                                      fill: false, color: "#1e1e1e", weight: peso}));
                                }
                        });
                }
                if (tipo) {
                        realcar(tipo, [l.codigo], 2.6);
                } else if (l.nivel === "Unidade") {
                        realcar("mun", EJA.lugares.filter(function (x) {
                                return x.nivel === "Município" && x.cu === l.codigo;
                        }).map(function (x) {
                                return x.codigo;
                        }), 1.6);
                } else {
                        realcar("uf", EJA.dados.meta.ufs.filter(function (u) {
                                return l.nivel === "Brasil" || EJA.dados.meta.regiao_uf[u] === l.codigo;
                        }), 2.6);
                }
                if (camadas.length) {
                        P.realce = L.featureGroup(camadas).addTo(P.base.map);
                        if (aproximar) {
                                P.base.map.fitBounds(P.realce.getBounds(), {padding: [30, 30], maxZoom: 11});
                        }
                }
                mostrarInfo(l);
        }
        function focar(l) {
                selecionar(l, true);
        }
        function mostrarInfo(l) {
                var o = {ano: EJA.estado.ano, etapa: EJA.estado.etapa, situacao: EJA.estado.situacao};
                var a = EJA.limpar(EJA.$("mapa-info"));
                var m = EJA.MEDIDAS[P.medida];
                a.appendChild(el("h2", {texto: l.nome}));
                a.appendChild(el("p", {classe: "info-nivel", texto: EJA.rotulos.nivel[l.nivel] +
                                       (EJA.semUf(l) ? "" : " · " + l.uf)}));
                a.appendChild(el("p", {classe: "info-contexto", texto: EJA.contextoMedida(P.medida, o)}));
                a.appendChild(el("div", {classe: "info-destaque"}, [
                        el("span", {classe: "info-valor", texto: EJA.formatar(P.medida, EJA.valor(l.i, P.medida, o))}),
                        el("span", {classe: "info-rotulo", texto: m.nome})
                ]));
                // O recorte dos números abaixo, quando não é o da medida
                if (EJA.contexto(o) !== EJA.contextoMedida(P.medida, o)) {
                        a.appendChild(el("p", {classe: "info-contexto", texto: EJA.contexto(o)}));
                }
                var dl = el("dl", {classe: "info-lista"});
                function item(rot, val) {
                        dl.appendChild(el("dt", {texto: rot}));
                        dl.appendChild(el("dd", {texto: val}));
                }
                item("Demanda potencial (" + EJA.censo(o.ano) + ")", EJA.fmt.n(EJA.v(l.i, "demanda", o)));
                item("A até 30 min de escola com EJA (toda a demanda)",
                     EJA.fmt.pct(EJA.v(l.i, "p_ate30", o), 0));
                item("Tempo mediano", EJA.fmt.min(EJA.tempoMediano(l.i, o)));
                item("Fora da malha viária", EJA.fmt.pct(EJA.v(l.i, "p_fora_malha", o), 1));
                item("Escolas com EJA em " + o.ano, EJA.fmt.n(EJA.of(l.i, "n_esc_eja", o)));
                item("Taxa de atendimento (" + o.ano + ")", EJA.fmt.pct(EJA.of(l.i, "taxa", o), 1));
                a.appendChild(dl);
                a.appendChild(el("p", {classe: "info-sub", texto: "Decomposição a 30 minutos (toda a demanda)"}));
                var partes = EJA.DECOMP.map(function (d) {
                        return {valor: EJA.v(l.i, d.chave, o), cor: d.cor, nome: d.nome};
                });
                a.appendChild(EJA.graf.barraFina(partes, partes.map(function (p) {
                        return p.nome + " " + EJA.fmt.pct(p.valor, 0);
                }).join("; ")));
                var ul = el("ul", {classe: "info-decomp"});
                partes.forEach(function (p) {
                        ul.appendChild(el("li", null, [el("span", {classe: "leg-cor", style: "background:" + p.cor}),
                                                       el("span", {texto: p.nome}),
                                                       el("span", {classe: "num", texto: EJA.fmt.pct(p.valor, 0)})]));
                });
                a.appendChild(ul);
                var acoes = el("div", {classe: "acoes"});
                acoes.appendChild(el("a", {classe: "botao", href: EJA.endereco(l), texto: "Abrir o painel do lugar"}));
                var bz = el("button", {type: "button", classe: "botao secundario", texto: "Aproximar"});
                bz.addEventListener("click", function () {
                        selecionar(l, true);
                });
                acoes.appendChild(bz);
                var bl = el("button", {type: "button", classe: "botao secundario", texto: "Outro lugar"});
                bl.addEventListener("click", function () {
                        P.selecionado = null;
                        if (P.realce) {
                                P.base.map.removeLayer(P.realce);
                                P.realce = null;
                        }
                        infoInicial();
                });
                acoes.appendChild(bl);
                a.appendChild(acoes);
        }

        EJA.paginas.mapa = {
                mostrar: function () {
                        if (!P) {
                                iniciarMapa();
                        } else {
                                P.base.map.invalidateSize();
                                // Os filtros podem ter mudado em outra página
                                montarControles();
                                pintar();
                        }
                        if (EJA.estado.focoMapa) {
                                var l = EJA.estado.focoMapa;
                                EJA.estado.focoMapa = null;
                                setTimeout(function () {
                                        P.base.map.invalidateSize();
                                        focar(l);
                                }, 50);
                        }
                },
                redesenhar: function () {
                        if (P) {
                                P.base.map.invalidateSize();
                        }
                }
        };
        // Para testes e para outras páginas: aproximar o mapa num ponto,
        // marcar as camadas e escolher a cor das células
        M.irPara = function (lat, lon, zoom) {
                if (P) {
                        P.base.map.setView([lat, lon], zoom);
                }
        };
        M.marcarCamadas = function (cel, esc, sem, modo) {
                if (!P) {
                        return;
                }
                P.camadas = {celulas: !!cel, escolas: !!esc, semEja: !!sem};
                if (modo) {
                        P.modo = modo;
                }
                montarControles();
                pintar();
        };

        // 6. Mapa da página inicial -------------------------------------------
        // Os municípios pela proporção da demanda a até 30 minutos de escola
        // com EJA no ano mais recente; o clique abre o painel do município
        M.mapaInicio = function (container, legendaAlvo) {
                var base = M.criar(container);
                var sob = null;
                var ano = EJA.ANOS[EJA.ANOS.length - 1];
                var o = {ano: ano, etapa: "total", situacao: "Total"};
                var coro = M.coropletico(base, "mun", {
                        passar: function (cod) {
                                sob = cod;
                        },
                        sair: function (cod) {
                                if (sob === cod) {
                                        sob = null;
                                }
                        },
                        clicar: function (cod) {
                                var l = M.lugarDe("mun", cod);
                                if (l) {
                                        location.hash = EJA.endereco(l);
                                }
                        }
                });
                coro.grupo.addTo(base.map);
                var pintura = M.pintar(coro, "p_ate30", o, 1);
                base.map.on("mousemove", function (ev) {
                        var l = sob ? M.lugarDe("mun", sob) : null;
                        if (!l) {
                                EJA.dica.esconder();
                                return;
                        }
                        EJA.dica.mostrar({
                                titulo: EJA.nomeLongo(l),
                                linhas: [{valor: EJA.fmt.pct(EJA.v(l.i, "p_ate30", o), 0),
                                          rotulo: "da demanda potencial a até 30 min de escola com EJA (" + ano + ")",
                                          forte: true},
                                         {valor: EJA.fmt.n(EJA.v(l.i, "demanda", o)),
                                          rotulo: "demanda potencial (Censo 2022)"}],
                                nota: "Clique para abrir o painel do município."
                        }, ev.originalEvent.clientX, ev.originalEvent.clientY);
                });
                base.map.on("mouseout", function () {
                        EJA.dica.esconder();
                });
                EJA.limpar(legendaAlvo);
                M.legendaClasses(legendaAlvo, "Demanda potencial a até 30 min a pé de escola com EJA, " + ano,
                                 "Municípios; base: toda a demanda potencial (Censo 2022)", pintura, "municípios");
                return base;
        };
})();
