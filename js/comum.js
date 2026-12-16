/* =============================================================================
   comum.js

   A base do site: lê os dados gravados pelo script 10_site.R (dados/base.js,
   carregado antes deste arquivo), guarda o estado dos filtros, formata os
   números à brasileira, monta os elementos da página, mostra a dica ao
   passar o mouse (ou ao chegar pelo teclado), carrega sob demanda os
   arquivos de dados pesados e troca de página pelo endereço:
     #/inicio  #/mapa  #/lugar/<nível>/<código>  #/comparar  #/tabela
     #/sobre

   Os dados vêm em colunas (uma lista por medida). Cada lugar ocupa 27
   posições nas medidas de acesso (situação > ano > etapa), 9 na oferta
   (ano > etapa) e 1 na mudança de 2010 para 2022. As proporções vêm
   multiplicadas por 10.000 e os km por 10 (a escala de cada medida está
   em dados.meta.escala). Posição vazia = sem dado. Duas medidas do
   acesso.csv não vêm nos dados, porque são outras com outro nome: a
   decomposição "escola com EJA a até 30 min" (dec_perto) é a proporção a
   até 30 minutos (p_ate30), e a proporção a mais de 60 minutos (p_alem60)
   é 1 menos a proporção a até 60 (p_ate60).

   Os níveis, de cima para baixo: Brasil (só com as 27 UFs), grande região
   (quando todas as suas UFs estão no site), UF, região imediata e
   município; a concentração urbana fica ao lado, ligada à UF e aos seus
   municípios.
   ============================================================================= */
(function () {
        "use strict";

        var EJA = window.EJA;
        var D = EJA.dados;

        // 1. Constantes ------------------------------------------------------
        EJA.SITS = D.meta.situacoes;
        EJA.ANOS = D.meta.anos;
        EJA.ETAPAS = D.meta.etapas;
        var N_AC = EJA.SITS.length * EJA.ANOS.length * EJA.ETAPAS.length;
        var N_OF = EJA.ANOS.length * EJA.ETAPAS.length;

        EJA.rotulos = {
                etapa: {
                        total: "Total",
                        fund: "Ensino fundamental",
                        medio: "Ensino médio"
                },
                // O que cada etapa compara (a demanda da etapa com a escola
                // com EJA da mesma etapa)
                etapaFrase: {
                        total: "toda a demanda potencial, até a escola com EJA de qualquer etapa",
                        fund: "a demanda potencial do ensino fundamental, até a escola com EJA de ensino fundamental",
                        medio: "a demanda potencial do ensino médio, até a escola com EJA de ensino médio"
                },
                // O que cada ano junta: as escolas do ano e a demanda do
                // Censo Demográfico mais recente
                anoFrase: {
                        2010: "Escolas com EJA de 2010 e demanda potencial do Censo 2010",
                        2022: "Escolas com EJA de 2022 e demanda potencial do Censo 2022",
                        2025: "Escolas com EJA de 2025 e demanda potencial do Censo 2022"
                },
                nivel: {
                        "Brasil": "País",
                        "Região": "Grande região",
                        "UF": "Unidade da federação",
                        "Região imediata": "Região imediata",
                        "Unidade": "Concentração urbana",
                        "Município": "Município"
                },
                nivelPlural: {
                        "Brasil": "Brasil",
                        "Região": "Grandes regiões",
                        "UF": "Unidades da federação",
                        "Região imediata": "Regiões imediatas",
                        "Unidade": "Concentrações urbanas",
                        "Município": "Municípios"
                },
                situacao: {
                        Total: "Total",
                        Urbana: "Área urbana",
                        Rural: "Área rural"
                },
                // Nas frases ("2025 · todas as etapas · áreas urbana e rural")
                etapaCurta: {
                        total: "todas as etapas",
                        fund: "ensino fundamental",
                        medio: "ensino médio"
                },
                situacaoCurta: {
                        Total: "áreas urbana e rural",
                        Urbana: "área urbana",
                        Rural: "área rural"
                }
        };
        // O Censo Demográfico da demanda de cada ano
        EJA.censo = function (ano) {
                return ano === 2010 ? "Censo 2010" : "Censo 2022";
        };
        // O recorte escolhido, numa linha: ano, etapa e situação do domicílio
        // (sem o ano ou sem a situação quando a medida não depende deles)
        EJA.contexto = function (o, semAno, semSituacao) {
                var p = [];
                if (!semAno) {
                        p.push(String(o.ano));
                }
                p.push(EJA.rotulos.etapaCurta[o.etapa]);
                if (!semSituacao) {
                        p.push(EJA.rotulos.situacaoCurta[o.situacao]);
                }
                return p.join(" · ");
        };
        // O recorte de uma medida: a variação vai de 2010 a 2025; a mudança
        // de 2010 para 2022 só existe para todas as etapas e as duas áreas;
        // a oferta não depende da situação do domicílio
        EJA.contextoMedida = function (chave, o) {
                var m = EJA.MEDIDAS[chave] || {};
                if (m.mudanca) {
                        return "2010 → 2022 · todas as etapas · áreas urbana e rural";
                }
                if (m.semAno) {
                        return EJA.ANOS[0] + " → " + EJA.ANOS[EJA.ANOS.length - 1] + " · " +
                                EJA.contexto(o, true);
                }
                return EJA.contexto(o, false, m.oferta);
        };

        // As cores do projeto: as mesmas dos mapas (07_mapas.R) e das figuras
        // dos relatórios (documentos/relatorio/_figuras.R)
        EJA.cores = {
                texto: "#1e1e1e",
                texto2: "#5c5c5c",
                grade: "#e6e3dd",
                anos: {2010: "#c4b5bc", 2022: "#8a737c", 2025: "#3c3135"},
                redes: {estadual: "#bfa35c", municipal: "#da6f4a"},
                malva: {escura: "#3c3135", media: "#5e4e54", clara: "#9a858e",
                        muitoClara: "#d9cfd3"},
                fluvial: "#3c6e8f",
                // Proporção da demanda perto: da terracota (pouca) ao verde
                prop5: ["#9d4333", "#f0855e", "#f0d685", "#819984", "#384b3c"],
                // Variação: perda em terracota e laranja, neutro, ganho em verde
                diverg5: ["#9d4333", "#f0855e", "#eeeeee", "#819984", "#384b3c"],
                // Quantidades e partes da demanda: malva, do claro ao escuro
                malva6: ["#ece6e8", "#d9cfd3", "#b8a8ae", "#9a858e", "#5e4e54",
                         "#3c3135"],
                // Km pelo rio até o porto: azul, do escuro (perto) ao claro
                km5: ["#08306b", "#2171b5", "#6baed6", "#9ecae1", "#deebf7"]
        };

        // Faixas de tempo a pé nas barras (base: toda a demanda; a última
        // inclui quem passa de 120 minutos, o limite do cálculo, e quem não
        // tem caminho a pé)
        EJA.FAIXAS = [
                {nome: "até 15 min", cor: "#384b3c"},
                {nome: "15 a 30 min", cor: "#819984"},
                {nome: "30 a 45 min", cor: "#f0d685"},
                {nome: "45 a 60 min", cor: "#f0855e"},
                {nome: "mais de 60 min ou sem caminho", cor: "#9d4333"}
        ];
        // Faixas de tempo das células do mapa (o tempo exato é conhecido)
        EJA.FAIXAS_CEL = [
                {nome: "até 15 min", cor: "#384b3c"},
                {nome: "15 a 30 min", cor: "#819984"},
                {nome: "30 a 45 min", cor: "#f0d685"},
                {nome: "45 a 60 min", cor: "#f0855e"},
                {nome: "60 a 120 min", cor: "#9d4333"},
                {nome: "mais de 120 min ou sem caminho", cor: "#4a1f18"}
        ];
        // Decomposição da demanda a 30 minutos (base: toda a demanda; as
        // cinco partes somam 100%, com a quinta, longe de via mapeada e perto
        // de rio, em duas: com prova de uso de barco, o acesso fluvial, e sem
        // ela, que não é acesso de barco)
        EJA.DECOMP = [
                {chave: "dec_perto", nome: "Escola com EJA a até 30 min",
                 cor: "#536857"},
                {chave: "dec_escola_sem_eja",
                 nome: "Escola pública a até 30 min, sem EJA", cor: "#f0d685"},
                {chave: "dec_sem_escola", nome: "Sem escola pública a até 30 min",
                 cor: "#f0855e"},
                {chave: "dec_mun_sem_eja", nome: "Município sem escola com EJA",
                 cor: "#9d4333"},
                {chave: "dec_fluvial_prova", nome: "Acesso fluvial (com prova de uso de barco)",
                 cor: "#3c6e8f"},
                {chave: "dec_fluvial_sem_prova",
                 nome: "Longe de via mapeada, perto de rio, sem prova de uso de barco", cor: "#a9b8c4"}
        ];
        // Acesso da origem à malha viária (as cores do mapa 11 do 07): na
        // malha, o tempo é o do caminho pelas vias; fora dela, o da
        // superfície de atrito; longe de via mapeada e perto de rio é a parte
        // da área rural sem via a até 1,6 km, a até 1 km da rede de barco e
        // sem escola com EJA a até 30 minutos (depende do ano e da etapa); só
        // a parte com prova de uso de barco é acesso fluvial
        EJA.ACESSO = [
                {nome: "Na malha viária (via a até 100 m)", cor: "#cfd8d0"},
                {nome: "Fora da malha (superfície de atrito)", cor: "#f0855e"},
                {nome: "Acesso fluvial (com prova de uso de barco)", cor: "#3c6e8f"},
                {nome: "Longe de via mapeada, perto de rio, sem prova de uso de barco", cor: "#a9b8c4"}
        ];

        // 2. Estado dos filtros (o mesmo em todas as páginas) ----------------
        EJA.estado = {
                ano: EJA.ANOS[EJA.ANOS.length - 1],
                etapa: "total",
                situacao: "Total",
                comparar: []
        };

        // 3. Lugares ---------------------------------------------------------
        var Lg = D.lugares;
        EJA.lugares = Lg.nivel.map(function (nv, i) {
                return {
                        i: i,
                        nivel: nv,
                        codigo: Lg.codigo[i],
                        nome: Lg.nome[i],
                        uf: Lg.uf[i] || "",
                        pai: Lg.pai[i],
                        cu: Lg.cu[i],
                        paiI: null,
                        filhos: []
                };
        });
        EJA.porChave = {};
        EJA.lugares.forEach(function (l) {
                EJA.porChave[l.nivel + "|" + l.codigo] = l.i;
        });
        // O nível de cima de cada nível, para a navegação
        var NIVEL_PAI = {
                "Município": "Região imediata",
                "Região imediata": "UF",
                "Unidade": "UF",
                "UF": "Região",
                "Região": "Brasil"
        };
        EJA.lugares.forEach(function (l) {
                if (!l.pai || !NIVEL_PAI[l.nivel]) {
                        return;
                }
                var p = EJA.porChave[NIVEL_PAI[l.nivel] + "|" + l.pai];
                if (p !== undefined) {
                        l.paiI = p;
                        EJA.lugares[p].filhos.push(l.i);
                }
                // A concentração urbana que atravessa a divisa é filha de
                // cada UF em que está
                if (l.nivel === "Unidade") {
                        l.uf.split("/").slice(1).forEach(function (u) {
                                var q = EJA.porChave["UF|" + u];
                                if (q !== undefined) {
                                        EJA.lugares[q].filhos.push(l.i);
                                }
                        });
                }
        });
        // Os municípios de cada concentração urbana
        EJA.lugares.forEach(function (l) {
                if (l.cu) {
                        var c = EJA.porChave["Unidade|" + l.cu];
                        if (c !== undefined) {
                                l.cuI = c;
                                EJA.lugares[c].filhos.push(l.i);
                        }
                }
        });
        EJA.lugar = function (nivel, codigo) {
                var i = EJA.porChave[nivel + "|" + codigo];
                return i === undefined ? null : EJA.lugares[i];
        };
        // O lugar não tem UF própria (Brasil, grande região) ou é a UF
        EJA.semUf = function (l) {
                return l.nivel === "Brasil" || l.nivel === "Região" || l.nivel === "UF";
        };
        // Os territórios de cima: o Brasil; sem ele, as grandes regiões
        // calculadas e as UFs cuja grande região não está inteira no site
        EJA.topo = EJA.lugares.filter(function (l) {
                return (l.nivel === "Brasil" || l.nivel === "Região" || l.nivel === "UF") &&
                        l.paiI === null;
        });
        // Os territórios em destaque (página inicial e lista de lugares): o
        // Brasil e as grandes regiões, ou os territórios de cima
        var brasil = EJA.lugar("Brasil", "Brasil");
        EJA.destaques = brasil ? [brasil].concat(brasil.filhos.map(function (k) {
                return EJA.lugares[k];
        })) : EJA.topo;
        // Do território de cima até o lugar (as migalhas de navegação)
        EJA.cadeia = function (l) {
                var c = [l];
                var atual = l;
                while (atual.paiI !== null) {
                        atual = EJA.lugares[atual.paiI];
                        c.unshift(atual);
                }
                return c;
        };
        // Nome do lugar com o nível e a UF, para listas e dicas
        EJA.nomeLongo = function (l) {
                if (EJA.semUf(l)) {
                        return l.nome;
                }
                var nv = l.nivel === "Município" ? "" :
                        EJA.rotulos.nivel[l.nivel].toLowerCase() + ", ";
                return l.nome + " (" + nv + l.uf + ")";
        };
        EJA.endereco = function (l) {
                return "#/lugar/" + encodeURIComponent(l.nivel) + "/" +
                        encodeURIComponent(l.codigo);
        };

        // 4. Valores ---------------------------------------------------------
        function opcoes(o) {
                o = o || {};
                return {
                        situacao: o.situacao || EJA.estado.situacao,
                        ano: o.ano || EJA.estado.ano,
                        etapa: o.etapa || EJA.estado.etapa
                };
        }
        // Uma medida do acesso.csv (sem dado: null)
        EJA.v = function (i, medida, o) {
                o = opcoes(o);
                if (medida === "dec_perto") {
                        medida = "p_ate30";
                }
                if (medida === "p_alem60") {
                        var p60 = EJA.v(i, "p_ate60", o);
                        return p60 === null ? null : 1 - p60;
                }
                var pos = i * N_AC +
                        EJA.SITS.indexOf(o.situacao) * 9 +
                        EJA.ANOS.indexOf(o.ano) * 3 +
                        EJA.ETAPAS.indexOf(o.etapa);
                var col = D.acesso[medida];
                var x = col ? col[pos] : undefined;
                if (x === undefined || x === null) {
                        return null;
                }
                var esc = D.meta.escala[medida];
                return esc ? x / esc : x;
        };
        // Uma medida do oferta.csv (sem situação do domicílio)
        EJA.of = function (i, medida, o) {
                o = opcoes(o);
                var pos = i * N_OF + EJA.ANOS.indexOf(o.ano) * 3 +
                        EJA.ETAPAS.indexOf(o.etapa);
                var x = D.oferta[medida][pos];
                if (x === undefined || x === null) {
                        return null;
                }
                var esc = D.meta.escala[medida];
                return esc ? x / esc : x;
        };
        // Uma medida da mudança de 2010 para 2022 (diag_mudanca.csv: todas
        // as etapas, áreas urbana e rural; a região imediata não tem)
        EJA.mud = function (i, medida) {
                var x = D.mudanca[medida][i];
                return x === undefined || x === null ? null : x / 1e4;
        };
        // A curva acumulada (UF, grande região e Brasil): 121 proporções,
        // minuto a minuto, ou null
        EJA.curva = function (l, o) {
                o = opcoes(o);
                var c = D.curvas[l.nivel + "|" + l.codigo];
                if (!c) {
                        return null;
                }
                var s = c[EJA.SITS.indexOf(o.situacao) * 9 +
                          EJA.ANOS.indexOf(o.ano) * 3 +
                          EJA.ETAPAS.indexOf(o.etapa)];
                if (!s) {
                        return null;
                }
                return s.map(function (x) {
                        return x === undefined ? null : x / 1e4;
                });
        };
        // O tempo mediano: null quando não há demanda; Infinity quando mais
        // da metade da demanda está a mais de 120 minutos
        EJA.tempoMediano = function (i, o) {
                var t = EJA.v(i, "tempo_mediano", o);
                if (t !== null) {
                        return t;
                }
                var dm = EJA.v(i, "demanda", o);
                return dm > 0 ? Infinity : null;
        };

        // 5. Medidas (seletores do mapa, da comparação e do ranking) ---------
        // tipo: prop (proporção), min (minutos), pp (pontos percentuais), km,
        // n (quantidade). escala: as classes do mapa. oferta: a medida é do
        // oferta.csv (não depende da situação do domicílio). semAno: compara
        // o primeiro e o último ano. mudanca: do diag_mudanca.csv (2010 para
        // 2022, todas as etapas, áreas urbana e rural). anos: os anos em que
        // existe
        var BASE = "base: toda a demanda potencial da etapa";
        EJA.MEDIDAS = {
                p_ate30: {nome: "Demanda a até 30 min de escola com EJA",
                          grupo: "Tempo a pé", tipo: "prop", escala: "prop5",
                          nota: BASE},
                p_ate15: {nome: "Demanda a até 15 min de escola com EJA",
                          grupo: "Tempo a pé", tipo: "prop", escala: "prop5",
                          nota: BASE},
                p_ate45: {nome: "Demanda a até 45 min de escola com EJA",
                          grupo: "Tempo a pé", tipo: "prop", escala: "prop5",
                          nota: BASE},
                p_ate60: {nome: "Demanda a até 60 min de escola com EJA",
                          grupo: "Tempo a pé", tipo: "prop", escala: "prop5",
                          nota: BASE},
                tempo_mediano: {nome: "Tempo mediano a pé até a escola com EJA",
                                grupo: "Tempo a pé", tipo: "min",
                                escala: "tempo",
                                nota: "a metade da demanda está a até esse tempo; \"mais de 120 min\" quando mais da metade passa do limite do cálculo"},
                var30: {nome: "Variação de 2010 a 2025 da demanda a até 30 min",
                        grupo: "Mudança no tempo", tipo: "pp", escala: "diverg",
                        semAno: true,
                        nota: "pontos percentuais; 2010 com as escolas e a demanda do Censo 2010, 2025 com as escolas de 2025 e a demanda do Censo 2022: a variação junta a mudança das escolas e a de onde mora a demanda"},
                efeito_escolas: {nome: "Mudança de 2010 a 2022 que vem das escolas",
                                 grupo: "Mudança no tempo", tipo: "pp",
                                 escala: "diverg", mudanca: true,
                                 nota: "pontos percentuais: a demanda do Censo 2022 a até 30 min das escolas com EJA de 2022, menos a das escolas de 2010"},
                efeito_populacao: {nome: "Mudança de 2010 a 2022 que vem de onde mora a demanda",
                                   grupo: "Mudança no tempo", tipo: "pp",
                                   escala: "diverg", mudanca: true,
                                   nota: "pontos percentuais: com as escolas com EJA de 2010, a parte a até 30 min da demanda do Censo 2022 menos a da demanda do Censo 2010"},
                dec_escola_sem_eja: {nome: "Escola pública a até 30 min, sem EJA",
                                     grupo: "Decomposição a 30 min",
                                     tipo: "prop", escala: "parte",
                                     nota: "a mais de 30 min da EJA, fora da categoria longe de via mapeada e perto de rio, em município com EJA, a até 30 min de escola pública sem EJA da etapa; base: toda a demanda"},
                dec_sem_escola: {nome: "Sem escola pública a até 30 min",
                                 grupo: "Decomposição a 30 min", tipo: "prop",
                                 escala: "parte",
                                 nota: "a mais de 30 min da EJA, fora da categoria longe de via mapeada e perto de rio, em município com EJA, sem escola pública a até 30 min; base: toda a demanda"},
                dec_mun_sem_eja: {nome: "Município sem escola com EJA",
                                  grupo: "Decomposição a 30 min",
                                  tipo: "prop", escala: "parte",
                                  nota: "a mais de 30 min da EJA, fora da categoria longe de via mapeada e perto de rio, em município sem escola com EJA da etapa no ano; base: toda a demanda"},
                dec_fluvial_prova: {nome: "Acesso fluvial (com prova de uso de barco)",
                                    grupo: "Decomposição a 30 min", tipo: "prop",
                                    escala: "parte",
                                    nota: "área rural, sem via a até 1,6 km, a até 1 km da rede de barco (rio navegável, linha de barco ou água larga), sem escola com EJA a até 30 min a pé e com prova de uso de barco (Censo 2022, PNATE aquaviário ou Censo Escolar); base: toda a demanda"},
                dec_fluvial_sem_prova: {nome: "Longe de via mapeada, perto de rio, sem prova de uso de barco",
                                        grupo: "Decomposição a 30 min", tipo: "prop",
                                        escala: "parte",
                                        nota: "área rural, sem via a até 1,6 km, a até 1 km da rede de barco e sem escola com EJA a até 30 min a pé, sem prova de uso de barco: não é acesso de barco; base: toda a demanda"},
                p_ilha_sem_ligacao: {nome: "Em ilha sem EJA e sem ligação por terra",
                                     grupo: "Malha viária e acesso fluvial", tipo: "prop",
                                     escala: "parte",
                                     nota: "a demanda em ilha sem escola com EJA no ano e sem ponte, aterro ou estrada até o continente; marca ao lado da decomposição, que não muda; base: toda a demanda"},
                p_fora_malha: {nome: "Fora da malha viária",
                               grupo: "Malha viária e acesso fluvial", tipo: "prop",
                               escala: "parte",
                               nota: "via a mais de 100 m, nenhuma via, ou com rio, lago ou represa no caminho até ela: o tempo a pé vem da superfície de atrito da cobertura do solo até a malha; base: toda a demanda"},
                km_porto_mediano: {nome: "Km pela rede de barco até o porto (longe de via mapeada, perto de rio, mediana)",
                                   grupo: "Malha viária e acesso fluvial", tipo: "km",
                                   escala: "km",
                                   nota: "a distância pela rede de barco até o porto (ponto da rede a até 30 min a pé de escola com EJA; o caminho não passa por barragem) que a metade da demanda longe de via mapeada e perto de rio, com e sem prova de uso de barco, não ultrapassa"},
                km_porto_prova_mediano: {nome: "Km pela rede de barco até o porto (acesso fluvial, mediana)",
                                         grupo: "Malha viária e acesso fluvial", tipo: "km",
                                         escala: "km",
                                         nota: "a mesma distância, só na demanda com prova de uso de barco"},
                p_ate30_v30: {nome: "A até 30 min, a 3,0 km/h",
                              grupo: "Sensibilidade", tipo: "prop", escala: "prop5",
                              nota: "a velocidade das pessoas idosas, e não 3,6 km/h: a mesma que a até 25 min a 3,6 km/h; base: toda a demanda"},
                p_ate30_v48: {nome: "A até 30 min, a 4,8 km/h",
                              grupo: "Sensibilidade", tipo: "prop", escala: "prop5",
                              nota: "a velocidade confortável dos adultos: a mesma que a até 40 min a 3,6 km/h; base: toda a demanda"},
                p_ate30_ligacao_reta: {nome: "A até 30 min, trecho até a via em linha reta",
                                       grupo: "Sensibilidade", tipo: "prop",
                                       escala: "prop5",
                                       nota: "a ligação em linha reta: toda residência com via a até 1,6 km chega a ela em linha reta a 3,6 km/h, sem o atrito da cobertura do solo; a caminhada pelo terreno só para quem não tem via a até 1,6 km; base: toda a demanda"},
                p_ate30_so_malha: {nome: "A até 30 min, só a demanda na malha viária",
                                   grupo: "Sensibilidade", tipo: "prop",
                                   escala: "prop5",
                                   nota: "a parte da demanda que está na malha viária e a até 30 min; a diferença para a medida principal é o que a caminhada fora da malha acrescenta; base: toda a demanda"},
                p_fluvial_500: {nome: "Longe de via mapeada, perto de rio: rede de barco a até 500 m",
                                grupo: "Sensibilidade", tipo: "prop",
                                escala: "parte",
                                nota: "a categoria longe de via mapeada e perto de rio (com e sem prova de uso de barco) com a rede de barco a até 500 m, e não 1 km; base: toda a demanda"},
                p_fluvial_qualquer: {nome: "Longe de via mapeada, perto de rio: qualquer rio a até 1 km",
                                     grupo: "Sensibilidade", tipo: "prop",
                                     escala: "parte",
                                     nota: "a categoria longe de via mapeada e perto de rio (com e sem prova de uso de barco) com qualquer linha de rio do OpenStreetMap a até 1 km, navegável ou não, no lugar da rede de barco (que inclui também as linhas de barco e a água larga); base: toda a demanda"},
                taxa: {nome: "Taxa de atendimento (todas as mediações)",
                       grupo: "Oferta", tipo: "prop", escala: "taxa",
                       oferta: true,
                       nota: "matrículas de EJA das redes estadual e municipal (presencial, semipresencial ou a distância) ÷ demanda potencial (a do Censo 2010 em 2010; a do Censo 2022 em 2022 e 2025); compara fluxo com estoque"},
                taxa_pres: {nome: "Taxa de atendimento presencial",
                            grupo: "Oferta", tipo: "prop", escala: "taxa",
                            oferta: true, anos: [2010, 2025],
                            nota: "matrículas presenciais de EJA ÷ demanda potencial; em 2010, só o total das etapas; em 2025, a medida do estudo da oferta e da demanda de EJA desta pesquisa"},
                n_esc_eja: {nome: "Escolas com EJA", grupo: "Oferta",
                            tipo: "n", escala: "quantis", oferta: true,
                            nota: "redes estadual e municipal, pela localização da escola"},
                demanda: {nome: "Demanda potencial", grupo: "Demanda",
                          tipo: "n", escala: "quantis",
                          nota: "Censo 2010 em 2010; Censo 2022 em 2022 e 2025"}
        };
        // O valor de uma medida num lugar (null: sem dado)
        EJA.valor = function (i, chave, o) {
                o = opcoes(o);
                var m = EJA.MEDIDAS[chave];
                if (chave === "var30") {
                        var a = EJA.v(i, "p_ate30", {situacao: o.situacao,
                                                     etapa: o.etapa,
                                                     ano: EJA.ANOS[0]});
                        var b = EJA.v(i, "p_ate30", {situacao: o.situacao,
                                                     etapa: o.etapa,
                                                     ano: EJA.ANOS[EJA.ANOS.length - 1]});
                        return a === null || b === null ? null : b - a;
                }
                if (chave === "tempo_mediano") {
                        return EJA.tempoMediano(i, o);
                }
                if (m && m.mudanca) {
                        return EJA.mud(i, chave);
                }
                if (m && m.oferta) {
                        if (m.anos && m.anos.indexOf(o.ano) < 0) {
                                return null;
                        }
                        return EJA.of(i, chave, o);
                }
                return EJA.v(i, chave, o);
        };
        EJA.formatar = function (chave, x) {
                var m = EJA.MEDIDAS[chave];
                var t = m ? m.tipo : "n";
                if (t === "prop") {
                        return EJA.fmt.pct(x, chave.indexOf("taxa") === 0 ? 1 : 0);
                }
                if (t === "min") {
                        return EJA.fmt.min(x);
                }
                if (t === "pp") {
                        return EJA.fmt.pp(x);
                }
                if (t === "km") {
                        return EJA.fmt.km(x);
                }
                return EJA.fmt.n(x);
        };

        // 6. Formatação (vírgula decimal, ponto de milhar, sinal de menos) --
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
        EJA.fmt = {
                n: function (x) {
                        if (x === null || x === undefined || isNaN(x)) {
                                return "s/d";
                        }
                        return nf(0).format(Math.round(x)).replace("-", "−");
                },
                dec: function (x, d) {
                        if (x === null || x === undefined || isNaN(x)) {
                                return "s/d";
                        }
                        return nf(d).format(x).replace("-", "−");
                },
                pct: function (x, d) {
                        if (x === null || x === undefined || isNaN(x)) {
                                return "s/d";
                        }
                        return nf(d || 0).format(100 * x).replace("-", "−") + "%";
                },
                pp: function (x) {
                        if (x === null || x === undefined || isNaN(x)) {
                                return "s/d";
                        }
                        var s = nf(1).format(100 * x).replace("-", "−");
                        return (x > 0 ? "+" : "") + s + " p.p.";
                },
                min: function (x) {
                        if (x === null || x === undefined) {
                                return "s/d";
                        }
                        if (x === Infinity) {
                                return "mais de 120 min";
                        }
                        return nf(0).format(x) + " min";
                },
                km: function (x) {
                        if (x === null || x === undefined || isNaN(x)) {
                                return "s/d";
                        }
                        return nf(1).format(x) + " km";
                },
                // Quantidade em palavras curtas (12,3 mil; 1,2 milhão)
                curto: function (x) {
                        if (x === null || x === undefined) {
                                return "s/d";
                        }
                        if (x >= 1e6) {
                                return nf(1).format(x / 1e6) + (x < 2e6 ? " milhão" : " milhões");
                        }
                        if (x >= 1e4) {
                                return nf(1).format(x / 1e3) + " mil";
                        }
                        return nf(0).format(Math.round(x));
                }
        };

        // 7. Elementos da página ---------------------------------------------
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

        // 8. Dica (ao passar o mouse ou ao focar pelo teclado) ---------------
        // conteudo: {titulo, linhas: [{valor, rotulo, cor, forma, forte}],
        // nota}. O valor vem primeiro e forte; o nome da série depois
        var dica = document.getElementById("dica");
        EJA.dica = {
                mostrar: function (conteudo, x, y) {
                        EJA.limpar(dica);
                        if (conteudo.titulo) {
                                dica.appendChild(EJA.el("div", {classe: "dica-titulo",
                                                                texto: conteudo.titulo}));
                        }
                        (conteudo.linhas || []).forEach(function (l) {
                                var linha = EJA.el("div", {classe: "dica-linha" +
                                                           (l.forte ? " forte" : "")});
                                if (l.cor) {
                                        linha.appendChild(EJA.el("span", {
                                                classe: "dica-chave " + (l.forma || "traco"),
                                                style: "background:" + l.cor
                                        }));
                                }
                                linha.appendChild(EJA.el("span", {classe: "dica-valor",
                                                                  texto: l.valor}));
                                if (l.rotulo) {
                                        linha.appendChild(EJA.el("span", {classe: "dica-rotulo",
                                                                          texto: l.rotulo}));
                                }
                                dica.appendChild(linha);
                        });
                        if (conteudo.nota) {
                                dica.appendChild(EJA.el("div", {classe: "dica-nota",
                                                                texto: conteudo.nota}));
                        }
                        dica.hidden = false;
                        EJA.dica.posicionar(x, y);
                },
                posicionar: function (x, y) {
                        var w = dica.offsetWidth;
                        var h = dica.offsetHeight;
                        var px = x + 16;
                        var py = y + 16;
                        if (px + w > window.innerWidth - 8) {
                                px = Math.max(8, x - w - 16);
                        }
                        if (py + h > window.innerHeight - 8) {
                                py = Math.max(8, y - h - 12);
                        }
                        dica.style.left = px + "px";
                        dica.style.top = py + "px";
                },
                esconder: function () {
                        dica.hidden = true;
                }
        };
        // Liga a dica a um elemento: mouse e foco do teclado mostram o mesmo
        EJA.comDica = function (no, conteudoFn, aoAtivar) {
                no.addEventListener("pointermove", function (ev) {
                        EJA.dica.mostrar(conteudoFn(), ev.clientX, ev.clientY);
                        if (aoAtivar) {
                                aoAtivar(true);
                        }
                });
                no.addEventListener("pointerleave", function () {
                        EJA.dica.esconder();
                        if (aoAtivar) {
                                aoAtivar(false);
                        }
                });
                no.addEventListener("focus", function () {
                        var r = no.getBoundingClientRect();
                        EJA.dica.mostrar(conteudoFn(), r.left + r.width / 2, r.bottom);
                        if (aoAtivar) {
                                aoAtivar(true);
                        }
                });
                no.addEventListener("blur", function () {
                        EJA.dica.esconder();
                        if (aoAtivar) {
                                aoAtivar(false);
                        }
                });
        };

        // 9. Arquivos de dados sob demanda -----------------------------------
        // Um <script> novo (o navegador não deixa ler arquivos do disco de
        // outro jeito quando a página é aberta com duplo clique)
        EJA.carregar = function (src, pronto, erro) {
                var s = document.createElement("script");
                s.src = src;
                s.charset = "utf-8";
                s.onload = function () {
                        if (pronto) {
                                pronto();
                        }
                };
                s.onerror = function () {
                        if (erro) {
                                erro();
                        }
                };
                document.head.appendChild(s);
                return s;
        };

        // 10. Controles ------------------------------------------------------
        // Um grupo de botões em que só um fica escolhido
        EJA.botoes = function (rotulo, opcoesB, atual, aoMudar) {
                var grupo = EJA.el("div", {classe: "botoes", role: "group",
                                          "aria-label": rotulo});
                opcoesB.forEach(function (o) {
                        var b = EJA.el("button", {
                                type: "button",
                                "aria-pressed": String(o.valor === atual),
                                disabled: o.desativado ? true : null,
                                title: o.titulo || null,
                                texto: o.texto
                        });
                        b.addEventListener("click", function () {
                                grupo.querySelectorAll("button").forEach(function (x) {
                                        x.setAttribute("aria-pressed", String(x === b));
                                });
                                aoMudar(o.valor);
                        });
                        grupo.appendChild(b);
                });
                return EJA.el("div", {classe: "controle"}, [
                        EJA.el("span", {classe: "controle-rotulo", texto: rotulo}),
                        grupo
                ]);
        };
        // Uma lista de escolha (select), com grupos opcionais
        EJA.lista = function (rotulo, itens, atual, aoMudar, id) {
                var sel = EJA.el("select", {id: id});
                var grupos = {};
                itens.forEach(function (it) {
                        var pai = sel;
                        if (it.grupo) {
                                if (!grupos[it.grupo]) {
                                        grupos[it.grupo] = EJA.el("optgroup", {label: it.grupo});
                                        sel.appendChild(grupos[it.grupo]);
                                }
                                pai = grupos[it.grupo];
                        }
                        pai.appendChild(EJA.el("option", {
                                value: it.valor,
                                selected: String(it.valor) === String(atual) ? true : null,
                                texto: it.texto
                        }));
                });
                sel.addEventListener("change", function () {
                        aoMudar(sel.value);
                });
                return EJA.el("label", {classe: "controle"}, [
                        EJA.el("span", {classe: "controle-rotulo", texto: rotulo}),
                        sel
                ]);
        };
        // Os filtros comuns: ano, etapa, situação (os que a página pede). O
        // ano escolhe as escolas e a demanda: a do Censo 2010 em 2010, a do
        // Censo 2022 em 2022 e 2025
        EJA.filtros = function (quais, aoMudar) {
                var linha = EJA.el("div", {classe: "filtros", role: "group",
                                          "aria-label": "Filtros"});
                if (quais.indexOf("ano") >= 0) {
                        linha.appendChild(EJA.botoes("Ano",
                                EJA.ANOS.map(function (a) {
                                        return {valor: a, texto: String(a),
                                                titulo: EJA.rotulos.anoFrase[a]};
                                }), EJA.estado.ano, function (v) {
                                        EJA.estado.ano = v;
                                        aoMudar("ano");
                                }));
                }
                if (quais.indexOf("etapa") >= 0) {
                        linha.appendChild(EJA.botoes("Etapa",
                                EJA.ETAPAS.map(function (e) {
                                        return {valor: e, texto: EJA.rotulos.etapa[e],
                                                titulo: EJA.rotulos.etapaFrase[e]};
                                }), EJA.estado.etapa, function (v) {
                                        EJA.estado.etapa = v;
                                        aoMudar("etapa");
                                }));
                }
                if (quais.indexOf("situacao") >= 0) {
                        linha.appendChild(EJA.botoes("Situação do domicílio",
                                EJA.SITS.map(function (s) {
                                        return {valor: s, texto: s};
                                }), EJA.estado.situacao, function (v) {
                                        EJA.estado.situacao = v;
                                        aoMudar("situacao");
                                }));
                }
                return linha;
        };

        // 11. Busca de lugares -----------------------------------------------
        // Sem acentos e em minúsculas: os sinais diacríticos combinantes
        // (U+0300 a U+036F) saem depois da decomposição NFD
        var diacriticos = new RegExp("[" + String.fromCharCode(0x300) + "-" +
                                     String.fromCharCode(0x36f) + "]", "g");
        EJA.normalizar = function (s) {
                return String(s).normalize("NFD").replace(diacriticos, "")
                        .toLowerCase();
        };
        var ordemBusca = {"Brasil": 0, "Região": 1, "UF": 2, "Unidade": 3,
                          "Região imediata": 4, "Município": 5};
        var contadorBusca = 0;
        // Caixa de busca com lista de sugestões (setas, Enter, Esc)
        EJA.busca = function (aoEscolher, rotulo) {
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
                        placeholder: "Digite o nome de um município, região ou UF"
                });
                var lista = EJA.el("ul", {id: id + "-lista", role: "listbox",
                                         classe: "busca-lista", hidden: true});
                var achados = [];
                var ativo = -1;
                function fechar() {
                        lista.hidden = true;
                        entrada.setAttribute("aria-expanded", "false");
                        entrada.removeAttribute("aria-activedescendant");
                        ativo = -1;
                }
                function escolher(l) {
                        fechar();
                        entrada.value = "";
                        aoEscolher(l);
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
                entrada.addEventListener("input", function () {
                        var q = EJA.normalizar(entrada.value.trim());
                        EJA.limpar(lista);
                        if (q.length < 2) {
                                fechar();
                                return;
                        }
                        achados = EJA.lugares.filter(function (l) {
                                return EJA.normalizar(l.nome).indexOf(q) >= 0 ||
                                        EJA.normalizar(l.codigo) === q;
                        });
                        achados.sort(function (a, b) {
                                var pa = EJA.normalizar(a.nome).indexOf(q) === 0 ? 0 : 1;
                                var pb = EJA.normalizar(b.nome).indexOf(q) === 0 ? 0 : 1;
                                return pa - pb || ordemBusca[a.nivel] - ordemBusca[b.nivel] ||
                                        a.nome.localeCompare(b.nome, "pt-BR");
                        });
                        achados = achados.slice(0, 12);
                        achados.forEach(function (l, k) {
                                var li = EJA.el("li", {id: id + "-op" + k, role: "option",
                                                      "aria-selected": "false"}, [
                                        EJA.el("span", {classe: "busca-nome", texto: l.nome}),
                                        EJA.el("span", {classe: "busca-nivel",
                                                        texto: EJA.rotulos.nivel[l.nivel] +
                                                                (EJA.semUf(l) ? "" : ", " + l.uf)})
                                ]);
                                li.addEventListener("mousedown", function (ev) {
                                        ev.preventDefault();
                                        escolher(l);
                                });
                                lista.appendChild(li);
                        });
                        if (!achados.length) {
                                lista.appendChild(EJA.el("li", {classe: "busca-vazia",
                                                                texto: "Nenhum lugar com esse nome nas UFs do site"}));
                        }
                        lista.hidden = false;
                        entrada.setAttribute("aria-expanded", "true");
                        marcar(-1);
                });
                entrada.addEventListener("keydown", function (ev) {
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
                        } else if (ev.key === "Escape") {
                                fechar();
                        }
                });
                entrada.addEventListener("blur", function () {
                        setTimeout(fechar, 150);
                });
                return EJA.el("div", {classe: "busca"}, [
                        EJA.el("label", {for: id, classe: "controle-rotulo",
                                         texto: rotulo || "Buscar lugar"}),
                        entrada,
                        lista
                ]);
        };

        // 12. Tabela ordenável (com páginas, se pedido) -----------------------
        // colunas: [{titulo, valor(linha) -> número ou texto, texto(linha) ->
        // texto mostrado, num (alinha à direita), barra: {max}, link(linha) ->
        // endereço, dica}]. A ordem começa na coluna opc.ordem
        EJA.tabela = function (alvo, colunas, linhas, opc) {
                opc = opc || {};
                var ordem = {col: opc.ordem === undefined ? 0 : opc.ordem,
                             desc: !!opc.desc};
                var pagina = 0;
                var porPagina = opc.porPagina || 0;
                var caixa = EJA.el("div", {classe: "tabela-caixa"});
                EJA.limpar(alvo).appendChild(caixa);
                function desenhar() {
                        EJA.limpar(caixa);
                        var c = colunas[ordem.col];
                        var ord = linhas.slice().sort(function (a, b) {
                                var x = c.valor(a);
                                var y = c.valor(b);
                                var nx = x === null || x === undefined || (typeof x === "number" && isNaN(x));
                                var ny = y === null || y === undefined || (typeof y === "number" && isNaN(y));
                                if (nx || ny) {
                                        return nx === ny ? 0 : (nx ? 1 : -1);
                                }
                                var r = typeof x === "string" ? x.localeCompare(y, "pt-BR") :
                                        x - y;
                                return ordem.desc ? -r : r;
                        });
                        var total = ord.length;
                        if (porPagina) {
                                ord = ord.slice(pagina * porPagina, (pagina + 1) * porPagina);
                        }
                        var tab = EJA.el("table", {classe: "tabela" + (opc.classe ? " " + opc.classe : "")});
                        if (opc.legenda) {
                                tab.appendChild(EJA.el("caption", {texto: opc.legenda}));
                        }
                        var tr = EJA.el("tr");
                        colunas.forEach(function (col, k) {
                                var sentido = k === ordem.col ?
                                        (ordem.desc ? "descending" : "ascending") : "none";
                                var b = EJA.el("button", {type: "button", classe: "ordenar",
                                                         texto: col.titulo, title: col.dica || null});
                                b.addEventListener("click", function () {
                                        if (ordem.col === k) {
                                                ordem.desc = !ordem.desc;
                                        } else {
                                                ordem.col = k;
                                                ordem.desc = !!col.num;
                                        }
                                        pagina = 0;
                                        desenhar();
                                        caixa.querySelectorAll("th button")[k].focus();
                                });
                                tr.appendChild(EJA.el("th", {scope: "col", "aria-sort": sentido,
                                                             classe: col.num ? "num" : null}, b));
                        });
                        tab.appendChild(EJA.el("thead", null, tr));
                        var corpo = EJA.el("tbody");
                        ord.forEach(function (linha) {
                                var r = EJA.el("tr");
                                colunas.forEach(function (col, k) {
                                        var txt = col.texto ? col.texto(linha) : String(col.valor(linha));
                                        var conteudo = txt;
                                        if (col.link && col.link(linha)) {
                                                conteudo = EJA.el("a", {href: col.link(linha), texto: txt});
                                        }
                                        var cel;
                                        if (col.barra) {
                                                var v = col.valor(linha);
                                                var w = v === null || isNaN(v) ? 0 :
                                                        Math.max(0, Math.min(1, v / col.barra.max));
                                                cel = EJA.el("td", {classe: "num com-barra"}, [
                                                        EJA.el("span", {classe: "medidor", "aria-hidden": "true"},
                                                               EJA.el("span", {classe: "medidor-barra",
                                                                               style: "width:" + (100 * w).toFixed(1) + "%"})),
                                                        EJA.el("span", {classe: "medidor-valor", texto: txt})
                                                ]);
                                        } else if (k === 0 && opc.cabecalhoLinha !== false) {
                                                cel = EJA.el("th", {scope: "row"}, conteudo);
                                        } else {
                                                cel = EJA.el("td", {classe: col.num ? "num" : null}, conteudo);
                                        }
                                        r.appendChild(cel);
                                });
                                corpo.appendChild(r);
                        });
                        tab.appendChild(corpo);
                        caixa.appendChild(EJA.el("div", {classe: "tabela-rolagem"}, tab));
                        if (porPagina && total > porPagina) {
                                var npag = Math.ceil(total / porPagina);
                                var nav = EJA.el("div", {classe: "paginacao"});
                                var ant = EJA.el("button", {type: "button", texto: "‹ Anterior",
                                                           disabled: pagina === 0 ? true : null});
                                ant.addEventListener("click", function () {
                                        pagina -= 1;
                                        desenhar();
                                });
                                var prox = EJA.el("button", {type: "button", texto: "Próxima ›",
                                                            disabled: pagina >= npag - 1 ? true : null});
                                prox.addEventListener("click", function () {
                                        pagina += 1;
                                        desenhar();
                                });
                                nav.appendChild(ant);
                                nav.appendChild(EJA.el("span", {texto: "Página " + (pagina + 1) + " de " +
                                                                EJA.fmt.n(npag) + " (" + EJA.fmt.n(total) + " linhas)"}));
                                nav.appendChild(prox);
                                caixa.appendChild(nav);
                        }
                }
                desenhar();
        };

        // 13. Páginas e endereços ---------------------------------------------
        EJA.paginas = {};
        var titulos = {
                inicio: "Início",
                mapa: "Explorar o mapa",
                lugar: "Lugares",
                comparar: "Comparar",
                tabela: "Tabela",
                sobre: "Sobre os dados"
        };
        var primeira = true;
        function rota() {
                var h = location.hash.replace(/^#\/?/, "");
                var partes = h.split("/").map(function (p) {
                        return decodeURIComponent(p);
                });
                var nome = partes[0] || "inicio";
                if (!EJA.paginas[nome]) {
                        nome = "inicio";
                }
                document.querySelectorAll(".pagina").forEach(function (s) {
                        s.hidden = s.id !== "pagina-" + nome;
                });
                document.querySelectorAll("nav.principal a").forEach(function (a) {
                        if (a.getAttribute("data-pagina") === nome) {
                                a.setAttribute("aria-current", "page");
                        } else {
                                a.removeAttribute("aria-current");
                        }
                });
                EJA.dica.esconder();
                EJA.paginaAtual = {nome: nome, partes: partes.slice(1)};
                document.title = titulos[nome] + " · Acessibilidade a pé às escolas com EJA";
                EJA.paginas[nome].mostrar(partes.slice(1));
                // Ao trocar de página, o foco vai ao título (leitor de tela)
                if (!primeira) {
                        var h1 = document.querySelector("#pagina-" + nome + " h1");
                        if (h1) {
                                h1.setAttribute("tabindex", "-1");
                                h1.focus({preventScroll: true});
                        }
                        window.scrollTo(0, 0);
                }
                primeira = false;
        }
        EJA.iniciar = function () {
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
                                var p = EJA.paginas[EJA.paginaAtual.nome];
                                if (p.redesenhar) {
                                        p.redesenhar();
                                }
                        }, 250);
                });
                document.querySelectorAll("[data-gerado]").forEach(function (e) {
                        e.textContent = D.meta.gerado.split("-").reverse().join("/");
                });
                rota();
        };
})();
