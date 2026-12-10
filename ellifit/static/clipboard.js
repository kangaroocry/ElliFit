'use strict';

const DETAILED_CLIPBOARD_LIMIT = 20000;

function clipboardNumber(value) {
    return String(value).replace('.', ',');
}

function clipboardCell(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? clipboardNumber(value) : '';
    const text = String(value ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
    return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function clipboardModelRows(model, parameters) {
    const fitted = new Map(parameters.map(p => [p.path, p.symbol]));
    const media = [
        ['Einfallsmedium', 'ambient', model.ambient],
        ...model.layers.map((layer, i) => ['[' + (model.layers.length - i) + ']', 'layers.' + i, layer]),
        ['[0] Substrat', 'substrate', model.substrate],
    ];
    return media.map(([label, path, medium]) => [
        label, medium.name,
        ...['thickness_nm', 'n', 'k'].map(field => {
            const symbol = fitted.get(path + '.' + field);
            return symbol ? 'Fit ' + symbol : medium[field] ?? '∞';
        }),
    ]);
}

function clipboardPeriodicMember(solution, axes, parameters, index) {
    // Same mixed-radix order as the direct selection of a periodic member.
    const values = solution.aliases[0].values.slice();
    let remaining = index;
    for (let i = axes.length - 1; i >= 0; i--) {
        const {column, period_nm, last} = axes[i];
        const step = remaining % (last + 1);
        remaining = Math.floor(remaining / (last + 1));
        values[column] = Math.min(parameters[column].upper, values[column] + step * period_nm);
    }
    const {rmse_deg} = solution.aliases[solution.representative_alias];
    const at_boundary = parameters.some((p, i) => values[i] === p.lower || values[i] === p.upper);
    return {values, rmse_deg, at_boundary};
}

function clipboardSolutions(scope) {
    const {solutions, parameters, counts} = state.result;
    const compact = scope === 'all' && counts.aliases > DETAILED_CLIPBOARD_LIMIT;
    const copied = [];
    let analyticallyExtended = false, grouped = false;
    function add(label, member, repetitions = null, equation = '') {
        copied.push([label, ...member.values, member.rmse_deg ?? 'Unbestimmt',
            member.at_boundary ? 'Suchgrenze' : '', repetitions, equation]);
    }
    if (scope === 'selected') {
        const trial = activeTrial();
        const solution = solutions[state.active];
        add(trial ? 'Probelösung T' + state.activeTrial : solutionName(solution, state.activeAlias),
            trial || selectedMember(), !trial && solution.periodic ? solution.alias_count : null);
    } else {
        for (const solution of solutions) {
            if (!solution.periodic) {
                add(solutionName(solution), solution.aliases[solution.representative_alias]);
                continue;
            }
            const axes = periodicFamilyAxes(solution, parameters);
            if (compact) {
                const first = solution.aliases[0];
                const formula = axes.map(({column, period_nm, variable, last}) => parameters[column].symbol + ' = (' +
                    clipboardNumber(first.values[column]) + ' + ' + variable + ' · ' + clipboardNumber(period_nm) +
                    ') nm · ' + variable + ' von 0 bis ' + String(last)).join(' | ');
                add(solutionName(solution), first, solution.alias_count, formula);
                grouped = true;
                continue;
            }
            for (let i = 0; i < solution.alias_count; i++) {
                const existing = solution.aliases[i];
                if (!existing) analyticallyExtended = true;
                add(solutionName(solution, i), existing || clipboardPeriodicMember(solution, axes, parameters, i), solution.alias_count);
            }
        }
    }
    return {rows: copied, grouped, analyticallyExtended, header: [
        'Lösung', ...parameters.map(p => p.label), 'Winkel-RMS (°)',
        'Hinweis', 'Gleichwertige Wiederholungen', ...(grouped ? ['Periodengleichung'] : []),
    ]};
}

function localClipboardSection(fit) {
    const s = fit.stability;
    return {
        title: localFitName(fit),
        header: ['Parameter', 'Wert im X/Y-Fit', 'Startwert', 'Lokaler Fitwert', 'Untergrenze', 'Obergrenze',
            'Kleinster Fitwert bei ähnlichem RMS', 'Größter Fitwert bei ähnlichem RMS'],
        rows: [
            ...fit.parameters.map((p, i) => [localRole(i)+' · '+p.label, fit.source_values[i], fit.start_values[i],
                fit.values[i], p.lower, p.upper, s.spans[i]?.lower ?? '', s.spans[i]?.upper ?? '']),
            ['Winkel-RMS (°)', fit.source_rmse_deg ?? 'Unbestimmt', fit.start_rmse_deg ?? 'Unbestimmt', fit.rmse_deg ?? 'Unbestimmt'],
            ['Lokaler Rang', fit.sensitivity_rank+' von '+fit.parameters.length],
            ['Startwertprüfung', localStabilityText(fit)],
            ...(s.enabled ? [['Gewählter Start Nr.', s.winner], ['RMS-Toleranz (°)', s.tolerance_deg]] : []),
            ...fit.warnings.map(w => ['Hinweis', w]),
        ],
    };
}

function buildResultClipboard(scope, localFit = null) {
    const {model, parameters, counts} = state.result;
    const snapshot = resultSnapshot();
    const solutions = localFit ? null : clipboardSolutions(scope);
    const metadata = [
        ['Version', UI_VERSION],
        ['Schichtmodell', model.name],
        ['Fit vom', new Date(state.fitCompletedAt).toLocaleString('de-DE')],
        ['Messdatei und Auswahl', snapshot.source],
        ['Messpaare', counts.selected],
        ['Einfallswinkel', snapshot.angles],
        ['Wellenlänge (nm)', model.wavelength_nm],
        ['Δ-Konvention', model.delta_convention === 'reversed' ? '360° − arg(ρ)' : 'arg(ρ)'],
    ];
    if (window.frameElement?.title) metadata.unshift(['Auswertung', window.frameElement.title]);
    if (state.resultStale) metadata.push(['Eingabestand', 'Früherer Fit']);
    if (solutions?.grouped) metadata.push(['Periodische Lösungen', 'Startwerte, Perioden und Zählerbereiche stehen in der Ergebnistabelle.']);
    if (solutions?.analyticallyExtended) metadata.push(['Analytische Wiederholungen', 'Weitere Wiederholungen übernehmen den Fehler der gleichwertigen Periodenfamilie.']);

    const sections = [
        {title: 'ElliFit · Fit-Ergebnis', rows: metadata},
        {title: 'Schichtmodell · Einfallsmedium bis Substrat',
            header: ['Schicht', 'Material', 'd (nm)', 'n', 'k'], rows: clipboardModelRows(model, localFit?.parameters || parameters)},
    ];
    if (localFit) sections.push(localClipboardSection(localFit));
    else sections.push({title: 'Fitparameter und Suchgrenzen',
            header: ['Fitparameter', 'Untergrenze', 'Obergrenze', 'Raster'],
            rows: parameters.map(p => [p.label, p.lower, p.upper, p.scale === 'log' ? 'logarithmisch' : 'linear'])},
        {title: scope === 'all' ? 'Alle gefundenen Lösungen' : 'Ausgewählte Lösung', ...solutions});
    if (scope === 'all') sections.push(...localFits.map(localClipboardSection));
    const width = Math.max(...sections.map(section => section.header?.length || 2));
    const plain = sections.map(section => [
        [section.title], ...(section.header ? [section.header] : []), ...section.rows,
    ].map(row => row.slice(0, section.header?.length || 2).map(clipboardCell).join('\t')).join('\r\n')).join('\r\n\r\n');
    const html = '<table>' + sections.map(section => {
        const heading = '<tr><th colspan="' + width + '">' + esc(section.title) + '</th></tr>';
        const header = section.header ? '<tr>' + section.header.map(value => '<th>' + esc(value) + '</th>').join('') + '</tr>' : '';
        const rows = section.rows.map(row => '<tr>' + row.slice(0, section.header?.length || 2)
            .map(value => '<td>' + esc(clipboardCell(value)) + '</td>').join('') + '</tr>').join('');
        return '<tbody>' + heading + header + rows + '</tbody>';
    }).join('') + '</table>';
    return {plain, html, grouped: solutions?.grouped || false};
}

async function copyResult(scope, localFit = null) {
    if (!scope || !state.result || state.busy) return;
    const data = buildResultClipboard(scope, localFit);
    const copied = data.grouped ? 'Ergebnisse mit Periodengleichungen kopiert.' : 'Fit-Ergebnis kopiert.';
    if (navigator.clipboard?.write && typeof ClipboardItem === 'function') {
        try {
            await navigator.clipboard.write([new ClipboardItem({
                'text/plain': new Blob([data.plain], {type: 'text/plain'}),
                'text/html': new Blob([data.html], {type: 'text/html'}),
            })]);
            toast(copied, 'success');
            return true;
        } catch (_) {
            // Some browsers allow text clipboard writes only.
        }
    }
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(data.plain);
            toast(copied, 'success');
            return true;
        }
    } catch (_) {
        // Keep the table available when the browser denies the Clipboard API.
    }
    const dialog = $('clipboardDialog'), field = $('clipboardText');
    field.value = data.plain;
    if (!dialog.open) dialog.showModal();
    field.focus();
    field.select();
}

function bindResultClipboard() {
    $('copyResult').onchange = event => {
        const scope = event.target.value;
        event.target.value = '';
        copyResult(scope).catch(error => toast(error.message, 'critical'));
    };
}
