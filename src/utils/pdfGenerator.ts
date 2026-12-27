import { jsPDF } from 'jspdf';
import type { ComplaintDraft, Language } from '../types/cyber';

export function buildComplaintPlainText(draft: ComplaintDraft, language: Language): string {
  const timelineText =
    draft.timeline.length > 0
      ? draft.timeline.map((t, i) => `${i + 1}. [${t.time || 'Time not noted'}] ${t.event}`).join('\n')
      : language === 'hi'
        ? 'कोई टाइमलाइन प्रविष्टि नहीं जोड़ी गई।'
        : 'No timeline entries recorded.';

  if (language === 'hi') {
    return [
      'CYBER CTRL — साइबर धोखाधड़ी शिकायत ड्राफ्ट (स्वयं जमा करने के लिए)',
      '====================================================================',
      'नोट: यह दस्तावेज़ आपकी सहायता के लिए तैयार ड्राफ्ट है। इसे स्वयं https://cybercrime.gov.in/ पर जमा करें या 1930 पर कॉल करें।',
      '',
      `घटना की तारीख और समय: ${draft.incidentDateTime || 'उल्लेख नहीं'}`,
      `शामिल राशि: ${draft.amountInvolved || 'उल्लेख नहीं'}`,
      `लेनदेन (Transaction/UTR) आईडी: ${draft.transactionId || 'उल्लेख नहीं'}`,
      `संदिग्ध फोन नंबर / UPI आईडी: ${draft.suspectHandleOrPhone || 'उल्लेख नहीं'}`,
      '',
      'घटना का विवरण:',
      draft.description || 'उल्लेख नहीं',
      '',
      'साक्ष्य / नोट्स:',
      draft.evidenceNotes || 'उल्लेख नहीं',
      '',
      'घटनाक्रम (Timeline):',
      timelineText,
      '',
      `तैयार किया गया: ${new Date().toLocaleString('en-IN')}`,
    ].join('\n');
  }

  return [
    'CYBER CTRL — CYBER FRAUD COMPLAINT DRAFT (FOR SELF-SUBMISSION)',
    '================================================================',
    'IMPORTANT: Cyber CTRL does NOT submit complaints automatically.',
    'Submit this yourself at https://cybercrime.gov.in/ or call helpline 1930.',
    '',
    `Incident Date & Time: ${draft.incidentDateTime || 'Not specified'}`,
    `Amount Involved: ${draft.amountInvolved || 'Not specified'}`,
    `Transaction / UTR ID: ${draft.transactionId || 'Not specified'}`,
    `Suspect Phone / UPI ID: ${draft.suspectHandleOrPhone || 'Not specified'}`,
    '',
    'Incident Description:',
    draft.description || 'Not specified',
    '',
    'Evidence Notes:',
    draft.evidenceNotes || 'Not specified',
    '',
    'Incident Timeline:',
    timelineText,
    '',
    `Generated locally on device: ${new Date().toLocaleString('en-IN')}`,
  ].join('\n');
}

/**
 * Generates and downloads a PDF complaint draft client-side.
 * Uses Unicode canvas rendering when non-ASCII (e.g. Hindi Devanagari) characters exist,
 * ensuring Devanagari never renders as broken boxes in jsPDF.
 */
export function downloadComplaintPdf(draft: ComplaintDraft, language: Language): void {
  const fullText = buildComplaintPlainText(draft, language);
  const hasNonAscii = /[^\x00-\x7F]/.test(fullText);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  if (!hasNonAscii) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('CYBER CTRL — COMPLAINT KIT DRAFT', 40, 48);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const lines = doc.splitTextToSize(fullText, pageWidth - 80) as string[];
    let y = 76;
    for (const line of lines) {
      if (y > pageHeight - 48) {
        doc.addPage();
        y = 48;
      }
      doc.text(line, 40, y);
      y += 15;
    }
    doc.save('cyber-ctrl-complaint-kit.pdf');
    return;
  }

  // Render Unicode-safe text onto high-DPI offscreen canvas pages for Hindi/mixed scripts
  const canvasWidth = 1190; // 2x A4 proportion
  const canvasHeight = 1684;
  const padding = 76;
  const lineHeight = 34;

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = canvasWidth;
  measureCanvas.height = canvasHeight;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    doc.text('Unable to render PDF canvas.', 40, 48);
    doc.save('cyber-ctrl-complaint-kit.pdf');
    return;
  }

  mCtx.font = '24px "Noto Sans Devanagari", "Segoe UI", Arial, sans-serif';
  const maxLineWidth = canvasWidth - padding * 2;
  const wrappedLines: string[] = [];

  for (const rawParagraph of fullText.split('\n')) {
    if (!rawParagraph.trim()) {
      wrappedLines.push('');
      continue;
    }
    const words = rawParagraph.split(' ');
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (mCtx.measureText(testLine).width > maxLineWidth && currentLine) {
        wrappedLines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) wrappedLines.push(currentLine);
  }

  const linesPerPage = Math.floor((canvasHeight - padding * 2) / lineHeight);
  const totalPages = Math.max(1, Math.ceil(wrappedLines.length / linesPerPage));

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    if (pageIdx > 0) doc.addPage();
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvasWidth;
    pageCanvas.height = canvasHeight;
    const ctx = pageCanvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    ctx.fillStyle = '#0f172a';
    ctx.font = '24px "Noto Sans Devanagari", "Segoe UI", Arial, sans-serif';

    const slice = wrappedLines.slice(pageIdx * linesPerPage, (pageIdx + 1) * linesPerPage);
    let y = padding + 24;
    for (const line of slice) {
      ctx.fillText(line, padding, y);
      y += lineHeight;
    }

    const imgData = pageCanvas.toDataURL('image/jpeg', 0.88);
    doc.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight);
  }

  doc.save('cyber-ctrl-complaint-kit.pdf');
}
