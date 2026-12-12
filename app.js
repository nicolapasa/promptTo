const form = document.querySelector('#invoice-form');
const fields = form.elements;
const promptInput = document.querySelector('#prompt');
const promptForm = document.querySelector('#prompt-form');
const generateButton = promptForm.querySelector('button[type=submit]');
const items = document.querySelector('#items');
const addButton = document.querySelector('#add-item');
const template = document.querySelector('#item-template');
const preview = document.querySelector('#invoice-preview');
const generationStatus = document.querySelector('#generation-status');
const downloadStatus = document.querySelector('#download-status');
const limit = 100;
let draftRevision = 0;
const today = new Date();
fields.number.value = 'INV-' + dateValue(today).replaceAll('-', '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
fields.issued.value = dateValue(today);
fields.due.value = followingDays(today, 30);

function showStatus(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function updateItemButtons() {
  const controls = items.querySelectorAll('.remove');
  for (const button of controls) button.disabled = controls.length === 1;
  addButton.disabled = controls.length >= limit;
}

function addItem(item = { description: '', quantity: 1, rate: '' }) {
  const row = template.content.firstElementChild.cloneNode(true);
  for (const input of row.querySelectorAll('input')) input.value = item[input.dataset.field] ?? '';
  row.querySelector('.remove').addEventListener('click', () => {
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    updateItemButtons();
    refresh();
    next?.querySelector('input').focus();
  });
  items.append(row);
  updateItemButtons();
  return row.querySelector('input');
}

function readDraft() {
  const draft = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  draft.items = [...items.children].map((row) => Object.fromEntries([...row.querySelectorAll('input')].map((input) => [
    input.dataset.field, input.type === 'number' ? (input.validity.valid ? input.valueAsNumber : 0) : input.value.trim()
  ])));
  return draft;
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function refresh() {
  draftRevision++;
  showStatus(downloadStatus, '');
  const draft = readDraft();
  const tax = fields.tax.validity.valid ? fields.tax.valueAsNumber : 0;
  const totals = calculate(draft.items, tax);
  const cash = (amount) => money(amount, draft.currency);
  const details = [['From', draft.sender], ['Bill to', draft.client],
    ['Issued', displayDate(draft.issued)], ['Due', displayDate(draft.due)]];
  const amounts = [['Subtotal', cash(totals.subtotal)], ['Tax', draft.tax ? cash(totals.taxAmount) : 'To confirm'],
    ['Total', cash(totals.total)]];
  preview.innerHTML = `<article class="paper">
    <div class="paper-title"><strong>Invoice</strong><span>${escapeText(draft.number)}</span></div>
    <dl class="paper-meta">${details.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeText(value || '—')}</dd></div>`).join('')}</dl>
    <table><thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Amount</th></tr></thead>
      <tbody>${draft.items.map((item, index) => `<tr><td>${escapeText(item.description || '—')}</td><td>${item.quantity || '—'}</td><td>${cash(totals.amounts[index])}</td></tr>`).join('')}</tbody></table>
    <dl class="totals">${amounts.map(([label, value], index) => `<div class="total-row ${index === 2 ? 'grand' : ''}"><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${draft.notes ? `<p class="paper-note">${escapeText(draft.notes)}</p>` : ''}
  </article>`;
}

document.querySelector('#example').addEventListener('click', () => {
  promptInput.value = EXAMPLE;
  promptInput.focus();
});

promptForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (generateButton.disabled) return;
  const description = promptInput.value.trim();
  if (!description || !fields.issued.reportValidity()) return;
  if (location.protocol === 'file:') {
    showStatus(generationStatus, 'Open the app from the local server to generate a draft with AI.');
    return;
  }
  const revision = draftRevision;
  generateButton.disabled = true;
  showStatus(generationStatus, 'Generating draft…');
  try {
    const response = await fetch('/api/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, issued: fields.issued.value })
    });
    const draft = await response.json();
    if (!response.ok) {
      showStatus(generationStatus, draft.error || 'AI generation failed. Try again or edit the draft manually.');
      return;
    }
    if (draftRevision !== revision || promptInput.value.trim() !== description) {
      showStatus(generationStatus, 'Your invoice or description changed during generation. Generate again to apply a new draft.');
      return;
    }
    if (draft.currency === 'mixed' || draft.currency === 'unsupported') {
      showStatus(generationStatus, draft.currency === 'mixed'
        ? 'Use one currency per invoice. Split the work into separate descriptions.'
        : 'Choose USD or EUR and update the description.');
      return;
    }
    if (!draft.items.length) {
      showStatus(generationStatus, 'No billable work found. Describe the work or add your own line items.');
      return;
    }
    for (const key of ['client', 'currency', 'due']) {
      if (draft[key] !== null) {
        fields[key].value = draft[key];
        fields[key].setCustomValidity('');
      }
    }
    fields.tax.value = draft.tax ?? '';
    items.replaceChildren();
    for (const item of draft.items) addItem(item);
    const messages = ['Draft generated. Review the extracted details.'];
    if (draft.client === null) messages.push('Check the client.');
    if (draft.currency === null) messages.push('Check the selected currency.');
    if (draft.due === null) messages.push('Check the displayed due date.');
    if (draft.tax === null) messages.push('Enter the tax rate, or enter 0 when no tax applies.');
    if (draft.items.some((item) => item.quantity === null || item.rate === null)) {
      messages.push('Fill in missing quantities or rates.');
    }
    showStatus(generationStatus, messages.join(' '));
    refresh();
  } catch {
    showStatus(generationStatus, 'Could not reach the draft service. Try again or edit the draft manually.');
  } finally {
    generateButton.disabled = false;
  }
});

form.addEventListener('input', () => {
  for (const input of [fields.due, fields.sender, fields.client, fields.number, ...items.querySelectorAll('[data-field=description]')]) {
    input.setCustomValidity('');
  }
  refresh();
});
addButton.addEventListener('click', () => {
  addItem().focus();
  refresh();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  for (const input of [fields.sender, fields.client, fields.number, ...items.querySelectorAll('[data-field=description]')]) {
    if (!input.value.trim()) input.setCustomValidity('Enter a value for this field.');
  }
  if (fields.due.value < fields.issued.value) fields.due.setCustomValidity('Choose a due date on or after the issue date.');
  if (!form.reportValidity()) return;
  const draft = readDraft();
  try {
    downloadInvoice(draft);
    showStatus(downloadStatus, 'PDF download started.');
  } catch (error) {
    console.error(error);
    showStatus(downloadStatus, 'The PDF could not be created. Please try again.');
  }
});

addItem();
refresh();
