import {
    AlignmentType,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    VerticalAlignTable,
    WidthType
} from 'docx';
import { BORDERS, run } from './docCommon.js';
import { formatCurrency } from '../expenseFormat.js';
import { feeCriteriaNameKey } from './employmentFeeCriteria.js';

function criteriaCell(text, width, { bold = false, rowSpan } = {}) {
    return new TableCell({
        borders: BORDERS,
        width: { size: width, type: WidthType.DXA },
        verticalAlign: VerticalAlignTable.CENTER,
        ...(rowSpan ? { rowSpan } : {}),
        shading: bold ? { fill: 'F3F4F6' } : undefined,
        children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [run(text, { bold, size: 18 })]
        })]
    });
}

/** 「강사별 강사비 지급 기준」표 — 가운데 정렬, 동일 이름 복수 단가 rowSpan */
export function buildFeeCriteriaTable(rows) {
    if (!rows?.length) return [];
    const widths = [3200, 2200, 3800];
    const header = new TableRow({
        children: ['컨설턴트명', '강사비/세션', '비고'].map((label, index) =>
            criteriaCell(label, widths[index], { bold: true })
        )
    });

    const body = [];
    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const nameKey = feeCriteriaNameKey(row.name);
        let span = 1;
        while (
            i + span < rows.length
            && feeCriteriaNameKey(rows[i + span].name) === nameKey
        ) {
            span += 1;
        }

        body.push(new TableRow({
            children: [
                criteriaCell(row.name, widths[0], { rowSpan: span > 1 ? span : undefined }),
                criteriaCell(formatCurrency(row.rate), widths[1]),
                criteriaCell(row.remark || '', widths[2])
            ]
        }));

        for (let j = 1; j < span; j += 1) {
            const next = rows[i + j];
            body.push(new TableRow({
                children: [
                    criteriaCell(formatCurrency(next.rate), widths[1]),
                    criteriaCell(next.remark || '', widths[2])
                ]
            }));
        }
        i += span - 1;
    }

    return [
        new Table({
            width: { size: 9200, type: WidthType.DXA },
            columnWidths: widths,
            alignment: AlignmentType.CENTER,
            rows: [header, ...body]
        })
    ];
}
