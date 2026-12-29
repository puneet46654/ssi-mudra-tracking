"use client";

export type Column<T> = { title: string; width?: number; value: (row: T) => string | number };
export type Sheet<T> = { file: string; title: string; subtitle: string; columns: Column<T>[]; rows: T[] };

function save(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export async function saveExcel<T>({ file, title, subtitle, columns, rows }: Sheet<T>) {
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  book.creator = "SSI Mudra Tracking";
  const sheet = book.addWorksheet(title.replace(/[\\/*?:[\]]/g, " ").slice(0, 31), { views: [{ state: "frozen", ySplit: 4 }] });
  sheet.columns = columns.map(({ width = 18 }) => ({ width }));
  sheet.getCell("A1").value = title;
  sheet.getCell("A1").font = { bold: true, size: 15, color: { argb: "FF283F8F" } };
  sheet.getCell("A2").value = subtitle;
  const head = sheet.getRow(4);
  head.values = columns.map((column) => column.title);
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF283F8F" } };
  });
  for (const row of rows) sheet.addRow(columns.map((column) => column.value(row)));
  sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, 4 + rows.length), column: columns.length } };
  save(new Blob([await book.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${file}.xlsx`);
}

export async function savePdf<T>({ file, title, subtitle, columns, rows }: Sheet<T>, lines: string[] = []) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({ orientation: columns.length > 6 ? "landscape" : "portrait", unit: "mm", format: "a4" });
  pdf.setFont("helvetica", "bold").setFontSize(16).setTextColor("#283f8f").text(title, 14, 17);
  pdf.setFont("helvetica", "normal").setFontSize(10).setTextColor("#5b6576");
  [subtitle, ...lines].forEach((line, i) => pdf.text(line, 14, 24 + i * 5.5));
  autoTable(pdf, {
    startY: 30 + lines.length * 5.5,
    head: [columns.map((column) => column.title)],
    body: rows.map((row) => columns.map((column) => String(column.value(row)))),
    styles: { fontSize: 8.5, cellPadding: 2, textColor: "#0f1729" },
    headStyles: { fillColor: "#283f8f", textColor: "#ffffff" },
    alternateRowStyles: { fillColor: "#f7f8fc" },
    margin: { left: 14, right: 14, bottom: 16 },
  });
  const pages = pdf.getNumberOfPages();
  const { width, height } = pdf.internal.pageSize;
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page).setFontSize(8).setTextColor("#5b6576");
    pdf.text("SSI Mudra Tracking", 14, height - 8);
    pdf.text(`Page ${page} of ${pages}`, width - 14, height - 8, { align: "right" });
  }
  save(pdf.output("blob"), `${file}.pdf`);
}
