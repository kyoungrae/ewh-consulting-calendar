import {
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
    BorderStyle,
    ImageRun,
    VerticalAlign,
    VerticalAlignSection
} from 'docx';
import { Packer } from 'docx';
import { formatCurrency } from '../expenseFormat.js';

export const PAGE_MARGIN = { top: 480, right: 480, bottom: 480, left: 480 };
/** A4 (210×297mm) in twips */
export const A4_PAGE_SIZE = { width: 11906, height: 16838 };
/** Word 「기본」 레이아웃: 위 3cm, 좌·우·아래 2.54cm (1cm≈567 twips, 2.54cm=1440) */
export const RECEIPT_MARGIN = { top: 1701, right: 1440, bottom: 1440, left: 1440 };
/** A4 usable ≈ 11906 - 1440*2 = 9026 */
export const RECEIPT_TABLE_WIDTH = 9000;
export const RECEIPT_LABEL_WIDTH = 2400;
export const RECEIPT_VALUE_WIDTH = 6600;
/** 표 본문 12pt (docx half-points) */
export const RECEIPT_FONT_SIZE = 24;
/** 행 최소 높이 (twips). 다줄 셀은 줄 수에 맞게 더 키움 */
export const RECEIPT_ROW_MIN_HEIGHT = 420;
/** 강의일시 행: 짧은 일정도 비슷한 표 비율이 되도록 최소 높이(약 6줄분) */
export const RECEIPT_SCHEDULE_ROW_MIN_HEIGHT = 1800;
export const RECEIPT_BANK_ROW_MIN_HEIGHT = 780;
export const RECEIPT_AFFILIATION_ROW_MIN_HEIGHT = 560;

/** 영수증: A4 · Word 기본 여백(위 3cm) · 세로 가운데 (1인 1페이지) */
export const RECEIPT_SECTION = {
    properties: {
        page: {
            size: A4_PAGE_SIZE,
            margin: RECEIPT_MARGIN
        },
        verticalAlign: VerticalAlignSection.CENTER
    }
};
export const FONT = 'Malgun Gothic';
/** 영수증 최상단 제목: HY견고딕 18pt */
export const RECEIPT_TITLE_FONT = 'HY견고딕';
export const RECEIPT_TITLE_SIZE = 36; // 18pt in half-points

const BORDER = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
export const BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
export const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE };

export function run(text, { bold = false, size = 22, color, font = FONT } = {}) {
    return new TextRun({ text: String(text ?? ''), bold, size, font, color });
}

export function p(text, opts = {}) {
    const {
        bold = false,
        size = 22,
        align = AlignmentType.LEFT,
        spacing = { after: 80 },
        font = FONT
    } = opts;
    return new Paragraph({
        alignment: align,
        spacing,
        children: [run(text, { bold, size, font })]
    });
}

/** [진로/취업컨설팅] · 강사비 지급내역 제목 줄 */
export function receiptTitle(text, { after = 200 } = {}) {
    return p(text, {
        bold: false,
        size: RECEIPT_TITLE_SIZE,
        font: RECEIPT_TITLE_FONT,
        align: AlignmentType.CENTER,
        spacing: { after, line: 360, lineRule: 'auto' }
    });
}

/**
 * 샘플 간격: [프로그램] 한 줄 → 약 1줄 공백 → 강사비 지급내역 → 약 1줄 공백 → 표
 */
export function receiptHeading(programBracket) {
    return [
        receiptTitle(programBracket, { after: 200 }),
        receiptTitle('강사비 지급내역', { after: 200 })
    ];
}

/** detail: 총7세션*세션당80,000원= 560,000원 / receipt: 총 7세션*세션당 80,000원= 560,000원 */
export function moneyLine(sessionCount, rate, amount, { spaced = false } = {}) {
    const count = Number(sessionCount) || 0;
    const rateText = formatCurrency(rate);
    const amountText = formatCurrency(amount);
    if (spaced) return `총 ${count}세션*세션당 ${rateText}원= ${amountText}원`;
    return `총${count}세션*세션당${rateText}원= ${amountText}원`;
}

export function dayLines(days = []) {
    return days.map((day) => {
        const times = (day.times || []).join(', ');
        const countLabel = day.count ? ` (${day.count}세션)` : '';
        return times ? `${day.dayKey} – ${times}${countLabel}` : `${day.dayKey}${countLabel}`;
    });
}

/** 26.10 -> 26년 10월 */
export function periodMonthLabel(periodLabel = '') {
    const match = String(periodLabel).match(/(\d{2})\.(\d{1,2})/);
    if (!match) return periodLabel || '-';
    return `${match[1]}년 ${Number(match[2])}월`;
}

/** 상세내용 도입 문장 — 연·월만 볼드 */
export function detailIntroParagraph(prefix, monthLabel, suffix, { size = 22, spacing = { after: 160 } } = {}) {
    return new Paragraph({
        spacing,
        children: [
            run(prefix, { size }),
            run(monthLabel, { bold: true, size }),
            run(suffix, { size })
        ]
    });
}

/** 26.10 -> 26년 10/1~10/31 */
export function periodRangeLabel(periodLabel = '') {
    const match = String(periodLabel).match(/(\d{2})\.(\d{1,2})/);
    if (!match) return periodLabel || '-';
    const month = Number(match[2]);
    const year = 2000 + Number(match[1]);
    const last = new Date(year, month, 0).getDate();
    return `${match[1]}년 ${month}/1~${month}/${last}`;
}

/** YYYY-MM-DD or Date-like -> 75.09.13 */
export function formatBirthDate(value) {
    const text = String(value || '').trim();
    if (!text) return '-';
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1].slice(2)}.${iso[2]}.${iso[3]}`;
    const dotted = text.match(/^(\d{2,4})[./](\d{1,2})[./](\d{1,2})/);
    if (dotted) {
        const yy = dotted[1].length === 4 ? dotted[1].slice(2) : dotted[1].padStart(2, '0');
        return `${yy}.${String(dotted[2]).padStart(2, '0')}.${String(dotted[3]).padStart(2, '0')}`;
    }
    return text;
}

export function bankAccountLines(bank) {
    return [
        `은 행 명: ${bank?.bank || '-'}`,
        `계좌번호: ${bank?.account || '-'}`,
        `예 금 주: ${bank?.holder || '-'}`
    ];
}

/** 소속은 위 줄, 주소는 다음 줄에 `/ 주소` 형식 */
export function affiliationAddressLines(affiliation, address) {
    const org = String(affiliation || '').trim();
    const addr = String(address || '').trim();
    if (org && addr) return [org, `/ ${addr}`];
    if (org) return [org];
    if (addr) return [`/ ${addr}`];
    return ['-'];
}

export function labelValueRow(label, value, {
    labelWidth = RECEIPT_LABEL_WIDTH,
    valueWidth = RECEIPT_VALUE_WIDTH,
    minHeight = RECEIPT_ROW_MIN_HEIGHT,
    fontSize = RECEIPT_FONT_SIZE,
    line = 276
} = {}) {
    const lines = Array.isArray(value)
        ? value
        : String(value ?? '-').split('\n').filter((lineText, index, arr) => lineText || arr.length === 1);
    const valueLines = lines.length ? lines : ['-'];
    const labelLines = String(label ?? '').split('\n');
    const rowHeight = Math.max(
        minHeight,
        valueLines.length * Math.round(line * 0.95) + 80,
        labelLines.length * 260 + 100
    );
    const valueParagraphs = valueLines.map((lineText) => new Paragraph({
        spacing: { after: 0, before: 0, line, lineRule: 'auto' },
        children: [run(lineText || '-', { size: fontSize })]
    }));
    const labelParagraphs = labelLines.map((lineText) => new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 0, before: 0, line: 276 },
        children: [run(lineText, { bold: true, size: fontSize })]
    }));
    return new TableRow({
        height: { value: rowHeight, rule: 'atLeast' },
        children: [
            new TableCell({
                borders: BORDERS,
                width: { size: labelWidth, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                shading: { fill: 'F3F4F6' },
                children: labelParagraphs
            }),
            new TableCell({
                borders: BORDERS,
                width: { size: valueWidth, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                children: valueParagraphs
            })
        ]
    });
}

/**
 * 강의일시 행: 짧은 일정도 최소 높이로 표를 균일하게 유지.
 * 줄이 많으면 줄간격·글자 크기를 줄여 1페이지에 맞춤.
 */
export function receiptScheduleRow(scheduleLines = []) {
    const lines = scheduleLines.length ? scheduleLines : ['-'];
    const count = lines.length;
    let line = 276;
    let fontSize = RECEIPT_FONT_SIZE;
    if (count >= 12) {
        line = 200;
        fontSize = 20;
    } else if (count >= 9) {
        line = 220;
        fontSize = 22;
    } else if (count >= 7) {
        line = 240;
    }
    return labelValueRow('강 의 일 시', lines, {
        minHeight: RECEIPT_SCHEDULE_ROW_MIN_HEIGHT,
        fontSize,
        line
    });
}

export function simpleTable(rows) {
    return new Table({
        width: { size: 9200, type: WidthType.DXA },
        rows
    });
}

/** 영수증 9행 라벨|값 표 */
export function receiptTable(rows) {
    return new Table({
        width: { size: RECEIPT_TABLE_WIDTH, type: WidthType.DXA },
        columnWidths: [RECEIPT_LABEL_WIDTH, RECEIPT_VALUE_WIDTH],
        rows
    });
}

export async function loadLogoImage() {
    const url = new URL('../../assets/ewha-career-logo.png', import.meta.url);
    let data;
    try {
        const response = await fetch(url);
        if (response.ok) data = await response.arrayBuffer();
    } catch {
        // Node 테스트 등 fetch(file:) 미지원 환경
    }
    if (!data) {
        const { readFileSync } = await import('node:fs');
        const { fileURLToPath } = await import('node:url');
        data = readFileSync(fileURLToPath(url));
    }
    return new ImageRun({
        data,
        transformation: { width: 280, height: 42 },
        type: 'png'
    });
}

export function logoParagraph(image) {
    return new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        children: [image]
    });
}

/** 표 아래 한 줄 띄운 뒤 로고 */
export function receiptLogoBlock(image) {
    return [
        new Paragraph({
            spacing: { before: 0, after: 0, line: 276, lineRule: 'auto' },
            children: [run('')]
        }),
        logoParagraph(image)
    ];
}

export async function blobDownload(doc, fileName) {
    const blob = await Packer.toBlob(doc);
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

export function fileStamp(prefix, periodLabel) {
    const stamp = periodLabel || '기간';
    return `${prefix} (${stamp}).docx`;
}
