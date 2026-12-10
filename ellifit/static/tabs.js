'use strict';

const tabList = document.getElementById('worksheetTabs');
const panels = document.getElementById('worksheets');
const nameDialog = document.getElementById('worksheetNameDialog');
const nameField = document.getElementById('worksheetName');
const worksheets = [];
let currentWorksheet, nextWorksheet = 1;

function updateName(worksheet, name) {
    worksheet.name = name;
    worksheet.button.textContent = name;
    worksheet.button.title = name;
    worksheet.close.setAttribute('aria-label', name + ' schließen');
    worksheet.frame.title = name;
    if (worksheet === currentWorksheet) document.title = name + ' · ElliFit';
}

function activate(worksheet, focus = false) {
    currentWorksheet = worksheet;
    for (const other of worksheets) {
        const active = other === worksheet;
        other.tab.toggleAttribute('data-active', active);
        other.button.setAttribute('aria-selected', String(active));
        other.button.tabIndex = active ? 0 : -1;
        other.close.hidden = worksheets.length === 1;
        other.close.tabIndex = active ? 0 : -1;
        other.panel.inert = !active;
        other.panel.setAttribute('aria-hidden', String(!active));
    }
    document.title = worksheet.name + ' · ElliFit';
    worksheet.button.scrollIntoView({block: 'nearest', inline: 'nearest'});
    if (focus) worksheet.button.focus();
    requestAnimationFrame(() => worksheet.frame.contentWindow?.resizeWorkPlots?.());
}

function releaseWorkspace(id) {
    fetch('/api/auswertungen/' + id + '/schliessen', {method: 'POST', keepalive: true}).catch(() => {});
}

function closeWorksheet(worksheet) {
    if (worksheets.length === 1) return;
    if (worksheet.frame.contentWindow?.worksheetHasWork?.() &&
        !confirm('„' + worksheet.name + '“ schließen? Die Daten und Ergebnisse dieses Tabs werden verworfen.')) return;
    const index = worksheets.indexOf(worksheet);
    releaseWorkspace(worksheet.id);
    worksheets.splice(index, 1);
    worksheet.panel.remove();
    worksheet.tab.remove();
    activate(worksheet === currentWorksheet ? worksheets[Math.min(index, worksheets.length - 1)] : currentWorksheet, true);
}

function addWorksheet(focus = false) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const tab = document.createElement('div');
    const button = document.createElement('button');
    const close = document.createElement('button');
    const panel = document.createElement('section');
    const frame = document.createElement('iframe');
    const worksheet = {id, tab, button, close, panel, frame};
    tab.className = 'worksheet-tab';
    tab.setAttribute('role', 'presentation');
    button.type = close.type = 'button';
    button.id = 'tab-' + id;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', 'worksheet-' + id);
    button.onclick = () => activate(worksheet);
    close.textContent = '×';
    close.className = 'close-worksheet';
    close.onclick = () => closeWorksheet(worksheet);
    panel.id = 'worksheet-' + id;
    panel.className = 'worksheet-panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', button.id);
    frame.allow = 'clipboard-write';
    frame.src = '/auswertung?workspace=' + id;
    updateName(worksheet, 'Auswertung ' + nextWorksheet++);
    tab.append(button, close);
    panel.append(frame);
    worksheets.push(worksheet);
    tabList.append(tab);
    panels.append(panel);
    activate(worksheet, focus);
}

function renameWorksheet() {
    nameField.value = currentWorksheet.name;
    nameDialog.showModal();
    nameField.select();
}

tabList.addEventListener('keydown', event => {
    if (event.target !== currentWorksheet.button) return;
    const index = worksheets.indexOf(currentWorksheet);
    const last = worksheets.length - 1;
    const targets = {ArrowLeft: (index + last) % worksheets.length, ArrowRight: (index + 1) % worksheets.length, Home: 0, End: last};
    if (Object.hasOwn(targets, event.key)) {
        event.preventDefault();
        activate(worksheets[targets[event.key]], true);
    } else if (event.key === 'Delete') {
        event.preventDefault();
        closeWorksheet(currentWorksheet);
    }
});
document.getElementById('newWorksheet').onclick = () => addWorksheet(true);
document.getElementById('renameWorksheet').onclick = renameWorksheet;
nameDialog.addEventListener('cancel', () => { nameDialog.returnValue = 'cancel'; });
nameDialog.addEventListener('close', () => {
    const name = nameField.value.trim();
    if (nameDialog.returnValue === 'save' && name) updateName(currentWorksheet, name);
});
window.addEventListener('pagehide', event => {
    if (!event.persisted) for (const worksheet of worksheets) releaseWorkspace(worksheet.id);
});
addWorksheet();
