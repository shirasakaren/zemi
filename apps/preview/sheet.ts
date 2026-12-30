export async function renderAttendanceSheet({ event, people, blankRows, counts, printedAt }) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  const rows = [...people, ...Array(blankRows || 0).fill(null)];
  let page;
  const draw = (text, x, y, size = 10) =>
    page.drawText(String(text).replace(/[^\x20-\x7E]/g, ' '), { x, y, font, size });
  for (let i = 0; i < Math.max(1, rows.length); i++) {
    if (i % 23 === 0) {
      page = pdf.addPage([595, 842]);
      draw('Zemi #' + event.number + '   /   Attendance', 36, 792, 19);
      draw(event.title.slice(0, 78), 36, 762, 12);
      draw(
        new Date(event.startsAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Jakarta' }) +
          '   ' +
          event.venue +
          '     ' +
          counts.registered +
          ' registered',
        36,
        737,
      );
      draw('Name', 36, 705);
      draw('Ticket', 236, 705);
      draw('Phone', 333, 705);
      draw('Signature', 465, 705);
      draw(printedAt.toLocaleDateString() + '     /     ' + pdf.getPageCount(), 36, 32);
    }
    const y = 681 - (i % 23) * 27,
      r = rows[i];
    if (r) {
      draw(r.fullName.slice(0, 34), 36, y);
      draw(r.ticketCode, 236, y);
      draw(r.phone || '', 333, y);
      if (r.checkedIn) draw('Checked in', 465, y);
    }
    page.drawLine({
      start: { x: 36, y: y - 8 },
      end: { x: 559, y: y - 8 },
      thickness: 0.4,
      color: rgb(0.7, 0.75, 0.8),
    });
  }
  return pdf.save();
}
