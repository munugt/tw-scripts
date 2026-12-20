/*
 * Name:     SupportControlMunu
 * Author:   munugt
 * Version:  2.0-beta (copia de pruebas de ControlApoyosMunu.js v1.6)
 * Game:     Tribal Wars
 *
 * Description:
 *   Compares the troops the player already has supporting other villages with
 *   a support request table in BBCode (# | Target | Target player |
 *   [unit]...[/unit] ...) and shows, per village and per unit, how many are
 *   still missing and how many are in surplus.
 *
 *   1. When run, it reads the player's support from Overviews -> Troops ->
 *      Support (screen=overview_villages&mode=units&type=away_detail): the
 *      troops of the player's villages that are in each supported village,
 *      added up when a village is supported from several of them. The unit
 *      columns are taken from the game's own table, so it works on worlds
 *      with and without archers.
 *   2. It opens a panel where the player pastes the table and clicks
 *      "Calculate". "Copy table" copies the result as BBCode to the
 *      clipboard, to paste it into the in-game notebook or anywhere else.
 *   3. "Support in other villages" lists the villages where the player has
 *      troops that are not in the table, with the troops in each one.
 *
 *   The panel is shown in Spanish on Spanish-language markets and in English
 *   everywhere else.
 *
 * The script does NOT perform any automatic action in the game:
 *   - It does not send or withdraw troops or click any game buttons.
 *   - If it is run on the Support page itself (with all villages on one
 *     page), it reads that page from the screen and makes no request at all.
 *     From any other page it makes ONE single request, when it is opened, to
 *     the player's own Support page.
 *   - It does not contact external servers or load third-party resources: the
 *     only images it shows are the game's own unit icons.
 *   - All configuration is done through the panel. It stores nothing.
 *
 *   Only troops that have already arrived are counted: support that is still
 *   on its way does not appear on the Support page.
 */
(function () {
    'use strict';

    var ID = 'tw-supportcontrol-v2';
    var NAME = 'SupportControlMunu';
    var VERSION = '2.0-beta';
    if (document.getElementById(ID)) return; // already open: don't open it twice

    // ---------- Texts: Spanish on Spanish-language markets, English elsewhere ----------

    var gd = window.game_data || {};
    var SPANISH = /^es/i.test(gd.locale || gd.market || '');

    var T = SPANISH ? {
        units: {
            spear: 'Lanzas', sword: 'Espadas', axe: 'Hachas', archer: 'Arqueros', spy: 'Espías', light: 'Ligera',
            marcher: 'Arq. caballo', heavy: 'Pesada', ram: 'Arietes', catapult: 'Catapultas', knight: 'Paladín', snob: 'Nobles'
        },
        loading: 'Leyendo tus apoyos...',
        support: function (villages, rows) {
            return 'Tus apoyos: <b>' + villages + '</b> pueblos apoyados · ' + rows + ' filas leídas';
        },
        noSupport: 'No se ha encontrado ningún apoyo tuyo en la página Apoyo ' +
            '(si tienes un grupo seleccionado en Visión general, solo salen sus pueblos).',
        loadError: function (msg) {
            return 'No se pudieron leer tus apoyos: ' + msg + '. Abre Visión general → Tropas → Apoyo y vuelve a ejecutar el script.';
        },
        noTable: 'no se encuentra la tabla de Visión general → Tropas → Apoyo',
        badColumns: function (cells, units) {
            return 'las columnas de tropas no cuadran (' + cells + ' celdas para ' + units + ' tropas)';
        },
        httpError: function (status) { return 'el juego respondió ' + status; },
        pasteLabel: 'Pega aquí tu tabla de apoyos (BBCode)',
        placeholder: '[table]\n[**]#[||]Objetivo[||]Jugador Objetivo[||][unit]spear[/unit]...[/**]\n[*]1[|][coord]455|452[/coord][|]...',
        calculate: 'Calcular',
        noHeader: 'No encuentro la cabecera [**]...[/**] de la tabla',
        noUnits: 'La cabecera no tiene ninguna [unit]...[/unit]',
        noRows: 'No encuentro ninguna fila con [coord]xxx|yyy[/coord]',
        complete: function (done, total) { return '<b>' + done + '</b> de ' + total + ' pueblos completos'; },
        missing: '−N faltan',
        surplus: '+N sobran',
        exact: '✔ justas',
        hint: 'Pasa el ratón por una cifra para ver cuántas tienes y cuántas piden',
        tooltip: function (have, wanted) { return 'Tienes ' + have + ' · Pide ' + wanted; },
        target: 'Objetivo',
        player: 'Jugador',
        totalMissing: 'Total faltan',
        totalSurplus: 'Total sobran',
        back: 'Volver',
        copy: 'Copiar tabla',
        copyTitle: 'Copia la tabla en BBCode para pegarla en el bloc de notas del juego o donde quieras',
        copied: '✔ Copiada',
        copyFailed: 'No se pudo copiar',
        others: 'Apoyos en otros pueblos',
        village: 'Pueblo',
        noOthers: 'No tienes apoyos fuera de la tabla.',
        close: 'Cerrar',
        fill: 'Rellenar',
        fillTitle: 'Elige desde qué pueblo tuyo mandar lo que falta',
        loadingHome: 'Leyendo las tropas que tienes en casa...',
        homeError: function (msg) { return 'No se pudieron leer tus tropas en casa: ' + msg; },
        pickTitle: function (coord) { return 'Mandar lo que falta a ' + coord; },
        stillMissing: 'Faltan:',
        pickHint: 'Marca los pueblos desde los que quieres mandar: lo que falta se reparte empezando por el más cercano. ' +
            'Puedes escribir a mano cuántas manda cada pueblo (en amarillo); si lo borras, vuelve a calcularse solo. ' +
            'Luego pulsa «Rellenar apoyo masivo»: se abre el Apoyo masivo del juego ya rellenado y solo tienes que revisar y enviar.',
        selectAll: 'Todos',
        group: 'Enviar desde el grupo:',
        fillMass: 'Rellenar apoyo masivo',
        nothingChecked: 'Marca al menos un pueblo que tenga tropas',
        targetIdError: 'No se pudo encontrar el pueblo objetivo en el juego',
        massFilled: function (n) { return '✔ Apoyo masivo rellenado con ' + n + ' pueblos: revísalo y pulsa Enviar en el juego'; },
        massMissingRows: function (list) { return 'No encontré en el Apoyo masivo estos pueblos: ' + list; },
        stillAfter: 'Seguirá faltando:',
        distance: 'Dist.',
        sends: 'Manda',
        use: 'Usar',
        nothing: 'Sin tropas',
        noHome: 'No tienes tropas en casa de las que faltan.',
        popupBlocked: 'El navegador ha bloqueado la pestaña: permite ventanas emergentes del juego',
        fillFailed: 'No se pudo rellenar el Apoyo masivo',
        closePicker: 'Cerrar lista',
        withdraw: 'Retirar',
        sendTitle: function (coord) { return 'Enviar tropas a ' + coord; },
        sendOtherTitle: 'Enviar más tropas a este pueblo desde los tuyos',
        withdrawTitle: 'Elige cuántas tropas retira cada uno de tus pueblos que apoyan este objetivo',
        loadingDef: 'Leyendo tus apoyos en este pueblo...',
        defError: function (msg) { return 'No se pudieron leer los apoyos de este pueblo: ' + msg; },
        noDefTable: 'no se encuentra la tabla de Defensas del pueblo',
        wdTitle: function (coord) { return 'Retirar tropas de ' + coord; },
        wdHint: 'Marca los pueblos que retiran (si no escribes nada, retiran todo) o escribe cuántas tropas retira cada uno. Luego pulsa «Rellenar retirada»: se abre el pueblo ' +
            'con las cantidades puestas en Defensas y solo tienes que revisar y pulsar «Retirar» en el juego.',
        wdAll: 'Todo',
        wdNone: 'No tienes tropas en este pueblo.',
        wdFill: 'Rellenar retirada',
        wdNothing: 'Escribe alguna cantidad para retirar',
        wdFilled: function (n) { return '✔ Retirada rellenada en ' + n + ' pueblos: revísala y pulsa «Retirar» en el juego'; },
        wdFailed: 'No se pudo rellenar la retirada en la página del pueblo'
    } : {
        units: {
            spear: 'Spear', sword: 'Sword', axe: 'Axe', archer: 'Archer', spy: 'Scout', light: 'Light cav.',
            marcher: 'Mounted archer', heavy: 'Heavy cav.', ram: 'Ram', catapult: 'Catapult', knight: 'Paladin', snob: 'Nobleman'
        },
        loading: 'Reading your support...',
        support: function (villages, rows) {
            return 'Your support: <b>' + villages + '</b> villages supported · ' + rows + ' rows read';
        },
        noSupport: 'No support of yours was found on the Support page ' +
            '(if a group is selected in Overviews, only its villages are shown).',
        loadError: function (msg) {
            return 'Could not read your support: ' + msg + '. Open Overviews → Troops → Support and run the script again.';
        },
        noTable: 'the Overviews → Troops → Support table was not found',
        badColumns: function (cells, units) {
            return 'the troop columns do not match (' + cells + ' cells for ' + units + ' units)';
        },
        httpError: function (status) { return 'the game answered ' + status; },
        pasteLabel: 'Paste your support table here (BBCode)',
        placeholder: '[table]\n[**]#[||]Target[||]Target player[||][unit]spear[/unit]...[/**]\n[*]1[|][coord]455|452[/coord][|]...',
        calculate: 'Calculate',
        noHeader: 'The table header [**]...[/**] was not found',
        noUnits: 'The header has no [unit]...[/unit]',
        noRows: 'No row with [coord]xxx|yyy[/coord] was found',
        complete: function (done, total) { return '<b>' + done + '</b> of ' + total + ' villages complete'; },
        missing: '−N missing',
        surplus: '+N surplus',
        exact: '✔ exact',
        hint: 'Hover over a number to see how many you have and how many are requested',
        tooltip: function (have, wanted) { return 'You have ' + have + ' · Requested ' + wanted; },
        target: 'Target',
        player: 'Player',
        totalMissing: 'Total missing',
        totalSurplus: 'Total surplus',
        back: 'Back',
        copy: 'Copy table',
        copyTitle: 'Copies the table as BBCode, to paste it into the in-game notebook or anywhere else',
        copied: '✔ Copied',
        copyFailed: 'Could not copy',
        others: 'Support in other villages',
        village: 'Village',
        noOthers: 'You have no support outside the table.',
        close: 'Close',
        fill: 'Fill',
        fillTitle: 'Choose which of your villages sends what is missing',
        loadingHome: 'Reading the troops you have at home...',
        homeError: function (msg) { return 'Could not read your troops at home: ' + msg; },
        pickTitle: function (coord) { return 'Send what is missing to ' + coord; },
        stillMissing: 'Missing:',
        pickHint: 'Tick the villages you want to send from: what is missing is shared out starting with the closest. ' +
            'You can type how many each village sends (yellow); clear it to go back to automatic. ' +
            'Then click "Fill mass support": the game\'s Mass support page opens filled in, ready for you to review and send.',
        selectAll: 'All',
        group: 'Send from group:',
        fillMass: 'Fill mass support',
        nothingChecked: 'Tick at least one village that has troops',
        targetIdError: 'The target village could not be found in the game',
        massFilled: function (n) { return '✔ Mass support filled in with ' + n + ' villages: review it and click Send in the game'; },
        massMissingRows: function (list) { return 'These villages were not found on the Mass support page: ' + list; },
        stillAfter: 'Still missing after this:',
        distance: 'Dist.',
        sends: 'Sends',
        use: 'Use',
        nothing: 'No troops',
        noHome: 'You have none of the missing troops at home.',
        popupBlocked: 'The browser blocked the tab: allow pop-ups for the game',
        fillFailed: 'Could not fill in the Mass support page',
        closePicker: 'Close list',
        withdraw: 'Withdraw',
        sendTitle: function (coord) { return 'Send troops to ' + coord; },
        sendOtherTitle: 'Send more troops to this village from yours',
        withdrawTitle: 'Choose how many troops each of your villages supporting this target withdraws',
        loadingDef: 'Reading your support in this village...',
        defError: function (msg) { return 'Could not read the support in this village: ' + msg; },
        noDefTable: 'the village\'s Defenses table was not found',
        wdTitle: function (coord) { return 'Withdraw troops from ' + coord; },
        wdHint: 'Tick the villages that withdraw (with nothing typed, they withdraw everything) or type how many troops each one withdraws. Then click "Fill withdrawal": the village opens ' +
            'with the amounts filled in under Defenses, ready for you to review and click "Send back" in the game.',
        wdAll: 'All',
        wdNone: 'You have no troops in this village.',
        wdFill: 'Fill withdrawal',
        wdNothing: 'Type some amount to withdraw',
        wdFilled: function (n) { return '✔ Withdrawal filled in for ' + n + ' villages: review it and click "Send back" in the game'; },
        wdFailed: 'Could not fill in the withdrawal on the village page'
    };

    var support = null;  // { byVillage: { 'x|y': { spear: n, ... } }, coords, order, rows, villages }
    var ICONS = {};      // unit -> game icon, taken from the header of the Support page
    var tableBB = '';    // last result as BBCode, for "Copy table"
    var lastTable = null;  // last pasted table, for the "Fill" buttons
    var homeCache = {};     // group id ('' = the group selected in the game) -> troops at home, requested once and kept
    var usedFrom = {};      // village id -> { unit: troops already filled in from it }, shared by all groups
    var pickGroup = '';     // group chosen in the "Fill" list

    function el(name) {
        return document.getElementById(ID + '-' + name);
    }

    // "1.717" -> 1717; empty -> 0
    function toNumber(s) {
        return parseInt(String(s || '').replace(/\D/g, ''), 10) || 0;
    }

    // "045|099" and "45|99" are the same village
    function coordKey(x, y) {
        return (+x) + '|' + (+y);
    }

    function escapeHtml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Unit icon as the game shows it; its name if there is no icon
    function unitHeader(unit) {
        var name = T.units[unit] || unit;
        var src = ICONS[unit] || (typeof image_base === 'string' ? image_base + 'unit/unit_' + unit + '.png' : '');
        return src
            ? '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(name) + '" title="' + escapeHtml(name) + '">'
            : escapeHtml(name);
    }

    // ---------- 1. The player's support (Overviews -> Troops -> Support) ----------

    function onSupportPage() {
        var q = location.search;
        return /[?&]screen=overview_villages(&|$)/.test(q) &&
            /[?&]mode=units(&|$)/.test(q) &&
            /[?&]type=away_detail(&|$)/.test(q);
    }

    // The Support page as it is on screen or, if the player is not on it (or it
    // is split into pages), requested ONCE with all villages.
    function loadSupportPage() {
        var paged = document.querySelector('.paged-nav-item') && !/[?&]page=-1(&|$)/.test(location.search);
        if (onSupportPage() && !paged) return Promise.resolve(document);
        var url = game_data.link_base_pure + 'overview_villages&mode=units&type=away_detail&page=-1';
        return fetch(url, { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) throw new Error(T.httpError(r.status));
            return r.text();
        }).then(function (html) {
            return new DOMParser().parseFromString(html, 'text/html');
        });
    }

    // Order of the unit columns, from the icons in the table header
    function unitsFromHeader(table) {
        var rows = table.querySelectorAll('tr');
        for (var i = 0; i < rows.length; i++) {
            var list = [];
            [].forEach.call(rows[i].querySelectorAll('th'), function (th) {
                var img = th.querySelector('img[src*="unit_"]');
                var m = img && /unit_([a-z]+)\./.exec(img.getAttribute('src'));
                var d = th.querySelector('[data-unit]');
                if (m) {
                    list.push(m[1]);
                    ICONS[m[1]] = img.getAttribute('src');
                } else if (d) {
                    list.push(d.getAttribute('data-unit'));
                }
            });
            if (list.length) return list;
        }
        // No icons: the world's units in their order (militia never leaves home)
        return (game_data.units || []).filter(function (u) { return u !== 'militia'; });
    }

    // "unit-item unit-item-spear" -> "spear", if the game marks the cell that way
    function unitFromCell(td) {
        for (var i = 0; i < td.classList.length; i++) {
            var m = /^unit-item-([a-z]+)$/.exec(td.classList[i]);
            if (m) return m[1];
        }
        return null;
    }

    // Adds up, per supported village, the player's troops in it
    function readSupport(doc) {
        var table = doc.querySelector('#units_table');
        if (!table) throw new Error(T.noTable);
        var order = unitsFromHeader(table);
        var candidates = table.querySelectorAll('tr.row_a, tr.row_b');
        if (!candidates.length) candidates = table.querySelectorAll('tr');
        var byVillage = {}, coords = {}, ids = {}, names = {}, rows = 0;
        [].forEach.call(candidates, function (tr) {
            // Only support rows: the ones that link to the supported village
            var a = tr.querySelector('.village_anchor a') || tr.querySelector('a[href*="screen=info_village"]');
            var cs = a && a.textContent.match(/\d{1,3}\|\d{1,3}/g);
            var cells = tr.querySelectorAll('td.unit-item');
            if (!cs || !cells.length) return;
            if (!unitFromCell(cells[0]) && cells.length !== order.length) {
                throw new Error(T.badColumns(cells.length, order.length));
            }
            var xy = cs[cs.length - 1].split('|'); // the last one, in case the village name has numbers
            var k = coordKey(xy[0], xy[1]);
            coords[k] = cs[cs.length - 1]; // as the game writes it
            var vid = /[?&]id=(\d+)/.exec(a.getAttribute('href') || '');
            if (vid) ids[k] = vid[1];
            names[k] = villageName({ name: a.textContent.trim(), coord: coords[k] });
            if (!byVillage[k]) byVillage[k] = {};
            [].forEach.call(cells, function (td, i) {
                var u = unitFromCell(td) || order[i];
                byVillage[k][u] = (byVillage[k][u] || 0) + toNumber(td.textContent);
            });
            rows++;
        });
        return { byVillage: byVillage, coords: coords, ids: ids, names: names, order: order, rows: rows, villages: Object.keys(byVillage).length };
    }

    // ---------- 2. The pasted table ----------

    // [**]#[||]Target[||]Target player[||][unit]spear[/unit]...[/**]
    // [*]1[|][coord]455|452[/coord][|][player]Name[/player][|]1717[|]...
    // Rows without coordinates (the Total row) are ignored. If a village
    // appears twice, its requested troops are added up.
    function parseTable(text) {
        var head = /\[\*\*\]([\s\S]*?)\[\/\*\*\]/.exec(text);
        if (!head) return { error: T.noHeader };
        var units = [], columns = [];
        head[1].split('[||]').forEach(function (c, i) {
            var m = /\[unit\]\s*([a-z]+)\s*\[\/unit\]/i.exec(c);
            if (m) {
                units.push(m[1].toLowerCase());
                columns.push(i);
            }
        });
        if (!units.length) return { error: T.noUnits };

        var body = text.slice(head.index + head[0].length).split(/\[\/table\]/i)[0];
        var rows = [], byKey = {};
        body.split('[*]').forEach(function (chunk) {
            var m = /\[coord\]\s*(\d{1,3})\|(\d{1,3})\s*\[\/coord\]/i.exec(chunk) || /(\d{1,3})\|(\d{1,3})/.exec(chunk);
            if (!m) return;
            var cells = chunk.split('[|]');
            var k = coordKey(m[1], m[2]);
            var row = byKey[k];
            if (!row) {
                var p = /\[player\]([\s\S]*?)\[\/player\]/i.exec(chunk);
                row = byKey[k] = {
                    num: toNumber(cells[0]) || rows.length + 1,
                    coord: m[1] + '|' + m[2],
                    key: k,
                    player: p ? p[1].trim() : '',
                    wanted: {}
                };
                units.forEach(function (u) { row.wanted[u] = 0; });
                rows.push(row);
            }
            units.forEach(function (u, j) {
                row.wanted[u] += toNumber(cells[columns[j]]);
            });
        });
        if (!rows.length) return { error: T.noRows };
        return { units: units, rows: rows };
    }

    // ---------- 3. Compare ----------

    // Difference have - wanted: negative = missing, positive = surplus
    function diffCell(d, title) {
        var txt = d < 0 ? '<span class="sc-pill sc-minus">−' + (-d) + '</span>'
            : d > 0 ? '<span class="sc-pill sc-plus">+' + d + '</span>'
            : '<span class="sc-pill sc-ok">✔</span>';
        return '<td class="sc-n" title="' + title + '">' + txt + '</td>';
    }

    function totalCell(n, cls) {
        return '<td class="sc-n">' + (n ? '<span class="sc-pill ' + cls + '">' + n + '</span>' : '<span class="sc-zero">–</span>') + '</td>';
    }

    // The same in BBCode, with the panel's colours
    function diffBB(d) {
        return d < 0 ? '[color=#a30000][b]-' + (-d) + '[/b][/color]'
            : d > 0 ? '[color=#1d6b1d]+' + d + '[/color]'
            : '[color=#1d6b1d]✔[/color]';
    }

    // Copies to the clipboard; falls back to the old method if the browser refuses the modern one
    function copyToClipboard(text) {
        function byHand() {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { /* not allowed */ }
            ta.remove();
            if (!ok) throw new Error('copy failed');
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(byHand);
        }
        return new Promise(function (done) {
            byHand();
            done();
        });
    }

    function setStatus(text) {
        el('status').textContent = text || '';
    }

    function setInfo(html, error) {
        var e = el('info');
        e.innerHTML = html;
        e.className = 'sc-info' + (error ? ' sc-error' : '');
    }

    function calculate() {
        var t = parseTable(el('input').value);
        if (t.error) {
            setStatus(t.error);
            return;
        }
        setStatus('');
        var missing = {}, surplus = {}, complete = 0;
        t.units.forEach(function (u) { missing[u] = 0; surplus[u] = 0; });
        var bb = '[table]\n[**]#[||]' + T.target + '[||]' + T.player +
            t.units.map(function (u) { return '[||][unit]' + u + '[/unit]'; }).join('') + '[/**]\n';

        var body = t.rows.map(function (row, idx) {
            var have = support.byVillage[row.key] || {};
            var ok = true, bbCells = '';
            var cells = t.units.map(function (u) {
                var n = have[u] || 0, wanted = row.wanted[u], d = n - wanted;
                if (d < 0) {
                    ok = false;
                    missing[u] -= d;
                } else {
                    surplus[u] += d;
                }
                bbCells += '[|]' + diffBB(d);
                return diffCell(d, T.tooltip(n, wanted));
            }).join('');
            if (ok) complete++;
            bb += '[*]' + row.num + '[|][coord]' + row.coord + '[/coord][|]' +
                (row.player ? '[player]' + row.player + '[/player]' : '') + bbCells + '\n';
            var fillBtn = ok ? '' : '<button class="btn sc-fill" data-row="' + idx + '" title="' + T.fillTitle + '">' + T.fill + '</button>';
            var hasAny = Object.keys(have).some(function (u) { return have[u] > 0; });
            if (hasAny) fillBtn += ' <button class="btn sc-fill sc-wd" data-row="' + idx + '" title="' + T.withdrawTitle + '">' + T.withdraw + '</button>';
            return '<tr><td class="sc-num">' + row.num + '</td><td class="sc-vname">' +
                '<span class="sc-vn" data-key="' + row.key + '">' + escapeHtml(support.names[row.key] || '') + '</span> ' +
                '<span class="sc-vc">' + row.coord + '</span></td><td>' +
                escapeHtml(row.player) + '</td>' + cells + '<td class="sc-n">' + fillBtn + '</td></tr>';
        }).join('');

        tableBB = bb +
            '[*][b]' + T.totalMissing + '[/b][|][|]' + t.units.map(function (u) {
                return '[|]' + (missing[u] ? '[color=#a30000][b]' + missing[u] + '[/b][/color]' : '-');
            }).join('') + '\n' +
            '[*][b]' + T.totalSurplus + '[/b][|][|]' + t.units.map(function (u) {
                return '[|]' + (surplus[u] ? '[color=#1d6b1d]' + surplus[u] + '[/color]' : '-');
            }).join('') + '\n[/table]';
        el('copy').textContent = T.copy;

        el('result').innerHTML =
            '<table class="sc-table"><thead><tr><th>#</th><th>' + T.target + '</th><th>' + T.player + '</th>' +
            t.units.map(function (u) { return '<th class="sc-n">' + unitHeader(u) + '</th>'; }).join('') +
            '<th></th></tr></thead><tbody>' + body + '</tbody><tfoot>' +
            '<tr><td colspan="3">' + T.totalMissing + '</td>' +
            t.units.map(function (u) { return totalCell(missing[u], 'sc-minus'); }).join('') + '<td></td></tr>' +
            '<tr><td colspan="3">' + T.totalSurplus + '</td>' +
            t.units.map(function (u) { return totalCell(surplus[u], 'sc-plus'); }).join('') + '<td></td></tr>' +
            '</tfoot></table>';

        el('bar').style.width = Math.round(complete * 100 / t.rows.length) + '%';
        el('complete').innerHTML = T.complete(complete, t.rows.length);

        lastTable = t;
        el('picker').style.display = 'none';
        fillTargetNames(t);
        renderOthers(t);
        el('step1').style.display = 'none';
        el('step2').style.display = '';
    }

    // The player's support in villages that are not in the table, with their troops
    function renderOthers(t) {
        var inTable = {};
        t.rows.forEach(function (row) { inTable[row.key] = true; });
        var others = Object.keys(support.byVillage).filter(function (k) { return !inTable[k]; });
        el('others-count').textContent = others.length;
        el('others').open = false;
        if (!others.length) {
            el('others-list').innerHTML = '<div class="sc-empty">' + T.noOthers + '</div>';
            return;
        }

        // Only the units present in any of those villages, in the game's order
        var all = support.order.slice();
        others.forEach(function (k) {
            Object.keys(support.byVillage[k]).forEach(function (u) {
                if (all.indexOf(u) < 0) all.push(u);
            });
        });
        var units = all.filter(function (u) {
            return others.some(function (k) { return support.byVillage[k][u] > 0; });
        });

        var rows = others.map(function (k) {
            return '<tr><td class="sc-vname"><span class="sc-vn sc-oname" data-key="' + k + '">' + escapeHtml(support.names[k] || '') +
                '</span> <span class="sc-vc">' + support.coords[k] + '</span></td>' +
                '<td class="sc-oplayer" data-key="' + k + '"></td>' + units.map(function (u) {
                var n = support.byVillage[k][u] || 0;
                return '<td class="sc-n">' + (n || '<span class="sc-zero">·</span>') + '</td>';
            }).join('') + '<td class="sc-n sc-btns">' +
                '<button class="btn sc-fill sc-send-other" data-key="' + k + '" title="' + T.sendOtherTitle + '">' + T.fill + '</button> ' +
                '<button class="btn sc-fill sc-wd-other" data-key="' + k + '" title="' + T.withdrawTitle + '">' + T.withdraw + '</button></td></tr>';
        }).join('');

        el('others-list').innerHTML =
            '<div class="sc-scroll"><table class="sc-table"><thead><tr><th>' + T.village + '</th><th>' + T.player + '</th>' +
            units.map(function (u) { return '<th class="sc-n">' + unitHeader(u) + '</th>'; }).join('') +
            '<th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
        fillOtherNames(others);
    }

    // Village and player names for "Support in other villages" (from the game's world lists, ONCE)
    function fillOtherNames(others) {
        Promise.all([loadWorld(), loadPlayers()]).then(function (res) {
            var world = res[0], players = res[1];
            others.forEach(function (k) {
                var w = world[k];
                if (!w) return;
                if (!support.names[k]) support.names[k] = w.name;
                targetIds[k] = targetIds[k] || w.id;
                var n = el('others-list').querySelector('.sc-oname[data-key="' + k + '"]');
                if (n) n.textContent = support.names[k];
                var p = el('others-list').querySelector('.sc-oplayer[data-key="' + k + '"]');
                if (p) p.textContent = players[w.player] || '';
            });
        }, function () { /* without names the list still works */ });
    }

    // ---------- 4. Fill what is missing from one of the player's villages ----------

    // Troops at home per own village (Overviews -> Troops -> At home), requested ONCE per group and kept.
    // groupId '' = the group the player has selected in the game. The page also gives the group menu.
    function loadHome(groupId) {
        var key = groupId || '';
        if (homeCache[key]) return homeCache[key];
        var url = game_data.link_base_pure + 'overview_villages&mode=units&type=own_home&page=-1' +
            (key ? '&group=' + encodeURIComponent(key) : '');
        homeCache[key] = fetch(url, { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) throw new Error(T.httpError(r.status));
            return r.text();
        }).then(function (html) {
            var doc = new DOMParser().parseFromString(html, 'text/html');
            var table = doc.querySelector('#units_table');
            if (!table) throw new Error(T.noTable);
            var order = unitsFromHeader(table);
            var list = [];
            [].forEach.call(table.querySelectorAll('tr'), function (tr) {
                var a = tr.querySelector('a[href*="village="]');
                var cells = tr.querySelectorAll('td.unit-item');
                var id = a && /village=(\d+)/.exec(a.getAttribute('href'));
                var cs = a && a.textContent.match(/\d{1,3}\|\d{1,3}/g);
                if (!id || !cs || !cells.length) return;
                var xy = cs[cs.length - 1].split('|');
                var v = { id: id[1], coord: cs[cs.length - 1], x: +xy[0], y: +xy[1], name: a.textContent.trim(), troops: {} };
                [].forEach.call(cells, function (td, i) {
                    var u = unitFromCell(td) || order[i];
                    v.troops[u] = (v.troops[u] || 0) + toNumber(td.textContent);
                });
                list.push(v);
            });
            return { villages: list, groups: readGroups(doc) };
        }).catch(function (e) {
            delete homeCache[key]; // allow a retry later
            throw e;
        });
        return homeCache[key];
    }

    // Group menu of an overview page ("Groups: [OF] [DEF] >all<"): [{ id, name, selected }]
    function readGroups(doc) {
        var groups = [], seen = {};
        var links = doc.querySelectorAll('a.group-menu-item, a[data-group-id]');
        if (!links.length) links = doc.querySelectorAll('.vis_item a[href*="group="], .group-menu a[href*="group="]');
        [].forEach.call(links, function (a) {
            var m = /[?&]group=(\d+)/.exec(a.getAttribute('href') || '');
            var id = a.getAttribute('data-group-id') || (m && m[1]);
            var name = a.textContent.replace(/^[\s\[>]+|[\s\]<]+$/g, '');
            if (id === null || id === undefined || !name || seen[id]) return;
            seen[id] = true;
            groups.push({ id: String(id), name: name, selected: false });
        });
        // The selected group is not a link: it is written as >name<
        var sel = doc.querySelector('strong.group-menu-item, .vis_item strong, .group-menu strong');
        var selName = sel && sel.textContent.replace(/^[\s\[>]+|[\s\]<]+$/g, '');
        if (selName) groups.push({ id: '', name: selName, selected: true });
        return groups;
    }

    // "munu95s village 3 (435|488) K44" -> "munu95s village 3"
    function villageName(v) {
        var n = v.name.replace(/\s*\(\d{1,3}\|\d{1,3}\)\s*K?\d*\s*$/, '').trim();
        return n || v.coord;
    }

    // Troops a village still has at home, minus what has already been filled in from it
    function avail(v, u) {
        return Math.max(0, (v.troops[u] || 0) - (usedFrom[v.id] && usedFrom[v.id][u] || 0));
    }

    // "0001 | 1 (443|492)" when the village name is known, otherwise just the coordinates
    function targetLabel(row) {
        var n = support.names[row.key];
        return n ? n + ' (' + row.coord + ')' : row.coord;
    }

    // Free mode: the defensive units of the world, with nothing "missing" (all typed by hand)
    function freeUnits() {
        var out = {};
        ['spear', 'sword', 'archer', 'spy', 'heavy'].forEach(function (u) {
            if (support.order.indexOf(u) >= 0 || (game_data.units || []).indexOf(u) >= 0) out[u] = 0;
        });
        return out;
    }

    // What is still missing in a table row: { unit: n } (only units with n > 0)
    function missingFor(row) {
        var have = support.byVillage[row.key] || {}, out = {};
        lastTable.units.forEach(function (u) {
            var d = row.wanted[u] - (have[u] || 0) - (row.sent && row.sent[u] || 0);
            if (d > 0) out[u] = d;
        });
        return out;
    }

    // row: a table row, or { key, coord, free: true } for a village in "Support in other villages"
    // (then nothing is "missing": the player types how many each village sends)
    function openPicker(row) {
        var box = el('picker');
        box.style.display = '';
        box.innerHTML = '<div class="sc-info">' + T.loadingHome + '</div>';
        loadHome(pickGroup).then(function (data) {
            renderPicker(row, data);
        }, function (e) {
            box.innerHTML = '<div class="sc-info sc-error">' + T.homeError(escapeHtml(e && e.message || e)) + '</div>';
        });
        box.scrollIntoView({ block: 'nearest' });
    }

    // Shares out what is missing among the ticked villages. Amounts the player typed
    // by hand are kept as they are; the rest is shared out starting with the closest.
    function plan(list, miss, checked, manual) {
        var left = {};
        Object.keys(miss).forEach(function (u) { left[u] = miss[u]; });
        list.forEach(function (o) {
            o.send = {};
            o.total = 0;
        });
        // First the amounts typed by hand...
        list.forEach(function (o) {
            if (!checked[o.v.id]) return;
            Object.keys(left).forEach(function (u) {
                var m = manual[o.v.id] && manual[o.v.id][u];
                if (m === undefined) return;
                var n = Math.min(m, avail(o.v, u));
                o.send[u] = n;
                o.total += n;
                left[u] = Math.max(0, left[u] - n);
            });
        });
        // ...then the rest, automatically
        list.forEach(function (o) {
            if (!checked[o.v.id]) return;
            Object.keys(left).forEach(function (u) {
                if (manual[o.v.id] && manual[o.v.id][u] !== undefined) return;
                var n = Math.min(left[u], avail(o.v, u));
                o.send[u] = n;
                o.total += n;
                left[u] -= n;
            });
        });
        return left;
    }

    // Drop-down with the player's village groups; the one selected in the game comes first
    function groupSelect(groups) {
        if (!groups || !groups.length) return '';
        var current = groups.filter(function (g) { return g.selected; })[0];
        var opts = groups.filter(function (g) { return !g.selected; });
        var html = '<div class="sc-group-row">' + T.group + ' <select class="sc-group">';
        if (current) {
            html += '<option value=""' + (pickGroup === '' ? ' selected' : '') + '>' + escapeHtml(current.name) + '</option>';
        }
        opts.forEach(function (g) {
            html += '<option value="' + escapeHtml(g.id) + '"' + (g.id === pickGroup ? ' selected' : '') + '>' +
                escapeHtml(g.name) + '</option>';
        });
        return html + '</select></div>';
    }

    function renderPicker(row, data) {
        var villages = data.villages;
        var miss = row.free ? freeUnits() : missingFor(row);
        var units = Object.keys(miss);
        var tx = +row.coord.split('|')[0], ty = +row.coord.split('|')[1];
        var checked = {};
        var manual = {}; // village id -> { unit: amount typed by hand }

        // The target itself is left out: a village cannot support itself
        var list = villages.filter(function (v) {
            return coordKey(v.x, v.y) !== row.key;
        }).map(function (v) {
            var useful = units.some(function (u) { return avail(v, u) > 0; });
            return { v: v, useful: useful, dist: Math.sqrt((v.x - tx) * (v.x - tx) + (v.y - ty) * (v.y - ty)) };
        }).sort(function (a, b) {
            return (b.useful - a.useful) || a.dist - b.dist;
        });

        var head = '<div class="sc-pick-head"><b>' + escapeHtml(row.free ? T.sendTitle(targetLabel(row)) : T.pickTitle(targetLabel(row))) + '</b>' +
            (row.free ? '' : ' · ' + T.stillMissing + ' ' +
                units.map(function (u) { return unitHeader(u) + ' <span class="sc-pill sc-minus">' + miss[u] + '</span>'; }).join(' ')) +
            '<span class="sc-close sc-pick-close" title="' + T.closePicker + '">✖</span></div>' +
            groupSelect(data.groups) +
            '<div class="sc-hint">' + T.pickHint + '</div>';

        if (!units.length) {
            el('picker').innerHTML = head;
            return;
        }

        el('picker').innerHTML = head +
            (list.some(function (o) { return o.useful; }) ? '' : '<div class="sc-empty">' + T.noHome + '</div>') +
            '<div class="sc-scroll sc-pick-list"><table class="sc-table"><thead><tr>' +
            '<th><label><input type="checkbox" class="sc-all"> ' + T.selectAll + '</label></th>' +
            '<th>' + T.village + '</th><th class="sc-n">' + T.distance + '</th>' +
            units.map(function (u) { return '<th class="sc-n">' + unitHeader(u) + '</th>'; }).join('') +
            '</tr></thead><tbody>' + list.map(function (o, i) {
                return '<tr' + (o.useful ? '' : ' class="sc-dim"') + '>' +
                    '<td>' + (o.useful ? '<input type="checkbox" class="sc-check" data-i="' + i + '">' : '') + '</td>' +
                    '<td class="sc-vname" title="' + escapeHtml(o.v.name) + '"><span class="sc-vn">' + escapeHtml(villageName(o.v)) +
                        '</span> <span class="sc-vc">' + escapeHtml(o.v.coord) + '</span></td>' +
                    '<td class="sc-n">' + o.dist.toFixed(1) + '</td>' +
                    units.map(function (u) {
                        var n = avail(o.v, u);
                        return '<td class="sc-n">' + (n
                            ? '<input type="number" class="sc-amt" min="0" max="' + n + '" data-i="' + i + '" data-u="' + u + '"' +
                                ' id="' + ID + '-p' + i + '-' + u + '" title="' + escapeHtml(T.units[u] || u) + '">'
                            : '<span class="sc-zero">0</span>') +
                            '<span class="sc-of"> / ' + n + '</span></td>';
                    }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>' +
            '<div class="sc-row"><button class="btn sc-mass">' + T.fillMass + '</button>' +
            '<span id="' + ID + '-left"></span></div>' +
            '<div class="sc-pick-msg" id="' + ID + '-pick-msg"></div>';

        // Shows, per village, "sends / has" and what would still be missing
        function refresh() {
            var left = plan(list, miss, checked, manual);
            list.forEach(function (o, i) {
                units.forEach(function (u) {
                    var inp = el('p' + i + '-' + u);
                    if (!inp) return;
                    var isManual = manual[o.v.id] && manual[o.v.id][u] !== undefined;
                    if (!isManual) inp.value = o.send[u] || 0; // never touch what the player is typing
                    inp.classList.toggle('sc-manual', !!isManual);
                    inp.classList.toggle('sc-on', (o.send[u] || 0) > 0);
                });
            });
            var rest = units.filter(function (u) { return left[u] > 0; });
            if (row.free) {
                el('left').innerHTML = '';
                return;
            }
            el('left').innerHTML = rest.length
                ? T.stillAfter + ' ' + rest.map(function (u) {
                    return unitHeader(u) + ' <span class="sc-pill sc-minus">' + left[u] + '</span>';
                }).join(' ')
                : '<span class="sc-pill sc-ok">✔</span>';
        }
        refresh();

        var box = el('picker');
        // Typing an amount by hand: that village sends exactly that (empty = automatic again)
        box.oninput = function (e) {
            if (!e.target.classList.contains('sc-amt')) return;
            var o = list[+e.target.getAttribute('data-i')], u = e.target.getAttribute('data-u');
            var id = o.v.id;
            manual[id] = manual[id] || {};
            if (e.target.value === '') {
                delete manual[id][u];
            } else {
                manual[id][u] = Math.max(0, Math.min(toNumber(e.target.value), avail(o.v, u)));
                if (!checked[id]) {
                    checked[id] = true;
                    var c = box.querySelector('.sc-check[data-i="' + e.target.getAttribute('data-i') + '"]');
                    if (c) c.checked = true;
                }
            }
            refresh();
        };
        box.onchange = function (e) {
            if (e.target.classList.contains('sc-group')) {
                pickGroup = e.target.value;
                openPicker(row);
                return;
            }
            if (e.target.classList.contains('sc-amt')) {
                // On leaving the box, show the amount as it will be used (capped to what the village has)
                var o = list[+e.target.getAttribute('data-i')], u = e.target.getAttribute('data-u');
                if (manual[o.v.id] && manual[o.v.id][u] !== undefined) e.target.value = manual[o.v.id][u];
                return;
            }
            if (e.target.classList.contains('sc-all')) {
                [].forEach.call(box.querySelectorAll('.sc-check'), function (c) {
                    c.checked = e.target.checked;
                    checked[list[+c.getAttribute('data-i')].v.id] = c.checked;
                });
            } else if (e.target.classList.contains('sc-check')) {
                checked[list[+e.target.getAttribute('data-i')].v.id] = e.target.checked;
            }
            refresh();
        };
        box.onclick = function (e) {
            if (e.target.classList.contains('sc-pick-close')) {
                box.style.display = 'none';
                return;
            }
            if (!e.target.classList.contains('sc-mass')) return;
            plan(list, miss, checked, manual);
            var chosen = list.filter(function (o) { return o.total > 0; });
            if (!chosen.length) {
                el('pick-msg').textContent = T.nothingChecked;
                return;
            }
            // Open the tab now (still inside the click, so the browser does not block it)
            var w = window.open('about:blank', ID + '-place');
            if (!w) {
                el('pick-msg').textContent = T.popupBlocked;
                return;
            }
            targetId(row).then(function (id) {
                fillMassSupport(w, id, pickGroup, chosen, function (missingRows) {
                    // Count what was filled in, so a second round only covers the rest
                    row.sent = row.sent || {};
                    chosen.forEach(function (o) {
                        Object.keys(o.send).forEach(function (u) {
                            row.sent[u] = (row.sent[u] || 0) + o.send[u];
                            usedFrom[o.v.id] = usedFrom[o.v.id] || {};
                            usedFrom[o.v.id][u] = (usedFrom[o.v.id][u] || 0) + o.send[u];
                        });
                    });
                    renderPicker(row, data);
                    el('pick-msg').textContent = T.massFilled(chosen.length - missingRows.length) +
                        (missingRows.length ? ' · ' + T.massMissingRows(missingRows.join(', ')) : '');
                });
            }, function () {
                w.close();
                el('pick-msg').textContent = T.targetIdError;
            });
        };
    }

    // All villages of the world (the game's own /map/village.txt), requested ONCE and only if
    // a target's name or id is not known from the Support page: { 'x|y': { id, name } }
    var worldPromise = null;
    function loadWorld() {
        if (worldPromise) return worldPromise;
        worldPromise = fetch('/map/village.txt', { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) throw new Error(T.httpError(r.status));
            return r.text();
        }).then(function (txt) {
            var map = {};
            txt.split('\n').forEach(function (line) {
                var f = line.split(',');
                if (f.length < 4) return;
                var name;
                try { name = decodeURIComponent(f[1].replace(/\+/g, ' ')); } catch (e) { name = f[1]; }
                map[coordKey(f[2], f[3])] = { id: f[0], name: name, player: f[4] };
            });
            return map;
        }).catch(function (e) {
            worldPromise = null;
            throw e;
        });
        return worldPromise;
    }

    // Player names of the world (the game's own /map/player.txt), requested ONCE: { id: name }
    var playersPromise = null;
    function loadPlayers() {
        if (playersPromise) return playersPromise;
        playersPromise = fetch('/map/player.txt', { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) throw new Error(T.httpError(r.status));
            return r.text();
        }).then(function (txt) {
            var map = {};
            txt.split('\n').forEach(function (line) {
                var f = line.split(',');
                if (f.length < 2) return;
                try { map[f[0]] = decodeURIComponent(f[1].replace(/\+/g, ' ')); } catch (e) { map[f[0]] = f[1]; }
            });
            return map;
        }).catch(function (e) {
            playersPromise = null;
            throw e;
        });
        return playersPromise;
    }

    // Writes the name of each target village in the table (from the Support page, or the world list)
    function fillTargetNames(t) {
        var unknown = t.rows.filter(function (row) { return !support.names[row.key]; });
        if (!unknown.length) return;
        loadWorld().then(function (world) {
            unknown.forEach(function (row) {
                var w = world[row.key];
                if (!w) return;
                support.names[row.key] = w.name;
                targetIds[row.key] = targetIds[row.key] || w.id;
                var span = el('result').querySelector('.sc-vn[data-key="' + row.key + '"]');
                if (span) span.textContent = w.name;
            });
        }, function () { /* without names the table still works */ });
    }

    // Id of the target village: from the Support page if the player already supports it,
    // otherwise asked ONCE to the game (the same lookup its rally point uses)
    var targetIds = {};
    function targetId(row) {
        var known = support.ids[row.key] || targetIds[row.key];
        if (known) return Promise.resolve(known);
        var url = game_data.link_base_pure + 'api&ajax=target_selection&input=' + encodeURIComponent(row.coord) + '&type=coord';
        return fetch(url, { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) throw new Error(T.httpError(r.status));
            return r.json();
        }).then(function (data) {
            var xy = row.coord.split('|'), found = null;
            (function search(o) {
                if (found || !o || typeof o !== 'object') return;
                if (o.id && +o.x === +xy[0] && +o.y === +xy[1]) {
                    found = String(o.id);
                    return;
                }
                Object.keys(o).forEach(function (k) { search(o[k]); });
            })(data);
            if (!found) throw new Error('not found');
            targetIds[row.key] = found;
            return found;
        });
    }

    // Opens the game's Mass support page for the target and fills in, per chosen village, its troops.
    // It does NOT send anything: the player reviews it and clicks the game's Send button.
    function fillMassSupport(w, target, group, chosen, done) {
        // Opened with the same group as the list, so the chosen villages are on the page
        w.location.href = game_data.link_base_pure + 'place&mode=call&target=' + target +
            (group ? '&group=' + encodeURIComponent(group) : '');
        var tries = 0;
        var timer = setInterval(function () {
            tries++;
            try {
                var d = w.document;
                var ready = d.readyState === 'complete' && !d.documentElement.hasAttribute('data-sc-filled') &&
                    /[?&]mode=call(&|$)/.test(w.location.search) &&
                    d.querySelector('input[name^="call["]');
                if (ready) {
                    clearInterval(timer);
                    [].forEach.call(d.querySelectorAll('input[name^="call["]'), function (inp) {
                        if (inp.type !== 'checkbox' && inp.type !== 'hidden') setField(w, inp, '');
                    });
                    var missingRows = [];
                    chosen.forEach(function (o) {
                        var anyInput = d.querySelector('input[name^="call[' + o.v.id + ']"]');
                        if (!anyInput) {
                            missingRows.push(o.v.coord);
                            return;
                        }
                        // 1) Tick the village's checkbox: the game only sends ticked rows, and on ticking
                        //    it fills the row with ALL the village's troops...
                        var tr = anyInput.closest('tr');
                        var box = tr && tr.querySelector('input[type="checkbox"]:not([name^="call["])');
                        if (box && !box.checked) box.click();
                        // 2) ...so afterwards the row is overwritten with the amounts chosen in the panel
                        //    (again a moment later, in case the game fills it in with a delay)
                        writeRow(w, tr || d, o);
                        setTimeout(function () { writeRow(w, tr || d, o); }, 300);
                    });
                    d.documentElement.setAttribute('data-sc-filled', '1'); // so the next fill waits for a fresh page
                    w.focus();
                    done(missingRows);
                    return;
                }
            } catch (e) { /* the tab is still loading */ }
            if (tries > 80) {
                clearInterval(timer);
                el('pick-msg').textContent = T.fillFailed;
            }
        }, 250);
    }

    // ---------- 5. Withdraw troops from a target, choosing the amount per own village ----------

    // The village's "Defenses" table (screen=info_village): unit icons in the header and one row
    // per origin village, with a checkbox to select it
    function findDefTable(doc) {
        var found = null;
        [].forEach.call(doc.querySelectorAll('table'), function (t) {
            if (t.querySelector('table')) return; // only innermost tables
            var hasUnits = t.querySelector('th img[src*="unit_"], th [data-unit]');
            var hasRow = [].some.call(t.querySelectorAll('tr'), function (tr) {
                return tr.querySelector('input[type="checkbox"]') && /\d{1,3}\|\d{1,3}/.test(tr.textContent) && tr.querySelector('td');
            });
            if (hasUnits && hasRow) found = t;
        });
        return found;
    }

    // Rows of the Defenses table: [{ key, coord, name, troops: { unit: n }, tr }]
    function readDefRows(table) {
        var order = unitsFromHeader(table);
        var rows = [];
        [].forEach.call(table.querySelectorAll('tr'), function (tr) {
            var tds = tr.querySelectorAll('td');
            var cs = tds.length && tds[0].textContent.match(/\d{1,3}\|\d{1,3}/g);
            if (!cs || !tr.querySelector('input[type="checkbox"]')) return;
            var c = cs[cs.length - 1], xy = c.split('|');
            var row = { key: coordKey(xy[0], xy[1]), coord: c, name: villageName({ name: tds[0].textContent.trim(), coord: c }), troops: {}, tr: tr };
            order.forEach(function (u, i) {
                if (tds[i + 1]) row.troops[u] = toNumber(tds[i + 1].textContent);
            });
            rows.push(row);
        });
        return { order: order, rows: rows };
    }

    function infoUrl(id) {
        return game_data.link_base_pure + 'info_village&id=' + id;
    }

    // row: a table row, or { key, coord } for a village in "Support in other villages"
    function openWithdraw(row) {
        var box = el('picker');
        box.style.display = '';
        box.innerHTML = '<div class="sc-info">' + T.loadingDef + '</div>';
        box.scrollIntoView({ block: 'nearest' });
        targetId(row).then(function (id) {
            // ONE request: the target's own page, where the game lists your support in it
            return fetch(infoUrl(id), { credentials: 'same-origin' }).then(function (r) {
                if (!r.ok) throw new Error(T.httpError(r.status));
                return r.text();
            }).then(function (html) {
                var table = findDefTable(new DOMParser().parseFromString(html, 'text/html'));
                if (!table) throw new Error(T.noDefTable);
                renderWithdraw(row, id, readDefRows(table));
            });
        }).catch(function (e) {
            box.innerHTML = '<div class="sc-info sc-error">' + T.defError(escapeHtml(e && e.message || e)) + '</div>';
        });
    }

    function renderWithdraw(row, targetVillageId, def) {
        var box = el('picker');
        var units = def.order.filter(function (u) {
            return def.rows.some(function (d) { return d.troops[u] > 0; });
        });
        var head = '<div class="sc-pick-head"><b>' + escapeHtml(T.wdTitle(targetLabel(row))) + '</b>' +
            '<span class="sc-close sc-pick-close" title="' + T.closePicker + '">✖</span></div>' +
            '<div class="sc-hint">' + T.wdHint + '</div>';
        if (!def.rows.length || !units.length) {
            box.innerHTML = head + '<div class="sc-empty">' + T.wdNone + '</div>';
            box.onclick = function (e) { if (e.target.classList.contains('sc-pick-close')) box.style.display = 'none'; };
            return;
        }
        box.innerHTML = head +
            '<div class="sc-scroll sc-pick-list"><table class="sc-table"><thead><tr>' +
            '<th><label><input type="checkbox" class="sc-wd-head"> ' + T.selectAll + '</label></th><th>' + T.village + '</th>' +
            units.map(function (u) { return '<th class="sc-n">' + unitHeader(u) + '</th>'; }).join('') +
            '</tr></thead><tbody>' + def.rows.map(function (d, i) {
                return '<tr><td><input type="checkbox" class="sc-wd-all" data-i="' + i + '"></td>' +
                    '<td class="sc-vname" title="' + escapeHtml(d.name) + '"><span class="sc-vn">' + escapeHtml(d.name) +
                    '</span> <span class="sc-vc">' + escapeHtml(d.coord) + '</span></td>' +
                    units.map(function (u) {
                        var n = d.troops[u] || 0;
                        return '<td class="sc-n">' + (n
                            ? '<input type="number" class="sc-amt sc-wd-amt" min="0" max="' + n + '" value="0" data-i="' + i + '" data-u="' + u + '">'
                            : '<span class="sc-zero">0</span>') + '<span class="sc-of"> / ' + n + '</span></td>';
                    }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>' +
            '<div class="sc-row"><button class="btn sc-wd-fill">' + T.wdFill + '</button></div>' +
            '<div class="sc-pick-msg" id="' + ID + '-pick-msg"></div>';

        function amounts() {
            var out = [];
            def.rows.forEach(function (d, i) {
                var send = {}, total = 0;
                [].forEach.call(box.querySelectorAll('.sc-wd-amt[data-i="' + i + '"]'), function (inp) {
                    var u = inp.getAttribute('data-u');
                    var n = Math.max(0, Math.min(toNumber(inp.value), d.troops[u] || 0));
                    send[u] = n;
                    total += n;
                });
                if (total) out.push({ d: d, send: send });
            });
            return out;
        }

        function amtInputs(i) {
            return box.querySelectorAll('.sc-wd-amt[data-i="' + i + '"]');
        }
        // Ticks a village (with all its troops if nothing was typed) or unticks it (back to 0)
        function selectVillage(i, on) {
            var inputs = amtInputs(i);
            var anyTyped = [].some.call(inputs, function (inp) { return toNumber(inp.value) > 0; });
            [].forEach.call(inputs, function (inp) {
                if (!on) inp.value = 0;
                else if (!anyTyped) inp.value = inp.getAttribute('max');
                inp.classList.toggle('sc-on', toNumber(inp.value) > 0);
            });
            var c = box.querySelector('.sc-wd-all[data-i="' + i + '"]');
            if (c) c.checked = on;
        }

        box.oninput = function (e) {
            if (!e.target.classList.contains('sc-wd-amt')) return;
            e.target.classList.toggle('sc-on', toNumber(e.target.value) > 0);
            // Typing an amount selects the village; all at 0 unselects it
            var i = e.target.getAttribute('data-i');
            var any = [].some.call(amtInputs(i), function (inp) { return toNumber(inp.value) > 0; });
            var c = box.querySelector('.sc-wd-all[data-i="' + i + '"]');
            if (c) c.checked = any;
        };
        box.onchange = function (e) {
            if (e.target.classList.contains('sc-wd-head')) {
                [].forEach.call(box.querySelectorAll('.sc-wd-all'), function (c) {
                    selectVillage(c.getAttribute('data-i'), e.target.checked);
                });
            } else if (e.target.classList.contains('sc-wd-all')) {
                selectVillage(e.target.getAttribute('data-i'), e.target.checked);
            } else if (e.target.classList.contains('sc-wd-amt')) {
                var max = +e.target.getAttribute('max');
                e.target.value = Math.max(0, Math.min(toNumber(e.target.value), max));
            }
        };
        box.onclick = function (e) {
            if (e.target.classList.contains('sc-pick-close')) {
                box.style.display = 'none';
                return;
            }
            if (!e.target.classList.contains('sc-wd-fill')) return;
            var chosen = amounts();
            if (!chosen.length) {
                el('pick-msg').textContent = T.wdNothing;
                return;
            }
            var w = window.open(infoUrl(targetVillageId), ID + '-place');
            if (!w) {
                el('pick-msg').textContent = T.popupBlocked;
                return;
            }
            fillWithdraw(w, targetVillageId, chosen);
        };
    }

    // On the target's page (opened by the player), ticks each chosen origin village in "Defenses"
    // and writes the amounts to withdraw. It does NOT withdraw anything: the player clicks the game's button.
    function fillWithdraw(w, targetVillageId, chosen) {
        var tries = 0, lastErr = '';
        function log() {
            console.log.apply(console, ['[SupportControlMunu] retirar:'].concat([].slice.call(arguments)));
        }
        log('esperando la página del pueblo', targetVillageId, chosen.map(function (c) { return c.d.coord + ' ' + JSON.stringify(c.send); }));
        var timer = setInterval(function () {
            tries++;
            try {
                var d = w.document;
                if (tries % 8 === 0) {
                    log('intento', tries, 'url', w.location.href, 'estado', d.readyState,
                        'marcada', d.documentElement.hasAttribute('data-sc-filled'), 'tabla', !!findDefTable(d));
                }
                var ready = d.readyState === 'complete' && !d.documentElement.hasAttribute('data-sc-filled') &&
                    new RegExp('[?&]id=' + targetVillageId + '(&|$)').test(w.location.search) && findDefTable(d);
                if (ready) {
                    clearInterval(timer);
                    d.documentElement.setAttribute('data-sc-filled', '1');
                    var def = readDefRows(findDefTable(d));
                    log('tabla encontrada, unidades', def.order.join(','), 'filas', def.rows.map(function (y) { return y.coord; }).join(' '));
                    var byKey = {};
                    def.rows.forEach(function (x) { byKey[x.key] = x; });
                    var done = 0;
                    chosen.forEach(function (c) {
                        var x = byKey[c.d.key];
                        if (!x) {
                            log('no encuentro la fila de', c.d.coord);
                            return;
                        }
                        var box = x.tr.querySelector('input[type="checkbox"]');
                        log('fila', c.d.coord, 'casilla', box && box.outerHTML);
                        if (box && !box.checked) box.click(); // the game fills the row with everything...
                        // ...so the amounts are written afterwards, looking the row up again each time
                        // (the game may rebuild it), and again a moment later in case it is slow
                        function write() {
                            var t = findDefTable(d);
                            if (!t) return;
                            var fresh = readDefRows(t).rows.filter(function (y) { return y.key === c.d.key; })[0];
                            if (!fresh) {
                                log('la fila de', c.d.coord, 'ha desaparecido');
                                return;
                            }
                            log('casillas de la fila', [].map.call(fresh.tr.querySelectorAll('input'), function (inp) {
                                return inp.type + ' name=' + inp.name + ' id=' + inp.id + ' value=' + inp.value + (inp.disabled ? ' (disabled)' : '');
                            }).join(' | '));
                            writeWithdrawRow(w, fresh.tr, def.order, c.send);
                        }
                        write();
                        setTimeout(write, 300);
                        setTimeout(write, 900);
                        done++;
                    });
                    w.focus();
                    el('pick-msg').textContent = done ? T.wdFilled(done) : T.wdFailed;
                    return;
                }
            } catch (e) {
                // Normal while the tab is loading; logged in case it is a real error
                if (String(e) !== lastErr) {
                    lastErr = String(e);
                    log('error', e);
                }
            }
            if (tries > 80) {
                clearInterval(timer);
                log('me rindo tras', tries, 'intentos');
                el('pick-msg').textContent = T.wdFailed;
            }
        }, 250);
    }

    // Writes in one Defenses row the amount to withdraw per unit (0 for the others)
    function writeWithdrawRow(w, tr, order, send) {
        var tds = tr.querySelectorAll('td');
        [].forEach.call(tr.querySelectorAll('input'), function (inp) {
            if (inp.type === 'checkbox' || inp.type === 'hidden') return;
            // Unit from the field's name (…[spear], unit_input_spear…) or, failing that, from its column
            var u = null;
            order.forEach(function (unit) {
                if (!u && new RegExp('(^|[^a-z])' + unit + '([^a-z]|$)').test(inp.name || inp.id || '')) u = unit;
            });
            if (!u) {
                var td = inp.closest('td');
                var col = [].indexOf.call(tds, td);
                if (col > 0) u = order[col - 1];
            }
            if (u) setField(w, inp, send[u] ? send[u] : 0);
        });
    }

    // Puts in a Mass support row exactly the troops chosen in the panel; the other units, empty
    function writeRow(w, scope, o) {
        [].forEach.call(scope.querySelectorAll('input[name^="call[' + o.v.id + ']["]'), function (inp) {
            var m = /\]\[([a-z]+)\]$/.exec(inp.name);
            if (!m || inp.type === 'checkbox' || inp.type === 'hidden') return;
            setField(w, inp, o.send[m[1]] ? o.send[m[1]] : '');
        });
    }

    // Writes a value and tells the game's own page that it changed
    function setField(w, input, value) {
        if (!input) return;
        input.value = value;
        ['input', 'change', 'keyup'].forEach(function (type) {
            input.dispatchEvent(new w.Event(type, { bubbles: true }));
        });
    }

    // ---------- Panel ----------

    var CSS = [
        '#P{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:99999;width:600px;max-width:95vw;' +
            'background:#f4e4bc;border:1px solid #5c3a0b;border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.45);' +
            'font:12px Verdana,Arial,sans-serif;color:#3a2810;overflow:hidden;text-align:left}',
        '#P *{box-sizing:border-box}',
        '#P .sc-head{display:flex;align-items:center;gap:8px;padding:7px 10px;cursor:move;user-select:none;' +
            'background:linear-gradient(#80581a,#5a3b0d);color:#f8eccb;font-weight:bold;font-size:13px;border-bottom:1px solid #3d2706}',
        '#P .sc-ver{font-weight:normal;font-size:10px;opacity:.65}',
        '#P .sc-close{margin-left:auto;cursor:pointer;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px}',
        '#P .sc-close:hover{background:rgba(255,255,255,.2)}',
        '#P .sc-body{padding:10px 12px 12px}',
        '#P .sc-info{padding:5px 9px;border:1px solid #d6bc84;border-left:4px solid #80581a;border-radius:4px;background:#fff5da;margin-bottom:10px}',
        '#P .sc-info.sc-error{border-color:#d9a3a3;border-left-color:#a30000;background:#fbe3e0;color:#9b0000}',
        '#P .sc-label{font-weight:bold;margin-bottom:4px}',
        '#P textarea{display:block;width:100%;margin:0;border:1px solid #b99a5b;border-radius:4px;background:#fffaf0;padding:6px 8px;' +
            'font:11px Consolas,"Courier New",monospace;color:#3a2810;resize:vertical}',
        '#P textarea:focus{outline:none;border-color:#80581a;box-shadow:0 0 0 2px rgba(128,88,26,.2)}',
        '#P .sc-row{display:flex;align-items:center;gap:10px;margin-top:8px}',
        '#P .sc-foot{align-items:flex-start}',
        '#P .sc-summary{display:flex;align-items:center;gap:10px;margin-bottom:8px}',
        '#P .sc-progress{flex:0 0 170px;height:10px;border-radius:5px;background:#e2cf9f;border:1px solid #b99a5b;overflow:hidden}',
        '#P .sc-bar{height:100%;width:0;background:linear-gradient(#6dbb5b,#3d8a31);transition:width .4s}',
        '#P .sc-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;font-size:11px}',
        '#P .sc-hint{color:#7a6440;font-size:10px}',
        '#P .sc-pill{display:inline-block;padding:0 6px;border-radius:3px;line-height:17px;white-space:nowrap}',
        '#P .sc-minus{color:#a30000;background:rgba(200,30,30,.12);font-weight:bold}',
        '#P .sc-plus{color:#1d6b1d;background:rgba(40,140,40,.14)}',
        '#P .sc-ok{color:#2f8a2f}',
        '#P .sc-zero{color:#c2ae86}',
        '#P .sc-scroll{max-height:330px;overflow:auto;border:1px solid #b99a5b;border-radius:4px;background:#fff8e4}',
        '#P .sc-others .sc-scroll{max-height:170px}',
        '#P table.sc-table{width:100%;border-collapse:separate;border-spacing:0;margin:0}',
        '#P .sc-table th{position:sticky;top:0;z-index:1;background:linear-gradient(#dcc184,#c1a264);color:#2e1d05;' +
            'padding:4px 6px;text-align:left;border-bottom:1px solid #8f6f2f;white-space:nowrap}',
        '#P .sc-table th img{width:18px;height:18px;vertical-align:middle}',
        '#P .sc-table td{padding:3px 6px;border-bottom:1px solid #ead8aa}',
        '#P .sc-table tbody tr:nth-child(even) td{background:#f8ebc8}',
        '#P .sc-table tbody tr:hover td{background:#ffe8a3}',
        '#P .sc-table .sc-n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
        '#P .sc-table tfoot td{background:#ead59f;font-weight:bold;border-bottom:0}',
        '#P .sc-table tfoot tr:first-child td{border-top:2px solid #a8853f}',
        '#P .sc-num{color:#8a7350}',
        '#P .sc-coord{white-space:nowrap}',
        '#P details.sc-others{margin-top:8px;min-width:0;border:1px solid #b99a5b;border-radius:4px;background:#fff5da}',
        '#P details.sc-others summary{list-style:none;cursor:pointer;padding:5px 9px;font-weight:bold;display:flex;align-items:center;gap:6px;user-select:none}',
        '#P details.sc-others summary::-webkit-details-marker{display:none}',
        '#P details.sc-others summary:before{content:"▸";display:inline-block;color:#80581a;transition:transform .15s}',
        '#P details.sc-others[open] summary:before{transform:rotate(90deg)}',
        '#P details.sc-others[open] summary{border-bottom:1px solid #e0c894}',
        '#P .sc-badge{background:#80581a;color:#fff;border-radius:9px;padding:0 7px;font-size:10px;line-height:16px}',
        '#P .sc-others-body{padding:8px}',
        '#P .sc-empty{color:#7a6440;font-style:italic}',
        '#P .sc-status{margin-top:8px;font-weight:bold;color:#a30000}',
        '#P .sc-fill{padding:1px 6px;font-size:11px}',
        '#P .sc-picker{margin-top:10px;padding:8px;border:1px solid #b99a5b;border-left:4px solid #80581a;border-radius:4px;background:#fff5da}',
        '#P .sc-pick-head{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-bottom:4px}',
        '#P .sc-pick-head img{width:16px;height:16px;vertical-align:middle}',
        '#P .sc-pick-list{max-height:200px;margin-top:6px}',
        '#P .sc-pick-close{color:#80581a}',
        '#P .sc-of{color:#9a8458;font-size:10px}',
        '#P .sc-dim td{opacity:.5}',
        '#P .sc-vname{white-space:nowrap;max-width:210px;overflow:hidden;text-overflow:ellipsis}',
        '#P .sc-vn{font-weight:bold}',
        '#P .sc-vc{color:#8a7350;font-size:10px}',
        '#P .sc-btns{white-space:nowrap}',
        '#P .sc-group-row{margin:4px 0 6px;font-weight:bold}',
        '#P .sc-group{margin-left:4px;font:inherit;font-weight:normal;padding:1px 4px;border:1px solid #b99a5b;border-radius:3px;background:#fffaf0}',
        '#P .sc-amt{width:56px;padding:1px 3px;border:1px solid #c9ad72;border-radius:3px;background:#fffaf0;' +
            'font:inherit;text-align:right;color:#9a8458}',
        '#P .sc-amt.sc-on{color:#1d6b1d;font-weight:bold;border-color:#6aa45c}',
        '#P .sc-amt.sc-manual{background:#fff1b8;border-color:#80581a}',
        '#P .sc-pick-list label{font-weight:bold;cursor:pointer;white-space:nowrap}',
        '#P .sc-pick-msg{margin-top:6px;font-weight:bold;color:#1d6b1d}',
        '#P .sc-pick-msg:empty{display:none}',
        '#P .sc-status:empty{display:none}'
    ].join('\n').replace(/#P/g, '#' + ID);

    var panel = document.createElement('div');
    panel.id = ID;
    panel.innerHTML =
        '<style>' + CSS + '</style>' +
        '<div class="sc-head" id="' + ID + '-title">' + NAME + ' 💀 <span class="sc-ver">v' + VERSION + '</span>' +
        '<span class="sc-close" id="' + ID + '-close" title="' + T.close + '">✖</span></div>' +
        '<div class="sc-body">' +
        '<div class="sc-info" id="' + ID + '-info">' + T.loading + '</div>' +

        '<div id="' + ID + '-step1">' +
        '<div class="sc-label">' + T.pasteLabel + '</div>' +
        '<textarea id="' + ID + '-input" rows="12"></textarea>' +
        '<div class="sc-row"><button id="' + ID + '-calculate" class="btn" disabled>' + T.calculate + '</button></div>' +
        '</div>' +

        '<div id="' + ID + '-step2" style="display:none;">' +
        '<div class="sc-summary"><div class="sc-progress"><div class="sc-bar" id="' + ID + '-bar"></div></div>' +
        '<span id="' + ID + '-complete"></span></div>' +
        '<div class="sc-legend"><span class="sc-pill sc-minus">' + T.missing + '</span>' +
        '<span class="sc-pill sc-plus">' + T.surplus + '</span>' +
        '<span class="sc-pill sc-ok">' + T.exact + '</span>' +
        '<span class="sc-hint">' + T.hint + '</span></div>' +
        '<div class="sc-scroll" id="' + ID + '-result"></div>' +
        '<div class="sc-picker" id="' + ID + '-picker" style="display:none;"></div>' +
        '<div class="sc-row sc-foot">' +
        '<button id="' + ID + '-back" class="btn">' + T.back + '</button>' +
        '<button id="' + ID + '-copy" class="btn" title="' + T.copyTitle + '">' + T.copy + '</button>' +
        '</div>' +
        '<details class="sc-others" id="' + ID + '-others">' +
        '<summary>' + T.others + ' <span class="sc-badge" id="' + ID + '-others-count">0</span></summary>' +
        '<div class="sc-others-body" id="' + ID + '-others-list"></div>' +
        '</details>' +
        '</div>' +

        '<div class="sc-status" id="' + ID + '-status"></div>' +
        '</div>';
    document.body.appendChild(panel);
    el('input').placeholder = T.placeholder;

    // Drag the window by its title bar
    el('title').addEventListener('mousedown', function (e) {
        if (e.target === el('close')) return;
        var pos = panel.getBoundingClientRect();
        var dx = e.clientX - pos.left, dy = e.clientY - pos.top;
        panel.style.transform = 'none';
        panel.style.left = pos.left + 'px';
        panel.style.top = pos.top + 'px';
        function move(ev) {
            panel.style.left = (ev.clientX - dx) + 'px';
            panel.style.top = (ev.clientY - dy) + 'px';
        }
        function release() {
            document.removeEventListener('mousemove', move);
            document.removeEventListener('mouseup', release);
        }
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', release);
        e.preventDefault();
    });

    el('calculate').addEventListener('click', calculate);
    el('result').addEventListener('click', function (e) {
        var b = e.target.closest('.sc-fill');
        if (!b) return;
        var row = lastTable.rows[+b.getAttribute('data-row')];
        if (b.classList.contains('sc-wd')) openWithdraw(row);
        else openPicker(row);
    });
    el('others-list').addEventListener('click', function (e) {
        var b = e.target.closest('.sc-wd-other, .sc-send-other');
        if (!b) return;
        var k = b.getAttribute('data-key');
        var row = { key: k, coord: support.coords[k], free: true };
        if (b.classList.contains('sc-wd-other')) openWithdraw(row);
        else openPicker(row);
    });
    el('copy').addEventListener('click', function () {
        var b = this;
        copyToClipboard(tableBB).then(function () {
            b.textContent = T.copied;
        }, function () {
            b.textContent = T.copyFailed;
        }).then(function () {
            setTimeout(function () { b.textContent = T.copy; }, 2000);
        });
    });
    el('back').addEventListener('click', function () {
        el('step2').style.display = 'none';
        el('step1').style.display = '';
        setStatus('');
    });
    el('close').addEventListener('click', function () {
        panel.remove();
    });

    // Step 1: read the player's support as soon as the panel opens
    loadSupportPage().then(function (doc) {
        if (!document.getElementById(ID)) return; // closed while loading
        support = readSupport(doc);
        if (!support.rows) {
            setInfo(T.noSupport, true);
        } else {
            setInfo(T.support(support.villages, support.rows));
        }
        el('calculate').disabled = false;
    }).catch(function (e) {
        if (!document.getElementById(ID)) return;
        setInfo(T.loadError(escapeHtml(e && e.message || e)), true);
    });
})();
