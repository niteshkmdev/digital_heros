import 'server-only';
import PDFDocument from 'pdfkit';
import { plainMoney } from '@/lib/checkout';
import type { Delivery } from '@/lib/checkout';

/**
 * The invoice PDF (D65). Plain A4 with the built-in font, so amounts are written "INR 1,234.00".
 * Everything printed here comes from figures copied onto the invoice and the order item
 * snapshots, so a later price or product change never alters an issued invoice.
 */
export type InvoiceData = {
  number: string;
  issuedAt: Date;
  orderNumber: string;
  business: { name: string; address: string; gstin: string | null; supportEmail: string };
  buyer: { email: string; gstin: string | null; delivery: Delivery };
  lines: { description: string; detail: string; qty: number; unitPaise: number; taxLabel: string; taxRateBp: number; taxPaise: number; totalPaise: number }[];
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  paymentRef: string | null;
};

export function renderInvoice(d: InvoiceData): Promise<Uint8Array> {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Invoice ${d.number}`, Producer: 'PressHouse' } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Uint8Array>((resolve, reject) => {
    doc.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on('error', reject);
  });

  const left = 48;
  const right = doc.page.width - 48;
  doc.font('Helvetica-Bold').fontSize(20).text(d.business.name, left, 48);
  doc.font('Helvetica').fontSize(9).fillColor('#444');
  if (d.business.address) doc.text(d.business.address);
  if (d.business.gstin) doc.text(`GSTIN: ${d.business.gstin}`);
  doc.text(d.business.supportEmail);

  doc
    .fillColor('#000')
    .font('Helvetica-Bold')
    .fontSize(16)
    .text('TAX INVOICE', left, 48, { align: 'right', width: right - left });
  doc.font('Helvetica').fontSize(10).text(`Invoice ${d.number}`, { align: 'right' });
  doc.text(`Date ${d.issuedAt.toISOString().slice(0, 10)}`, { align: 'right' });
  doc.text(`Order ${d.orderNumber}`, { align: 'right' });
  if (d.paymentRef) doc.text(`Payment ${d.paymentRef}`, { align: 'right' });

  doc.moveDown(2);
  const billTop = Math.max(doc.y, 130);
  doc.font('Helvetica-Bold').fontSize(10).text('Bill to / deliver to', left, billTop);
  doc.font('Helvetica').fontSize(10);
  const dl = d.buyer.delivery;
  doc.text(dl.name).text(dl.address).text(`${dl.city}, ${dl.state} ${dl.pin}`).text(`Phone ${dl.phone}`).text(d.buyer.email);
  if (d.buyer.gstin) doc.text(`GSTIN: ${d.buyer.gstin}`);

  // table
  let y = doc.y + 24;
  const cols = { item: left, qty: 300, unit: 340, tax: 410, total: 480 };
  const head = (yy: number) => {
    doc.font('Helvetica-Bold').fontSize(9);
    doc.text('Item', cols.item, yy).text('Qty', cols.qty, yy, { width: 36, align: 'right' });
    doc
      .text('Unit', cols.unit, yy, { width: 64, align: 'right' })
      .text('Tax', cols.tax, yy, { width: 64, align: 'right' })
      .text('Total', cols.total, yy, { width: right - cols.total, align: 'right' });
    doc
      .moveTo(left, yy + 14)
      .lineTo(right, yy + 14)
      .strokeColor('#999')
      .stroke();
    return yy + 20;
  };
  y = head(y);
  doc.font('Helvetica').fontSize(9).fillColor('#000');
  for (const l of d.lines) {
    // keep a line together: start a new page when it would not fit
    if (y > doc.page.height - 160) {
      doc.addPage();
      y = head(48);
      doc.font('Helvetica').fontSize(9);
    }
    doc.font('Helvetica-Bold').text(l.description, cols.item, y, { width: 240 });
    const nameHeight = doc.heightOfString(l.description, { width: 240 });
    doc
      .font('Helvetica')
      .fillColor('#444')
      .text(l.detail, cols.item, y + nameHeight, { width: 240 });
    const rowHeight = nameHeight + doc.heightOfString(l.detail, { width: 240 });
    doc.fillColor('#000');
    doc.text(String(l.qty), cols.qty, y, { width: 36, align: 'right' });
    doc.text(plainMoney(l.unitPaise), cols.unit, y, { width: 64, align: 'right' });
    doc.text(`${l.taxLabel} ${l.taxRateBp / 100}%\n${plainMoney(l.taxPaise)}`, cols.tax, y, { width: 64, align: 'right' });
    doc.text(plainMoney(l.totalPaise), cols.total, y, { width: right - cols.total, align: 'right' });
    y += Math.max(rowHeight, 26) + 10;
  }

  doc.moveTo(left, y).lineTo(right, y).strokeColor('#999').stroke();
  y += 10;
  const row = (label: string, value: string, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 10);
    doc.text(label, 340, y, { width: 100 }).text(value, 440, y, { width: right - 440, align: 'right' });
    y += bold ? 20 : 16;
  };
  row('Subtotal', plainMoney(d.subtotalPaise));
  row('Tax', plainMoney(d.taxPaise));
  row('Delivery', 'Free');
  row('Total paid', plainMoney(d.totalPaise), true);

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#666')
    .text('Prices include tax where shown above. Thank you for your order.', left, doc.page.height - 72, { width: right - left, align: 'center' });
  doc.end();
  return done;
}
