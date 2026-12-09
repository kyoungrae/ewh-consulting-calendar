import { normalizeName } from './excelCommon.js';

/**
 * 2026 인재개발원 강사비 지급 기준(안) — 상세내용 「강사별 강사비 지급 기준」비고.
 * nameKey는 공백·(신규) 접두를 제거한 정규화 이름.
 */
const FEE_CRITERIA_ROWS = [
    { nameKey: '강진', displayName: '강 진', rate: 80000, remark: '서류면접(일반)/인개원경력10년이상' },
    { nameKey: '강은서', displayName: '강은서', rate: 25000, remark: '서면첨삭(영문)' },
    { nameKey: '김나영', displayName: '김나영', rate: 60000, remark: '진로취업중점' },
    { nameKey: '김동은', displayName: '김동은', rate: 20000, remark: '서면첨삭(국문)' },
    { nameKey: '김민경', displayName: '김민경', rate: 70000, remark: '서류면접(일반)' },
    { nameKey: '김선화', displayName: '김선화', rate: 70000, remark: '서류면접(공기업/일반)' },
    { nameKey: '김세희', displayName: '김세희', rate: 70000, remark: '서류면접(이공계/일반)' },
    { nameKey: '김지현', displayName: '김지현', rate: 70000, remark: '서류면접(일반)' },
    { nameKey: '범하나', displayName: '범하나', rate: 70000, remark: '서류면접(일반)' },
    { nameKey: '범하나', displayName: '범하나', rate: 20000, remark: '서면첨삭(국문)' },
    { nameKey: '성지우', displayName: '성지우', rate: 60000, remark: '서류면접(외국계)/(경력 10년미만)' },
    { nameKey: '성지우', displayName: '성지우', rate: 25000, remark: '서면첨삭(영문)' },
    { nameKey: '신민이', displayName: '신민이', rate: 60000, remark: '진로취업중점' },
    { nameKey: '심영섭', displayName: '심영섭', rate: 80000, remark: '서류면접(공기업/일반)/인개원경력10년이상' },
    { nameKey: '양우석', displayName: '양우석', rate: 70000, remark: '서류면접(임원면접)' },
    { nameKey: '이상환', displayName: '이상환', rate: 70000, remark: '서류면접(콘텐츠엔터/일반)' },
    { nameKey: '이희영', displayName: '이희영', rate: 70000, remark: '서류면접(일반)' },
    { nameKey: '원미영', displayName: '(신규)원미영', rate: 65000, remark: '서류면접(외국계)/(경력 10년이상)' },
    { nameKey: '장신혜', displayName: '장신혜', rate: 80000, remark: '서류면접(일반)/인개원경력10년이상' },
    { nameKey: '정지선', displayName: '정지선', rate: 70000, remark: '서류면접(이공계/일반)' },
    { nameKey: '지명선', displayName: '지명선', rate: 75000, remark: '서류면접(외국계)/(경력 10년이상)' },
    { nameKey: '최윤호', displayName: '최윤호', rate: 20000, remark: '서면첨삭(국문)' },
    { nameKey: '최미화', displayName: '(신규)최미화', rate: 20000, remark: '서면첨삭(국문)' },
    { nameKey: '한나', displayName: '한 나', rate: 70000, remark: '서류면접(일반)' }
];

const byNameRate = new Map(
    FEE_CRITERIA_ROWS.map((row) => [`${row.nameKey}:${row.rate}`, row])
);
const displayByName = new Map(
    FEE_CRITERIA_ROWS.map((row) => [row.nameKey, row.displayName])
);

export function feeCriteriaNameKey(name) {
    return normalizeName(String(name || '').replace(/^\(신규\)\s*/u, ''));
}

export function resolveFeeCriteriaRemark(name, rate, fallback = '') {
    const key = feeCriteriaNameKey(name);
    const hit = byNameRate.get(`${key}:${Number(rate) || 0}`);
    return hit?.remark || fallback;
}

export function resolveFeeCriteriaDisplayName(name) {
    const key = feeCriteriaNameKey(name);
    return displayByName.get(key) || name;
}

export function sortFeeCriteriaRows(rows) {
    return [...rows].sort((a, b) => {
        const nameCmp = feeCriteriaNameKey(a.name).localeCompare(feeCriteriaNameKey(b.name), 'ko');
        if (nameCmp !== 0) return nameCmp;
        return (Number(b.rate) || 0) - (Number(a.rate) || 0);
    });
}

export function toFeeCriteriaRow({ name, rate, fallbackRemark = '' }) {
    const rawName = name || '';
    const rateNum = Number(rate) || 0;
    return {
        name: resolveFeeCriteriaDisplayName(rawName),
        rate: rateNum,
        remark: resolveFeeCriteriaRemark(rawName, rateNum, fallbackRemark)
    };
}

/** 상세내용 「강사별 강사비 지급 기준」고정 명단 (월별 출석 유무와 무관) */
export function fixedFeeCriteriaRows() {
    return FEE_CRITERIA_ROWS.map((row) => ({
        name: row.displayName,
        rate: row.rate,
        remark: row.remark
    }));
}

export { FEE_CRITERIA_ROWS };
