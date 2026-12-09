import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseEmploymentBudgetWorkbook } from '../src/utils/expense/employmentBudgetParser.js';
import {
    moneyLine,
    periodMonthLabel,
    periodRangeLabel,
    formatBirthDate,
    dayLines,
    affiliationAddressLines
} from '../src/utils/expense/docCommon.js';
import { buildEmploymentExpenseDocument } from '../src/utils/expense/employmentExpenseDoc.js';
import { parseCareerBudgetWorkbook } from '../src/utils/expense/careerBudgetParser.js';
import { buildCareerExpenseDocument } from '../src/utils/expense/careerExpenseDoc.js';
import { fixedFeeCriteriaRows } from '../src/utils/expense/employmentFeeCriteria.js';
import {
    blocksToItems,
    buildEmploymentReceiptDocument,
    CORRECTION_PLACE
} from '../src/utils/expense/employmentReceiptDoc.js';
import {
    toConsultantMaster,
    indexConsultantMasters,
    instructorSortName
} from '../src/utils/expense/consultantMaster.js';

const dir = dirname(fileURLToPath(import.meta.url));
const employmentFile = join(dir, 'fixtures/expense/employment-attendance-26.10.xlsx');
const careerFile = join(dir, 'fixtures/expense/career-attendance-26.10.xlsx');

test('employment doc helpers match sample wording', () => {
    assert.equal(moneyLine(7, 80000, 560000), '총7세션*세션당80,000원= 560,000원');
    assert.equal(moneyLine(7, 80000, 560000, { spaced: true }), '총 7세션*세션당 80,000원= 560,000원');
    assert.equal(periodMonthLabel('26.10'), '26년 10월');
    assert.equal(periodRangeLabel('26.10'), '26년 10/1~10/31');
    assert.equal(formatBirthDate('1975-09-13'), '75.09.13');
    assert.deepEqual(
        dayLines([{ dayKey: '10/12', times: ['11:00', '12:00'], count: 2 }]),
        ['10/12 – 11:00, 12:00 (2세션)']
    );
    assert.deepEqual(
        affiliationAddressLines('숙명여자대학교 취업 컨설턴트', '서울시 강서구 화곡로'),
        ['숙명여자대학교 취업 컨설턴트', '/ 서울시 강서구 화곡로']
    );
});

test('employment expense document mirrors sample section structure', async () => {
    const model = parseEmploymentBudgetWorkbook(readFileSync(employmentFile));
    const gangJin = model.rateCriteria.find((row) => row.rate === 80000 && /강\s*진/.test(row.name));
    assert.ok(gangJin);
    assert.equal(gangJin.remark, '서류면접(일반)/인개원경력10년이상');
    assert.equal(
        model.rateCriteria.find((row) => row.name.includes('김선화'))?.remark,
        '서류면접(공기업/일반)'
    );
    assert.equal(
        model.rateCriteria.find((row) => row.name.includes('성지우') && row.rate === 60000)?.remark,
        '서류면접(외국계)/(경력 10년미만)'
    );
    assert.equal(
        model.rateCriteria.find((row) => row.name.includes('성지우') && row.rate === 25000)?.remark,
        '서면첨삭(영문)'
    );
    assert.equal(
        model.rateCriteria.find((row) => /원미영/.test(row.name))?.remark,
        '서류면접(외국계)/(경력 10년이상)'
    );
    assert.ok(model.rateCriteria.some((row) => row.remark.includes('서면첨삭')));

    // 동일 컨설턴트 복수 단가는 이름순으로 묶임
    const sungIndex = model.rateCriteria.findIndex((row) => row.name.includes('성지우'));
    assert.equal(model.rateCriteria[sungIndex].rate, 60000);
    assert.equal(model.rateCriteria[sungIndex + 1]?.name, model.rateCriteria[sungIndex].name);
    assert.equal(model.rateCriteria[sungIndex + 1]?.rate, 25000);

    const fixed = fixedFeeCriteriaRows();
    assert.equal(fixed.length, 24);
    assert.ok(fixed.some((row) => row.name === '강은서'));
    assert.ok(fixed.some((row) => row.name === '범하나' && row.rate === 70000));
    assert.ok(fixed.some((row) => row.name === '범하나' && row.rate === 20000));

    const doc = buildEmploymentExpenseDocument(model, { programName: '혁신' });
    const emptyDoc = buildEmploymentExpenseDocument({
        periodLabel: '26.10',
        interviewBlocks: [],
        correctionBlocks: { korean: [], english: [] },
        rateCriteria: []
    }, { programName: '혁신' });
    const { Packer } = await import('docx');
    const buffer = await Packer.toBuffer(doc);
    const text = buffer.toString('utf8');
    // document.xml is compressed in docx zip; still often contains plain strings uncompressed in some packs,
    // so also assert via model-derived expected phrases present in XML by unzipping.
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file('word/document.xml').async('string');
    assert.match(xml, /취업컨설팅 강사비 \(/);
    assert.match(xml, /26년 10월/);
    assert.match(xml, /지급에 관한 사항입니다/);
    assert.match(xml, /<w:b\b[^/]*\/>[\s\S]{0,120}26년 10월/);
    assert.match(xml, /강사별 강사비 지급 기준/);
    assert.match(xml, /서류면접\(일반\)\/인개원경력10년이상/);
    assert.match(xml, /서류면접\(외국계\)\/\(경력 10년미만\)/);
    assert.match(xml, /강은서/);
    assert.match(xml, /범하나/);
    assert.match(xml, /김나영/);
    assert.match(xml, /서류면접 컨설팅/);
    assert.match(xml, /서면첨삭\] 26년10\/1~10\/31/);
    assert.match(xml, /총7세션\*세션당80,000원= 560,000원/);
    assert.match(xml, /\(국문\)/);
    assert.match(xml, /\(영문\)/);
    assert.match(xml, /총17세션\*세션당20,000원= 340,000원/);
    assert.match(xml, /<w:jc\b[^>]*w:val="center"/);
    assert.match(xml, /w:val="restart"/);

    const emptyXml = await (await JSZip.loadAsync(await Packer.toBuffer(emptyDoc)))
        .file('word/document.xml').async('string');
    assert.match(emptyXml, /강은서/);
    assert.match(emptyXml, /범하나/);
    assert.match(emptyXml, /한 나/);
    void text;
});

test('career expense document uses fixed fee-criteria table and bold month', async () => {
    const model = parseCareerBudgetWorkbook(readFileSync(careerFile));
    const doc = buildCareerExpenseDocument(model, { programName: '혁신' });
    const { Packer } = await import('docx');
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await Packer.toBuffer(doc));
    const xml = await zip.file('word/document.xml').async('string');
    assert.match(xml, /진로컨설팅 강사비 \(/);
    assert.match(xml, /<w:b\b[^/]*\/>[\s\S]{0,120}26년 10월/);
    assert.match(xml, /강사별 강사비 지급 기준/);
    assert.match(xml, /진로취업중점/);
    assert.match(xml, /서류면접\(일반\)\/인개원경력10년이상/);
    assert.match(xml, /강은서/);
    assert.match(xml, /범하나/);
    assert.match(xml, /<w:jc\b[^>]*w:val="center"/);
});

test('employment receipt Word is A4 with default margins, 12pt rows, min height', async () => {
    const model = parseEmploymentBudgetWorkbook(readFileSync(employmentFile));
    const doc = await buildEmploymentReceiptDocument(model, []);
    const { Packer } = await import('docx');
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await Packer.toBuffer(doc));
    const xml = await zip.file('word/document.xml').async('string');
    assert.match(xml, /<w:pgSz\b[^>]*w:w="11906"[^>]*w:h="16838"/);
    assert.match(xml, /<w:pgMar\b[^>]*w:top="1701"[^>]*w:right="1440"[^>]*w:bottom="1440"[^>]*w:left="1440"/);
    assert.match(xml, /<w:vAlign\b[^>]*w:val="center"/);
    assert.match(xml, /<w:sz\s+w:val="24"\s*\/>/);
    assert.match(xml, /<w:sz\s+w:val="36"\s*\/>/);
    assert.match(xml, /HY견고딕/);
    assert.match(xml, /강사비 지급내역/);
    assert.match(xml, /<w:trHeight\b[^>]*w:val="420"/);
    assert.match(xml, /<w:trHeight\b[^>]*w:val="1800"/);
    assert.match(xml, /<w:trHeight\b[^>]*w:hRule="atLeast"/);
});

test('서면첨삭 receipt uses compact payment and month-range schedule', () => {
    const masters = [toConsultantMaster({ name: '최윤호', role: 'consultant' })];
    const mastersByName = indexConsultantMasters(masters);
    const model = parseEmploymentBudgetWorkbook(readFileSync(employmentFile), masters);
    const items = blocksToItems(model, mastersByName);
    const correction = items.find((item) => item.content.includes('서면첨삭'));
    assert.ok(correction);
    assert.match(correction.paymentLine, /^총\d+세션\*세션당[\d,]+원= [\d,]+원$/);
    assert.equal(correction.scheduleLines[0], '26년 10/1~10/31');
    assert.equal(correction.placeKey, 'correction');
    assert.equal(CORRECTION_PLACE, '온라인 접수');
    const interview = items.find((item) => item.content.includes('서류면접'));
    assert.ok(interview);
    assert.match(interview.paymentLine, /^총 \d+세션\*세션당 [\d,]+원= [\d,]+원$/);
    assert.ok(interview.scheduleLines[0].includes('–'));
});

test('employment receipts are ordered interview then C09 then C10, 가나다 within each', () => {
    const masters = [
        toConsultantMaster({ name: '한 나', role: 'consultant', uniqueNumber: 'A1' }),
        toConsultantMaster({ name: '강 진', role: 'consultant', uniqueNumber: 'A2' }),
        toConsultantMaster({ name: '김동은', role: 'consultant', uniqueNumber: 'A3' })
    ];
    const mastersByName = indexConsultantMasters(masters);
    const model = parseEmploymentBudgetWorkbook(readFileSync(employmentFile), masters);
    const items = blocksToItems(model, mastersByName);
    const sortKey = (item) => instructorSortName(mastersByName, item.displayName, item.consultantKey);

    const interviews = items.filter((item) => item.content.includes('서류면접'));
    const korean = items.filter((item) => item.content.includes('국문'));
    const english = items.filter((item) => item.content.includes('영문'));
    assert.ok(interviews.length > 0);
    assert.ok(korean.length > 0 || english.length > 0);

    // 전체 순서: 서류면접 묶음 → 국문 첨삭 → 영문 첨삭
    const firstInterview = items.findIndex((item) => item.content.includes('서류면접'));
    const firstKorean = items.findIndex((item) => item.content.includes('국문'));
    const firstEnglish = items.findIndex((item) => item.content.includes('영문'));
    assert.ok(firstInterview >= 0);
    if (firstKorean >= 0) assert.ok(firstInterview < firstKorean);
    if (firstEnglish >= 0 && firstKorean >= 0) assert.ok(firstKorean < firstEnglish);
    if (firstEnglish >= 0) assert.ok(firstInterview < firstEnglish);

    // 서류면접 묶음 안 가나다
    const interviewNames = interviews.map(sortKey);
    assert.deepEqual(interviewNames, [...interviewNames].sort((a, b) => a.localeCompare(b, 'ko')));
    if (korean.length > 1) {
        const names = korean.map(sortKey);
        assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'ko')));
    }
    if (english.length > 1) {
        const names = english.map(sortKey);
        assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'ko')));
    }

    // 같은 강사가 면접+첨삭이면 면접이 전체 앞쪽 묶음, 첨삭은 뒤 묶음
    const shared = interviews
        .map(sortKey)
        .filter((name) => korean.some((item) => sortKey(item) === name) || english.some((item) => sortKey(item) === name));
    for (const name of shared) {
        const interviewIdx = items.findIndex((item) => item.content.includes('서류면접') && sortKey(item) === name);
        const correctionIdx = items.findIndex((item) => item.content.includes('서면첨삭') && sortKey(item) === name);
        assert.ok(interviewIdx >= 0 && correctionIdx >= 0);
        assert.ok(interviewIdx < correctionIdx);
    }
});
