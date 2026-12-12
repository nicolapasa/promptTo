function invoicePages(draft) {
  const width = 595;
  const height = 842;
  const left = 43;
  const right = 552;
  const pages = [];
  const totals = calculate(draft.items, Number(draft.tax));
  const cash = (cents) => money(cents, draft.currency);
  let context;
  let y;

  function write(text, x, baseline, options = {}) {
    const { size = 11, bold = false, color = '#142630', align = 'left' } = options;
    context.font = `${bold ? 'bold ' : ''}${size}px Arial, sans-serif`;
    context.textAlign = align;
    context.fillStyle = color;
    context.fillText(text, x, baseline);
  }

  function wrap(text, maxWidth) {
    context.font = '11px Arial, sans-serif';
    const lines = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const joined = line ? line + ' ' + word : word;
        if (context.measureText(joined).width <= maxWidth) {
          line = joined;
          continue;
        }
        if (line) lines.push(line);
        line = '';
        for (const character of word) {
          if (context.measureText(line + character).width > maxWidth) {
            lines.push(line);
            line = '';
          }
          line += character;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  function startPage() {
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    context = canvas.getContext('2d');
    context.scale(2, 2);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    pages.push(canvas);
    write('Invoice', left, 71, { size: 32, bold: true, color: '#005d50' });
    write(draft.number, right, 70, { align: 'right' });
    context.fillStyle = '#167867';
    context.fillRect(left, 84, right - left, 3);
    write(String(pages.length), right, 808, { align: 'right', color: '#52666e' });
    y = 110;
  }

  function writeLines(lines, x, baseline) {
    lines.forEach((line, index) => write(line, x, baseline + index * 15));
  }

  function tableHeader() {
    context.fillStyle = '#edf5f2';
    context.fillRect(left, y, right - left, 25);
    write('Description', left + 6, y + 16, { bold: true });
    for (const [label, x] of [['Qty', 353], ['Rate', 447], ['Amount', right - 6]]) {
      write(label, x, y + 16, { bold: true, align: 'right' });
    }
    y += 27;
  }

  startPage();
  write('FROM', left, y, { bold: true, color: '#52666e' });
  write('BILL TO', 304, y, { bold: true, color: '#52666e' });
  const from = wrap(draft.sender, 235);
  const to = wrap(draft.client, 240);
  writeLines(from, left, y + 19);
  writeLines(to, 304, y + 19);
  y += 25 + Math.max(from.length, to.length) * 15;
  write('Issued ' + displayDate(draft.issued), left, y);
  write('Due ' + displayDate(draft.due), 304, y);
  y += 22;
  tableHeader();
  draft.items.forEach((item, index) => {
    const description = wrap(item.description, 255);
    const rowHeight = 12 + description.length * 15;
    if (y + rowHeight > 765) {
      startPage();
      tableHeader();
    }
    writeLines(description, left + 6, y + 13);
    const values = [[String(item.quantity), 353], [cash(Math.round(item.rate * 100)), 447],
      [cash(totals.amounts[index]), right - 6]];
    for (const [value, x] of values) write(value, x, y + 13, { size: 10, align: 'right' });
    y += rowHeight;
    context.fillStyle = '#d9e3e5';
    context.fillRect(left, y - 3, right - left, 1);
  });
  if (y + 85 > 765) startPage();
  y += 22;
  for (const [label, amount] of [['Subtotal', totals.subtotal], [`Tax (${draft.tax}%)`, totals.taxAmount], ['Total', totals.total]]) {
    const bold = label === 'Total';
    write(label, 331, y, { bold });
    write(cash(amount), right - 6, y, { bold, align: 'right' });
    y += 22;
  }
  if (draft.notes) {
    const lines = wrap(draft.notes, right - left);
    if (y + 45 > 765) startPage();
    write('Notes', left, y + 10, { bold: true });
    y += 28;
    for (const line of lines) {
      if (y > 765) {
        startPage();
        write('Notes (continued)', left, y, { bold: true });
        y += 19;
      }
      write(line, left, y);
      y += 15;
    }
  }
  return pages;
}

function createPdf(pages) {
  const chunks = [];
  const offsets = [0];
  const encoder = new TextEncoder();
  let position = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes);
    position += bytes.length;
  }
  function object(id, parts) {
    offsets[id] = position;
    append(`${id} 0 obj\n`);
    parts.forEach(append);
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  const ids = pages.map((_, index) => index * 3 + 3);
  object(2, [`<< /Type /Pages /Count ${ids.length} /Kids [${ids.map((id) => id + ' 0 R').join(' ')}] >>`]);
  pages.forEach((canvas, index) => {
    const id = ids[index];
    const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.94).split(',')[1]), (value) => value.charCodeAt(0));
    const content = 'q 595 0 0 842 0 0 cm /PageImage Do Q\n';
    object(id, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`]);
    object(id + 1, [`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream']);
    object(id + 2, [`<< /Length ${content.length} >>\nstream\n${content}endstream`]);
  });
  const xref = position;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

function downloadInvoice(draft) {
  const url = URL.createObjectURL(createPdf(invoicePages(draft)));
  const link = document.createElement('a');
  link.href = url;
  link.download = (draft.number.replace(/[^\w-]/g, '_') || 'invoice') + '.pdf';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
