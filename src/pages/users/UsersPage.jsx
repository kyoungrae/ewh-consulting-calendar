import { useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import Header from '../../components/layout/Header';
import Modal from '../../components/common/Modal';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useUsers, useCommonCodes } from '../../hooks/useDataApi';
import ConsultantFeesByTypeFields from '../../components/users/ConsultantFeesByTypeFields';
import {
    consultantFeeRowsToPayload,
    payloadToConsultingFeeRows,
    validateConsultingFeeRows
} from '../../utils/consultingFeeRows';
import { useAuth } from '../../contexts/AuthContext';
import { formatBankAccount, joinBankAccount } from '../../utils/expense/consultantMaster.js';
import {
    Plus,
    Edit2,
    Trash2,
    RotateCcw,
    Users,
    Phone,
    Mail,
    Banknote,
    ArrowLeft
} from 'lucide-react';

function bankFieldsFromStored(bankAccount, fallbackName = '') {
    const parsed = formatBankAccount(bankAccount);
    const bank = parsed.bank === '-' ? '' : parsed.bank;
    const account = parsed.account === '-' ? '' : parsed.account;
    const holderRaw = parsed.holder === '-' ? '' : parsed.holder;
    return {
        bankName: bank,
        bankNumber: account,
        bankHolder: holderRaw || fallbackName || ''
    };
}

/** 생년월일: 연도 4자리, 월·일 2자리(YYYY-MM-DD)만 허용 */
const BIRTH_DATE_MIN = '1900-01-01';
const BIRTH_DATE_MAX = '2099-12-31';

function sanitizeBirthDate(value) {
    if (!value) return '';
    const match = String(value).trim().match(/^(\d+)-(\d{1,2})-(\d{1,2})$/);
    if (!match) return '';
    const year = match[1].slice(0, 4);
    if (year.length !== 4) return '';
    const month = match[2].padStart(2, '0').slice(-2);
    const day = match[3].padStart(2, '0').slice(-2);
    const next = `${year}-${month}-${day}`;
    if (next < BIRTH_DATE_MIN || next > BIRTH_DATE_MAX) return '';
    return next;
}

function BirthDateInput({ value, onChange }) {
    return (
        <input
            type="date"
            className="form-input"
            value={value || ''}
            min={BIRTH_DATE_MIN}
            max={BIRTH_DATE_MAX}
            onChange={(e) => onChange(sanitizeBirthDate(e.target.value))}
            onBlur={(e) => onChange(sanitizeBirthDate(e.target.value))}
        />
    );
}

function formatConsultantFeeSummary(user) {
    if (!user || user.role !== 'consultant') return '—';
    if (Array.isArray(user.consultingFeesByType) && user.consultingFeesByType.length > 0) {
        return `${user.consultingFeesByType.length}개 유형`;
    }
    if (user.consultingFeePerSession != null && user.consultingFeePerSession !== '') {
        return `구 단가 ${Number(user.consultingFeePerSession).toLocaleString('ko-KR')}원`;
    }
    return '미설정';
}

export default function UsersPage() {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isConsultantFeesModalOpen, setIsConsultantFeesModalOpen] = useState(false);
    const [feeSettingsView, setFeeSettingsView] = useState('list');
    const [feeSettingsUser, setFeeSettingsUser] = useState(null);
    const [feeSettingsRows, setFeeSettingsRows] = useState([]);
    const [editingUser, setEditingUser] = useState(null);
    const [isSavingUser, setIsSavingUser] = useState(false);
    const savingUserRef = useRef(false);
    const { openSidebar } = useOutletContext();

    const { users, loading, updateUser, deleteUser } = useUsers();

    const consultantUsers = users.filter((u) => u.role === 'consultant');
    const { codes } = useCommonCodes();
    const { registerUser, isTester } = useAuth();
    const [listSort, setListSort] = useState('name'); // name | created

    const sortedUsers = useMemo(() => {
        const list = [...users];
        if (listSort === 'created') {
            return list.sort((a, b) => {
                const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                if (aTime !== bTime) return aTime - bTime;
                return String(a.name || '').localeCompare(String(b.name || ''), 'ko');
            });
        }
        return list.sort((a, b) => {
            const byName = String(a.name || '').localeCompare(String(b.name || ''), 'ko');
            if (byName) return byName;
            const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return aTime - bTime;
        });
    }, [users, listSort]);

    const [newConsultingFeeRows, setNewConsultingFeeRows] = useState([]);
    const [editConsultingFeeRows, setEditConsultingFeeRows] = useState([]);

    const emptyReceiptMasterFields = {
        uniqueNumber: '',
        birthDate: '',
        affiliation: '',
        address: '',
        bankName: '',
        bankNumber: '',
        bankHolder: '',
        placeInterview: ''
    };

    // 신규 사용자 폼 상태
    const [newUserForm, setNewUserForm] = useState({
        userId: '',
        email: '',
        password: '',
        name: '',
        tel: '',
        role: 'consultant',
        ...emptyReceiptMasterFields
    });

    // 수정 폼 상태
    const [editForm, setEditForm] = useState({
        userId: '',
        name: '',
        tel: '',
        role: '',
        status: '',
        password: '', // 비밀번호 변경용 필드 추가
        uniqueNumber: '',
        birthDate: '',
        affiliation: '',
        address: '',
        bankName: '',
        bankNumber: '',
        bankHolder: '',
        placeInterview: ''
    });

    // 수정 모달 열기
    const openEditModal = (user) => {
        setEditingUser(user);
        const name = user.name || '';
        setEditForm({
            userId: user.userId || '',
            name,
            tel: user.tel || '',
            role: user.role || 'consultant',
            status: user.status || 'pending',
            password: '', // 비밀번호 필드는 항상 비워서 시작
            uniqueNumber: user.uniqueNumber || '',
            birthDate: user.birthDate || '',
            affiliation: user.affiliation || '',
            address: user.address || '',
            ...bankFieldsFromStored(user.bankAccount, name),
            placeInterview: user.placeInterview || user.place || ''
        });
        setEditConsultingFeeRows(payloadToConsultingFeeRows(user));
        setIsModalOpen(true);
    };

    // 신규 사용자 등록
    const handleAddUser = async (e) => {
        e.preventDefault();

        try {
            const feeCheck = validateConsultingFeeRows(newConsultingFeeRows);
            if (newUserForm.role === 'consultant' && !feeCheck.ok) {
                alert(feeCheck.message);
                return;
            }

            await registerUser(newUserForm.email, newUserForm.password, {
                userId: newUserForm.userId,
                name: newUserForm.name,
                tel: newUserForm.tel,
                uniqueNumber: newUserForm.uniqueNumber,
                birthDate: newUserForm.birthDate,
                affiliation: newUserForm.affiliation,
                address: newUserForm.address,
                bankAccount: joinBankAccount({
                    bank: newUserForm.bankName,
                    account: newUserForm.bankNumber,
                    holder: newUserForm.bankHolder || newUserForm.name
                }),
                placeInterview: newUserForm.placeInterview,
                // 구 place 필드는 면접 장소로 맞춰 둠 (하위 호환). 서면첨삭 장소는 항상 '온라인 접수'.
                place: newUserForm.placeInterview || '',
                role: newUserForm.role,
                status: 'approved', // 관리자가 등록하면 바로 승인
                consultingFeesByType:
                    newUserForm.role === 'consultant'
                        ? consultantFeeRowsToPayload(newConsultingFeeRows)
                        : undefined
            });

            setIsAddModalOpen(false);
            setNewConsultingFeeRows([]);
            setNewUserForm({
                userId: '',
                email: '',
                password: '',
                name: '',
                tel: '',
                role: 'consultant',
                ...emptyReceiptMasterFields
            });
            alert('사용자가 등록되었습니다.');
        } catch (error) {
            console.error('사용자 등록 실패:', error);
            if (error.code === 'auth/email-already-in-use') {
                alert('이미 사용 중인 이메일입니다.');
            } else if (error.message === '이미 사용 중인 아이디입니다.') {
                alert('이미 사용 중인 아이디입니다.');
            } else {
                alert(error.message || '사용자 등록에 실패했습니다.');
            }
        }
    };

    // 사용자 정보 수정
    const handleEditUser = async (e) => {
        e.preventDefault();
        if (savingUserRef.current) return;

        try {
            // 비밀번호 검증과 해시 저장은 관리자 API에서 처리한다.
            const updateData = { ...editForm };
            updateData.bankAccount = joinBankAccount({
                bank: editForm.bankName,
                account: editForm.bankNumber,
                holder: editForm.bankHolder || editForm.name
            });
            delete updateData.bankName;
            delete updateData.bankNumber;
            delete updateData.bankHolder;

            // 비밀번호가 비어있으면 데이터에서 제거 (변경하지 않음)
            if (!updateData.password) {
                delete updateData.password;
            }

            if (updateData.role === 'consultant') {
                const feeCheck = validateConsultingFeeRows(editConsultingFeeRows);
                if (!feeCheck.ok) {
                    alert(feeCheck.message);
                    return;
                }
                updateData.consultingFeesByType = consultantFeeRowsToPayload(editConsultingFeeRows);
                updateData.place = updateData.placeInterview || '';
            } else {
                delete updateData.consultingFeesByType;
            }

            savingUserRef.current = true;
            setIsSavingUser(true);
            await updateUser(editingUser.id, updateData);

            if (updateData.password) {
                alert('사용자 정보와 비밀번호가 업데이트되었습니다.');
            } else {
                alert('사용자 정보가 수정되었습니다.');
            }

            setIsModalOpen(false);
            setEditingUser(null);
            setEditConsultingFeeRows([]);
        } catch (error) {
            console.error('사용자 수정 실패:', error);
            alert('사용자 정보 수정에 실패했습니다.');
        } finally {
            savingUserRef.current = false;
            setIsSavingUser(false);
        }
    };

    // 사용자 삭제
    const handleDelete = async (id) => {
        if (window.confirm('정말 이 사용자를 삭제하시겠습니까? 삭제 후에는 복구할 수 없습니다.')) {
            try {
                await deleteUser(id);
                alert('사용자가 삭제되었습니다.');
            } catch (error) {
                console.error('사용자 삭제 실패:', error);
                alert('사용자 삭제에 실패했습니다.');
            }
        }
    };

    const openConsultantFeesModal = () => {
        setFeeSettingsView('list');
        setFeeSettingsUser(null);
        setFeeSettingsRows([]);
        setIsConsultantFeesModalOpen(true);
    };

    const closeConsultantFeesModal = () => {
        setIsConsultantFeesModalOpen(false);
        setFeeSettingsView('list');
        setFeeSettingsUser(null);
        setFeeSettingsRows([]);
    };

    const openFeeEditForUser = (user) => {
        setFeeSettingsUser(user);
        setFeeSettingsRows(payloadToConsultingFeeRows(user));
        setFeeSettingsView('edit');
    };

    const handleSaveConsultantFees = async (e) => {
        e.preventDefault();
        if (!feeSettingsUser) return;
        const feeCheck = validateConsultingFeeRows(feeSettingsRows);
        if (!feeCheck.ok) {
            alert(feeCheck.message);
            return;
        }
        try {
            await updateUser(feeSettingsUser.id, {
                consultingFeesByType: consultantFeeRowsToPayload(feeSettingsRows)
            });
            alert('강사료 설정이 저장되었습니다.');
            setFeeSettingsView('list');
            setFeeSettingsUser(null);
            setFeeSettingsRows([]);
        } catch (err) {
            console.error(err);
            alert('저장에 실패했습니다.');
        }
    };

    const handleClearConsultantFees = async (user) => {
        if (
            !window.confirm(
                `「${user.name}」님의 유형별 강사료와 구 단일 강사료를 모두 제거할까요?\n(예산·일정 산정에 단가가 없으면 반영되지 않을 수 있습니다.)`
            )
        ) {
            return;
        }
        try {
            await updateUser(user.id, {
                consultingFeesByType: [],
                consultingFeePerSession: null
            });
            alert('강사료 설정을 삭제했습니다.');
        } catch (err) {
            console.error(err);
            alert('삭제에 실패했습니다.');
        }
    };


    if (loading) {
        return (
            <>
                <Header title="회원 관리" onMenuClick={openSidebar} />
                <div className="page-content">
                    <LoadingSpinner message="회원 정보를 불러오는 중..." />
                </div>
            </>
        );
    }

    return (
        <>
            <Header title="회원 관리" onMenuClick={openSidebar} />
            <div className="page-content">
                <div className="page-header flex justify-between items-center mb-8">
                    <div>
                        <h1 className="page-title">회원 관리</h1>
                        <p className="page-description">등록된 모든 사용자 목록입니다</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        {/* 컨설턴트 강사비 설정 */}
                        <div className="relative group">
                            <button
                                type="button"
                                onClick={() => {
                                    if (!isTester) openConsultantFeesModal();
                                }}
                                disabled={isTester}
                                className={`btn btn-secondary inline-flex items-center gap-2 ${
                                    isTester ? 'opacity-50 cursor-not-allowed' : ''
                                }`}
                            >
                                <Banknote size={18} />
                                컨설턴트 강사비 설정
                            </button>
                            {isTester && (
                                <div
                                    className="absolute bottom-full left-1/2 z-50 mb-2 w-max -translate-x-1/2 rounded-md bg-gray-800 px-3 py-1.5 text-[12px] text-white opacity-0 shadow-lg transition-all duration-200 invisible group-hover:visible group-hover:opacity-100"
                                    style={{ padding: '10px' }}
                                >
                                    권한이 부족하여 사용할 수 없습니다.
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-800" />
                                </div>
                            )}
                        </div>

                        {/* 새 사용자 등록 */}
                        <div className="relative group">
                            <button
                                type="button"
                                onClick={() => {
                                    if (!isTester) {
                                        setNewConsultingFeeRows([]);
                                        setIsAddModalOpen(true);
                                    }
                                }}
                                disabled={isTester}
                                className={`btn btn-primary inline-flex items-center gap-2 ${
                                    isTester ? 'opacity-50 cursor-not-allowed' : ''
                                }`}
                            >
                                <Plus size={18} />
                                새 사용자 등록
                            </button>

                            {isTester && (
                                <div
                                    className="absolute bottom-full left-1/2 z-50 mb-2 w-max -translate-x-1/2 rounded-md bg-gray-800 px-3 py-1.5 text-[12px] text-white opacity-0 shadow-lg transition-all duration-200 invisible group-hover:visible group-hover:opacity-100"
                                    style={{ padding: '10px' }}
                                >
                                    권한이 부족하여 사용할 수 없습니다.
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-800" />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Users Table */}
                <div className="card w-full">
                    <div className="card-header border-b border-gray-100 bg-gray-50/30 flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-semibold text-gray-900">사용자 목록 ({users.length}명)</h3>
                        <label className="flex items-center gap-2 text-sm text-gray-600">
                            <span className="whitespace-nowrap">정렬</span>
                            <select
                                className="form-select py-1.5 px-2 text-sm min-w-[8.5rem]"
                                value={listSort}
                                onChange={(e) => setListSort(e.target.value)}
                                aria-label="사용자 목록 정렬"
                            >
                                <option value="name">이름순</option>
                                <option value="created">등록순</option>
                            </select>
                        </label>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>사용자</th>
                                    <th>연락처</th>
                                    <th>권한</th>
                                    <th>상태</th>
                                    <th className="text-right whitespace-nowrap">강사료(유형)</th>
                                    <th>가입일</th>
                                    <th className="text-right">관리</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedUsers.length === 0 ? (
                                    <tr>
                                        <td colSpan="7">
                                            <div className="empty-state py-20">
                                                <Users size={48} className="empty-state-icon mx-auto opacity-20" />
                                                <h3 className="mt-4 text-gray-400">등록된 사용자가 없습니다</h3>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    sortedUsers.map(user => (
                                        <tr key={user.id}>
                                            <td>
                                                <div className="flex items-center gap-3">
                                                    <div
                                                        className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-sm shadow-sm"
                                                        style={{ 
                                                            backgroundColor: user.role === 'admin' ? '#00462A' : 
                                                                           user.role === 'tester' ? '#f97316' : 
                                                                           '#3b82f6' 
                                                        }}
                                                    >
                                                        {user.name?.charAt(0) || 'U'}
                                                    </div>
                                                    <div>
                                                        <p className="font-medium text-gray-900">{user.name}</p>
                                                        <p className="text-xs text-gray-500">@{user.userId || '-'} · {user.email}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="flex items-center gap-2 text-gray-600 text-sm">
                                                    <Phone size={14} className="text-gray-400" />
                                                    {user.tel || '-'}
                                                </div>
                                            </td>
                                            <td>
                                                {user.role === 'tester' ? (
                                                    <>
                                                        <span className="badge badge-orange">테스터</span>
                                                    </>
                                                ) : (
                                                    <span className={`badge ${
                                                        user.role === 'admin' ? 'badge-green' : 
                                                        'badge-blue'
                                                    }`}>
                                                        {user.role === 'admin' ? '관리자' : '컨설턴트'}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                {user.status === 'approved' ? (
                                                    <span className="badge badge-green">승인됨</span>
                                                ) : (
                                                    <span className="badge badge-yellow">대기중</span>
                                                )}
                                            </td>
                                            <td className="text-right text-sm text-gray-700 whitespace-nowrap max-w-[180px]">
                                                {user.role === 'consultant' ? (
                                                    Array.isArray(user.consultingFeesByType) &&
                                                    user.consultingFeesByType.length > 0 ? (
                                                        <span className="font-medium">
                                                            {user.consultingFeesByType.length}개 유형
                                                        </span>
                                                    ) : user.consultingFeePerSession != null &&
                                                      user.consultingFeePerSession !== '' ? (
                                                        <span className="text-amber-700 text-xs">
                                                            구 단가{' '}
                                                            {Number(user.consultingFeePerSession).toLocaleString('ko-KR')}
                                                            원
                                                        </span>
                                                    ) : (
                                                        '—'
                                                    )
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="text-gray-500 text-sm">
                                                {user.createdAt ? new Date(user.createdAt).toLocaleDateString('ko-KR') : '-'}
                                            </td>
                                            <td className="text-right">
                                                <div
                                                    className="inline-flex max-w-full items-center justify-end"
                                                    style={{ gap: 20 }}
                                                >
                                                    {/* 수정 버튼 */}
                                                    <div className="relative shrink-0 group">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (!isTester) openEditModal(user);
                                                            }}
                                                            disabled={isTester}
                                                            className={`rounded-lg p-2.5 transition-all ${
                                                                isTester
                                                                    ? 'cursor-not-allowed text-gray-300'
                                                                    : 'text-gray-500 hover:bg-blue-50 hover:text-blue-600'
                                                            }`}
                                                            title="수정"
                                                            aria-label="회원 정보 수정"
                                                        >
                                                            <Edit2 size={16} />
                                                        </button>
                                                        
                                                        {/* 테스터 전용 스마트 툴팁 */}
                                                        {isTester && (
                                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max px-3 py-1.5 bg-gray-800 text-white text-[12px] rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50"
                                                            style={{padding:'10px'}}>
                                                                권한이 부족하여 사용할 수 없습니다.
                                                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-800"></div>
                                                            </div>
                                                        )}
                                                    </div>
                                                    
                                                    {/* 삭제 버튼 — 간격·색으로 수정과 구분 */}
                                                    <div className="relative shrink-0 group">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (!isTester) handleDelete(user.id);
                                                            }}
                                                            disabled={isTester}
                                                            className={`rounded-lg p-2.5 transition-all ${
                                                                isTester
                                                                    ? 'cursor-not-allowed text-gray-300'
                                                                    : 'text-rose-500 hover:bg-red-50 hover:text-red-600'
                                                            }`}
                                                            title="삭제"
                                                            aria-label="회원 삭제"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                        
                                                        {/* 테스터 전용 스마트 툴팁 */}
                                                        {isTester && (
                                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max px-3 py-1.5 bg-gray-800 text-white text-[12px] rounded-md shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50"
                                                            style={{padding:'10px'}}>
                                                                권한이 부족하여 사용할 수 없습니다.
                                                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-800"></div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Edit User Modal */}
                <Modal
                    isOpen={isModalOpen}
                    onClose={() => {
                        if (savingUserRef.current) return;
                        setIsModalOpen(false);
                        setEditingUser(null);
                        setEditConsultingFeeRows([]);
                    }}
                    title="사용자 정보 수정"
                    size="2xl"
                >
                    <form onSubmit={handleEditUser} aria-busy={isSavingUser}>
                        <fieldset disabled={isSavingUser}>
                        <div className="space-y-4">
                            <div className="p-3 bg-gray-50 rounded-lg flex items-center gap-3">
                                <Mail size={18} className="text-gray-400" />
                                <span className="text-gray-600 font-medium">{editingUser?.email}</span>
                            </div>

                            <div className="form-group">
                                <label className="form-label">아이디 (로그인용) *</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="영문, 숫자 조합"
                                    value={editForm.userId}
                                    onChange={(e) => setEditForm({ ...editForm, userId: e.target.value })}
                                    required
                                />
                                <p className="text-xs text-gray-500 mt-1">로그인 시 사용할 아이디입니다</p>
                            </div>

                            <div className="form-group">
                                <label className="form-label flex justify-between items-center">
                                    <span>새 비밀번호 (변경 시에만 입력)</span>
                                    <button style={{ padding: "10px", cursor: "pointer" }}
                                        type="button"
                                        onClick={() => {
                                            const password = window.prompt('새 비밀번호를 입력하세요. (최소 8자)');
                                            if (password === null) return;
                                            if (password.length < 8) {
                                                alert('비밀번호를 8자 이상 입력하세요.');
                                                return;
                                            }
                                            setEditForm({ ...editForm, password });
                                        }}
                                        className="text-xs font-bold text-orange-600 hover:bg-orange-50 px-2 py-1 rounded border border-orange-100 flex items-center gap-1 transition-colors"
                                    >
                                        <RotateCcw size={12} />
                                        새 비밀번호 입력
                                    </button>
                                </label>
                                <input
                                    type="password"
                                    className="form-input"
                                    placeholder="변경할 비밀번호 (최소 8자)"
                                    value={editForm.password}
                                    onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                                    minLength={8}
                                />
                                <p className="text-xs text-blue-500 mt-1">비밀번호를 변경하려면 새 비밀번호를 입력하세요. 비워두면 유지됩니다.</p>
                            </div>

                            <div className="form-group">
                                <label className="form-label">이름 *</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={editForm.name}
                                    onChange={(e) => {
                                        const name = e.target.value;
                                        const syncHolder = !editForm.bankHolder || editForm.bankHolder === editForm.name;
                                        setEditForm({
                                            ...editForm,
                                            name,
                                            ...(syncHolder ? { bankHolder: name } : {})
                                        });
                                    }}
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">핸드폰번호</label>
                                <input
                                    type="tel"
                                    className="form-input"
                                    placeholder="010-0000-0000"
                                    value={editForm.tel}
                                    onChange={(e) => setEditForm({ ...editForm, tel: e.target.value })}
                                />
                            </div>

                            {editForm.role === 'consultant' && (
                                <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 space-y-3">
                                    <div className="text-sm font-bold text-emerald-900">영수증 마스터 정보</div>
                                    <p className="text-xs text-emerald-800/80">관리자만 조회·수정합니다. DB에는 암호화되어 저장됩니다.</p>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="form-group mb-0">
                                            <label className="form-label">고유번호</label>
                                            <input className="form-input" value={editForm.uniqueNumber} onChange={(e) => setEditForm({ ...editForm, uniqueNumber: e.target.value })} />
                                        </div>
                                        <div className="form-group mb-0">
                                            <label className="form-label">생년월일</label>
                                            <BirthDateInput
                                                value={editForm.birthDate}
                                                onChange={(birthDate) => setEditForm({ ...editForm, birthDate })}
                                            />
                                        </div>
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">소속</label>
                                        <input className="form-input" value={editForm.affiliation} onChange={(e) => setEditForm({ ...editForm, affiliation: e.target.value })} />
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">주소</label>
                                        <input className="form-input" value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} />
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">통장 정보</label>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                            <input
                                                className="form-input"
                                                placeholder="은행명"
                                                value={editForm.bankName}
                                                onChange={(e) => setEditForm({ ...editForm, bankName: e.target.value })}
                                                autoComplete="off"
                                            />
                                            <input
                                                className="form-input"
                                                placeholder="계좌번호"
                                                value={editForm.bankNumber}
                                                onChange={(e) => setEditForm({ ...editForm, bankNumber: e.target.value })}
                                                autoComplete="off"
                                            />
                                            <input
                                                className="form-input"
                                                placeholder="예금주"
                                                value={editForm.bankHolder}
                                                onChange={(e) => setEditForm({ ...editForm, bankHolder: e.target.value })}
                                                autoComplete="off"
                                            />
                                        </div>
                                        <p className="text-xs text-emerald-800/70 mt-1">예금주는 기본으로 회원 이름을 씁니다.</p>
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">면접 장소</label>
                                        <input className="form-input" placeholder="ECC B306-1호 / 온라인 ZOOM" value={editForm.placeInterview} onChange={(e) => setEditForm({ ...editForm, placeInterview: e.target.value })} />
                                        <p className="text-xs text-emerald-800/70 mt-1">서면첨삭 장소는 공통으로 「온라인 접수」입니다.</p>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div className="form-group">
                                    <label className="form-label">권한 *</label>
                                    <select
                                        className="form-select"
                                        value={editForm.role}
                                        onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                                        required
                                    >
                                        <option value="consultant">컨설턴트</option>
                                        <option value="admin">관리자</option>
                                        <option value="tester">테스터</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">상태 *</label>
                                    <select
                                        className="form-select"
                                        value={editForm.status}
                                        onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                                        required
                                    >
                                        <option value="pending">대기중</option>
                                        <option value="approved">승인됨</option>
                                    </select>
                                </div>
                            </div>

                            {editForm.role === 'consultant' && (
                                <div className="form-group">
                                    {editingUser?.consultingFeePerSession != null &&
                                        editingUser?.consultingFeePerSession !== '' &&
                                        (!editingUser?.consultingFeesByType ||
                                            editingUser.consultingFeesByType.length === 0) && (
                                        <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm">
                                            현재 회원 정보에 <strong>구 단일 강사료</strong>만 있습니다. 아래에서
                                            유형별로 등록하면 일정의 <code className="text-xs">typeCode</code>에 맞는
                                            단가가 우선하고, 목록에 없는 유형은 구 단가를 씁니다.
                                        </div>
                                    )}
                                    <ConsultantFeesByTypeFields
                                        value={editConsultingFeeRows}
                                        onChange={setEditConsultingFeeRows}
                                        codes={codes}
                                        disabled={isTester}
                                    />
                                </div>
                            )}
                        </div>

                        <div className="modal-footer mt-6 -mx-6 -mb-6 px-6 py-4 bg-gray-50 rounded-b-lg">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsModalOpen(false);
                                    setEditingUser(null);
                                    setEditConsultingFeeRows([]);
                                }}
                                className="btn btn-secondary"
                            >
                                취소
                            </button>
                            <button type="submit" className="btn btn-primary">
                                수정 완료
                            </button>
                        </div>
                        </fieldset>
                    </form>
                </Modal>

                {isSavingUser && (
                    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/50" role="status" aria-live="polite">
                        <div className="rounded-xl bg-white shadow-xl">
                            <LoadingSpinner message="회원 정보를 저장하는 중..." />
                        </div>
                    </div>
                )}

                {/* 컨설턴트 강사비 일괄 설정 모달 */}
                <Modal
                    isOpen={isConsultantFeesModalOpen}
                    onClose={closeConsultantFeesModal}
                    title={
                        feeSettingsView === 'edit' && feeSettingsUser
                            ? `강사료 — ${feeSettingsUser.name || feeSettingsUser.userId || ''}`
                            : '컨설턴트 강사비 설정'
                    }
                    size="2xl"
                >
                    {feeSettingsView === 'list' ? (
                        <>
                            <p className="mb-4 text-sm leading-relaxed text-gray-600">
                                컨설턴트별 유형·1회 강사료를 확인하고 수정할 수 있습니다. 유형 줄은 「수정」화면에서
                                <strong> 추가</strong>·<strong>삭제</strong>할 수 있습니다. 전체 단가를 비우려면「강사료
                                삭제」를 이용하세요.
                            </p>
                            <div className="max-h-[min(60vh,520px)] overflow-auto rounded-xl border border-gray-200">
                                <table className="data-table mb-0">
                                    <thead className="sticky top-0 z-10 bg-gray-50 shadow-sm">
                                        <tr>
                                            <th>이름</th>
                                            <th>아이디</th>
                                            <th className="whitespace-nowrap">강사료 요약</th>
                                            <th className="text-right whitespace-nowrap">관리</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {consultantUsers.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="py-10 text-center text-gray-500">
                                                    등록된 컨설턴트가 없습니다.
                                                </td>
                                            </tr>
                                        ) : (
                                            consultantUsers.map((u) => (
                                                <tr key={u.id}>
                                                    <td className="font-medium text-gray-900">{u.name || '—'}</td>
                                                    <td className="text-gray-600">{u.userId || '—'}</td>
                                                    <td className="text-sm text-gray-700">
                                                        {formatConsultantFeeSummary(u)}
                                                    </td>
                                                    <td className="text-right">
                                                        <div
                                                            className="inline-flex items-center justify-end"
                                                            style={{ gap: 12 }}
                                                        >
                                                            <button
                                                                type="button"
                                                                className="inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-bold text-[#00462A] transition-colors hover:bg-emerald-50"
                                                                onClick={() => openFeeEditForUser(u)}
                                                            >
                                                                수정
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className="inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-bold text-rose-600 transition-colors hover:bg-red-50"
                                                                onClick={() => handleClearConsultantFees(u)}
                                                            >
                                                                강사료 삭제
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <div className="modal-footer mt-6 -mx-6 -mb-6 rounded-b-lg bg-gray-50 px-6 py-4">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={closeConsultantFeesModal}
                                >
                                    닫기
                                </button>
                            </div>
                        </>
                    ) : (
                        <form onSubmit={handleSaveConsultantFees}>
                            {feeSettingsUser?.consultingFeePerSession != null &&
                                feeSettingsUser?.consultingFeePerSession !== '' &&
                                (!feeSettingsUser?.consultingFeesByType ||
                                    feeSettingsUser.consultingFeesByType.length === 0) && (
                                    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                        현재 <strong>구 단일 강사료</strong>만 있습니다. 아래에서 유형별로 저장하면
                                        유형 단가가 우선하고, 목록에 없는 유형은 구 단가를 씁니다.
                                    </div>
                                )}
                            <ConsultantFeesByTypeFields
                                value={feeSettingsRows}
                                onChange={setFeeSettingsRows}
                                codes={codes}
                                disabled={isTester}
                            />
                            <div className="modal-footer mt-6 -mx-6 -mb-6 rounded-b-lg bg-gray-50 px-6 py-4">
                                <button
                                    type="button"
                                    className="btn btn-secondary inline-flex items-center gap-2"
                                    onClick={() => {
                                        setFeeSettingsView('list');
                                        setFeeSettingsUser(null);
                                        setFeeSettingsRows([]);
                                    }}
                                >
                                    <ArrowLeft size={18} />
                                    목록
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    저장
                                </button>
                            </div>
                        </form>
                    )}
                </Modal>

                {/* Add User Modal */}
                <Modal
                    isOpen={isAddModalOpen}
                    onClose={() => setIsAddModalOpen(false)}
                    title="새 사용자 등록"
                    size="2xl"
                >
                    <form onSubmit={handleAddUser}>
                        <div className="space-y-4">
                            <div className="form-group">
                                <label className="form-label">아이디 (로그인용) *</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="영문, 숫자 조합"
                                    value={newUserForm.userId}
                                    onChange={(e) => setNewUserForm({ ...newUserForm, userId: e.target.value })}
                                    required
                                />
                                <p className="text-xs text-gray-500 mt-1">로그인 시 사용할 아이디입니다</p>
                            </div>

                            <div className="form-group">
                                <label className="form-label">이메일 *</label>
                                <input
                                    type="email"
                                    className="form-input"
                                    placeholder="user@example.com"
                                    value={newUserForm.email}
                                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">비밀번호 *</label>
                                <input
                                    type="password"
                                    className="form-input"
                                    placeholder="최소 8자 이상"
                                    value={newUserForm.password}
                                    onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                                    required
                                    minLength={8}
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">이름 *</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="이름을 입력하세요"
                                    value={newUserForm.name}
                                    onChange={(e) => {
                                        const name = e.target.value;
                                        const syncHolder = !newUserForm.bankHolder || newUserForm.bankHolder === newUserForm.name;
                                        setNewUserForm({
                                            ...newUserForm,
                                            name,
                                            ...(syncHolder ? { bankHolder: name } : {})
                                        });
                                    }}
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">핸드폰번호</label>
                                <input
                                    type="tel"
                                    className="form-input"
                                    placeholder="010-0000-0000"
                                    value={newUserForm.tel}
                                    onChange={(e) => setNewUserForm({ ...newUserForm, tel: e.target.value })}
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">권한 *</label>
                                <select
                                    className="form-select"
                                    value={newUserForm.role}
                                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                                    required
                                >
                                    <option value="consultant">컨설턴트</option>
                                    <option value="admin">관리자</option>
                                    <option value="tester">테스터</option>
                                </select>
                            </div>

                            {newUserForm.role === 'consultant' && (
                                <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 space-y-3">
                                    <div className="text-sm font-bold text-emerald-900">영수증 마스터 정보</div>
                                    <p className="text-xs text-emerald-800/80">관리자만 조회·수정합니다. DB에는 암호화되어 저장됩니다.</p>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="form-group mb-0">
                                            <label className="form-label">고유번호</label>
                                            <input className="form-input" value={newUserForm.uniqueNumber} onChange={(e) => setNewUserForm({ ...newUserForm, uniqueNumber: e.target.value })} />
                                        </div>
                                        <div className="form-group mb-0">
                                            <label className="form-label">생년월일</label>
                                            <BirthDateInput
                                                value={newUserForm.birthDate}
                                                onChange={(birthDate) => setNewUserForm({ ...newUserForm, birthDate })}
                                            />
                                        </div>
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">소속</label>
                                        <input className="form-input" value={newUserForm.affiliation} onChange={(e) => setNewUserForm({ ...newUserForm, affiliation: e.target.value })} />
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">주소</label>
                                        <input className="form-input" value={newUserForm.address} onChange={(e) => setNewUserForm({ ...newUserForm, address: e.target.value })} />
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">통장 정보</label>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                            <input
                                                className="form-input"
                                                placeholder="은행명"
                                                value={newUserForm.bankName}
                                                onChange={(e) => setNewUserForm({ ...newUserForm, bankName: e.target.value })}
                                                autoComplete="off"
                                            />
                                            <input
                                                className="form-input"
                                                placeholder="계좌번호"
                                                value={newUserForm.bankNumber}
                                                onChange={(e) => setNewUserForm({ ...newUserForm, bankNumber: e.target.value })}
                                                autoComplete="off"
                                            />
                                            <input
                                                className="form-input"
                                                placeholder="예금주"
                                                value={newUserForm.bankHolder}
                                                onChange={(e) => setNewUserForm({ ...newUserForm, bankHolder: e.target.value })}
                                                autoComplete="off"
                                            />
                                        </div>
                                        <p className="text-xs text-emerald-800/70 mt-1">예금주는 기본으로 회원 이름을 씁니다.</p>
                                    </div>
                                    <div className="form-group mb-0">
                                        <label className="form-label">면접 장소</label>
                                        <input className="form-input" placeholder="ECC B306-1호 / 온라인 ZOOM" value={newUserForm.placeInterview} onChange={(e) => setNewUserForm({ ...newUserForm, placeInterview: e.target.value })} />
                                        <p className="text-xs text-emerald-800/70 mt-1">서면첨삭 장소는 공통으로 「온라인 접수」입니다.</p>
                                    </div>
                                </div>
                            )}

                            {newUserForm.role === 'consultant' && (
                                <ConsultantFeesByTypeFields
                                    value={newConsultingFeeRows}
                                    onChange={setNewConsultingFeeRows}
                                    codes={codes}
                                    disabled={isTester}
                                />
                            )}
                        </div>

                        <div className="modal-footer mt-6 -mx-6 -mb-6 px-6 py-4 bg-gray-50 rounded-b-lg">
                            <button
                                type="button"
                                onClick={() => setIsAddModalOpen(false)}
                                className="btn btn-secondary"
                            >
                                취소
                            </button>
                            <button type="submit" className="btn btn-primary">
                                사용자 등록
                            </button>
                        </div>
                    </form>
                </Modal>
            </div>
        </>
    );
}
