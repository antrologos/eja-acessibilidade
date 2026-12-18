/* =============================================================================
   dados.js

   A página "Baixar os dados" (#/dados): monta, no próprio navegador, uma
   tabela em CSV com os números do site (dados/base.js), no recorte
   escolhido, e a oferta para baixar. Nada é pedido à internet: o arquivo
   nasce de um Blob e de um link com o atributo download.

   Uma linha por lugar, ano, etapa e área (total, urbana ou rural). As
   colunas seguem o DICIONARIO abaixo, na ordem dele; cada uma diz de onde
   vem (acesso: muda com a área; oferta: não muda com a área; lugar: o
   nome, o estado e a região) e o que mede. As proporções vão de 0 a 1.

   Dois formatos: o das planilhas em português (separador ponto e vírgula,
   vírgula decimal) e o internacional (vírgula e ponto decimal). Os dois em
   UTF-8 com a marca de início (BOM), para os acentos abrirem certos.

   Se o 10_site.R copiar a planilha completa (o banco de dados em xlsx) e
   gravar o nome dela em dados.meta.planilha, a página mostra o link.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var el = EJA.el;
        var fmt = EJA.fmt;
        var D = EJA.dados;
        var alvo = EJA.$("dados-conteudo");
        var est = {nivel: "Município", uf: "", ano: String(EJA.ANO_FINAL), etapa: "total",
                   area: "Total", formato: "br"};
        var partes = {};
        var montada = false;

        var NIVEIS = [
                {valor: "Município", texto: "Municípios"},
                {valor: "UF", texto: "Estados"},
                {valor: "Região", texto: "Grandes regiões e Brasil"},
                {valor: "Região imediata", texto: "Regiões imediatas (grupos de municípios vizinhos)"}
        ];
        // As colunas: [nome, de onde vem, o que mede]
        var DICIONARIO = [
                ["nivel", "lugar", "Município, estado (UF), grande região, Brasil ou região imediata (grupo de municípios vizinhos em torno de uma cidade, definido pelo IBGE)."],
                ["codigo", "lugar", "Código do município no IBGE (7 dígitos), sigla do estado, nome da grande região ou código da região imediata."],
                ["nome", "lugar", "Nome do lugar."],
                ["uf", "lugar", "Sigla do estado (vazio na grande região e no Brasil)."],
                ["regiao", "lugar", "Grande região."],
                ["ano", "linha", "Ano das escolas (2010, 2022 ou 2025). A demanda é a do Censo 2010 em 2010 e a do Censo 2022 em 2022 e 2025."],
                ["etapa", "linha", "total (todas as etapas), fund (ensino fundamental) ou medio (ensino médio). A demanda de cada etapa é medida até a escola com EJA da mesma etapa."],
                ["area", "linha", "Total, Urbana ou Rural (situação do domicílio no Censo do ano)."],
                ["pop15", "acesso", "População de 15 anos ou mais."],
                ["demanda", "acesso", "Demanda potencial por EJA, sem as pessoas que moram em presídios (pessoas)."],
                ["p_ate15", "acesso", "Parte da demanda a até 15 minutos a pé de uma escola com EJA (0 a 1)."],
                ["p_ate30", "acesso", "Parte da demanda a até 30 minutos a pé de uma escola com EJA (0 a 1)."],
                ["p_ate45", "acesso", "Parte da demanda a até 45 minutos a pé de uma escola com EJA (0 a 1)."],
                ["p_ate60", "acesso", "Parte da demanda a até 60 minutos a pé de uma escola com EJA (0 a 1)."],
                ["tempo_mediano", "acesso", "Tempo a pé, em minutos, a que metade da demanda está da escola com EJA mais próxima. Vazio quando mais da metade está a mais de 120 minutos ou sem caminho a pé."],
                ["dec_escola_sem_eja", "acesso", "Situação: longe da escola com EJA, mas a até 30 minutos a pé de uma escola pública sem EJA (0 a 1)."],
                ["dec_sem_escola", "acesso", "Situação: sem nenhuma escola pública a até 30 minutos a pé (0 a 1)."],
                ["dec_mun_sem_eja", "acesso", "Situação: no município, nenhuma escola pública tem EJA da etapa (0 a 1)."],
                ["dec_fluvial", "acesso", "Situação: no campo, longe de estrada e perto de rio, sem escola com EJA a até 30 minutos a pé (0 a 1). Com p_ate30 e as três acima, soma 1."],
                ["dec_fluvial_prova", "acesso", "Parte de dec_fluvial em áreas com registro de uso de barco: o acesso de barco (0 a 1)."],
                ["dec_fluvial_sem_prova", "acesso", "Parte de dec_fluvial sem registro de uso de barco (0 a 1)."],
                ["km_porto_mediano", "acesso", "Distância pelo rio até o porto, em km, a que está metade de quem mora longe de estrada e perto de rio."],
                ["km_porto_prova_mediano", "acesso", "A mesma distância, só nas áreas com registro de uso de barco (km)."],
                ["p_ilha_sem_ligacao", "acesso", "Parte da demanda em ilhas sem escola com EJA e sem ligação por terra com o continente (0 a 1)."],
                ["p_fora_malha", "acesso", "Parte da demanda sem rua, estrada ou trilha a até 100 metros, que anda pelo terreno até ela (0 a 1)."],
                ["p_ate30_so_malha", "acesso", "Parte a até 30 minutos contando só a demanda com via a até 100 metros (0 a 1)."],
                ["p_ate30_v30", "acesso", "Parte a até 30 minutos andando a 3,0 km/h, o passo das pessoas idosas (0 a 1)."],
                ["p_ate30_v48", "acesso", "Parte a até 30 minutos andando a 4,8 km/h (0 a 1)."],
                ["p_ate30_ligacao_reta", "acesso", "Parte a até 30 minutos com o trecho até a via em linha reta, sem o efeito da cobertura do solo (0 a 1)."],
                ["p_fluvial_500", "acesso", "Parte longe de estrada com rio a até 500 metros, em vez de 1 km (0 a 1)."],
                ["p_fluvial_qualquer", "acesso", "Parte longe de estrada com qualquer linha de rio a até 1 km, navegável ou não (0 a 1)."],
                ["n_mun", "oferta", "Número de municípios (não muda com a área)."],
                ["n_mun_com_eja", "oferta", "Municípios com alguma escola com EJA da etapa."],
                ["n_esc_eja", "oferta", "Escolas das redes estadual e municipal com matrícula de EJA da etapa (presencial, semipresencial ou a distância)."],
                ["n_esc_pub", "oferta", "Escolas públicas das redes estadual e municipal com matrícula de ensino fundamental, médio ou EJA."],
                ["mat_eja", "oferta", "Matrículas de EJA das redes estadual e municipal, pelo município da escola (presenciais, semipresenciais ou a distância)."],
                ["mat_pres", "oferta", "Só as matrículas presenciais de EJA (sem dado em 2022 e, em 2010, só no total das etapas)."],
                ["taxa", "oferta", "Taxa de atendimento: mat_eja dividido pela demanda potencial (0 a 1). Compara as matrículas de um ano com a população do Censo; não diz quanto da demanda está na escola."],
                ["taxa_pres", "oferta", "A mesma taxa, só com as matrículas presenciais (0 a 1)."]
        ].filter(function (c) {
                // Só as colunas que existem nos dados
                return c[1] === "lugar" || c[1] === "linha" ||
                        (c[1] === "acesso" && D.acesso[c[0]]) || (c[1] === "oferta" && D.oferta[c[0]]);
        });

        // 1. As linhas da tabela ------------------------------------------------
        function lugaresDoNivel() {
                var r = [];
                var L = D.lugares;
                L.nivel.forEach(function (nv, i) {
                        var entra = nv === est.nivel || (est.nivel === "Região" && nv === "Brasil");
                        if (!entra) {
                                return;
                        }
                        if (est.uf && (nv === "Município" || nv === "Região imediata") && L.uf[i] !== est.uf) {
                                return;
                        }
                        r.push(i);
                });
                return r;
        }
        function lista(valor, todos) {
                return valor === "todos" ? todos : [valor];
        }
        // Os valores de uma linha, já no formato do arquivo (texto)
        function numero(x, casas) {
                if (x === null || x === undefined || (typeof x === "number" && !isFinite(x))) {
                        return "";
                }
                var t = casas === undefined ? String(x) : x.toFixed(casas);
                return est.formato === "br" ? t.replace(".", ",") : t;
        }
        function texto(x) {
                var t = String(x === null || x === undefined ? "" : x);
                var sep = est.formato === "br" ? ";" : ",";
                if (t.indexOf(sep) >= 0 || t.indexOf("\"") >= 0 || t.indexOf("\n") >= 0) {
                        return "\"" + t.replace(/"/g, "\"\"") + "\"";
                }
                return t;
        }
        function linhas() {
                var L = D.lugares;
                var anos = lista(est.ano, EJA.ANOS.map(String)).map(Number);
                var etapas = lista(est.etapa, EJA.ETAPAS);
                var areas = lista(est.area, EJA.SITS);
                var r = [];
                lugaresDoNivel().forEach(function (i) {
                        anos.forEach(function (ano) {
                                etapas.forEach(function (etapa) {
                                        areas.forEach(function (area) {
                                                var o = {ano: ano, etapa: etapa, situacao: area};
                                                r.push(DICIONARIO.map(function (c) {
                                                        var k = c[0];
                                                        if (k === "nivel") {
                                                                return texto(L.nivel[i]);
                                                        }
                                                        if (k === "codigo") {
                                                                return texto(L.codigo[i]);
                                                        }
                                                        if (k === "nome") {
                                                                return texto(L.nome[i]);
                                                        }
                                                        if (k === "uf") {
                                                                return texto(L.nivel[i] === "UF" ? L.codigo[i] : (L.uf[i] || ""));
                                                        }
                                                        if (k === "regiao") {
                                                                return texto(L.nivel[i] === "Região" ? L.codigo[i] :
                                                                             (D.meta.regiao_uf[L.uf[i] || L.codigo[i]] || ""));
                                                        }
                                                        if (k === "ano") {
                                                                return String(ano);
                                                        }
                                                        if (k === "etapa") {
                                                                return etapa;
                                                        }
                                                        if (k === "area") {
                                                                return area;
                                                        }
                                                        var esc = D.meta.escala[k];
                                                        var casas = esc === 10000 ? 4 : (esc === 10 ? 1 : undefined);
                                                        if (c[1] === "oferta") {
                                                                return numero(EJA.of(i, k, o), casas);
                                                        }
                                                        return numero(EJA.v(i, k, o), casas);
                                                }));
                                        });
                                });
                        });
                });
                return r;
        }

        // 2. O arquivo ----------------------------------------------------------------
        function nomeArquivo() {
                var partesNome = ["eja_acessibilidade", est.nivel === "Região" ? "regioes_brasil" :
                                  (est.nivel === "UF" ? "estados" : (est.nivel === "Região imediata" ?
                                                                     "regioes_imediatas" : "municipios"))];
                if (est.uf && (est.nivel === "Município" || est.nivel === "Região imediata")) {
                        partesNome.push(est.uf);
                }
                partesNome.push(est.ano === "todos" ? "2010_2022_2025" : est.ano);
                partesNome.push(est.etapa === "todos" ? "etapas" : est.etapa);
                partesNome.push(est.area === "todos" ? "areas" : est.area.toLowerCase());
                return EJA.normalizar(partesNome.join(" ")).replace(/ /g, "_") + ".csv";
        }
        function baixar() {
                var sep = est.formato === "br" ? ";" : ",";
                var corpo = [DICIONARIO.map(function (c) {
                        return c[0];
                }).join(sep)].concat(linhas().map(function (l) {
                        return l.join(sep);
                })).join("\r\n");
                var blob = new Blob(["\ufeff" + corpo], {type: "text/csv;charset=utf-8"});
                var url = URL.createObjectURL(blob);
                var a = el("a", {href: url, download: nomeArquivo()});
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () {
                        URL.revokeObjectURL(url);
                }, 2000);
        }

        // 3. A prévia e o tamanho ---------------------------------------------------------
        function atualizar() {
                var n = lugaresDoNivel().length * lista(est.ano, EJA.ANOS).length *
                        lista(est.etapa, EJA.ETAPAS).length * lista(est.area, EJA.SITS).length;
                partes.estado.hidden = !(est.nivel === "Município" || est.nivel === "Região imediata");
                partes.resumo.textContent = fmt.n(n) + (n === 1 ? " linha" : " linhas") + " e " +
                        DICIONARIO.length + " colunas. Arquivo: " + nomeArquivo();
                // A prévia: as cinco primeiras linhas, algumas colunas
                var colunas = ["nome", "uf", "ano", "etapa", "area", "demanda", "p_ate30", "tempo_mediano",
                               "n_esc_eja", "taxa"];
                var idx = colunas.map(function (c) {
                        return DICIONARIO.map(function (d) {
                                return d[0];
                        }).indexOf(c);
                });
                var amostra = linhas().slice(0, 5);
                EJA.limpar(partes.previa).appendChild(el("div", {classe: "tabela-rolagem"},
                        el("table", {classe: "tabela"}, [
                                el("caption", {texto: "As primeiras linhas, com algumas das colunas"}),
                                el("thead", null, el("tr", null, colunas.map(function (c, k) {
                                        return el("th", {scope: "col", classe: k > 4 ? "num" : null, texto: c});
                                }))),
                                el("tbody", null, amostra.map(function (l) {
                                        return el("tr", null, idx.map(function (j, k) {
                                                return el(k ? "td" : "th", {scope: k ? null : "row",
                                                                            classe: k > 4 ? "num" : null,
                                                                            texto: l[j].replace(/^"|"$/g, "")});
                                        }));
                                }))
                        ])));
        }

        // 4. A montagem -----------------------------------------------------------------------
        function montar() {
                var ufs = [{valor: "", texto: "Todos os estados"}].concat(D.meta.ufs.map(function (u) {
                        return {valor: u, texto: EJA.nomeUf(u)};
                }).sort(function (a, b) {
                        return a.texto.localeCompare(b.texto, "pt-BR");
                }));
                partes.estado = EJA.seletor("Estado", ufs, est.uf, function (v) {
                        est.uf = v;
                        atualizar();
                });
                partes.resumo = el("p", {classe: "dados-resumo", "aria-live": "polite"});
                partes.previa = el("div");
                var botao = el("button", {type: "button", classe: "botao", texto: "Baixar a tabela (CSV)"});
                botao.addEventListener("click", baixar);
                var planilha = D.meta.planilha ?
                        el("p", null, el("a", {classe: "botao botao-claro", href: D.meta.planilha, download: ""},
                                         "Baixar o banco de dados completo (planilha xlsx)")) : null;
                alvo.appendChild(el("section", {classe: "abertura abertura-texto-so", "aria-labelledby": "t-dados"},
                        el("div", {classe: "largura texto-estreito"}, [
                                el("p", {classe: "sobretitulo", texto: "Baixar os dados"}),
                                el("h1", {id: "t-dados", texto: "Os números do site, em tabela"}),
                                el("p", {classe: "lead",
                                         texto: "Escolha o recorte e baixe um arquivo CSV, que abre em qualquer planilha. Uma linha para cada lugar, ano, etapa e área."}),
                                planilha
                        ])));
                alvo.appendChild(el("section", {classe: "bloco", "aria-labelledby": "t-dados-escolha"},
                        el("div", {classe: "largura texto-estreito"}, [
                                el("h2", {id: "t-dados-escolha", texto: "O recorte"}),
                                el("div", {classe: "bloco-corpo dados-controles"}, [
                                        EJA.seletor("Lugares", NIVEIS, est.nivel, function (v) {
                                                est.nivel = v;
                                                atualizar();
                                        }),
                                        partes.estado,
                                        EJA.seletor("Ano", [{valor: "todos", texto: "Os três anos"}].concat(
                                                EJA.ANOS.map(function (a) {
                                                        return {valor: String(a), texto: String(a)};
                                                })), est.ano, function (v) {
                                                est.ano = v;
                                                atualizar();
                                        }),
                                        EJA.seletor("Etapa de ensino", EJA.ETAPAS.map(function (e) {
                                                return {valor: e, texto: EJA.rotulos.etapa[e]};
                                        }).concat([{valor: "todos", texto: "As três (uma linha para cada)"}]),
                                                    est.etapa, function (v) {
                                                est.etapa = v;
                                                atualizar();
                                        }),
                                        EJA.seletor("Área", EJA.SITS.map(function (s) {
                                                return {valor: s, texto: EJA.rotulos.situacao[s]};
                                        }).concat([{valor: "todos", texto: "As três (uma linha para cada)"}]),
                                                    est.area, function (v) {
                                                est.area = v;
                                                atualizar();
                                        }),
                                        EJA.seletor("Formato", [
                                                {valor: "br", texto: "Português (; e vírgula decimal)"},
                                                {valor: "int", texto: "Internacional (, e ponto decimal)"}
                                        ], est.formato, function (v) {
                                                est.formato = v;
                                                atualizar();
                                        })
                                ]),
                                partes.resumo,
                                el("p", null, botao),
                                partes.previa
                        ])));
                alvo.appendChild(el("section", {classe: "bloco bloco-alt", "aria-labelledby": "t-dados-colunas"},
                        el("div", {classe: "largura texto-estreito"}, [
                                el("h2", {id: "t-dados-colunas", texto: "O que diz cada coluna"}),
                                el("p", {classe: "bloco-frase",
                                         texto: "As proporções vão de 0 a 1 (0,6131 quer dizer 61,31%). As colunas da oferta (escolas, matrículas, taxa de atendimento) não mudam com a área. " +
                                                 EJA.FRASE_PRESIDIO_LUGAR}),
                                el("dl", {classe: "lista-definicoes lista-colunas"}, DICIONARIO.reduce(function (acc, c) {
                                        acc.push(el("dt", null, el("code", {texto: c[0]})));
                                        acc.push(el("dd", {texto: c[2]}));
                                        return acc;
                                }, []))
                        ])));
                atualizar();
        }

        EJA.paginas.dados = {
                mostrar: function () {
                        if (!montada) {
                                montada = true;
                                montar();
                        }
                        return "Baixar os dados";
                }
        };
})();
