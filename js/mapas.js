/* =============================================================================
   mapas.js

   Os mapas do site, com a biblioteca Leaflet (pasta lib/, sem internet):

     M.municipios   os municípios pintados por uma medida (página inicial e
                    página dos rios)
     M.explorar     o mapa de explorar: o Brasil por município e, de
                    perto, por hexágono (página "Explorar o mapa")
     M.hexagonos    os hexágonos de um município, pelo tempo a pé até a
                    escola com EJA ou pela distância pelo rio até o porto, e
                    as escolas (página do município e página dos rios)

   Todos os mapas abrem prontos para usar: arrastar, aproximar com os dedos,
   com os botões + e − ou com dois cliques. A roda do mouse só aproxima
   depois de um clique no mapa (antes, ela rola a página) e deixa de
   aproximar quando o mouse sai dele. O botão embaixo do mapa volta ao
   enquadramento inicial. O toque num município ou num hexágono escreve o
   número embaixo do mapa.

   Os contornos (dados/geo.js) e os hexágonos (dados/celulas/<região>.js) são
   arquivos pesados: só são pedidos quando o mapa chega perto da tela.

   Mapa de fundo: todo mapa tem, no canto, a escolha entre nenhum, ruas e
   satélite (com os nomes de lugares e vias), em blocos da Esri pedidos pela
   internet. Com fundo, os dados ficam translúcidos, para deixar ver as ruas
   e os rios. Sem internet, o fundo não aparece e o mapa funciona igual.

   Formato dos dados (script 10_site.R): os contornos vêm em décimos de
   milésimo de grau, cada ponto como a diferença do anterior; o centro de
   cada hexágono, em milionésimos de grau, também como diferença; os seis
   vértices, como um molde somado ao centro.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var el = EJA.el;
        var M = EJA.mapas = {};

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
        // tipo: "mun" (municípios) ou "uf". Devolve [{cod, ll}]
        M.contornos = function (tipo) {
                if (!cacheGeo[tipo]) {
                        var g = EJA.geo[tipo];
                        cacheGeo[tipo] = g.cod.map(function (c, k) {
                                return {cod: String(c), ll: decodificar(g.g[k])};
                        });
                }
                return cacheGeo[tipo];
        };
        // Pede os contornos e chama pronto()
        M.comContornos = function (pronto, erro) {
                EJA.carregar("dados/geo.js", pronto, erro);
        };

        // 2. A moldura comum: mapa travado, botão de explorar, texto e legenda --
        // Monta, dentro de alvo:
        //   .mapa-moldura > .mapa (o Leaflet) + aviso de carga
        //   .mapa-barra   (o botão "Mover e aproximar", embaixo do mapa, para
        //                 não cobrir nenhum lugar)
        //   .mapa-info    (o que foi tocado; lido pelo leitor de tela)
        //   .mapa-legenda
        function moldura(alvo, rotulo) {
                EJA.limpar(alvo);
                var m = {};
                m.mapa = el("div", {classe: "mapa", role: "region", "aria-label": rotulo});
                m.aviso = el("p", {classe: "mapa-aviso", texto: "Carregando o mapa…"});
                m.botao = el("button", {type: "button", classe: "mapa-explorar",
                                       "aria-pressed": "false", hidden: true}, [
                        el("span", {classe: "mapa-explorar-icone", "aria-hidden": "true"}),
                        el("span", {classe: "mapa-explorar-texto", texto: "Mover e aproximar o mapa"})
                ]);
                m.moldura = el("div", {classe: "mapa-moldura"}, [m.mapa, m.aviso]);
                m.barra = el("div", {classe: "mapa-barra"}, m.botao);
                m.info = el("div", {classe: "mapa-info", "aria-live": "polite"});
                m.legenda = el("div", {classe: "mapa-legenda"});
                m.bloco = el("div", {classe: "mapa-bloco"}, [m.moldura, m.barra, m.info, m.legenda]);
                alvo.appendChild(m.bloco);
                return m;
        }
        // O mapa de fundo (Esri): a escolha no canto de cima, à direita;
        // padrao é "Ruas", "Satélite" ou nada (sem fundo)
        function blocosEsri(servico) {
                return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/" +
                                   servico + "/MapServer/tile/{z}/{y}/{x}",
                                   {maxZoom: 19, maxNativeZoom: 18,
                                    attribution: "Fundo: Esri, Maxar, Earthstar Geographics, HERE, " +
                                                 "Garmin, OpenStreetMap e colaboradores"});
        }
        var NOME_SEM = "Sem mapa de fundo";
        M.fundo = function (map, padrao) {
                var fundos = {};
                fundos[NOME_SEM] = L.layerGroup();
                fundos.Ruas = blocosEsri("World_Street_Map");
                fundos["Satélite"] = L.layerGroup([
                        blocosEsri("World_Imagery"),
                        blocosEsri("Reference/World_Transportation"),
                        blocosEsri("Reference/World_Boundaries_and_Places")
                ]);
                var dados = map.getPane("overlayPane");
                // A régua da opacidade dos dados: só aparece com fundo
                var regua = el("input", {type: "range", min: "20", max: "100", step: "5", value: "75",
                                         "aria-label": "Opacidade das cores do mapa"});
                var caixa = el("div", {classe: "leaflet-bar mapa-opacidade"}, [
                        el("label", {texto: "Cores do mapa"}), regua
                ]);
                L.DomEvent.disableClickPropagation(caixa);
                L.DomEvent.disableScrollPropagation(caixa);
                var controle = L.control({position: "topleft"});
                controle.onAdd = function () {
                        return caixa;
                };
                function translucido(nome) {
                        var com = nome !== NOME_SEM;
                        caixa.hidden = !com;
                        dados.style.opacity = com ? String(regua.value / 100) : "";
                }
                regua.addEventListener("input", function () {
                        dados.style.opacity = String(regua.value / 100);
                });
                map.on("baselayerchange", function (ev) {
                        translucido(ev.name);
                });
                var ini = fundos[padrao] ? padrao : NOME_SEM;
                fundos[ini].addTo(map);
                translucido(ini);
                L.control.layers(fundos, null, {position: "topleft"}).addTo(map);
                controle.addTo(map);
                L.control.attribution({prefix: false, position: "bottomright"}).addTo(map);
        };
        // O balão no mapa, com o mesmo texto que vai para baixo dele (o
        // número do município, do hexágono ou da escola tocada); some quando
        // o toque não acha nada
        function balao(map, latlng, origem) {
                if (!map || !latlng || !origem || !origem.firstChild ||
                    origem.querySelector(".mapa-convite")) {
                        if (map) {
                                map.closePopup();
                        }
                        return;
                }
                L.popup({maxWidth: 280, minWidth: 160, className: "mapa-balao", autoPanPaddingTopLeft: [12, 72], autoPanPaddingBottomRight: [12, 12]})
                        .setLatLng(latlng).setContent(origem.cloneNode(true)).openOn(map);
        }
        // O mapa do Leaflet, travado: sem arrastar, sem zoom, sem teclado
        function criarMapa(no, opc) {
                var map = L.map(no, {
                        preferCanvas: true,
                        zoomControl: false,
                        attributionControl: false,
                        zoomSnap: 0.25,
                        zoomDelta: 1,
                        minZoom: opc.minZoom || 3,
                        maxZoom: opc.maxZoom || 12,
                        dragging: false,
                        touchZoom: false,
                        scrollWheelZoom: false,
                        doubleClickZoom: false,
                        boxZoom: false,
                        keyboard: false,
                        tap: false
                });
                M.fundo(map, opc.fundo);
                return map;
        }
        // Solta o mapa: arrastar, aproximar com os dedos, com os botões e
        // com dois cliques; a roda do mouse só depois de um clique no mapa.
        // O botão embaixo volta ao enquadramento inicial
        function ligarTrava(m, map, enquadrar) {
                ["dragging", "touchZoom", "doubleClickZoom", "keyboard"].forEach(function (h) {
                        if (map[h]) {
                                map[h].enable();
                        }
                });
                // Os botões + e − em cima de tudo no canto (o fundo e a
                // régua vieram antes)
                var z = L.control.zoom({position: "topleft", zoomInTitle: "Aproximar",
                                        zoomOutTitle: "Afastar"}).addTo(map);
                var canto = z.getContainer().parentNode;
                canto.insertBefore(z.getContainer(), canto.firstChild);
                map.on("click", function () {
                        map.scrollWheelZoom.enable();
                });
                map.getContainer().addEventListener("mouseleave", function () {
                        map.scrollWheelZoom.disable();
                });
                // O gesto de pinça no touchpad chega como roda com a tecla
                // Ctrl: sem isto, o navegador aproxima a página inteira
                map.getContainer().addEventListener("wheel", function (ev) {
                        if (!ev.ctrlKey || map.scrollWheelZoom.enabled()) {
                                return;
                        }
                        ev.preventDefault();
                        var ponto = map.mouseEventToContainerPoint(ev);
                        map.setZoomAround(ponto, map.getZoom() - ev.deltaY * 0.02, {animate: false});
                }, {passive: false});
                m.botao.querySelector(".mapa-explorar-texto").textContent = "Voltar ao mapa inteiro";
                m.botao.hidden = false;
                m.botao.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        enquadrar();
                });
        }
        // Uma legenda de faixas: o título e uma fita de cores com o rótulo
        // embaixo de cada uma. extra: [{nome, cor, forma}] (itens à parte)
        function legendaFaixas(alvo, titulo, cores, rotulos, extra) {
                EJA.limpar(alvo);
                alvo.appendChild(el("p", {classe: "legenda-titulo", texto: titulo}));
                alvo.appendChild(el("ol", {classe: "fita"}, cores.map(function (c, k) {
                        return el("li", null, [
                                el("span", {classe: "fita-cor", style: "background:" + c,
                                            "aria-hidden": "true"}),
                                el("span", {classe: "fita-rotulo", texto: rotulos[k]})
                        ]);
                })));
                if (extra && extra.length) {
                        alvo.appendChild(EJA.graficos.legenda(extra, "legenda-mapa"));
                }
        }

        // 3. Os municípios pintados por uma medida -----------------------------
        // opc: {rotulo, valor(i) -> número ou null, limites: [...] (os cortes
        //       entre as classes), cores: [...], rotulos: [...], corVazia,
        //       tituloLegenda, uf: [siglas] (enquadra só estas UFs),
        //       info(lugar, valor) -> elemento (o texto embaixo do mapa),
        //       dica(lugar, valor) -> conteúdo da dica, convite,
        //       filtro(lugar) -> verdadeiro para os municípios que entram
        //       (os outros ficam apagados, só como fundo, e o mapa enquadra
        //       os que entram), classe (da moldura), sobre (um elemento que
        //       fica por cima do mapa, no canto de cima: os botões do ano; o
        //       enquadramento deixa a altura dele livre), noInfo e noLegenda
        //       (elementos de fora da moldura onde escrever o texto do toque
        //       e a legenda; sem eles, ficam embaixo do mapa)}
        // Devolve {pintar(), pronto}
        M.municipios = function (alvo, opc) {
                var m = moldura(alvo, opc.rotulo);
                if (opc.classe) {
                        m.bloco.classList.add(opc.classe);
                }
                if (opc.sobre) {
                        m.moldura.appendChild(el("div", {classe: "mapa-sobre"}, opc.sobre));
                }
                if (opc.noInfo) {
                        m.info.remove();
                        m.info = opc.noInfo;
                }
                if (opc.noLegenda) {
                        m.legenda.remove();
                        m.legenda = opc.noLegenda;
                }
                var obj = {pronto: false};
                var camadas = [];
                var realce = null;
                var escolhido = null;
                function classe(v) {
                        if (v === null || v === undefined) {
                                return -1;
                        }
                        var k = 0;
                        while (k < opc.limites.length && v >= opc.limites[k]) {
                                k += 1;
                        }
                        return k;
                }
                function cor(v) {
                        var k = classe(v);
                        if (k < 0 || (opc.corVazia && !(v > 0))) {
                                return opc.corVazia || "#e9e6e1";
                        }
                        return opc.cores[k];
                }
                function convite() {
                        EJA.limpar(m.info).appendChild(el("p", {classe: "mapa-convite",
                                texto: opc.convite || "Toque num município para ver o número."}));
                }
                function mostrarInfo() {
                        if (!escolhido) {
                                convite();
                                return;
                        }
                        EJA.limpar(m.info).appendChild(opc.info(escolhido, opc.valor(escolhido.i)));
                }
                obj.pintar = function () {
                        if (!obj.pronto) {
                                return;
                        }
                        camadas.forEach(function (c) {
                                var f = cor(opc.valor(c.lugar.i));
                                c.pol.setStyle({fillColor: f, color: f});
                        });
                        mostrarInfo();
                        legendaFaixas(m.legenda, opc.tituloLegenda(), opc.cores, opc.rotulos,
                                      opc.corVazia ? [{nome: opc.nomeVazia, cor: opc.corVazia}] : null);
                };
                convite();
                M.comContornos(function () {
                        var map = criarMapa(m.mapa, {maxZoom: 11});
                        var pintor = L.canvas({padding: 0.3});
                        var grupoUf = [];
                        M.contornos("mun").forEach(function (f) {
                                var lugar = EJA.lugar("Município", f.cod);
                                if (!lugar) {
                                        return;
                                }
                                // Fora do estado ou da região pedida: só o fundo
                                if (opc.filtro && !opc.filtro(lugar)) {
                                        L.polygon(f.ll, {renderer: pintor, interactive: false,
                                                         fillColor: "#ebe8e3", fillOpacity: 1,
                                                         color: "#dfdbd4", weight: 0.6}).addTo(map);
                                        return;
                                }
                                var c0 = cor(opc.valor(lugar.i));
                                var pol = L.polygon(f.ll, {renderer: pintor, fillColor: c0, fillOpacity: 1,
                                                           color: c0, weight: 0.6});
                                pol.on("click", function (ev) {
                                        L.DomEvent.stopPropagation(ev);
                                        escolhido = lugar;
                                        if (realce) {
                                                realce.remove();
                                        }
                                        realce = L.polygon(f.ll, {renderer: pintor, interactive: false,
                                                                  fill: false, color: "#1e1e1e",
                                                                  weight: 2.5}).addTo(map);
                                        mostrarInfo();
                                        balao(map, ev.latlng, m.info);
                                });
                                pol.on("mouseover", function (ev) {
                                        EJA.dica.mostrar(opc.dica(lugar, opc.valor(lugar.i)),
                                                         ev.originalEvent.clientX, ev.originalEvent.clientY);
                                });
                                pol.on("mouseout", function () {
                                        EJA.dica.esconder();
                                });
                                pol.addTo(map);
                                camadas.push({lugar: lugar, pol: pol});
                                if (opc.filtro) {
                                        grupoUf.push(pol);
                                }
                        });
                        // As divisas dos estados, em branco, por cima
                        M.contornos("uf").forEach(function (f) {
                                var linha = L.polygon(f.ll, {renderer: pintor, interactive: false, fill: false,
                                                             color: "#ffffff", weight: 1.1}).addTo(map);
                                if (!opc.filtro && (!opc.uf || opc.uf.indexOf(f.cod) >= 0)) {
                                        grupoUf.push(linha);
                                }
                        });
                        var limites = L.featureGroup(grupoUf).getBounds();
                        function enquadrar() {
                                map.fitBounds(limites, {paddingTopLeft: [6, opc.sobre ? 44 : 6],
                                                        paddingBottomRight: [6, 6], animate: false});
                        }
                        enquadrar();
                        m.aviso.hidden = true;
                        ligarTrava(m, map, enquadrar);
                        obj.pronto = true;
                        obj.map = map;
                        obj.pintar();
                }, function () {
                        m.aviso.textContent = "Não foi possível carregar o mapa.";
                });
                return obj;
        };

        // 4. Os hexágonos de um município ---------------------------------------
        // Uma camada de tela (canvas) sobre o mapa, redesenhada a cada
        // movimento; durante a animação do zoom, fica escondida. A tela é
        // maior que o mapa (uma margem de 25% de cada lado), para o arrasto
        // não mostrar o vazio
        var MARGEM = 0.25;
        var CamadaTela = L.Layer.extend({
                initialize: function (desenhar) {
                        this._desenhar = desenhar;
                },
                onAdd: function (map) {
                        this._map = map;
                        this._tela = L.DomUtil.create("canvas", "camada-tela");
                        this._tela.style.pointerEvents = "none";
                        map.getPanes().overlayPane.appendChild(this._tela);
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
                        var mx = Math.round(tam.x * MARGEM);
                        var my = Math.round(tam.y * MARGEM);
                        var w = tam.x + 2 * mx;
                        var h = tam.y + 2 * my;
                        var dpr = window.devicePixelRatio || 1;
                        var t = this._tela;
                        t.width = Math.round(w * dpr);
                        t.height = Math.round(h * dpr);
                        t.style.width = w + "px";
                        t.style.height = h + "px";
                        L.DomUtil.setPosition(t, map.containerPointToLayerPoint([-mx, -my]));
                        var ctx = t.getContext("2d");
                        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                        ctx.clearRect(0, 0, w, h);
                        var z = map.getZoom();
                        var orig = map.getPixelBounds().min;
                        // escala: pixels do mundo inteiro neste zoom; ox, oy: o
                        // canto da tela nesses pixels
                        this._desenhar(ctx, {zoom: z, escala: 256 * Math.pow(2, z),
                                             ox: orig.x - mx, oy: orig.y - my, w: w, h: h,
                                             mx: mx, my: my});
                        t.style.visibility = "visible";
                }
        });

        // Latitude e longitude em Mercator (0 a 1)
        function mercX(lon) {
                return (lon + 180) / 360;
        }
        function mercY(lat) {
                var s = Math.sin(lat * Math.PI / 180);
                return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
        }
        // Uma região imediata recém-carregada: o centro e os seis vértices de
        // cada hexágono em Mercator (0 a 1), e a largura dele na mesma unidade
        function preparar(r) {
                if (r.pronta) {
                        return;
                }
                var c = r.cel;
                var mo = r.molde;
                var n = c.f.length;
                r.mx = new Float64Array(n);
                r.my = new Float64Array(n);
                r.lon = new Float64Array(n);
                r.lat = new Float64Array(n);
                r.vx = new Float64Array(6 * n);
                r.vy = new Float64Array(6 * n);
                r.lado = new Float64Array(n);
                var x = 0;
                var y = 0;
                var seq = 0;
                var resta = mo.n[0];
                for (var k = 0; k < n; k++) {
                        x += c.x[k];
                        y += c.y[k];
                        if (resta === 0) {
                                seq += 1;
                                resta = mo.n[seq];
                        }
                        resta -= 1;
                        r.lon[k] = x / 1e6;
                        r.lat[k] = y / 1e6;
                        r.mx[k] = mercX(x / 1e6);
                        r.my[k] = mercY(y / 1e6);
                        var esq = 1;
                        var dir = 0;
                        for (var i = 0; i < 6; i++) {
                                var vx = mercX((x + mo.v[12 * seq + 2 * i]) / 1e6);
                                var vy = mercY((y + mo.v[12 * seq + 2 * i + 1]) / 1e6);
                                r.vx[6 * k + i] = vx;
                                r.vy[6 * k + i] = vy;
                                esq = Math.min(esq, vx);
                                dir = Math.max(dir, vx);
                        }
                        r.lado[k] = dir - esq;
                }
                var e = r.esc;
                var ne = e.cod.length;
                r.ex = new Float64Array(ne);
                r.ey = new Float64Array(ne);
                for (var j = 0; j < ne; j++) {
                        r.ex[j] = mercX(e.x[j] / 1e5);
                        r.ey[j] = mercY(e.y[j] / 1e5);
                }
                r.pronta = true;
        }
        // O código f de cada hexágono (script 10): +2 rural no Censo 2022; +4
        // rural no Censo 2010; +8 povoado no Censo 2022; +16 povoado no Censo
        // 2010; +64 a até 1 km de rio navegável; +128 sem estrada a até
        // 1,6 km; +256 com registro de uso de barco
        function povoada(f, ano) {
                return (f & (ano === 2010 ? 16 : 8)) !== 0;
        }
        function rural(f, ano) {
                return (f & (ano === 2010 ? 4 : 2)) !== 0;
        }
        // Longe de estrada e perto de rio (a regra do script 06): no campo,
        // sem estrada a até 1,6 km, com rio a até 1 km e sem escola com EJA
        // a até 30 minutos a pé
        function pertoDeRio(f, ano, t) {
                return rural(f, ano) && (f & 128) !== 0 && (f & 64) !== 0 &&
                        !(t !== undefined && t !== null && t <= 30);
        }
        // As classes de km pelo rio até o porto
        var KM_LIMITES = [10, 25, 50, 100];
        var KM_ROTULOS = ["até 10 km", "10 a 25", "25 a 50", "50 a 100", "mais de 100"];
        // No mapa do rio: sem porto alcançável (malva média, o pior caso,
        // fora da escala), perto da escola com EJA (o verde do "perto") e
        // longe com caminho por terra (malva muito clara, neutra)
        var COR_SEM_PORTO = "#5e4e54";
        var COR_PERTO = "#536857";
        var COR_LONGE_TERRA = "#d9cfd3";
        var COR_VIZINHA = "#8a8580";

        // 5. O mapa de explorar ------------------------------------------------
        // O Brasil por município, pintado por uma medida; de perto (zoom 10
        // ou mais), os hexágonos das regiões que aparecem na tela, pelo tempo
        // a pé até a escola com EJA mais próxima, e as escolas com EJA.
        // Este mapa ocupa a tela e já abre solto: a página dele não tem nada
        // embaixo para rolar.
        //
        // alvo: onde o mapa entra. opc: {medida, ano, etapa, noInfo,
        //       noLegenda, info(lugar, valor) -> elemento,
        //       dica(lugar, valor) -> conteúdo da dica}
        // medida: {valor(i, ano, etapa) -> número ou null, limites, cores,
        //          rotulos, corVazia, nomeVazia, titulo(ano, etapa)}
        // Devolve {definir({medida, ano, etapa}), focar(código), medir()}
        var ZOOM_HEX = 10;          // daqui em diante, os hexágonos
        var ZOOM_ESCOLAS = 11;      // daqui em diante, as escolas
        var MB_SEM_PERGUNTA = 14;   // até aqui, os hexágonos vêm sem pedir
        M.explorar = function (alvo, opc) {
                var est = {medida: opc.medida, ano: opc.ano || EJA.ANO_FINAL,
                           etapa: opc.etapa || "total"};
                var obj = {pronto: false};
                var noMapa = el("div", {classe: "mapa", role: "region",
                        "aria-label": "Mapa do Brasil por município. De perto, por hexágono."});
                var aviso = el("p", {classe: "mapa-aviso", texto: "Carregando o mapa…"});
                var estado = el("div", {classe: "explorar-estado", "aria-live": "polite"});
                EJA.limpar(alvo);
                alvo.appendChild(noMapa);
                alvo.appendChild(aviso);
                alvo.appendChild(estado);
                var idx = EJA.dados.regioes_celulas;
                var map = null;
                var camada = null;
                var camadas = [];      // {lugar, pol} de cada município
                var porCodigo = {};
                var linhasUf = [];
                var ufPorSigla = {};
                var modo = "mun";      // "mun" ou "hex"
                var escolhido = null;  // o município tocado
                var realce = null;
                var pedidas = {};      // região -> "carregando", "pronta" ou "erro"
                var visiveis = [];     // o que está desenhado (para o toque)
                var foco = null;       // o código pedido antes de o mapa ficar pronto

                function valor(i) {
                        return est.medida.valor(i, est.ano, est.etapa);
                }
                function cor(v) {
                        var me = est.medida;
                        if (v === null || v === undefined) {
                                return "#e9e6e1";
                        }
                        if (me.corVazia && !(v > 0)) {
                                return me.corVazia;
                        }
                        var k = 0;
                        while (k < me.limites.length && v >= me.limites[k]) {
                                k += 1;
                        }
                        return me.cores[k];
                }
                function tempos(r) {
                        return r.cel["t_" + est.etapa + "_" + est.ano];
                }
                function demanda(r, k) {
                        var a = est.ano === 2010 ? "10" : "22";
                        var d = (r.cel["d" + a][k] || 0) / 10;
                        var f = (r.cel["f" + a][k] || 0) / 10;
                        return est.etapa === "total" ? d : (est.etapa === "fund" ? f : d - f);
                }
                function convite() {
                        EJA.limpar(opc.noInfo).appendChild(el("p", {classe: "mapa-convite",
                                texto: modo === "hex" ?
                                        "Toque num hexágono ou numa escola para ver os números." :
                                        "Toque num município para ver o número. Aproxime o mapa para ver os hexágonos."}));
                }
                function mostrarInfo() {
                        if (!escolhido) {
                                convite();
                                return;
                        }
                        EJA.limpar(opc.noInfo).appendChild(opc.info(escolhido, valor(escolhido.i)));
                }
                function legenda() {
                        var me = est.medida;
                        if (modo === "hex") {
                                legendaFaixas(opc.noLegenda,
                                              "Tempo a pé até a escola com EJA mais próxima, " + est.ano +
                                              " (cada hexágono)",
                                              EJA.FAIXAS_CEL.map(function (f) {
                                                      return f.cor;
                                              }), ["até 15 min", "15 a 30", "30 a 45", "45 a 60", "1 a 2 h",
                                                   "mais de 2 h"],
                                              [{nome: "Escola com EJA", cor: "#1e1e1e", forma: "ponto"}]);
                                return;
                        }
                        legendaFaixas(opc.noLegenda, me.titulo(est.ano, est.etapa), me.cores, me.rotulos,
                                      me.corVazia ? [{nome: me.nomeVazia, cor: me.corVazia}] : null);
                }
                // Pinta os municípios: pela medida ou, com os hexágonos na
                // tela, de claro, só com o contorno
                function pintar() {
                        camadas.forEach(function (c) {
                                if (modo === "hex") {
                                        c.pol.setStyle({fillColor: "#f7f5f1", color: "#c4bdb2", weight: 1});
                                } else {
                                        var f = cor(valor(c.lugar.i));
                                        c.pol.setStyle({fillColor: f, color: f, weight: 0.6});
                                }
                        });
                        linhasUf.forEach(function (l) {
                                l.setStyle(modo === "hex" ? {color: "#8d8780", weight: 1.6} :
                                                            {color: "#ffffff", weight: 1.1});
                        });
                }
                function realcar(lugar) {
                        if (realce) {
                                realce.remove();
                                realce = null;
                        }
                        escolhido = lugar;
                        if (lugar && porCodigo[lugar.codigo]) {
                                realce = L.polygon(porCodigo[lugar.codigo].getLatLngs(),
                                                   {renderer: porCodigo[lugar.codigo].options.renderer,
                                                    interactive: false, fill: false, color: "#1e1e1e",
                                                    weight: 2.5}).addTo(map);
                        }
                }

                // Os hexágonos: as regiões imediatas cuja caixa cruza a tela
                function naTela() {
                        var b = map.getBounds();
                        var r = [];
                        for (var p = 0; p < idx.codigo.length; p++) {
                                if (idx.oeste[p] <= b.getEast() && idx.leste[p] >= b.getWest() &&
                                    idx.sul[p] <= b.getNorth() && idx.norte[p] >= b.getSouth()) {
                                        r.push(p);
                                }
                        }
                        return r;
                }
                function dizer(texto, botao) {
                        EJA.limpar(estado);
                        estado.hidden = !texto && !botao;
                        if (texto) {
                                estado.appendChild(el("p", {texto: texto}));
                        }
                        if (botao) {
                                estado.appendChild(botao);
                        }
                }
                function pedir(lista) {
                        lista.forEach(function (p) {
                                var cod = idx.codigo[p];
                                pedidas[cod] = "carregando";
                                EJA.carregar("dados/celulas/" + cod + ".js", function () {
                                        preparar(EJA.celulas[cod]);
                                        pedidas[cod] = "pronta";
                                        if (camada) {
                                                camada.redesenhar();
                                        }
                                        situacao();
                                }, function () {
                                        pedidas[cod] = "erro";
                                        situacao();
                                });
                        });
                        situacao();
                }
                // O que falta carregar e o aviso sobre o mapa
                function situacao() {
                        if (modo !== "hex") {
                                dizer("");
                                return;
                        }
                        var lista = naTela();
                        var faltam = lista.filter(function (p) {
                                return !pedidas[idx.codigo[p]];
                        });
                        var carregando = lista.some(function (p) {
                                return pedidas[idx.codigo[p]] === "carregando";
                        });
                        var erro = lista.some(function (p) {
                                return pedidas[idx.codigo[p]] === "erro";
                        });
                        if (faltam.length) {
                                var mb = 0;
                                faltam.forEach(function (p) {
                                        mb += idx.n[p] * 55 / 1e6;
                                });
                                if (mb <= MB_SEM_PERGUNTA && faltam.length <= 8) {
                                        pedir(faltam);
                                        return;
                                }
                                var b = el("button", {type: "button", classe: "botao",
                                        texto: "Carregar os hexágonos desta área (cerca de " +
                                                EJA.fmt.n(Math.max(1, mb)) + " MB)"});
                                b.addEventListener("click", function () {
                                        pedir(faltam);
                                });
                                dizer("", b);
                                return;
                        }
                        dizer(carregando ? "Carregando os hexágonos…" :
                              (erro ? "Não foi possível carregar os hexágonos de parte desta área." : ""));
                }
                function desenhar(ctx, v) {
                        visiveis = [];
                        if (modo !== "hex") {
                                return;
                        }
                        var cs = EJA.FAIXAS_CEL.map(function (f) {
                                return f.cor;
                        });
                        var esq = v.ox / v.escala;
                        var dir = (v.ox + v.w) / v.escala;
                        var cima = v.oy / v.escala;
                        var baixo = (v.oy + v.h) / v.escala;
                        naTela().forEach(function (p) {
                                var cod = idx.codigo[p];
                                var r = EJA.celulas[cod];
                                if (pedidas[cod] !== "pronta" || !r) {
                                        return;
                                }
                                var t = tempos(r);
                                var total = r.cel.f.length;
                                var n = 0;
                                var vx = new Float32Array(total);
                                var vy = new Float32Array(total);
                                var vs = new Float32Array(total);
                                var vk = new Int32Array(total);
                                var vc = new Uint8Array(total);
                                for (var k = 0; k < total; k++) {
                                        if (r.mx[k] < esq || r.mx[k] > dir || r.my[k] < cima || r.my[k] > baixo ||
                                            !povoada(r.cel.f[k], est.ano)) {
                                                continue;
                                        }
                                        var tk = t[k];
                                        vx[n] = r.mx[k] * v.escala - v.ox;
                                        vy[n] = r.my[k] * v.escala - v.oy;
                                        vs[n] = Math.max(2.2, r.lado[k] * v.escala);
                                        vk[n] = k;
                                        vc[n] = (tk === undefined || tk === null) ? 5 :
                                                (tk <= 15 ? 0 : (tk <= 30 ? 1 : (tk <= 45 ? 2 : (tk <= 60 ? 3 : 4))));
                                        n += 1;
                                }
                                for (var c = 0; c < cs.length; c++) {
                                        ctx.fillStyle = cs[c];
                                        ctx.beginPath();
                                        for (var i = 0; i < n; i++) {
                                                if (vc[i] !== c) {
                                                        continue;
                                                }
                                                if (vs[i] < 4) {
                                                        ctx.rect(vx[i] - vs[i] / 2, vy[i] - vs[i] / 2, vs[i], vs[i]);
                                                        continue;
                                                }
                                                var b = 6 * vk[i];
                                                ctx.moveTo(r.vx[b] * v.escala - v.ox, r.vy[b] * v.escala - v.oy);
                                                for (var q = 1; q < 6; q++) {
                                                        ctx.lineTo(r.vx[b + q] * v.escala - v.ox,
                                                                   r.vy[b + q] * v.escala - v.oy);
                                                }
                                                ctx.closePath();
                                        }
                                        ctx.fill();
                                }
                                visiveis.push({r: r, n: n, x: vx, y: vy, s: vs, k: vk, esc: []});
                        });
                        if (v.zoom < ZOOM_ESCOLAS) {
                                return;
                        }
                        // As escolas com EJA, por cima dos hexágonos de todas as
                        // regiões
                        var bit = {total: 2, fund: 4, medio: 8}[est.etapa];
                        var raio = v.zoom >= 13 ? 6 : (v.zoom >= 12 ? 4.5 : 3.5);
                        visiveis.forEach(function (g) {
                                var r = g.r;
                                var cods = r.esc["c" + est.ano];
                                for (var e = 0; e < r.esc.cod.length; e++) {
                                        if (((cods[e] || 0) & bit) === 0) {
                                                continue;
                                        }
                                        var ex = r.ex[e] * v.escala - v.ox;
                                        var ey = r.ey[e] * v.escala - v.oy;
                                        if (ex < -10 || ey < -10 || ex > v.w + 10 || ey > v.h + 10) {
                                                continue;
                                        }
                                        ctx.beginPath();
                                        ctx.arc(ex, ey, raio, 0, 2 * Math.PI);
                                        ctx.fillStyle = "#1e1e1e";
                                        ctx.fill();
                                        ctx.lineWidth = raio < 4 ? 1 : 2;
                                        ctx.strokeStyle = "#ffffff";
                                        ctx.stroke();
                                        g.esc.push({x: ex, y: ey, e: e});
                                }
                        });
                        visiveis.mx = v.mx;
                        visiveis.my = v.my;
                }
                // O toque com os hexágonos na tela: uma escola a até 14 px;
                // senão, o hexágono que contém o ponto; senão, o município
                function tocar(ev, lugar) {
                        var px = ev.containerPoint.x + (visiveis.mx || 0);
                        var py = ev.containerPoint.y + (visiveis.my || 0);
                        var melhor = null;
                        var dmin = 14 * 14;
                        visiveis.forEach(function (g) {
                                g.esc.forEach(function (s) {
                                        var d = (s.x - px) * (s.x - px) + (s.y - py) * (s.y - py);
                                        if (d <= dmin) {
                                                dmin = d;
                                                melhor = {g: g, e: s.e};
                                        }
                                });
                        });
                        if (melhor) {
                                infoEscola(melhor.g.r, melhor.e);
                                return;
                        }
                        var achado = null;
                        dmin = Infinity;
                        visiveis.forEach(function (g) {
                                for (var i = 0; i < g.n; i++) {
                                        var dx = g.x[i] - px;
                                        var dy = g.y[i] - py;
                                        var d2 = dx * dx + dy * dy;
                                        var alc = Math.max(8, g.s[i] * 0.6);
                                        if (d2 < dmin && d2 <= alc * alc) {
                                                dmin = d2;
                                                achado = {r: g.r, k: g.k[i]};
                                        }
                                }
                        });
                        if (achado) {
                                infoCelula(achado.r, achado.k);
                        } else if (lugar) {
                                realcar(lugar);
                                mostrarInfo();
                        } else {
                                convite();
                        }
                }
                function ligacao(r, im) {
                        var cod = String(r.mun.cod[im]);
                        var lugar = EJA.lugar("Município", cod);
                        if (!lugar) {
                                return null;
                        }
                        return el("p", {classe: "mapa-info-apoio"}, el("a", {
                                href: EJA.enderecoLugar(cod),
                                texto: "Abrir a página de " + lugar.nome + " (" + lugar.uf + ")"}));
                }
                function infoCelula(r, k) {
                        var t = tempos(r)[k];
                        var d = demanda(r, k);
                        var semTempo = t === undefined || t === null;
                        var linhas = [
                                el("p", null, [
                                        el("strong", {texto: semTempo ? "Mais de 2 horas ou sem caminho a pé" :
                                                EJA.fmt.min(t) + " a pé"}),
                                        " até a escola com EJA mais próxima"
                                ]),
                                el("p", {classe: "mapa-info-apoio",
                                         texto: "Neste hexágono: " +
                                                 (d < 0.5 ? "menos de 1 pessoa" :
                                                  EJA.fmt.n(d) + (Math.round(d) === 1 ? " pessoa" : " pessoas")) +
                                                 " da demanda potencial (" + EJA.rotulos.etapaFrase[est.etapa] +
                                                 ", Censo " + (est.ano === 2010 ? "2010" : "2022") + "), área " +
                                                 (rural(r.cel.f[k], est.ano) ? "rural" : "urbana") + "."}),
                                ligacao(r, r.cel.m[k])
                        ];
                        EJA.limpar(opc.noInfo).appendChild(el("div", {classe: "mapa-info-caixa"}, linhas));
                }
                function infoEscola(r, e) {
                        var mat = r.esc["m" + est.ano][e];
                        var linhas = [
                                el("p", null, el("strong", {texto: nomeEscola(r.esc.nome[e])})),
                                el("p", {classe: "mapa-info-apoio",
                                         texto: (r.mun.nome[r.esc.m[e]] ? r.mun.nome[r.esc.m[e]] + " · " : "") +
                                                 "Rede " + (r.esc.rede[e] === 1 ? "municipal" : "estadual") +
                                                 " · com EJA em " + est.ano +
                                                 (mat ? " (" + EJA.fmt.n(mat) +
                                                        (mat === 1 ? " matrícula)" : " matrículas)") : "") +
                                                 (r.esc.prec[e] === 1 ? " · localização aproximada" : "")}),
                                ligacao(r, r.esc.m[e])
                        ];
                        EJA.limpar(opc.noInfo).appendChild(el("div", {classe: "mapa-info-caixa"}, linhas));
                }
                // A cada movimento: os municípios ou os hexágonos, conforme o zoom
                function aoMover() {
                        var novo = map.getZoom() >= ZOOM_HEX ? "hex" : "mun";
                        if (novo !== modo) {
                                modo = novo;
                                pintar();
                                legenda();
                                if (!escolhido) {
                                        convite();
                                }
                        }
                        situacao();
                }
                function limitesDe(lugar) {
                        if (lugar && lugar.nivel === "Município" && porCodigo[lugar.codigo]) {
                                return porCodigo[lugar.codigo].getBounds();
                        }
                        var grupo = [];
                        Object.keys(ufPorSigla).forEach(function (sigla) {
                                if (!lugar || lugar.nivel === "Brasil" ||
                                    (lugar.nivel === "UF" && sigla === lugar.codigo) ||
                                    (lugar.nivel === "Região" &&
                                     EJA.dados.meta.regiao_uf[sigla] === lugar.codigo)) {
                                        grupo.push(ufPorSigla[sigla]);
                                }
                        });
                        return L.featureGroup(grupo).getBounds();
                }
                obj.focar = function (codigo) {
                        if (!obj.pronto) {
                                foco = codigo;
                                return;
                        }
                        var lugar = codigo ? EJA.lugarPorCodigo(codigo) : null;
                        realcar(lugar && lugar.nivel === "Município" ? lugar : null);
                        map.fitBounds(limitesDe(lugar), {padding: [10, 10], animate: false});
                        mostrarInfo();
                };
                obj.definir = function (novo) {
                        est.medida = novo.medida || est.medida;
                        est.ano = novo.ano || est.ano;
                        est.etapa = novo.etapa || est.etapa;
                        if (!obj.pronto) {
                                return;
                        }
                        pintar();
                        legenda();
                        mostrarInfo();
                        camada.redesenhar();
                };
                // A moldura muda de tamanho (a janela, o painel): mede de novo
                obj.medir = function () {
                        if (map) {
                                map.invalidateSize();
                        }
                };
                convite();
                M.comContornos(function () {
                        map = L.map(noMapa, {
                                preferCanvas: true,
                                zoomControl: false,
                                attributionControl: false,
                                zoomSnap: 0.5,
                                zoomDelta: 1,
                                minZoom: 3,
                                maxZoom: 17,
                                tap: false
                        });
                        L.control.zoom({position: "topleft", zoomInTitle: "Aproximar",
                                        zoomOutTitle: "Afastar"}).addTo(map);
                        M.fundo(map, null);
                        var pintor = L.canvas({padding: 0.3});
                        M.contornos("mun").forEach(function (f) {
                                var lugar = EJA.lugar("Município", f.cod);
                                if (!lugar) {
                                        return;
                                }
                                var c0 = cor(valor(lugar.i));
                                var pol = L.polygon(f.ll, {renderer: pintor, fillColor: c0, fillOpacity: 1,
                                                           color: c0, weight: 0.6});
                                pol.on("click", function (ev) {
                                        L.DomEvent.stopPropagation(ev);
                                        if (modo === "hex") {
                                                tocar(ev, lugar);
                                        } else {
                                                realcar(lugar);
                                                mostrarInfo();
                                        }
                                        balao(map, ev.latlng, opc.noInfo);
                                });
                                pol.on("mouseover", function (ev) {
                                        if (modo !== "hex") {
                                                EJA.dica.mostrar(opc.dica(lugar, valor(lugar.i)),
                                                                 ev.originalEvent.clientX,
                                                                 ev.originalEvent.clientY);
                                        }
                                });
                                pol.on("mouseout", function () {
                                        EJA.dica.esconder();
                                });
                                pol.addTo(map);
                                camadas.push({lugar: lugar, pol: pol});
                                porCodigo[lugar.codigo] = pol;
                        });
                        M.contornos("uf").forEach(function (f) {
                                var linha = L.polygon(f.ll, {renderer: pintor, interactive: false, fill: false,
                                                             color: "#ffffff", weight: 1.1}).addTo(map);
                                linhasUf.push(linha);
                                ufPorSigla[f.cod] = linha;
                        });
                        map.fitBounds(limitesDe(null), {padding: [10, 10], animate: false});
                        camada = new CamadaTela(desenhar);
                        camada.addTo(map);
                        map.on("moveend zoomend", aoMover);
                        aviso.hidden = true;
                        obj.pronto = true;
                        obj.map = map;
                        legenda();
                        if (foco) {
                                obj.focar(foco);
                        }
                        aoMover();
                }, function () {
                        aviso.textContent = "Não foi possível carregar o mapa.";
                });
                return obj;
        };


        // opc: {codigo (do município), ano, etapa, modo ("tempo" ou "rio"),
        //       rotulo}. Devolve {definir({ano, etapa})}
        M.hexagonos = function (alvo, opc) {
                var lugar = EJA.lugar("Município", opc.codigo);
                var m = moldura(alvo, opc.rotulo);
                var est = {ano: opc.ano || EJA.ANO_FINAL, etapa: opc.etapa || "total",
                           semEja: false};
                var obj = {definir: function () {}};
                var r = null;          // os dados da região imediata
                var im = -1;           // a posição do município na lista da região
                var ks = [];           // os hexágonos do município
                var map = null;
                var camada = null;
                var visiveis = null;   // o que está desenhado (para o toque)
                var idx = EJA.dados.regioes_celulas;
                var pos = idx.codigo.indexOf(String(lugar.pai));
                if (pos < 0) {
                        m.aviso.textContent = "Este município não tem mapa de hexágonos.";
                        return obj;
                }
                // O arquivo da região tem cerca de 55 bytes por hexágono
                var mb = idx.n[pos] * 55 / 1e6;

                function tempos() {
                        return r.cel["t_" + est.etapa + "_" + est.ano];
                }
                // A demanda potencial de um hexágono, no ano e na etapa
                function demanda(k) {
                        var a = est.ano === 2010 ? "10" : "22";
                        var d = (r.cel["d" + a][k] || 0) / 10;
                        var f = (r.cel["f" + a][k] || 0) / 10;
                        return est.etapa === "total" ? d : (est.etapa === "fund" ? f : d - f);
                }
                function km(k) {
                        return r.cel["k" + String(est.ano).slice(2)][k];
                }
                // A classe de cor de um hexágono: no modo "tempo", a faixa de
                // tempo (0 a 5); no modo "rio", 0 a 4 pelos km até o porto, 5
                // sem porto, 6 perto da escola a pé, 7 longe, por terra
                function classeDe(k, t) {
                        var v = t[k];
                        if (opc.modo === "rio") {
                                if (pertoDeRio(r.cel.f[k], est.ano, v)) {
                                        var d = km(k);
                                        if (d === undefined || d === null) {
                                                return 5;
                                        }
                                        d = d / 10;
                                        var c = 0;
                                        while (c < KM_LIMITES.length && d > KM_LIMITES[c]) {
                                                c += 1;
                                        }
                                        return c;
                                }
                                return v !== undefined && v !== null && v <= 30 ? 6 : 7;
                        }
                        if (v === undefined || v === null) {
                                return 5;
                        }
                        return v <= 15 ? 0 : (v <= 30 ? 1 : (v <= 45 ? 2 : (v <= 60 ? 3 : 4)));
                }
                function cores() {
                        if (opc.modo === "rio") {
                                return EJA.cores.km5.concat([COR_SEM_PORTO, COR_PERTO, COR_LONGE_TERRA]);
                        }
                        return EJA.FAIXAS_CEL.map(function (f) {
                                return f.cor;
                        });
                }
                function desenhar(ctx, v) {
                        var t = tempos();
                        var cs = cores();
                        var n = 0;
                        var total = ks.length;
                        var vx = new Float32Array(total);
                        var vy = new Float32Array(total);
                        var vs = new Float32Array(total);
                        var vk = new Int32Array(total);
                        var vc = new Uint8Array(total);
                        for (var j = 0; j < total; j++) {
                                var k = ks[j];
                                if (!povoada(r.cel.f[k], est.ano)) {
                                        continue;
                                }
                                var s = Math.max(2.2, r.lado[k] * v.escala);
                                var px = r.mx[k] * v.escala - v.ox;
                                var py = r.my[k] * v.escala - v.oy;
                                if (px + s < 0 || py + s < 0 || px - s > v.w || py - s > v.h) {
                                        continue;
                                }
                                vx[n] = px;
                                vy[n] = py;
                                vs[n] = s;
                                vk[n] = k;
                                vc[n] = classeDe(k, t);
                                n += 1;
                        }
                        // Uma passada por cor, num só caminho: o hexágono com 4
                        // pixels ou mais vai pelos seis vértices; o menor, como
                        // um quadrado da mesma largura (de longe, a forma não se
                        // vê). No modo "rio", os de perto de rio vão por último,
                        // por cima dos outros
                        var ordem = cs.map(function (c, i) {
                                return i;
                        });
                        if (opc.modo === "rio") {
                                ordem = [7, 6, 5, 4, 3, 2, 1, 0];
                        }
                        ordem.forEach(function (c) {
                                ctx.fillStyle = cs[c];
                                ctx.beginPath();
                                for (var i = 0; i < n; i++) {
                                        if (vc[i] !== c) {
                                                continue;
                                        }
                                        if (vs[i] < 4) {
                                                ctx.rect(vx[i] - vs[i] / 2, vy[i] - vs[i] / 2, vs[i], vs[i]);
                                                continue;
                                        }
                                        var b = 6 * vk[i];
                                        ctx.moveTo(r.vx[b] * v.escala - v.ox, r.vy[b] * v.escala - v.oy);
                                        for (var q = 1; q < 6; q++) {
                                                ctx.lineTo(r.vx[b + q] * v.escala - v.ox,
                                                           r.vy[b + q] * v.escala - v.oy);
                                        }
                                        ctx.closePath();
                                }
                                ctx.fill();
                        });
                        // As escolas: primeiro as públicas sem EJA (anel), se
                        // pedidas; por cima, as com EJA (ponto escuro). Com
                        // muitas escolas na tela, o ponto diminui, para não
                        // cobrir os hexágonos
                        var bit = {total: 2, fund: 4, medio: 8}[est.etapa];
                        var cods = r.esc["c" + est.ano];
                        var raio = v.zoom >= 13 ? 6 : (v.zoom >= 11 ? 5 : (v.zoom >= 9 ? 4 : 3.5));
                        var naTela = 0;
                        for (var e0 = 0; e0 < r.esc.cod.length; e0++) {
                                var c0 = cods[e0] || 0;
                                var x0 = r.ex[e0] * v.escala - v.ox - v.mx;
                                var y0 = r.ey[e0] * v.escala - v.oy - v.my;
                                if (((c0 & bit) !== 0 || (est.semEja && (c0 & 1) !== 0)) &&
                                    x0 >= 0 && y0 >= 0 && x0 <= v.w - 2 * v.mx && y0 <= v.h - 2 * v.my) {
                                        naTela += 1;
                                }
                        }
                        if (naTela > 300) {
                                raio = Math.min(raio, 2);
                        } else if (naTela > 120) {
                                raio = Math.min(raio, 2.75);
                        } else if (naTela > 50) {
                                raio = Math.min(raio, 3.5);
                        }
                        var anel = raio < 3 ? 1 : 2;
                        var esc = [];
                        [false, true].forEach(function (comEja) {
                                if (!comEja && !est.semEja) {
                                        return;
                                }
                                for (var e = 0; e < r.esc.cod.length; e++) {
                                        var c = cods[e] || 0;
                                        var tem = (c & bit) !== 0;
                                        if (comEja ? !tem : (tem || (c & 1) === 0)) {
                                                continue;
                                        }
                                        var ex = r.ex[e] * v.escala - v.ox;
                                        var ey = r.ey[e] * v.escala - v.oy;
                                        if (ex < -10 || ey < -10 || ex > v.w + 10 || ey > v.h + 10) {
                                                continue;
                                        }
                                        // A escola de município vizinho: menor e cinza
                                        var vizinha = r.esc.m[e] !== im;
                                        ctx.beginPath();
                                        ctx.arc(ex, ey, (comEja ? raio : Math.max(1.5, raio - 1)) * (vizinha ? 0.75 : 1),
                                                0, 2 * Math.PI);
                                        ctx.fillStyle = comEja ? (vizinha ? COR_VIZINHA : "#1e1e1e") : "#ffffff";
                                        ctx.fill();
                                        ctx.lineWidth = comEja ? anel : Math.min(1.5, anel);
                                        ctx.strokeStyle = comEja ? "#ffffff" : (vizinha ? COR_VIZINHA : "#1e1e1e");
                                        ctx.stroke();
                                        esc.push({x: ex - v.mx, y: ey - v.my, e: e, comEja: comEja});
                                }
                        });
                        visiveis = {n: n, x: vx, y: vy, s: vs, k: vk, esc: esc, mx: v.mx, my: v.my};
                }
                // O que há no ponto tocado: uma escola a até 14 px; senão, o
                // hexágono mais próximo que contém o ponto
                function tocar(ev) {
                        tocarSo(ev);
                        balao(map, ev.latlng, m.info);
                }
                function tocarSo(ev) {
                        if (!visiveis) {
                                return;
                        }
                        var p = ev.containerPoint;
                        var melhor = null;
                        var dmin = 14 * 14;
                        visiveis.esc.forEach(function (s) {
                                var d = (s.x - p.x) * (s.x - p.x) + (s.y - p.y) * (s.y - p.y);
                                if (d <= dmin) {
                                        dmin = d;
                                        melhor = s;
                                }
                        });
                        if (melhor) {
                                infoEscola(melhor.e, melhor.comEja);
                                return;
                        }
                        var kc = -1;
                        dmin = Infinity;
                        for (var i = 0; i < visiveis.n; i++) {
                                var dx = visiveis.x[i] - visiveis.mx - p.x;
                                var dy = visiveis.y[i] - visiveis.my - p.y;
                                var d2 = dx * dx + dy * dy;
                                var alc = Math.max(8, visiveis.s[i] * 0.6);
                                if (d2 < dmin && d2 <= alc * alc) {
                                        dmin = d2;
                                        kc = visiveis.k[i];
                                }
                        }
                        if (kc >= 0) {
                                infoCelula(kc);
                        } else {
                                convite();
                        }
                }
                function convite() {
                        EJA.limpar(m.info).appendChild(el("p", {classe: "mapa-convite",
                                texto: "Toque num hexágono ou numa escola para ver os números."}));
                }
                function infoCelula(k) {
                        var t = tempos()[k];
                        var d = demanda(k);
                        var linhas = [];
                        var semTempo = t === undefined || t === null;
                        if (pertoDeRio(r.cel.f[k], est.ano, t)) {
                                var q = km(k);
                                linhas.push(el("p", null, [
                                        el("strong", {texto: (q === undefined || q === null) ?
                                                "Sem porto alcançável pelo rio" :
                                                EJA.fmt.km(q / 10) + " pelo rio até o porto"}),
                                        " · longe de estrada e perto de rio"
                                ]));
                        } else {
                                linhas.push(el("p", null, [
                                        el("strong", {texto: semTempo ? "Mais de 2 horas ou sem caminho a pé" :
                                                EJA.fmt.min(t) + " a pé"}),
                                        " até a escola com EJA mais próxima"
                                ]));
                        }
                        linhas.push(el("p", {classe: "mapa-info-apoio",
                                             texto: "Neste hexágono: " +
                                                     (d < 0.5 ? "menos de 1 pessoa" :
                                                      EJA.fmt.n(d) + (Math.round(d) === 1 ? " pessoa" : " pessoas")) +
                                                     " da demanda potencial (" +
                                                     EJA.rotulos.etapaFrase[est.etapa] + ", Censo " +
                                                     (est.ano === 2010 ? "2010" : "2022") + "), área " +
                                                     (rural(r.cel.f[k], est.ano) ? "rural" : "urbana") + "."}));
                        EJA.limpar(m.info).appendChild(el("div", {classe: "mapa-info-caixa"}, linhas));
                }
                function infoEscola(e, comEja) {
                        var mat = r.esc["m" + est.ano][e];
                        var linhas = [
                                el("p", null, el("strong", {texto: nomeEscola(r.esc.nome[e])})),
                                el("p", {classe: "mapa-info-apoio",
                                         texto: (r.esc.m[e] !== im && r.mun.nome[r.esc.m[e]] ?
                                                 r.mun.nome[r.esc.m[e]] + " · " : "") +
                                                 "Rede " + (r.esc.rede[e] === 1 ? "municipal" : "estadual") +
                                                 (comEja ? " · com EJA em " + est.ano +
                                                           (mat ? " (" + EJA.fmt.n(mat) +
                                                                  (mat === 1 ? " matrícula)" : " matrículas)") : "") :
                                                           " · sem EJA em " + est.ano) +
                                                 (r.esc.prec[e] === 1 ? " · localização aproximada" : "")})
                        ];
                        EJA.limpar(m.info).appendChild(el("div", {classe: "mapa-info-caixa"}, linhas));
                }
                function legenda() {
                        var extra = [{nome: "Escola com EJA", cor: "#1e1e1e", forma: "ponto"},
                                     {nome: "Escola com EJA de município vizinho", cor: COR_VIZINHA,
                                      forma: "ponto"}];
                        if (est.semEja) {
                                extra.push({nome: "Escola pública sem EJA", cor: "#1e1e1e", forma: "anel"});
                        }
                        if (opc.modo === "rio") {
                                legendaFaixas(m.legenda, "Onde a estrada não chega: quilômetros pelo rio até o porto mais próximo de uma escola com EJA",
                                              EJA.cores.km5, KM_ROTULOS,
                                              [{nome: "Sem porto alcançável pelo rio", cor: COR_SEM_PORTO},
                                               {nome: "Já tem escola com EJA a até 30 minutos a pé", cor: COR_PERTO},
                                               {nome: "Longe da escola, mas com caminho por terra", cor: COR_LONGE_TERRA}]
                                              .concat(extra));
                        } else {
                                legendaFaixas(m.legenda, "Tempo a pé até a escola com EJA mais próxima, " + est.ano,
                                              EJA.FAIXAS_CEL.map(function (f) {
                                                      return f.cor;
                                              }), ["até 15 min", "15 a 30", "30 a 45", "45 a 60", "1 a 2 h",
                                                   "mais de 2 h"], extra);
                        }
                        // A caixa de marcar as escolas sem EJA
                        var caixa = el("input", {type: "checkbox", checked: est.semEja ? true : null});
                        caixa.addEventListener("change", function () {
                                est.semEja = caixa.checked;
                                legenda();
                                camada.redesenhar();
                        });
                        m.legenda.appendChild(el("label", {classe: "caixa-marcar"}, [
                                caixa, el("span", {texto: "Mostrar também as escolas públicas sem EJA"})
                        ]));
                }
                function montar() {
                        r = EJA.celulas[String(lugar.pai)];
                        preparar(r);
                        im = r.mun.cod.indexOf(Number(opc.codigo));
                        var oeste = 180;
                        var leste = -180;
                        var sul = 90;
                        var norte = -90;
                        for (var k = 0; k < r.cel.m.length; k++) {
                                if (r.cel.m[k] === im) {
                                        ks.push(k);
                                }
                        }
                        map = criarMapa(m.mapa, {minZoom: 4, maxZoom: 17,
                                                 fundo: opc.modo === "rio" ? "Satélite" : "Ruas"});
                        // O contorno do município (branco) e os dos vizinhos da
                        // mesma região (cinza claro), por baixo dos hexágonos
                        var pintor = L.canvas({padding: 0.3});
                        var viz = {};
                        r.mun.cod.forEach(function (c) {
                                viz[String(c)] = true;
                        });
                        var limites = null;
                        var doMunicipio = null;
                        M.contornos("mun").forEach(function (f) {
                                if (!viz[f.cod]) {
                                        return;
                                }
                                if (f.cod === String(opc.codigo)) {
                                        doMunicipio = f;
                                        return;
                                }
                                L.polygon(f.ll, {renderer: pintor, interactive: false,
                                                 fillColor: "#f4f2ee", fillOpacity: 1,
                                                 color: "#d6d0c6", weight: 1}).addTo(map);
                        });
                        // O do município por último, por cima dos vizinhos
                        if (doMunicipio) {
                                var pol = L.polygon(doMunicipio.ll, {renderer: pintor, interactive: false,
                                                                     fillColor: "#ffffff", fillOpacity: 1,
                                                                     color: "#8d8780", weight: 1.5}).addTo(map);
                                limites = pol.getBounds();
                        }
                        // O enquadramento: os hexágonos povoados que caem dentro
                        // do retângulo do contorno (há hexágonos de 2010 fora
                        // dele, que não devem afastar o mapa); sem contorno, todos
                        // os hexágonos; sem hexágonos, o contorno
                        ks.forEach(function (k2) {
                                if ((r.cel.f[k2] & 24) === 0) {
                                        return;
                                }
                                if (limites && !limites.contains([r.lat[k2], r.lon[k2]])) {
                                        return;
                                }
                                oeste = Math.min(oeste, r.lon[k2]);
                                leste = Math.max(leste, r.lon[k2]);
                                sul = Math.min(sul, r.lat[k2]);
                                norte = Math.max(norte, r.lat[k2]);
                        });
                        if (oeste <= leste) {
                                limites = L.latLngBounds([sul, oeste], [norte, leste]);
                        }
                        function enquadrar() {
                                if (limites) {
                                        map.fitBounds(limites, {padding: [14, 14], animate: false});
                                }
                        }
                        enquadrar();
                        camada = new CamadaTela(desenhar);
                        camada.addTo(map);
                        map.on("click", tocar);
                        m.aviso.hidden = true;
                        ligarTrava(m, map, enquadrar);
                        convite();
                        legenda();
                        obj.pronto = true;
                        obj.map = map;
                }
                function pedir() {
                        m.aviso.hidden = false;
                        m.aviso.textContent = "Carregando o mapa…";
                        M.comContornos(function () {
                                EJA.carregar("dados/celulas/" + lugar.pai + ".js", montar, function () {
                                        m.aviso.textContent = "Não foi possível carregar o mapa.";
                                });
                        }, function () {
                                m.aviso.textContent = "Não foi possível carregar o mapa.";
                        });
                }
                obj.definir = function (novo) {
                        est.ano = novo.ano || est.ano;
                        est.etapa = novo.etapa || est.etapa;
                        if (obj.pronto) {
                                convite();
                                legenda();
                                camada.redesenhar();
                        }
                };
                // O arquivo grande (acima de 4 MB) só vem a pedido; o pequeno,
                // quando o mapa chega perto da tela
                if (mb > 4 && !opc.semPergunta) {
                        m.aviso.hidden = true;
                        var pedirBotao = el("button", {type: "button", classe: "botao mapa-pedir",
                                texto: "Carregar o mapa (cerca de " + EJA.fmt.n(mb) + " MB)"});
                        pedirBotao.addEventListener("click", function () {
                                pedirBotao.remove();
                                pedir();
                        });
                        m.moldura.appendChild(pedirBotao);
                } else {
                        EJA.aoEntrar(m.bloco, pedir);
                }
                return obj;
        };

        // O nome da escola como vem do Censo Escolar, arrumado sem inventar:
        //   - o nome todo em maiúsculas fica só com as iniciais maiúsculas
        //     (as siglas ficam como estão);
        //   - o nome invertido ("MARIO ARMINANTE PROF", "ELISABETH FRIAS
        //     PARES PROFA EM") volta à ordem: a sigla do tipo de escola e o
        //     título da pessoa, que estavam no fim, vão para a frente.
        // Nenhuma palavra é trocada e nenhum acento é acrescentado
        var MINUSCULAS = {de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1};
        var SIGLAS_ESCOLA = {EMEF: 1, EMEIF: 1, EMEI: 1, EE: 1, EM: 1, EEEF: 1, EEEM: 1, EEEFM: 1,
                             CIEJA: 1, CEJA: 1, CEEJA: 1, EMEB: 1, EEB: 1, EEFM: 1, EMEFM: 1, CE: 1,
                             CEM: 1, CEF: 1, CED: 1, EC: 1, EMTI: 1, EETI: 1, EREM: 1, ETE: 1,
                             CIEP: 1, CEU: 1, UE: 1, UI: 1, UEB: 1, EEEP: 1, EEM: 1, EEF: 1, EEI: 1};
        var OUTRAS_SIGLAS = {EJA: 1, II: 1, III: 1, IV: 1, VI: 1, VII: 1, VIII: 1, IX: 1, XI: 1,
                             XII: 1, XIII: 1, XV: 1, XX: 1, XXI: 1, XXIII: 1};
        var TITULOS = {PROF: 1, PROFA: 1, PROFESSOR: 1, PROFESSORA: 1, DR: 1, DRA: 1, DOUTOR: 1,
                       DOUTORA: 1, DOM: 1, PADRE: 1, MONSENHOR: 1, CONEGO: 1, FREI: 1, IRMA: 1,
                       MADRE: 1, PASTOR: 1, CORONEL: 1, CEL: 1, MAJOR: 1, CAPITAO: 1, GENERAL: 1,
                       MARECHAL: 1, BRIGADEIRO: 1, TENENTE: 1, DEPUTADO: 1, DEP: 1, SENADOR: 1,
                       VEREADOR: 1, PREFEITO: 1, GOVERNADOR: 1, PRESIDENTE: 1, MINISTRO: 1,
                       DESEMBARGADOR: 1, COMENDADOR: 1, MAESTRO: 1, ENGENHEIRO: 1};
        function nomeEscola(nome) {
                if (!nome) {
                        return "Escola sem nome nos dados";
                }
                var palavras = String(nome).trim().split(/\s+/);
                // O que estava no fim e vai para a frente
                var tipo = [];
                var titulos = [];
                while (palavras.length > 1) {
                        var fim = palavras[palavras.length - 1].toUpperCase().replace(/\.$/, "");
                        if (SIGLAS_ESCOLA[fim]) {
                                tipo.push(palavras.pop());
                        } else if (TITULOS[fim]) {
                                titulos.unshift(palavras.pop());
                        } else {
                                break;
                        }
                }
                palavras = tipo.concat(titulos, palavras);
                // Só o nome todo em maiúsculas muda de caixa
                var texto = palavras.join(" ");
                if (texto !== texto.toUpperCase()) {
                        return texto;
                }
                return palavras.map(function (p, k) {
                        var baixo = p.toLowerCase();
                        if (SIGLAS_ESCOLA[p] || OUTRAS_SIGLAS[p]) {
                                return p;
                        }
                        // A letra solta é parte de uma sigla escrita com espaços
                        // ("E M E I F"): fica maiúscula
                        if (p.length === 1) {
                                var entrePalavras = k > 0 && k < palavras.length - 1 &&
                                        palavras[k - 1].length > 1 && palavras[k + 1].length > 1;
                                return p === "E" && entrePalavras ? "e" : p;
                        }
                        if (k > 0 && MINUSCULAS[baixo]) {
                                return baixo;
                        }
                        return p.charAt(0) + baixo.slice(1);
                }).join(" ");
        }
        M.nomeEscola = nomeEscola;

        // Desfaz o mapa de uma página que vai ser montada de novo: o Leaflet
        // solta os eventos da janela e a memória dos contornos
        // Pontos (as escolas da página "Onde agir"): um círculo por ponto,
        // com a área proporcional ao valor; o toque escreve o nome e o
        // detalhe embaixo do mapa. pontos: [{lat, lon, valor, titulo,
        // detalhe, cor}]
        M.pontos = function (alvo, pontos, opc) {
                var m = moldura(alvo, opc.rotulo);
                var obj = {map: null};
                var map = criarMapa(m.mapa, {minZoom: 3, maxZoom: 17, fundo: "Ruas"});
                var maximo = Math.max.apply(null, pontos.map(function (p) {
                        return p.valor;
                }).concat([1]));
                var grupo = pontos.map(function (p) {
                        var c = L.circleMarker([p.lat, p.lon], {
                                radius: 2.5 + 8.5 * Math.sqrt(p.valor / maximo),
                                color: "#ffffff", weight: 1, fillColor: p.cor || "#9d4333",
                                fillOpacity: 0.85
                        });
                        c.on("click", function (ev) {
                                L.DomEvent.stopPropagation(ev);
                                EJA.limpar(m.info).appendChild(el("p", {}, [
                                        el("strong", {texto: p.titulo}), " · " + p.detalhe]));
                        });
                        c.on("mouseover", function (ev) {
                                EJA.dica.mostrar({titulo: p.titulo, linhas: [{valor: p.detalhe}]},
                                                 ev.originalEvent.clientX, ev.originalEvent.clientY);
                        });
                        c.on("mouseout", function () {
                                EJA.dica.esconder();
                        });
                        return c.addTo(map);
                });
                var limites = L.featureGroup(grupo).getBounds();
                function enquadrar() {
                        map.fitBounds(limites, {padding: [16, 16], maxZoom: 13, animate: false});
                }
                enquadrar();
                m.aviso.hidden = true;
                ligarTrava(m, map, enquadrar);
                if (opc.legenda) {
                        m.legenda.appendChild(el("p", {classe: "nota", texto: opc.legenda}));
                }
                obj.map = map;
                return obj;
        };
        M.desfazer = function (obj) {
                if (obj && obj.map) {
                        obj.map.remove();
                        obj.map = null;
                }
        };
})();
