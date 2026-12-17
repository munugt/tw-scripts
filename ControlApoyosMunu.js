/*
 * Nombre:    ControlApoyosMunu
 * Autor:     munugt
 * Versión:   1.5
 * Juego:     Guerras Tribales
 *
 * Descripción:
 *   Compara las tropas que ya tienes apoyando en otros pueblos con una tabla
 *   de apoyos en BBCode (# | Objetivo | Jugador Objetivo | [unit]...[/unit]...)
 *   y dice, pueblo a pueblo y tropa a tropa, cuántas faltan o cuántas sobran.
 *
 *   1. Al ejecutarlo lee tus apoyos de Visión general → Tropas → Apoyo: lo que
 *      tienes de tus pueblos en cada pueblo apoyado, sumando si lo apoyas desde
 *      varios. Las columnas de tropas se sacan de la propia tabla del juego,
 *      así que vale igual en mundos con arqueros y sin arqueros.
 *   2. Abre un panel donde pegas la tabla y pulsas "Calcular". "Copiar tabla"
 *      copia el resultado en BBCode, para pegarlo en el bloc de notas del
 *      juego o donde quieras.
 *   3. "Apoyos en otros pueblos" lista los pueblos donde tienes tropas que no
 *      salen en la tabla, con las tropas de cada uno.
 *
 * El script NO realiza ninguna acción automática en el juego:
 *   - No envía ni retira tropas ni pulsa botones del juego.
 *   - Si se ejecuta en la propia página Apoyo (con todos los pueblos en una
 *     sola página), la lee de la pantalla y no hace ninguna petición. Desde
 *     cualquier otra página hace UNA sola petición, al abrirse, a esa página
 *     Apoyo del propio jugador.
 *   - No contacta con servidores externos ni carga recursos de terceros: los
 *     únicos iconos que muestra son los de tropas del propio juego.
 *   - Toda la configuración se hace desde el panel.
 *
 *   Solo cuenta las tropas que ya han llegado: los apoyos que aún van de
 *   camino no salen en la página Apoyo.
 */
(function () {
    'use strict';

    var ID = 'tw-capoyos';
    var VERSION = '1.5';
    if (document.getElementById(ID)) return; // si ya está abierto, no duplicar

    var NOMBRES = {
        spear: 'Lanzas', sword: 'Espadas', axe: 'Hachas', archer: 'Arqueros',
        spy: 'Espías', light: 'Ligera', marcher: 'Arq. caballo', heavy: 'Pesada',
        ram: 'Arietes', catapult: 'Catapultas', knight: 'Paladín', snob: 'Nobles'
    };

    var apoyos = null; // { porPueblo: { 'x|y': { spear: n, ... } }, coords, orden, filas, pueblos }
    var ICONOS = {};   // unidad -> icono del juego, sacado de la cabecera de la página Apoyo
    var bbTabla = '';  // el último resultado en BBCode, para "Copiar tabla"

    function $id(s) {
        return document.getElementById(ID + '-' + s);
    }

    // "1.717" -> 1717; vacío -> 0
    function numero(s) {
        return parseInt(String(s || '').replace(/\D/g, ''), 10) || 0;
    }

    // "045|099" y "45|99" son el mismo pueblo
    function clave(x, y) {
        return (+x) + '|' + (+y);
    }

    function escapar(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Icono de la tropa tal como lo muestra el juego; si no lo hay, su nombre
    function cabUnidad(u) {
        var nombre = NOMBRES[u] || u;
        var src = ICONOS[u] || (typeof image_base === 'string' ? image_base + 'unit/unit_' + u + '.png' : '');
        return src
            ? '<img src="' + escapar(src) + '" alt="' + escapar(nombre) + '" title="' + escapar(nombre) + '">'
            : escapar(nombre);
    }

    // ---------- 1. Tus apoyos (Visión general → Tropas → Apoyo) ----------

    function enPaginaApoyo() {
        var q = location.search;
        return /[?&]screen=overview_villages(&|$)/.test(q) &&
            /[?&]mode=units(&|$)/.test(q) &&
            /[?&]type=away_detail(&|$)/.test(q);
    }

    // La página Apoyo tal como está en pantalla o, si no estás en ella (o está
    // partida en páginas), pedida UNA vez con todos los pueblos.
    function cargarPaginaApoyo() {
        var partida = document.querySelector('.paged-nav-item') && !/[?&]page=-1(&|$)/.test(location.search);
        if (enPaginaApoyo() && !partida) return Promise.resolve(document);
        var url = game_data.link_base_pure + 'overview_villages&mode=units&type=away_detail&page=-1';
        return fetch(url, { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) throw new Error('el juego respondió ' + r.status);
            return r.text();
        }).then(function (html) {
            return new DOMParser().parseFromString(html, 'text/html');
        });
    }

    // Orden de las columnas de tropas, según los iconos de la cabecera
    function unidadesDeCabecera(tabla) {
        var filas = tabla.querySelectorAll('tr');
        for (var i = 0; i < filas.length; i++) {
            var lista = [];
            [].forEach.call(filas[i].querySelectorAll('th'), function (th) {
                var img = th.querySelector('img[src*="unit_"]');
                var m = img && /unit_([a-z]+)\./.exec(img.getAttribute('src'));
                var d = th.querySelector('[data-unit]');
                if (m) {
                    lista.push(m[1]);
                    ICONOS[m[1]] = img.getAttribute('src');
                } else if (d) {
                    lista.push(d.getAttribute('data-unit'));
                }
            });
            if (lista.length) return lista;
        }
        // Sin iconos: las tropas del mundo en su orden (la milicia no sale de casa)
        return (game_data.units || []).filter(function (u) { return u !== 'militia'; });
    }

    // "unit-item unit-item-spear" -> "spear", si el juego lo marca así
    function unidadDeCelda(td) {
        for (var i = 0; i < td.classList.length; i++) {
            var m = /^unit-item-([a-z]+)$/.exec(td.classList[i]);
            if (m) return m[1];
        }
        return null;
    }

    // Suma, por pueblo apoyado, las tropas tuyas que hay en él
    function leerApoyos(doc) {
        var tabla = doc.querySelector('#units_table');
        if (!tabla) throw new Error('no se encuentra la tabla de Visión general → Tropas → Apoyo');
        var orden = unidadesDeCabecera(tabla);
        var candidatas = tabla.querySelectorAll('tr.row_a, tr.row_b');
        if (!candidatas.length) candidatas = tabla.querySelectorAll('tr');
        var porPueblo = {}, coords = {}, filas = 0;
        [].forEach.call(candidatas, function (tr) {
            // Solo las filas de apoyo: las que enlazan al pueblo apoyado
            var a = tr.querySelector('.village_anchor a') || tr.querySelector('a[href*="screen=info_village"]');
            var cs = a && a.textContent.match(/\d{1,3}\|\d{1,3}/g);
            var celdas = tr.querySelectorAll('td.unit-item');
            if (!cs || !celdas.length) return;
            if (!unidadDeCelda(celdas[0]) && celdas.length !== orden.length) {
                throw new Error('las columnas de tropas no cuadran (' + celdas.length + ' celdas para ' + orden.length + ' tropas)');
            }
            var xy = cs[cs.length - 1].split('|'); // la última, por si el nombre del pueblo lleva números
            var k = clave(xy[0], xy[1]);
            coords[k] = cs[cs.length - 1]; // tal como la escribe el juego
            if (!porPueblo[k]) porPueblo[k] = {};
            [].forEach.call(celdas, function (td, i) {
                var u = unidadDeCelda(td) || orden[i];
                porPueblo[k][u] = (porPueblo[k][u] || 0) + numero(td.textContent);
            });
            filas++;
        });
        return { porPueblo: porPueblo, coords: coords, orden: orden, filas: filas, pueblos: Object.keys(porPueblo).length };
    }

    // ---------- 2. La tabla pegada ----------

    // [**]#[||]Objetivo[||]Jugador Objetivo[||][unit]spear[/unit]...[/**]
    // [*]1[|][coord]455|452[/coord][|][player]Nombre[/player][|]1717[|]...
    // Las filas sin coordenada (la de Total) se ignoran. Si un pueblo sale
    // dos veces, se suma lo que pide.
    function leerTabla(texto) {
        var cab = /\[\*\*\]([\s\S]*?)\[\/\*\*\]/.exec(texto);
        if (!cab) return { error: 'No encuentro la cabecera [**]...[/**] de la tabla' };
        var unidades = [], columnas = [];
        cab[1].split('[||]').forEach(function (c, i) {
            var m = /\[unit\]\s*([a-z]+)\s*\[\/unit\]/i.exec(c);
            if (m) {
                unidades.push(m[1].toLowerCase());
                columnas.push(i);
            }
        });
        if (!unidades.length) return { error: 'La cabecera no tiene ninguna [unit]...[/unit]' };

        var cuerpo = texto.slice(cab.index + cab[0].length).split(/\[\/table\]/i)[0];
        var filas = [], porClave = {};
        cuerpo.split('[*]').forEach(function (trozo) {
            var m = /\[coord\]\s*(\d{1,3})\|(\d{1,3})\s*\[\/coord\]/i.exec(trozo) || /(\d{1,3})\|(\d{1,3})/.exec(trozo);
            if (!m) return;
            var celdas = trozo.split('[|]');
            var k = clave(m[1], m[2]);
            var f = porClave[k];
            if (!f) {
                var p = /\[player\]([\s\S]*?)\[\/player\]/i.exec(trozo);
                f = porClave[k] = {
                    num: numero(celdas[0]) || filas.length + 1,
                    coord: m[1] + '|' + m[2],
                    clave: k,
                    jugador: p ? p[1].trim() : '',
                    pide: {}
                };
                unidades.forEach(function (u) { f.pide[u] = 0; });
                filas.push(f);
            }
            unidades.forEach(function (u, j) {
                f.pide[u] += numero(celdas[columnas[j]]);
            });
        });
        if (!filas.length) return { error: 'No encuentro ninguna fila con [coord]xxx|yyy[/coord]' };
        return { unidades: unidades, filas: filas };
    }

    // ---------- 3. Comparar ----------

    // Diferencia tienes - pide: negativa = faltan, positiva = sobran
    function celdaDif(d, titulo) {
        var txt = d < 0 ? '<span class="ca-pill ca-menos">−' + (-d) + '</span>'
            : d > 0 ? '<span class="ca-pill ca-mas">+' + d + '</span>'
            : '<span class="ca-pill ca-ok">✔</span>';
        return '<td class="ca-n" title="' + titulo + '">' + txt + '</td>';
    }

    function celdaTotal(n, clase) {
        return '<td class="ca-n">' + (n ? '<span class="ca-pill ' + clase + '">' + n + '</span>' : '<span class="ca-cero">–</span>') + '</td>';
    }

    // Lo mismo en BBCode, con los colores del panel
    function bbDif(d) {
        return d < 0 ? '[color=#a30000][b]-' + (-d) + '[/b][/color]'
            : d > 0 ? '[color=#1d6b1d]+' + d + '[/color]'
            : '[color=#1d6b1d]✔[/color]';
    }

    // Copia al portapapeles; si el navegador no deja usar el moderno, a la antigua
    function copiarAlPortapapeles(texto) {
        function aMano() {
            var ta = document.createElement('textarea');
            ta.value = texto;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { /* sin permiso */ }
            ta.remove();
            if (!ok) throw new Error('no se pudo copiar');
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(texto).catch(aMano);
        }
        return new Promise(function (hecho) {
            aMano();
            hecho();
        });
    }

    function estado(texto) {
        $id('estado').textContent = texto || '';
    }

    function info(html, error) {
        var e = $id('apoyos');
        e.innerHTML = html;
        e.className = 'ca-info' + (error ? ' ca-error' : '');
    }

    function calcular() {
        var t = leerTabla($id('texto').value);
        if (t.error) {
            estado(t.error);
            return;
        }
        estado('');
        var falta = {}, sobra = {}, completos = 0;
        t.unidades.forEach(function (u) { falta[u] = 0; sobra[u] = 0; });
        var bb = '[table]\n[**]#[||]Objetivo[||]Jugador' +
            t.unidades.map(function (u) { return '[||][unit]' + u + '[/unit]'; }).join('') + '[/**]\n';

        var cuerpo = t.filas.map(function (f) {
            var tengo = apoyos.porPueblo[f.clave] || {};
            var ok = true, bbCeldas = '';
            var celdas = t.unidades.map(function (u) {
                var tiene = tengo[u] || 0, pide = f.pide[u], d = tiene - pide;
                if (d < 0) {
                    ok = false;
                    falta[u] -= d;
                } else {
                    sobra[u] += d;
                }
                bbCeldas += '[|]' + bbDif(d);
                return celdaDif(d, 'Tienes ' + tiene + ' · Pide ' + pide);
            }).join('');
            if (ok) completos++;
            bb += '[*]' + f.num + '[|][coord]' + f.coord + '[/coord][|]' +
                (f.jugador ? '[player]' + f.jugador + '[/player]' : '') + bbCeldas + '\n';
            return '<tr><td class="ca-num">' + f.num + '</td><td class="ca-coord">' + f.coord + '</td><td>' +
                escapar(f.jugador) + '</td>' + celdas + '</tr>';
        }).join('');

        bbTabla = bb +
            '[*][b]Total faltan[/b][|][|]' + t.unidades.map(function (u) {
                return '[|]' + (falta[u] ? '[color=#a30000][b]' + falta[u] + '[/b][/color]' : '-');
            }).join('') + '\n' +
            '[*][b]Total sobran[/b][|][|]' + t.unidades.map(function (u) {
                return '[|]' + (sobra[u] ? '[color=#1d6b1d]' + sobra[u] + '[/color]' : '-');
            }).join('') + '\n[/table]';
        $id('copiar').textContent = 'Copiar tabla';

        $id('resultado').innerHTML =
            '<table class="ca-tabla"><thead><tr><th>#</th><th>Objetivo</th><th>Jugador</th>' +
            t.unidades.map(function (u) { return '<th class="ca-n">' + cabUnidad(u) + '</th>'; }).join('') +
            '</tr></thead><tbody>' + cuerpo + '</tbody><tfoot>' +
            '<tr><td colspan="3">Total faltan</td>' +
            t.unidades.map(function (u) { return celdaTotal(falta[u], 'ca-menos'); }).join('') + '</tr>' +
            '<tr><td colspan="3">Total sobran</td>' +
            t.unidades.map(function (u) { return celdaTotal(sobra[u], 'ca-mas'); }).join('') + '</tr>' +
            '</tfoot></table>';

        $id('barra').style.width = Math.round(completos * 100 / t.filas.length) + '%';
        $id('completos').innerHTML = '<b>' + completos + '</b> de ' + t.filas.length + ' pueblos completos';

        pintarOtros(t);
        $id('paso1').style.display = 'none';
        $id('paso2').style.display = '';
    }

    // Apoyos tuyos en pueblos que no salen en la tabla, con sus tropas
    function pintarOtros(t) {
        var enTabla = {};
        t.filas.forEach(function (f) { enTabla[f.clave] = true; });
        var otros = Object.keys(apoyos.porPueblo).filter(function (k) { return !enTabla[k]; });
        $id('otros-n').textContent = otros.length;
        $id('otros').open = false;
        if (!otros.length) {
            $id('otros-lista').innerHTML = '<div class="ca-vacio">No tienes apoyos fuera de la tabla.</div>';
            return;
        }

        // Solo las tropas que hay en alguno de esos pueblos, en el orden del juego
        var todas = apoyos.orden.slice();
        otros.forEach(function (k) {
            Object.keys(apoyos.porPueblo[k]).forEach(function (u) {
                if (todas.indexOf(u) < 0) todas.push(u);
            });
        });
        var us = todas.filter(function (u) {
            return otros.some(function (k) { return apoyos.porPueblo[k][u] > 0; });
        });

        var filas = otros.map(function (k) {
            return '<tr><td class="ca-coord">' + apoyos.coords[k] + '</td>' + us.map(function (u) {
                var n = apoyos.porPueblo[k][u] || 0;
                return '<td class="ca-n">' + (n || '<span class="ca-cero">·</span>') + '</td>';
            }).join('') + '</tr>';
        }).join('');

        $id('otros-lista').innerHTML =
            '<div class="ca-scroll"><table class="ca-tabla"><thead><tr><th>Pueblo</th>' +
            us.map(function (u) { return '<th class="ca-n">' + cabUnidad(u) + '</th>'; }).join('') +
            '</tr></thead><tbody>' + filas + '</tbody></table></div>';
    }

    // ---------- Panel ----------

    var CSS = [
        '#P{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99999;width:600px;max-width:95vw;' +
            'background:#f4e4bc;border:1px solid #5c3a0b;border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.45);' +
            'font:12px Verdana,Arial,sans-serif;color:#3a2810;overflow:hidden;text-align:left}',
        '#P *{box-sizing:border-box}',
        '#P .ca-cab{display:flex;align-items:center;gap:8px;padding:7px 10px;cursor:move;user-select:none;' +
            'background:linear-gradient(#80581a,#5a3b0d);color:#f8eccb;font-weight:bold;font-size:13px;border-bottom:1px solid #3d2706}',
        '#P .ca-ver{font-weight:normal;font-size:10px;opacity:.65}',
        '#P .ca-cerrar{margin-left:auto;cursor:pointer;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px}',
        '#P .ca-cerrar:hover{background:rgba(255,255,255,.2)}',
        '#P .ca-cuerpo{padding:10px 12px 12px}',
        '#P .ca-info{padding:5px 9px;border:1px solid #d6bc84;border-left:4px solid #80581a;border-radius:4px;background:#fff5da;margin-bottom:10px}',
        '#P .ca-info.ca-error{border-color:#d9a3a3;border-left-color:#a30000;background:#fbe3e0;color:#9b0000}',
        '#P .ca-etq{font-weight:bold;margin-bottom:4px}',
        '#P textarea{display:block;width:100%;margin:0;border:1px solid #b99a5b;border-radius:4px;background:#fffaf0;padding:6px 8px;' +
            'font:11px Consolas,"Courier New",monospace;color:#3a2810;resize:vertical}',
        '#P textarea:focus{outline:none;border-color:#80581a;box-shadow:0 0 0 2px rgba(128,88,26,.2)}',
        '#P .ca-fila{display:flex;align-items:center;gap:10px;margin-top:8px}',
        '#P .ca-pie{align-items:flex-start}',
        '#P .ca-resumen{display:flex;align-items:center;gap:10px;margin-bottom:8px}',
        '#P .ca-progreso{flex:0 0 170px;height:10px;border-radius:5px;background:#e2cf9f;border:1px solid #b99a5b;overflow:hidden}',
        '#P .ca-barra{height:100%;width:0;background:linear-gradient(#6dbb5b,#3d8a31);transition:width .4s}',
        '#P .ca-leyenda{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;font-size:11px}',
        '#P .ca-nota{color:#7a6440;font-size:10px}',
        '#P .ca-pill{display:inline-block;padding:0 6px;border-radius:3px;line-height:17px;white-space:nowrap}',
        '#P .ca-menos{color:#a30000;background:rgba(200,30,30,.12);font-weight:bold}',
        '#P .ca-mas{color:#1d6b1d;background:rgba(40,140,40,.14)}',
        '#P .ca-ok{color:#2f8a2f}',
        '#P .ca-cero{color:#c2ae86}',
        '#P .ca-scroll{max-height:330px;overflow:auto;border:1px solid #b99a5b;border-radius:4px;background:#fff8e4}',
        '#P .ca-otros .ca-scroll{max-height:170px}',
        '#P table.ca-tabla{width:100%;border-collapse:separate;border-spacing:0;margin:0}',
        '#P .ca-tabla th{position:sticky;top:0;z-index:1;background:linear-gradient(#dcc184,#c1a264);color:#2e1d05;' +
            'padding:4px 6px;text-align:left;border-bottom:1px solid #8f6f2f;white-space:nowrap}',
        '#P .ca-tabla th img{width:18px;height:18px;vertical-align:middle}',
        '#P .ca-tabla td{padding:3px 6px;border-bottom:1px solid #ead8aa}',
        '#P .ca-tabla tbody tr:nth-child(even) td{background:#f8ebc8}',
        '#P .ca-tabla tbody tr:hover td{background:#ffe8a3}',
        '#P .ca-tabla .ca-n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
        '#P .ca-tabla tfoot td{background:#ead59f;font-weight:bold;border-bottom:0}',
        '#P .ca-tabla tfoot tr:first-child td{border-top:2px solid #a8853f}',
        '#P .ca-num{color:#8a7350}',
        '#P .ca-coord{white-space:nowrap}',
        '#P details.ca-otros{flex:1;min-width:0;border:1px solid #b99a5b;border-radius:4px;background:#fff5da}',
        '#P details.ca-otros summary{list-style:none;cursor:pointer;padding:5px 9px;font-weight:bold;display:flex;align-items:center;gap:6px;user-select:none}',
        '#P details.ca-otros summary::-webkit-details-marker{display:none}',
        '#P details.ca-otros summary:before{content:"▸";display:inline-block;color:#80581a;transition:transform .15s}',
        '#P details.ca-otros[open] summary:before{transform:rotate(90deg)}',
        '#P details.ca-otros[open] summary{border-bottom:1px solid #e0c894}',
        '#P .ca-badge{background:#80581a;color:#fff;border-radius:9px;padding:0 7px;font-size:10px;line-height:16px}',
        '#P .ca-otros-cuerpo{padding:8px}',
        '#P .ca-vacio{color:#7a6440;font-style:italic}',
        '#P .ca-estado{margin-top:8px;font-weight:bold;color:#a30000}',
        '#P .ca-estado:empty{display:none}'
    ].join('\n').replace(/#P/g, '#' + ID);

    var panel = document.createElement('div');
    panel.id = ID;
    panel.innerHTML =
        '<style>' + CSS + '</style>' +
        '<div class="ca-cab" id="' + ID + '-titulo">ControlApoyosMunu 💀 <span class="ca-ver">v' + VERSION + '</span>' +
        '<span class="ca-cerrar" id="' + ID + '-cerrar" title="Cerrar">✖</span></div>' +
        '<div class="ca-cuerpo">' +
        '<div class="ca-info" id="' + ID + '-apoyos">Leyendo tus apoyos...</div>' +

        '<div id="' + ID + '-paso1">' +
        '<div class="ca-etq">Pega aquí tu tabla de apoyos (BBCode)</div>' +
        '<textarea id="' + ID + '-texto" rows="12" ' +
        'placeholder="[table]&#10;[**]#[||]Objetivo[||]Jugador Objetivo[||][unit]spear[/unit]...[/**]&#10;[*]1[|][coord]455|452[/coord][|]..."></textarea>' +
        '<div class="ca-fila"><button id="' + ID + '-calcular" class="btn" disabled>Calcular</button></div>' +
        '</div>' +

        '<div id="' + ID + '-paso2" style="display:none;">' +
        '<div class="ca-resumen"><div class="ca-progreso"><div class="ca-barra" id="' + ID + '-barra"></div></div>' +
        '<span id="' + ID + '-completos"></span></div>' +
        '<div class="ca-leyenda"><span class="ca-pill ca-menos">−N faltan</span><span class="ca-pill ca-mas">+N sobran</span>' +
        '<span class="ca-pill ca-ok">✔ justas</span>' +
        '<span class="ca-nota">Pasa el ratón por una cifra para ver cuántas tienes y cuántas piden</span></div>' +
        '<div class="ca-scroll" id="' + ID + '-resultado"></div>' +
        '<div class="ca-fila ca-pie">' +
        '<button id="' + ID + '-volver" class="btn">Volver</button>' +
        '<button id="' + ID + '-copiar" class="btn" title="Copia la tabla en BBCode para pegarla en el bloc de notas del juego o donde quieras">Copiar tabla</button>' +
        '<details class="ca-otros" id="' + ID + '-otros">' +
        '<summary>Apoyos en otros pueblos <span class="ca-badge" id="' + ID + '-otros-n">0</span></summary>' +
        '<div class="ca-otros-cuerpo" id="' + ID + '-otros-lista"></div>' +
        '</details>' +
        '</div>' +
        '</div>' +

        '<div class="ca-estado" id="' + ID + '-estado"></div>' +
        '</div>';
    document.body.appendChild(panel);

    // Arrastrar la ventana desde la barra del título
    $id('titulo').addEventListener('mousedown', function (e) {
        if (e.target === $id('cerrar')) return;
        var pos = panel.getBoundingClientRect();
        var dx = e.clientX - pos.left, dy = e.clientY - pos.top;
        panel.style.transform = 'none';
        panel.style.left = pos.left + 'px';
        panel.style.top = pos.top + 'px';
        function mover(ev) {
            panel.style.left = (ev.clientX - dx) + 'px';
            panel.style.top = (ev.clientY - dy) + 'px';
        }
        function soltar() {
            document.removeEventListener('mousemove', mover);
            document.removeEventListener('mouseup', soltar);
        }
        document.addEventListener('mousemove', mover);
        document.addEventListener('mouseup', soltar);
        e.preventDefault();
    });

    $id('calcular').addEventListener('click', calcular);
    $id('copiar').addEventListener('click', function () {
        var b = this;
        copiarAlPortapapeles(bbTabla).then(function () {
            b.textContent = '✔ Copiada';
        }, function () {
            b.textContent = 'No se pudo copiar';
        }).then(function () {
            setTimeout(function () { b.textContent = 'Copiar tabla'; }, 2000);
        });
    });
    $id('volver').addEventListener('click', function () {
        $id('paso2').style.display = 'none';
        $id('paso1').style.display = '';
        estado('');
    });
    $id('cerrar').addEventListener('click', function () {
        panel.remove();
    });

    // Paso 1: leer los apoyos nada más abrir
    cargarPaginaApoyo().then(function (doc) {
        if (!document.getElementById(ID)) return; // cerrado mientras cargaba
        apoyos = leerApoyos(doc);
        if (!apoyos.filas) {
            info('No se ha encontrado ningún apoyo tuyo en la página Apoyo ' +
                '(si tienes un grupo seleccionado en Visión general, solo salen sus pueblos).', true);
        } else {
            info('Tus apoyos: <b>' + apoyos.pueblos + '</b> pueblos apoyados · ' + apoyos.filas + ' filas leídas');
        }
        $id('calcular').disabled = false;
    }).catch(function (e) {
        if (!document.getElementById(ID)) return;
        info('No se pudieron leer tus apoyos: ' + escapar(e && e.message || e) +
            '. Abre Visión general → Tropas → Apoyo y vuelve a ejecutar el script.', true);
    });
})();
