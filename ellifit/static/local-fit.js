'use strict';

// Each worksheet owns its global fit and the local runs started from its members.
const localFits = [];
let localSource = null;
let displayedLocalFit = null;
let localController = null;
let slicePaths = [];

function localFitName(fit) {
    const origin = fit.origin;
    const number = origin.member == null ? origin.rank : familyMemberNumber(origin.rank, origin.member - 1);
    return 'Lokaler Fit L' + fit.id + ' aus Lösung ' + number;
}

function localRole(index) {
    return index === 0 ? 'X' : index === 1 ? 'Y' : 'Z' + (index - 1);
}

function stopLocalRequest() {
    localController?.abort();
    localController = null;
    $('cancelLocalCalculation').hidden = true;
}

function resetLocalFits() {
    stopLocalRequest();
    if ($('localFitDialog').open) $('localFitDialog').close();
    localFits.length = 0;
    slicePaths = [];
    localSource = null;
    displayedLocalFit = null;
}

function updateSliceNote() {
    const note = $('localSliceNote');
    note.hidden = !slicePaths.length;
    if (note.hidden) return;
    const fixed = slicePaths.map(path => parameterSymbol({path}) + ' = ' +
        quantityValue(getPath(state.result.model, path), path) + (path.endsWith('thickness_nm') ? ' nm' : ''));
    note.textContent = 'X/Y-Schnitt bei ' + fixed.join(' · ') + ' (fest im globalen Fit)';
}

function localFitsForSelection() {
    if (activeTrial()) return [];
    const source = state.result.solutions[state.active];
    const member = source.periodic ? state.activeAlias+1 : null;
    return localFits.filter(f => f.origin.rank === source.rank && f.origin.member === member);
}

function renderLocalFitTools() {
    const eligible = state.result?.parameters.length === 2 && !activeTrial();
    $('localFitTools').hidden = !eligible;
    if (localSource && (!eligible || localSource.job !== state.resultJob ||
        localSource.solution_index !== state.active || localSource.alias_index !== state.activeAlias)) {
        stopLocalRequest();
        $('localFitDialog').close();
    }
    const history = $('localFitHistory');
    $('localExport').disabled = !localFits.length;
    history.replaceChildren();
    if (eligible) {
        for (const fit of localFitsForSelection()) {
            const button = document.createElement('button');
            button.type = 'button';
            const note = fit.geometry_limit < fit.parameters.length ? 'unterbestimmt' :
                fit.stability.spans.some(s => s.varies) ? 'startwertabhängig' : fit.boundaries.length ? 'an Grenze' :
                fit.weak ? 'schwach bestimmbar' : fit.coupled_pairs.length ? 'stark gekoppelt' : '';
            const symbols = fit.parameters.slice(2).map(p => p.symbol).join(', ');
            button.textContent = ['L'+fit.id, symbols, localRms(fit.rmse_deg), note].filter(Boolean).join(' · ');
            button.title = fit.warnings.join(' ');
            button.setAttribute('aria-label', localFitName(fit) + ' anzeigen' + (note ? ' · '+note : ''));
            button.onclick = () => openLocalFit(fit);
            history.append(button);
        }
    }
    updateSliceNote();
}

function localRms(value) {
    return value == null ? 'unbestimmt' : rmsText(value) + '°';
}

function exportLocalFits() {
    const rows = [['Lokaler Fit', 'Ausgangslösung', 'Achse', 'Parameter', 'Untergrenze', 'Obergrenze',
        'Wert im X/Y-Fit', 'Startwert', 'Fitwert', 'Winkel-RMS X/Y (°)', 'Winkel-RMS Start (°)', 'Winkel-RMS lokal (°)',
        'Messwinkel', 'Lokaler Rang', 'Starts geprüft', 'Starts mit ähnlichem RMS', 'Kleinster Fitwert', 'Größter Fitwert',
        'Startwertabhängig', 'RMS-Toleranz (°)', 'Gewählter Start Nr.', 'Hinweise']];
    for (const f of localFits) {
        const source = f.origin.member == null ? String(f.origin.rank) : f.origin.rank+'.'+f.origin.member;
        const s = f.stability;
        f.parameters.forEach((p,i) => {
            const span = s.spans[i];
            rows.push(['L'+f.id, source, localRole(i), p.label, p.lower, p.upper, f.source_values[i],
                f.start_values[i], f.values[i], f.source_rmse_deg ?? 'Unbestimmt', f.start_rmse_deg ?? 'Unbestimmt',
                f.rmse_deg ?? 'Unbestimmt', f.angle_count, f.sensitivity_rank, s.attempted, s.enabled ? s.comparable : '',
                span?.lower ?? '', span?.upper ?? '', span ? (span.varies ? 'Ja' : 'Nein') : '', s.tolerance_deg,
                s.winner, f.warnings.join(' ')]);
        });
    }
    download('ElliFit_Lokale_Fits.csv', csv(rows), 'text/csv;charset=utf-8');
}

function showLocalStatus(message = '', error = false) {
    const el = $('localFitStatus');
    el.textContent = message;
    el.hidden = !message;
    el.classList.toggle('local-error', error);
}

function localRange(path, start) {
    const field = path.split('.').at(-1);
    const span = field === 'n' ? .05 : Math.max(field === 'k' ? .05 : 1, start * .1);
    const lower = Math.max(field === 'n' ? Math.max(Number.MIN_VALUE, start / 2) : 0, start - span);
    return [Number(lower.toPrecision(14)), Number(Math.min(field === 'thickness_nm' ? 1e8 : 100, start + span).toPrecision(14))];
}

function localRows() {
    return [...$('localParameters').querySelectorAll('.local-parameter')];
}

function localOptions() {
    const global = state.result.parameters.map(p => p.path);
    return parameterOptions(state.result.model).filter(([path]) => !global.includes(path));
}

function clearLocalDisplay() {
    displayedLocalFit = null;
    $('runLocalFit').disabled = false;
    $('localFitResult').hidden = true;
    const count = 2 + localRows().length, angles = state.result.counts.angles;
    const warning = $('localGeometry');
    warning.hidden = count < 2 * angles;
    warning.textContent = count > 2 * angles ?
        'Unterbestimmt. ' + count + ' freie Parameter treffen auf höchstens ' + (2*angles) +
        ' unabhängige Messgrößen. Wiederholungen am selben Winkel erhöhen diese Zahl nicht.' :
        'Bei vollem Rang werden alle ' + count + ' unabhängigen Messgrößen zur Bestimmung der Parameter benötigt.';
    showLocalStatus();
}

function syncLocalChoices() {
    const rows = localRows(), options = localOptions();
    const paths = rows.map(r => r.querySelector('select').value);
    rows.forEach((row, i) => {
        const select = row.querySelector('select');
        select.replaceChildren(...options.filter(([p]) => p === paths[i] || !paths.includes(p))
            .map(([p,label]) => new Option(parameterSymbol({path:p})+' · '+label, p)));
        select.value = paths[i];
        row.querySelector('.local-choice span').textContent = 'Parameter ' + localRole(i + 2);
        row.querySelector('.local-remove').disabled = rows.length === 1;
    });
    $('addLocalParameter').disabled = rows.length >= Math.min(4, options.length);
    slicePaths = paths;
    updateSliceNote();
    clearLocalDisplay();
}

function fillLocalNumbers(row, path, config) {
    const value = config?.start ?? getPath(state.result.model, path);
    const [lower, upper] = config ? [config.lower, config.upper] : localRange(path, value);
    const field = path.split('.').at(-1);
    for (const [kind, v] of [['start', value], ['lower', lower], ['upper', upper]]) {
        const input = row.querySelector('.local-'+kind);
        input.dataset.num = field === 'thickness_nm' ? 'd' : field;
        input.value = clipboardNumber(v);
        input.setAttribute('aria-label', parameterSymbol({path})+' '+({start:'Startwert',lower:'Untergrenze',upper:'Obergrenze'})[kind]);
    }
    decorateNumbers(row);
}

function addLocalParameter(config = null) {
    const options = localOptions(), rows = localRows();
    if (rows.length >= Math.min(4, options.length)) return;
    const taken = rows.map(r => r.querySelector('select').value);
    const layer = state.result.parameters[0].path.split('.').slice(0,-1).join('.') + '.';
    const available = options.filter(([path]) => !taken.includes(path));
    const path = config?.path || available.find(([p]) => p.startsWith(layer))?.[0] || available[0][0];
    const row = $('localParameterTemplate').content.firstElementChild.cloneNode(true);
    const select = row.querySelector('select');
    select.add(new Option(path, path));
    $('localParameters').append(row);
    fillLocalNumbers(row, path, config);
    select.onchange = () => { fillLocalNumbers(row, select.value); syncLocalChoices(); };
    row.querySelector('.local-remove').onclick = () => { row.remove(); syncLocalChoices(); };
    syncLocalChoices();
    return select;
}

function openLocalFit(fit = null) {
    if (state.busy || state.result?.parameters.length !== 2 || activeTrial()) return;
    stopLocalRequest();
    const r = state.result, source = r.solutions[state.active], xy = selectedMember().values;
    localSource = {job:state.resultJob, solution_index:state.active, alias_index:state.activeAlias};
    $('localFitContext').textContent = [solutionName(source, state.activeAlias), r.model.name,
        ...r.parameters.map((p, i) => p.symbol + ' = ' + quantityValue(xy[i],p) + (p.path.endsWith('thickness_nm') ? ' nm' : '')),
        int(r.counts.angles) + ' Messwinkel', ...(state.resultStale ? ['Früherer Eingabestand'] : [])].join(' · ');
    $('localFitFields').disabled = false;
    $('localCurves').open = false;
    $('localParameters').replaceChildren();
    if (fit) fit.parameters.slice(2).forEach((p, i) => addLocalParameter({...p, start:fit.start_values[i+2]}));
    else addLocalParameter();
    $('localStability').checked = fit?.stability.enabled ?? true;
    $('localFitMethod').textContent = 'X und Y starten bei der gewählten Lösung. Ihre bisherigen Suchgrenzen gelten auch hier.' +
        (fitMetric().differs_from_angular_rms ? ' Die Optimierung verwendet das gewählte Fitkriterium. Der Winkel-RMS bezieht sich auf die Einzelmessungen.' : '');
    $('localFitDialog').showModal();
    $('localFitDialog').scrollTop = 0;
    if (fit) showLocalResult(fit);
    else $('localParameters').querySelector('select').focus({preventScroll:true});
}

function localStabilityText(fit) {
    const s = fit.stability;
    if (!s.enabled) return 'Ein Start gerechnet. Die Startwertabhängigkeit wurde nicht geprüft.';
    if (fit.rmse_deg == null) return 'Der Winkel-RMS ist unbestimmt. Ein Vergleich der Starts anhand dieses Werts ist hier nicht möglich.';
    const count = 'Bei ' + s.comparable + ' von ' + s.attempted + ' Starts weicht der erreichte Winkel-RMS um höchstens ' +
        fmt(s.tolerance_deg, 4) + '° vom gewählten Fit ab.';
    const outside = s.runs.filter(run => run.rmse_deg != null && !run.comparable).length;
    const other = outside ? ' Bei '+(outside === 1 ? 'einem weiteren Start' : outside+' weiteren Starts')+' ist die Abweichung größer.' : '';
    if (s.comparable < 2) return count + other + ' Die vergleichbaren Starts reichen für eine Spannweite nicht aus.';
    const varies = s.spans.filter(p => p.varies).map(p => parameterSymbol(p));
    return count + (varies.length ? ' Unterschiedliche Fitwerte bei ' + varies.join(', ') +
        '. Weitere passende Werte können außerhalb der beobachteten Spannweiten liegen.' :
        ' Diese Starts führen praktisch zu denselben Parameterwerten.') + other;
}

function spanText(span, par) {
    let a = quantityValue(span.lower, par), b = quantityValue(span.upper, par);
    for (let digits = 4; span.varies && a === b && digits <= 12; digits++) {
        a = fmt(span.lower, digits);
        b = fmt(span.upper, digits);
    }
    return a === b ? a : a + ' … ' + b;
}

function showStartReport(fit) {
    const s = fit.stability;
    let html = '<p class="local-stability-summary">'+esc(localStabilityText(fit))+'</p>' +
        '<p class="caption">'+fit.angle_count+' Messwinkel · '+fit.parameters.length+' freie Parameter · lokaler Rang '+
        fit.sensitivity_rank+' von '+fit.parameters.length+'</p>';
    if (s.enabled) {
        const indices = fit.parameters.map(p => esc(p.symbol)+(p.path.endsWith('thickness_nm') ? ' (nm)' : ''));
        const tableRows = s.runs.map(run => {
            const col = fit.parameters.findIndex(p => p.path === run.changed_path);
            const seed = col < 0 ? 'Eingegebener Start' : '<span title="'+esc(clipboardNumber(run.start_values[col]))+'">'+
                esc(fit.parameters[col].symbol)+' = '+esc(quantityValue(run.start_values[col],fit.parameters[col]))+
                (fit.parameters[col].path.endsWith('thickness_nm') ? ' nm' : '')+'</span>';
            const attributes = run.number === s.winner ? ' class="local-picked"' : '';
            const cells = run.values ? run.values.map((v,i) => '<td title="'+esc(clipboardNumber(v))+'">'+esc(quantityValue(v,fit.parameters[i]))+'</td>').join('') +
                '<td>'+esc(localRms(run.rmse_deg))+'</td>' : '<td colspan="'+(indices.length+1)+'">'+esc(run.error)+'</td>';
            return '<tr'+attributes+'><th scope="row">'+run.number+(run.number === s.winner ? ' ✓' : '')+'</th><td>'+seed+'</td>'+cells+'</tr>';
        });
        html += '<details class="local-runs"><summary>Einzelne Starts ansehen ('+s.attempted+')</summary>' +
            '<p class="caption">Je Start wird eine Koordinate versetzt und anschließend werden alle freien Parameter gemeinsam angepasst. '+
            '✓ kennzeichnet den gewählten Lauf nach dem Fitkriterium. Die Spannweite oben umfasst die Fitwerte der Starts mit ähnlichem Winkel-RMS. '+
            'Als unterschiedlich markiert ElliFit eine Spannweite über einem Zehntel der größten geprüften Startverschiebung des Parameters, oberhalb der numerischen Toleranz. '+
            'Diese Spannweiten beschreiben die Startwertabhängigkeit. Für statistische Unsicherheiten wäre die Messstreuung auszuwerten.</p>' +
            '<div class="local-runs-scroll" tabindex="0" aria-label="Ergebnisse aller Startwerte"><table><thead><tr><th>Nr.</th><th>Geänderter Startwert</th>'+
            indices.map(x=>'<th>'+x+'</th>').join('')+'<th>Winkel-RMS</th></tr></thead><tbody>'+tableRows.join('')+'</tbody></table></div></details>';
    }
    $('localStabilityReport').innerHTML = html;
}

function showLocalResult(fit) {
    displayedLocalFit = fit;
    $('runLocalFit').disabled = true;
    $('localFitResult').hidden = false;
    $('localGeometry').hidden = true;
    $('localResultTitle').textContent = localFitName(fit);
    const custom = fit.start_values.some((v,i) => v !== fit.source_values[i]);
    const spans = fit.stability.spans;
    const rows = fit.parameters.map((p,i) => {
        const span = spans[i];
        const cell = (v, label) => '<td data-label="'+label+'" title="'+esc(clipboardNumber(v))+'">'+esc(quantityValue(v,p))+'</td>';
        return '<tr><th scope="row" title="'+esc(p.label)+'">'+localRole(i)+' · '+esc(p.symbol)+(p.path.endsWith('thickness_nm') ? ' (nm)' : '')+
            '<small>'+esc(p.medium_label)+'</small></th>'+cell(fit.source_values[i],'X/Y-Fit')+(custom ? cell(fit.start_values[i],'Startwert') : '')+cell(fit.values[i],'Lokaler Fit')+
            (span ? '<td data-label="Spannweite" class="'+(span.varies ? 'local-varies' : '')+'" title="'+esc(clipboardNumber(span.lower)+' … '+clipboardNumber(span.upper))+'">'+
                esc(spanText(span,p))+'</td>' : '')+'</tr>';
    });
    const rmsValues = [['X/Y-Fit',fit.source_rmse_deg], ...(custom ? [['Startwert',fit.start_rmse_deg]] : []), ['Lokaler Fit',fit.rmse_deg]];
    rows.push('<tr class="local-rms"><th scope="row">Winkel-RMS</th>'+rmsValues.map(([label,v])=>'<td data-label="'+label+'" style="background:'+rmsColor(v,.16)+'">'+esc(localRms(v))+'</td>').join('')+
        (spans.length ? '<td></td>' : '')+'</tr>');
    $('localFitTable').innerHTML = '<table><thead><tr><th>Parameter</th><th>X/Y-Fit</th>'+(custom ? '<th>Startwert</th>' : '')+
        '<th>Lokaler Fit</th>'+(spans.length ? '<th>Spannweite der Fitwerte</th>' : '')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    const warnings = [...fit.warnings];
    const rmsCheck = assessFitRms(fit.rmse_deg);
    if (rmsCheck) warnings.push(rmsCheck.label + ' · Winkel-RMS über ' + rmsCheck.threshold + '°.');
    $('localFitWarnings').innerHTML = warnings.length ? '<ul class="local-warning">'+warnings.map(w => '<li>'+esc(w)+'</li>').join('')+'</ul>' : '';
    showStartReport(fit);
    $('localCurveCaption').textContent = 'Gestrichelt zeigt die gewählte X/Y-Lösung, durchgezogen den lokalen Fit. Δ ist rot, Ψ blau. ' +
        (fit.curve.mode === 'angle' ? 'Die Punkte zeigen die Messungen am jeweiligen Einfallswinkel.' : 'Die Messpunkte stehen beim lokalen Fitwert von '+parameterSymbol(state.result.parameters.find(p => p.path === fit.curve.parameter_path))+'.');
    if ($('localCurves').open) drawLocalCurves();
    $('localResultTitle').focus({preventScroll:true});
    $('localResultTitle').scrollIntoView({block:'nearest'});
}

function drawLocalCurves() {
    const fit = displayedLocalFit;
    if (!fit || !$('localFitDialog').open || !$('localCurves').open || !state.comparison) return;
    const c = fit.curve, log = state.view.comparisonLog ?? (c.mode === 'parameter' && c.scale === 'log');
    drawComparison('localComparisonPlot', c, state.comparison.points, axisSpec(c.x, c.xlabel, log, c.zero_floor), {baseline:state.comparison})
        .catch(error => showLocalStatus(error.message, true));
}

function readLocalParameters() {
    return localRows().map(row => {
        const path = row.querySelector('select').value;
        const [start, lower, upper] = ['start','lower','upper'].map(key => parseNumber(row.querySelector('.local-'+key).value));
        const cap = path.endsWith('thickness_nm') ? 1e8 : 100;
        if (!(lower >= 0 && upper <= cap && lower < upper && (!path.endsWith('.n') || lower > 0))) {
            throw new Error(parameterSymbol({path})+' braucht zwei aufsteigende physikalisch zulässige Grenzen.');
        }
        if (!(lower <= start && start <= upper)) throw new Error('Der lokale Bereich für '+parameterSymbol({path})+' muss den eingegebenen Startwert einschließen.');
        return {path, start, lower, upper};
    });
}

async function receiveLocalFit(source, config, signal) {
    const response = await fetch('/api/jobs/'+source.job+'/local-fit/stream', {method:'POST', signal,
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({solution_index:source.solution_index,
            alias_index:source.alias_index, ...config})});
    if (!response.ok) {
        const data = await response.json();
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Die Fit-Einstellungen konnten nicht verarbeitet werden.');
    }
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let pending = '';
    for (;;) {
        const {value, done} = await reader.read();
        if (done) throw new Error('Die Verbindung wurde vor dem Fit-Ergebnis geschlossen.');
        pending += decoder.decode(value, {stream:true});
        const lines = pending.split('\n');
        pending = lines.pop();
        for (const line of lines) {
            const event = JSON.parse(line);
            if (event.error) throw new Error(event.error);
            if (event.result) return event.result;
            if (!signal.aborted) showLocalStatus('Lokaler Fit läuft · Start '+event.step+' von '+event.total+' …');
        }
    }
}

async function runLocalFit(event) {
    event.preventDefault();
    if (!localSource || $('localFitFields').disabled) return;
    let extras;
    try { extras = readLocalParameters(); }
    catch (error) { showLocalStatus(error.message, true); return; }
    const config = {extra_parameters:extras, check_stability:$('localStability').checked};
    const previous = localFitsForSelection().find(f => f.stability.enabled === config.check_stability &&
        f.parameters.length === extras.length + 2 && extras.every((extra,i) => {
            const p = f.parameters[i+2];
            return p.path === extra.path && p.lower === extra.lower && p.upper === extra.upper && f.start_values[i+2] === extra.start;
        }));
    if (previous) { showLocalStatus(); showLocalResult(previous); return; }
    const source = localSource, controller = new AbortController();
    localController = controller;
    clearLocalDisplay();
    $('localFitFields').disabled = true;
    $('cancelLocalCalculation').hidden = false;
    showLocalStatus('Lokaler Fit wird gestartet …');
    try {
        const fit = await receiveLocalFit(source, config, controller.signal);
        if (controller.signal.aborted || localSource !== source || !$('localFitDialog').open || state.resultJob !== source.job) return;
        fit.id = localFits.length + 1;
        localFits.push(fit);
        renderLocalFitTools();
        showLocalStatus();
        showLocalResult(fit);
    } catch (error) {
        if (!controller.signal.aborted) showLocalStatus(error.message, true);
    } finally {
        if (localController === controller) {
            $('localFitFields').disabled = false;
            $('cancelLocalCalculation').hidden = true;
            localController = null;
        }
    }
}

function bindLocalFits() {
    $('openLocalFit').onclick = () => openLocalFit();
    $('closeLocalFit').onclick = () => $('localFitDialog').close();
    $('cancelLocalCalculation').onclick = () => {
        stopLocalRequest();
        $('localFitFields').disabled = false;
        showLocalStatus('Lokale Berechnung abgebrochen.');
    };
    $('localFitDialog').addEventListener('close', () => {
        if ($('localFitDialog').open) return;
        stopLocalRequest();
        localSource = null;
        displayedLocalFit = null;
    });
    $('addLocalParameter').onclick = () => addLocalParameter()?.focus();
    $('localParameters').oninput = clearLocalDisplay;
    $('localStability').onchange = clearLocalDisplay;
    $('localFitForm').onsubmit = runLocalFit;
    $('localCurves').addEventListener('toggle', drawLocalCurves);
    $('copyLocalFit').onclick = async () => {
        try { if (await copyResult('selected', displayedLocalFit)) showLocalStatus('Lokales Fit-Ergebnis kopiert.'); }
        catch (error) { showLocalStatus(error.message, true); }
    };
    $('applyLocalFit').onclick = () => {
        const fit = displayedLocalFit;
        if (!fit) return;
        $('localFitDialog').close();
        transferFitValues(fit.parameters, fit.values);
    };
}
