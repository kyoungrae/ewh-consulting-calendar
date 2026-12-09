import { Document, Paragraph } from 'docx';
import {
    RECEIPT_SECTION,
    p,
    run,
    receiptHeading,
    moneyLine,
    dayLines,
    periodRangeLabel,
    formatBirthDate,
    bankAccountLines,
    affiliationAddressLines,
    labelValueRow,
    receiptScheduleRow,
    receiptTable,
    RECEIPT_BANK_ROW_MIN_HEIGHT,
    RECEIPT_AFFILIATION_ROW_MIN_HEIGHT,
    loadLogoImage,
    receiptLogoBlock,
    blobDownload,
    fileStamp
} from './docCommon.js';
import {
    findConsultantProfile,
    formatBankAccount,
    indexConsultantMasters,
    instructorSortName,
    compareInstructorNames
} from './consultantMaster.js';

const CONTENT_ORDER = {
    '취업컨설팅(서류면접)': 0,
    '취업컨설팅(서면첨삭(국문))': 1,
    '취업컨설팅(서면첨삭(영문))': 2
};

/** 서면첨삭 장소는 강사별 입력이 아니라 공통 고정 */
export const CORRECTION_PLACE = '온라인 접수';

/**
 * 출석부 블록 → 영수증 항목.
 * 순서: C01–C08(서류면접) 가나다 → C09(국문 첨삭) 가나다 → C10(영문 첨삭) 가나다
 */
export function blocksToItems(model, mastersByName) {
    const periodSchedule = periodRangeLabel(model.periodLabel);
    const items = [];
    // 지급액·강의일시: 출석부 집계 블록에서만 채움
    for (const block of model.interviewBlocks || []) {
        items.push({
            content: '취업컨설팅(서류면접)',
            paymentLine: moneyLine(block.sessionCount, block.rate, block.amount, { spaced: true }),
            scheduleLines: dayLines(block.days),
            displayName: block.displayName,
            consultantKey: block.consultant,
            missingProfile: block.missingProfile,
            placeKey: 'interview'
        });
    }
    // 서면첨삭: 지급액은 압축 표기, 강의일시는 월 기간(예: 26년 10/1~10/31)
    for (const block of model.correctionBlocks?.korean || []) {
        items.push({
            content: '취업컨설팅(서면첨삭(국문))',
            paymentLine: moneyLine(block.sessionCount, block.rate, block.amount),
            scheduleLines: [periodSchedule],
            displayName: block.displayName,
            consultantKey: block.consultant,
            missingProfile: block.missingProfile,
            placeKey: 'correction'
        });
    }
    for (const block of model.correctionBlocks?.english || []) {
        items.push({
            content: '취업컨설팅(서면첨삭(영문))',
            paymentLine: moneyLine(block.sessionCount, block.rate, block.amount),
            scheduleLines: [periodSchedule],
            displayName: block.displayName,
            consultantKey: block.consultant,
            missingProfile: block.missingProfile,
            placeKey: 'correction'
        });
    }
    // 유형 묶음(C01–C08 → C09 → C10) 먼저, 묶음 안에서는 강사 가나다순
    return items.sort((a, b) => {
        const byContent = (CONTENT_ORDER[a.content] ?? 9) - (CONTENT_ORDER[b.content] ?? 9);
        if (byContent) return byContent;
        return compareInstructorNames(
            instructorSortName(mastersByName, a.displayName, a.consultantKey),
            instructorSortName(mastersByName, b.displayName, b.consultantKey)
        );
    });
}

function buildReceiptSection(item, profile, logo) {
    // 장소·성명·생년월일·핸드폰·소속·주소·통장: 회원관리 프로필
    const bank = formatBankAccount(profile?.bankAccount);
    const place = item.placeKey === 'correction'
        ? CORRECTION_PLACE
        : (profile?.placeInterview || profile?.place || '온라인 ZOOM');
    const name = profile?.name || item.displayName;
    const unique = profile?.uniqueNumber ? ` (${profile.uniqueNumber})` : '';
    const nameLine = `${name}${unique}`;
    const warning = !profile
        ? [new Paragraph({
            spacing: { after: 80 },
            children: [run('⚠ 회원관리에 해당 강사 정보가 없습니다. 성명·계좌 등을 등록해 주세요.', {
                bold: true,
                size: 18,
                color: 'B45309'
            })]
        })]
        : [];

    // 지급액·강의일시(item.*)는 출석부, 나머지 인적/계좌는 회원관리
    const rows = [
        labelValueRow('내       용', item.content),
        labelValueRow('지  급  액', item.paymentLine),
        receiptScheduleRow(item.scheduleLines),
        labelValueRow('장       소', place),
        labelValueRow('성       명\n(고유번호)', nameLine),
        labelValueRow('생년월일', formatBirthDate(profile?.birthDate)),
        labelValueRow('핸드폰번호', profile?.tel || '-'),
        labelValueRow('소속 및 주소', affiliationAddressLines(profile?.affiliation, profile?.address), {
            minHeight: RECEIPT_AFFILIATION_ROW_MIN_HEIGHT
        }),
        labelValueRow('통 장 번 호', bankAccountLines(bank), {
            minHeight: RECEIPT_BANK_ROW_MIN_HEIGHT
        })
    ];

    return [
        ...receiptHeading('[취업컨설팅]'),
        ...warning,
        receiptTable(rows),
        ...receiptLogoBlock(logo)
    ];
}

export async function buildEmploymentReceiptDocument(model, masters = []) {
    const logo = await loadLogoImage();
    const mastersByName = indexConsultantMasters(masters);
    const items = blocksToItems(model, mastersByName);
    if (!items.length) {
        return new Document({
            sections: [{
                ...RECEIPT_SECTION,
                children: [p('영수증으로 만들 취업 세션이 없습니다.', { size: 22 })]
            }]
        });
    }

    return new Document({
        sections: items.map((item) => {
            const profile = findConsultantProfile(mastersByName, item.displayName)
                || findConsultantProfile(mastersByName, item.consultantKey);
            return {
                ...RECEIPT_SECTION,
                children: buildReceiptSection(item, profile, logo)
            };
        })
    });
}

export async function downloadEmploymentReceiptDoc(model, masters = [], options = {}) {
    const doc = await buildEmploymentReceiptDocument(model, masters);
    const programName = options.programName || '혁신';
    await blobDownload(doc, fileStamp(`[${programName}][취업컨설팅] 강사비 영수증`, model.periodLabel));
}
