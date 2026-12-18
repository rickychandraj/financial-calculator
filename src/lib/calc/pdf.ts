// Turns an on-screen result into a one-page A4 PDF, drawn at desktop width so it looks the same on every device.

type ResultPdf = {
    element: HTMLElement;
    title: string;
    name?: string;
    lang: "id" | "en";
    filename: string;
};

export async function downloadResultPdf({ element, title, name, lang, filename }: ResultPdf): Promise<void> {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
    const canvas = await html2canvas(element, { scale: 2, backgroundColor: "#f7f7f9", windowWidth: 1200, logging: false });
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 12;
    const top = 32;
    const date = new Date().toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.setTextColor(13, 27, 62);
    pdf.text("Mama BerUANG", margin, 17);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(91, 97, 120);
    pdf.text([title, name, date].filter(Boolean).join(" · "), margin, 24);

    let w = pageW - margin * 2;
    let h = (canvas.height * w) / canvas.width;
    const maxH = pageH - top - 16;
    if (h > maxH) {
        w = (w * maxH) / h;
        h = maxH;
    }
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", (pageW - w) / 2, top, w, h);
    pdf.setFontSize(9);
    pdf.text("calculator.mamaberuang.com", margin, pageH - 8);
    pdf.save(filename);
}
