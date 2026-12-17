/*
 * Nombre:    ControlApoyosMunu
 * Autor:     munugt
 * Versión:   1.3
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
 *   2. Abre un panel donde pegas la tabla y pulsas "Calcular".
 *
 * El script NO realiza ninguna acción automática en el juego:
 *   - No envía ni retira tropas ni pulsa botones del juego.
 *   - Si se ejecuta en la propia página Apoyo (con todos los pueblos en una
 *     sola página), la lee de la pantalla y no hace ninguna petición. Desde
 *     cualquier otra página hace UNA sola petición, al abrirse, a esa página
 *     Apoyo del propio jugador.
 *   - No contacta con servidores externos ni carga recursos de terceros.
 *   - Toda la configuración se hace desde el panel.
 *
 *   Solo cuenta las tropas que ya han llegado: los apoyos que aún van de
 *   camino no salen en la página Apoyo.
 */
(function () {
    'use strict';

    var ID = 'tw-capoyos';
    if (document.getElementById(ID)) return; // si ya está abierto, no duplicar

    var NOMBRES = {
        spear: 'Lanzas', sword: 'Espadas', axe: 'Hachas', archer: 'Arqueros',
        spy: 'Espías', light: 'Ligera', marcher: 'Arq. caballo', heavy: 'Pesada',
        ram: 'Arietes', catapult: 'Catapultas', knight: 'Paladín', snob: 'Nobles'
    };

    var apoyos = null; // { porPueblo: { 'x|y': { spear: n, ... } }, filas, pueblos }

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
        var d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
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
                if (m) lista.push(m[1]);
                else if (d) lista.push(d.getAttribute('data-unit'));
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
        return { porPueblo: porPueblo, coords: coords, filas: filas, pueblos: Object.keys(porPueblo).length };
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
    function celda(d, titulo) {
        var txt = d < 0 ? '-' + (-d) : d > 0 ? '+' + d : '✔';
        var estilo = d < 0 ? 'color:#b00;font-weight:bold;' : 'color:#2a7a2a;';
        return '<td style="text-align:right;' + estilo + '" title="' + titulo + '">' + txt + '</td>';
    }

    function estado(texto, error) {
        var e = $id('estado');
        e.textContent = texto;
        e.style.color = error ? '#b00' : '';
    }

    function calcular() {
        var t = leerTabla($id('texto').value);
        if (t.error) {
            estado(t.error, true);
            return;
        }
        var falta = {}, sobra = {}, completos = 0;
        t.unidades.forEach(function (u) { falta[u] = 0; sobra[u] = 0; });

        var html = '<table class="vis" style="width:100%;">' +
            '<tr><th>#</th><th>Objetivo</th><th>Jugador</th>' +
            t.unidades.map(function (u) { return '<th>' + escapar(NOMBRES[u] || u) + '</th>'; }).join('') +
            '</tr>';

        t.filas.forEach(function (f) {
            var tengo = apoyos.porPueblo[f.clave] || {};
            var ok = true;
            var celdas = t.unidades.map(function (u) {
                var tiene = tengo[u] || 0, pide = f.pide[u], d = tiene - pide;
                if (d < 0) {
                    ok = false;
                    falta[u] -= d;
                } else {
                    sobra[u] += d;
                }
                return celda(d, 'Tienes ' + tiene + ' · Pide ' + pide);
            }).join('');
            if (ok) completos++;
            html += '<tr><td>' + f.num + '</td><td>' + f.coord + '</td><td>' + escapar(f.jugador) + '</td>' + celdas + '</tr>';
        });

        html += '<tr><th colspan="3">Total faltan</th>' +
            t.unidades.map(function (u) { return '<th style="text-align:right;color:#b00;">' + (falta[u] || '-') + '</th>'; }).join('') +
            '</tr>' +
            '<tr><th colspan="3">Total sobran</th>' +
            t.unidades.map(function (u) { return '<th style="text-align:right;color:#2a7a2a;">' + (sobra[u] || '-') + '</th>'; }).join('') +
            '</tr></table>';

        $id('resultado').innerHTML = html;

        // Apoyos tuyos en pueblos que no salen en la tabla
        var enTabla = {};
        t.filas.forEach(function (f) { enTabla[f.clave] = true; });
        var otros = Object.keys(apoyos.porPueblo).filter(function (k) { return !enTabla[k]; });
        $id('otros-n').textContent = otros.length;
        $id('otros-lista').innerHTML = otros.length
            ? '<textarea readonly rows="' + Math.min(otros.length, 8) + '" style="width:100%;box-sizing:border-box;">' +
              otros.map(function (k) { return '[coord]' + apoyos.coords[k] + '[/coord]'; }).join('\n') + '</textarea>'
            : 'Ninguno';
        $id('otros').open = false;

        $id('paso1').style.display = 'none';
        $id('paso2').style.display = '';
        estado('Completos: ' + completos + ' de ' + t.filas.length + ' pueblos');
    }

    // ---------- Panel ----------

    var panel = document.createElement('div');
    panel.id = ID;
    panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99999;' +
        'background:#f4e4bc;border:2px solid #7d510f;padding:10px;width:560px;max-width:95vw;font-size:12px;';
    panel.innerHTML =
        '<b id="' + ID + '-titulo" style="cursor:move;display:inline-block;width:90%;">ControlApoyosMunu 💀</b>' +
        '<span id="' + ID + '-cerrar" style="float:right;cursor:pointer;">✖</span><br><br>' +
        '<div id="' + ID + '-apoyos">Leyendo tus apoyos...</div><br>' +
        '<div id="' + ID + '-paso1">' +
        'Pega aquí tu tabla de apoyos (BBCode):<br>' +
        '<textarea id="' + ID + '-texto" style="width:100%;height:200px;box-sizing:border-box;" ' +
        'placeholder="[table]&#10;[**]#[||]Objetivo[||]Jugador Objetivo[||][unit]spear[/unit]...[/**]&#10;[*]1[|][coord]455|452[/coord][|]..."></textarea><br>' +
        '<button id="' + ID + '-calcular" class="btn" disabled>Calcular</button>' +
        '</div>' +
        '<div id="' + ID + '-paso2" style="display:none;">' +
        '<div style="margin-bottom:6px;"><b style="color:#b00;">-N</b> = faltan N · ' +
        '<b style="color:#2a7a2a;">+N</b> = sobran N · <b style="color:#2a7a2a;">✔</b> = justas ' +
        '(pasa el ratón por encima para ver cuántas tienes y cuántas piden)</div>' +
        '<div id="' + ID + '-resultado" style="max-height:360px;overflow:auto;"></div><br>' +
        '<div style="display:flex;gap:10px;align-items:flex-start;">' +
        '<button id="' + ID + '-volver" class="btn">Volver</button>' +
        '<details id="' + ID + '-otros" style="flex:1;">' +
        '<summary style="cursor:pointer;font-weight:bold;">Apoyos en otros pueblos (<span id="' + ID + '-otros-n">0</span>)</summary>' +
        '<div id="' + ID + '-otros-lista" style="margin-top:4px;"></div>' +
        '</details>' +
        '</div>' +
        '</div>' +
        '<div id="' + ID + '-estado" style="margin-top:8px;font-weight:bold;"></div>';
    document.body.appendChild(panel);

    // Arrastrar la ventana desde el título
    $id('titulo').addEventListener('mousedown', function (e) {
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
        var $a = $id('apoyos');
        if (!apoyos.filas) {
            $a.textContent = 'No se ha encontrado ningún apoyo tuyo en la página Apoyo ' +
                '(si tienes un grupo seleccionado en Visión general, solo salen sus pueblos).';
            $a.style.color = '#b00';
        } else {
            $a.textContent = 'Tus apoyos: ' + apoyos.pueblos + ' pueblos apoyados (' + apoyos.filas + ' filas leídas).';
        }
        $id('calcular').disabled = false;
    }).catch(function (e) {
        if (!document.getElementById(ID)) return;
        var $a = $id('apoyos');
        $a.textContent = 'No se pudieron leer tus apoyos: ' + (e && e.message || e) +
            '. Abre Visión general → Tropas → Apoyo y vuelve a ejecutar el script.';
        $a.style.color = '#b00';
    });
})();
