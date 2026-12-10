'use strict';

// Each worksheet owns its global fit and the local runs started from its members.
const localFits = [];
let localSource = null;
let displayedLocalFit = null;
let localTicket = 0;
let slicePath = '';

function localFitName(fit) {
    const origin = fit.origin;
    const number = origin.member == null ? origin.rank : familyMemberNumber(origin.rank, origin.member - 1);
    return 'Lokaler Fit L' + fit.id + ' aus Lösung ' + number;
}

function resetLocalFits() {
    ++localTicket;
    if ($('localFitDialog').open) $('localFitDialog').close();
    localFits.length = 0;
    slicePath = '';
    localSource = null;
    displayedLocalFit = null;
}

function updateSliceNote() {
    const note = $('localSliceNote');
    note.hidden = !slicePath;
    if (!slicePath) return;
    const value = getPath(state.result.model, slicePath);
    note.textContent = 'X/Y-Schnitt bei ' + parameterSymbol({path:slicePath}) + ' = ' +
        quantityValue(value, slicePath) + (slicePath.endsWith('thickness_nm') ? ' nm' : '') + ' (Startwert im Fitmodell)';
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
        $('localFitDialog').close();
    }
    const history = $('localFitHistory');
    $('localExport').disabled = !localFits.length;
    history.replaceChildren();
    if (eligible) {
        for (const fit of localFitsForSelection()) {
            const button = document.createElement('button');
            button.type = 'button';
            const note = fit.angle_count === 1 ? 'unterbestimmt' : fit.boundaries.length ? 'an Grenze' :
                fit.weak ? 'schwach bestimmbar' : fit.coupled_pairs.length ? 'stark gekoppelt' : '';
            button.textContent = ['L'+fit.id, fit.parameters[2].symbol, localRms(fit.rmse_deg), note].filter(Boolean).join(' · ');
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
        'Startwert', 'Fitwert', 'Winkel-RMS Start (°)', 'Winkel-RMS lokal (°)', 'Lokaler Rang', 'Hinweise']];
    for (const f of localFits) {
        const source = f.origin.member == null ? String(f.origin.rank) : f.origin.rank+'.'+f.origin.member;
        f.parameters.forEach((p,i) => rows.push(['L'+f.id, source, ['X','Y','Z'][i], p.label, p.lower, p.upper,
            f.start_values[i], f.values[i], f.start_rmse_deg ?? 'Unbestimmt', f.rmse_deg ?? 'Unbestimmt', f.sensitivity_rank, f.warnings.join(' ')]));
    }
    download('ElliFit_Lokale_XYZ_Fits.csv', csv(rows), 'text/csv;charset=utf-8');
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

function clearLocalDisplay() {
    displayedLocalFit = null;
    $('runLocalFit').disabled = false;
    $('localFitResult').hidden = true;
    $('localGeometry').hidden = state.result.counts.angles !== 1;
    showLocalStatus();
}

function setLocalParameter(fit = null) {
    clearLocalDisplay();
    const path = $('localPath').value;
    const value = getPath(state.result.model, path);
    const p = fit?.parameters[2];
    const [lower, upper] = p ? [p.lower, p.upper] : localRange(path, value);
    const field = path.split('.').at(-1);
    $('localStart').textContent = quantityValue(value, path) + (field === 'thickness_nm' ? ' nm' : '');
    $('localStart').title = clipboardNumber(value);
    for (const [id, bound] of [['localLower',lower], ['localUpper',upper]]) {
        $(id).dataset.num = field === 'thickness_nm' ? 'd' : field;
        $(id).value = clipboardNumber(bound);
    }
    decorateNumbers($('localFitFields'));
    const xy = state.result.parameters.map(p => p.symbol).join(' und ');
    $('localFitMethod').textContent = xy + ' variieren innerhalb ihrer bisherigen Suchgrenzen. Den lokalen Bereich für Z kannst du anpassen.' +
        (state.result.solutions[state.active].periodic ? ' Jede periodische Wiederholung lässt sich einzeln verfeinern.' : '') +
        (fitMetric().differs_from_angular_rms ? ' Die Optimierung verwendet das gewählte Fitkriterium. Die Tabelle zeigt den Winkel-RMS der Einzelmessungen.' : '');
    slicePath = path;
    updateSliceNote();
}

function openLocalFit(fit = null) {
    if (state.busy || state.result?.parameters.length !== 2 || activeTrial()) return;
    ++localTicket;
    const r = state.result, source = r.solutions[state.active], xy = selectedMember().values;
    localSource = {job:state.resultJob, solution_index:state.active, alias_index:state.activeAlias};
    $('localFitContext').textContent = [solutionName(source, state.activeAlias), r.model.name,
        ...r.parameters.map((p, i) => p.symbol + ' = ' + quantityValue(xy[i],p) + (p.path.endsWith('thickness_nm') ? ' nm' : '')),
        int(r.counts.angles) + ' Messwinkel',
        ...(state.resultStale ? ['Früherer Eingabestand'] : [])].join(' · ');
    const paths = r.parameters.map(p => p.path);
    const options = parameterOptions(r.model).filter(([path]) => !paths.includes(path));
    const select = $('localPath');
    select.replaceChildren(...options.map(([path, label]) => new Option(parameterSymbol({path}) + ' · ' + label, path)));
    const layer = paths[0].slice(0, paths[0].lastIndexOf('.') + 1);
    select.value = fit?.parameters[2].path || slicePath || options.find(([p]) => p.startsWith(layer))?.[0] || options[0][0];
    $('localFitFields').disabled = false;
    $('localCurves').open = false;
    setLocalParameter(fit);
    $('localFitDialog').showModal();
    $('localFitDialog').scrollTop = 0;
    if (fit) showLocalResult(fit);
    else select.focus({preventScroll:true});
}

function showLocalResult(fit) {
    displayedLocalFit = fit;
    $('runLocalFit').disabled = true;
    $('localGeometry').hidden = true;
    $('localFitResult').hidden = false;
    $('localResultTitle').textContent = localFitName(fit);
    const rows = fit.parameters.map((p, i) =>
        '<tr><th scope="row" title="'+esc(p.label)+'">'+['X','Y','Z'][i]+' · '+esc(p.symbol)+(p.path.endsWith('thickness_nm') ? ' (nm)' : '')+
        '<small>'+esc(p.medium_label)+'</small></th><td>'+quantityValue(fit.start_values[i], p)+'</td><td>'+quantityValue(fit.values[i], p)+'</td></tr>');
    const rmsCells = [fit.start_rmse_deg, fit.rmse_deg].map(v => '<td style="background:'+rmsColor(v,.16)+'">'+esc(localRms(v))+'</td>');
    rows.push('<tr class="local-rms"><th scope="row">Winkel-RMS</th>'+rmsCells.join('')+'</tr>');
    $('localFitTable').innerHTML = '<table><thead><tr><th>Parameter</th><th>X/Y-Start</th><th>X/Y/Z lokal</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    const warnings = [...fit.warnings];
    const rmsCheck = assessFitRms(fit.rmse_deg);
    if (rmsCheck) warnings.push(rmsCheck.label + ' · Winkel-RMS über ' + rmsCheck.threshold + '°.');
    $('localFitWarnings').innerHTML = warnings.length ? '<ul class="local-warning">'+warnings.map(w => '<li>'+esc(w)+'</li>').join('')+'</ul>' : '';
    $('localCurveCaption').textContent = 'Gestrichelt zeigt den X/Y-Start, durchgezogen den lokalen XYZ-Fit. Δ ist rot, Ψ blau. ' +
        (fit.curve.mode === 'angle' ? 'Die Punkte zeigen die Messungen am jeweiligen Einfallswinkel.' : 'Die Messpunkte stehen beim lokal gefitteten Wert von '+parameterSymbol(state.result.parameters.find(p => p.path === fit.curve.parameter_path))+'.');
    if ($('localCurves').open) drawLocalCurves();
    $('localResultTitle').focus({preventScroll:true});
    $('localResultTitle').scrollIntoView({block:'nearest'});
}

function drawLocalCurves() {
    const fit = displayedLocalFit;
    if (!fit || !$('localFitDialog').open || !$('localCurves').open) return;
    const c = fit.curve, log = state.view.comparisonLog ?? (c.mode === 'parameter' && c.scale === 'log');
    drawComparison('localComparisonPlot', c, state.comparison.points, axisSpec(c.x, c.xlabel, log, c.zero_floor), {baseline:state.comparison})
        .catch(error => showLocalStatus(error.message, true));
}

async function runLocalFit(event) {
    event.preventDefault();
    if (!localSource || $('localFitFields').disabled) return;
    const path = $('localPath').value, z0 = getPath(state.result.model, path);
    const lower = parseNumber($('localLower').value), upper = parseNumber($('localUpper').value);
    const cap = path.endsWith('thickness_nm') ? 1e8 : 100;
    if (!(Number.isFinite(lower) && Number.isFinite(upper) && lower < upper && lower >= 0 && upper <= cap && (!path.endsWith('.n') || lower > 0))) {
        showLocalStatus('Zwei aufsteigende physikalisch zulässige Grenzen eingeben. Die Obergrenze beträgt '+int(cap)+(path.endsWith('thickness_nm') ? ' nm.' : '.')+(path.endsWith('.n') ? ' Für n muss die Untergrenze positiv sein.' : ''), true);
        return;
    }
    if (lower > z0 || upper < z0) {
        showLocalStatus('Der lokale Bereich muss den Modellwert '+clipboardNumber(z0)+' einschließen.', true);
        return;
    }
    const previous = localFitsForSelection().find(f => f.parameters[2].path === path &&
        f.parameters[2].lower === lower && f.parameters[2].upper === upper);
    if (previous) {
        showLocalStatus();
        showLocalResult(previous);
        return;
    }
    const source = localSource, ticket = ++localTicket;
    clearLocalDisplay();
    $('localFitFields').disabled = true;
    showLocalStatus('X, Y und Z werden gemeinsam angepasst …');
    try {
        const fit = await api('/api/jobs/'+source.job+'/local-fit', {method:'POST',
            body:{solution_index:source.solution_index, alias_index:source.alias_index, path, lower, upper}});
        if (ticket !== localTicket || localSource !== source || !$('localFitDialog').open || state.resultJob !== source.job) return;
        fit.id = localFits.length + 1;
        localFits.push(fit);
        renderLocalFitTools();
        showLocalStatus();
        showLocalResult(fit);
    } catch (error) {
        if (ticket === localTicket) showLocalStatus(error.message, true);
    } finally {
        if (ticket === localTicket) $('localFitFields').disabled = false;
    }
}

function bindLocalFits() {
    $('openLocalFit').onclick = () => openLocalFit();
    $('closeLocalFit').onclick = () => $('localFitDialog').close();
    $('localFitDialog').addEventListener('close', () => {
        if ($('localFitDialog').open) return;
        ++localTicket;
        localSource = null;
        displayedLocalFit = null;
    });
    $('localPath').onchange = () => setLocalParameter();
    for (const id of ['localLower','localUpper']) $(id).oninput = clearLocalDisplay;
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
