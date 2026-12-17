import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Modal,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  DollarSign,
  Users,
  GraduationCap,
  Megaphone,
  Settings,
  ChevronRight,
  ChevronLeft,
  LogOut,
  X,
  Plus,
  Building2,
  TrendingUp,
  Home,
  Pencil,
  Trash2,
  XCircle,
  Check,
  Search,
  KeyRound,
  MessageSquare,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { OwnerChatMonitorScreen } from './owner/OwnerChatMonitorScreen';

type OwnerModal = 'fees' | 'teachers' | 'students' | 'notices' | 'settings' | 'directory' | null;

interface StudentProfile {
  id: string;
  name: string;
  phone: string;
  role: string;
  institute_id?: string;
  class_name?: string;
  enrolled_subjects?: string[];
  fee_status?: 'PAID' | 'UNPAID';
  monthly_fee?: number;
  attendance_rate?: number;
}

interface FeePaymentRecord {
  id: string;
  student_id: string;
  institute_id?: string;
  fee_month: string;
  amount: number;
  status: 'PAID';
  payment_mode?: string;
  paid_date?: string;
}

interface TeacherProfile {
  id: string;
  name: string;
  phone: string;
  role: string;
  institute_id?: string;
  enrolled_subjects?: string[];
  assigned_classes?: string[];
  subject?: string;
}

interface StudentTestItem {
  id: string;
  test_name: string;
  subject: string;
  marks_obtained: number;
  total_marks: number;
  grade: string;
  test_date: string;
}

const AVAILABLE_STREAMS = ['Mathematics', 'Physics', 'Chemistry', 'Biology'];
const AVAILABLE_CLASSES = ['9th', '10th', '11th', '12th'];

const getMonthKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const formatMonthLabel = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};

const getInitials = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return ((parts[0]?.[0] || '') + (parts[parts.length - 1]?.[0] || '')).toUpperCase();
};

export const OwnerDashboardScreen: React.FC = () => {
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [activeModal, setActiveModal] = useState<OwnerModal>(null);
  const [showChatMonitor, setShowChatMonitor] = useState<boolean>(false);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [feePayments, setFeePayments] = useState<FeePaymentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [togglingFeeStudentId, setTogglingFeeStudentId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const currentMonthKey = getMonthKey(new Date());
  const [ledgerDate, setLedgerDate] = useState<Date>(new Date());
  const selectedLedgerMonthKey = getMonthKey(ledgerDate);

  // Directory & 360 search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [directoryStatusFilter, setDirectoryStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [selected360StudentId, setSelected360StudentId] = useState<string | null>(null);
  const [selected360Tests, setSelected360Tests] = useState<StudentTestItem[]>([]);

  // Student admission / edit state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [deletingStudentId, setDeletingStudentId] = useState<string | null>(null);
  const [newStudentName, setNewStudentName] = useState<string>('');
  const [newStudentPhone, setNewStudentPhone] = useState<string>('');
  const [newStudentPin, setNewStudentPin] = useState<string>('123456');
  const [selectedClass, setSelectedClass] = useState<string>('10th');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['Mathematics']);
  const [customMonthlyFee, setCustomMonthlyFee] = useState<string>('1500');
  const [admissionFeeStatus, setAdmissionFeeStatus] = useState<'PAID' | 'UNPAID'>('UNPAID');

  // Teacher add / edit state
  const [showAddTeacherForm, setShowAddTeacherForm] = useState<boolean>(false);
  const [newTeacherName, setNewTeacherName] = useState<string>('');
  const [newTeacherPhone, setNewTeacherPhone] = useState<string>('');
  const [newTeacherSubject, setNewTeacherSubject] = useState<string>('Mathematics');
  const [newTeacherClasses, setNewTeacherClasses] = useState<string[]>(['9th', '10th']);
  const [newTeacherPin, setNewTeacherPin] = useState<string>('123456');
  const [isSubmittingTeacher, setIsSubmittingTeacher] = useState<boolean>(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [deletingTeacherId, setDeletingTeacherId] = useState<string | null>(null);

  // Notice state
  const [noticeTitle, setNoticeTitle] = useState<string>('');
  const [broadcastMessage, setBroadcastMessage] = useState<string>('');
  const [noticePriority, setNoticePriority] = useState<'normal' | 'urgent'>('normal');

  // Settings & Self PIN state
  const [ownerDisplayName, setOwnerDisplayName] = useState<string>(currentUser?.name || 'Director');
  const [instituteName, setInstituteName] = useState<string>(currentUser?.institute_name || 'Institute');
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [isUpdatingPin, setIsUpdatingPin] = useState<boolean>(false);

  useEffect(() => {
    if (currentUser?.name) setOwnerDisplayName(currentUser.name);
    if (currentUser?.institute_name) setInstituteName(currentUser.institute_name);
  }, [currentUser?.name, currentUser?.institute_name]);

  const handleCancelEditStudent = () => {
    setEditingStudentId(null);
    setNewStudentName('');
    setNewStudentPhone('');
    setNewStudentPin('123456');
    setSelectedClass('10th');
    setCustomMonthlyFee('1500');
    setAdmissionFeeStatus('UNPAID');
    setSelectedSubjects(['Mathematics']);
    setErrorMessage('');
  };

  const handleResetTeacherForm = () => {
    setShowAddTeacherForm(false);
    setEditingTeacherId(null);
    setNewTeacherName('');
    setNewTeacherPhone('');
    setNewTeacherSubject('Mathematics');
    setNewTeacherClasses(['9th', '10th']);
    setNewTeacherPin('123456');
  };

  const closeActiveModal = () => {
    handleCancelEditStudent();
    handleResetTeacherForm();
    setNewPin('');
    setConfirmPin('');
    setActiveModal(null);
  };

  const loadDashboardData = useCallback(async () => {
    if (!instituteId) return;
    setRefreshing(true);
    try {
      const [studentsRes, teachersRes, paymentsRes, instRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .eq('institute_id', instituteId)
          .eq('role', 'student')
          .order('name', { ascending: true }),
        supabase
          .from('profiles')
          .select('*')
          .eq('institute_id', instituteId)
          .eq('role', 'teacher')
          .order('name', { ascending: true }),
        supabase
          .from('fee_payments')
          .select('*')
          .eq('institute_id', instituteId)
          .order('fee_month', { ascending: false }),
        supabase.from('institutes').select('name').eq('id', instituteId).single(),
      ]);

      if (!studentsRes.error && studentsRes.data) {
        setStudents(studentsRes.data as StudentProfile[]);
      }
      if (!teachersRes.error && teachersRes.data) {
        setTeachers(teachersRes.data as TeacherProfile[]);
      }
      if (!paymentsRes.error && paymentsRes.data) {
        setFeePayments(paymentsRes.data as FeePaymentRecord[]);
      }
      if (!instRes.error && instRes.data?.name) {
        setInstituteName(instRes.data.name);
      }
    } catch (err: any) {
      console.error('Owner dashboard load error:', err?.message);
    } finally {
      setRefreshing(false);
    }
  }, [instituteId]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    const fetchTestsForStudent = async () => {
      if (!selected360StudentId || !instituteId) {
        setSelected360Tests([]);
        return;
      }
      const { data } = await supabase
        .from('test_results')
        .select('id, test_name, subject, marks_obtained, total_marks, grade, test_date')
        .eq('institute_id', instituteId)
        .eq('student_id', selected360StudentId)
        .order('test_date', { ascending: false });
      if (data) setSelected360Tests(data as StudentTestItem[]);
    };
    fetchTestsForStudent();
  }, [selected360StudentId, instituteId]);

  const getStudentPaymentForMonth = (studentId: string, monthKey: string): FeePaymentRecord | undefined => {
    return feePayments.find(
      (p) => p.student_id === studentId && p.fee_month === monthKey && p.status === 'PAID'
    );
  };

  const currentMonthPaidStudents = useMemo(
    () => students.filter((s) => Boolean(getStudentPaymentForMonth(s.id, currentMonthKey))),
    [students, feePayments, currentMonthKey]
  );

  const currentMonthUnpaidStudents = useMemo(
    () => students.filter((s) => !getStudentPaymentForMonth(s.id, currentMonthKey)),
    [students, feePayments, currentMonthKey]
  );

  const currentMonthCollected = useMemo(
    () =>
      currentMonthPaidStudents.reduce((acc, curr) => {
        const rec = getStudentPaymentForMonth(curr.id, currentMonthKey);
        return acc + (Number(rec?.amount) || Number(curr.monthly_fee) || 1500);
      }, 0),
    [currentMonthPaidStudents, feePayments, currentMonthKey]
  );

  const currentMonthOverdue = useMemo(
    () => currentMonthUnpaidStudents.reduce((acc, curr) => acc + (Number(curr.monthly_fee) || 1500), 0),
    [currentMonthUnpaidStudents]
  );

  const currentMonthExpected = currentMonthCollected + currentMonthOverdue;
  const currentMonthPercentage =
    currentMonthExpected > 0 ? Math.min(100, Math.round((currentMonthCollected / currentMonthExpected) * 100)) : 0;

  const ledgerPaidStudents = useMemo(
    () => students.filter((s) => Boolean(getStudentPaymentForMonth(s.id, selectedLedgerMonthKey))),
    [students, feePayments, selectedLedgerMonthKey]
  );

  const ledgerUnpaidStudents = useMemo(
    () => students.filter((s) => !getStudentPaymentForMonth(s.id, selectedLedgerMonthKey)),
    [students, feePayments, selectedLedgerMonthKey]
  );

  const ledgerCollected = useMemo(
    () =>
      ledgerPaidStudents.reduce((acc, curr) => {
        const rec = getStudentPaymentForMonth(curr.id, selectedLedgerMonthKey);
        return acc + (Number(rec?.amount) || Number(curr.monthly_fee) || 1500);
      }, 0),
    [ledgerPaidStudents, feePayments, selectedLedgerMonthKey]
  );

  const ledgerOverdue = useMemo(
    () => ledgerUnpaidStudents.reduce((acc, curr) => acc + (Number(curr.monthly_fee) || 1500), 0),
    [ledgerUnpaidStudents]
  );

  const toggleMonthFeeStatus = async (student: StudentProfile, monthKey: string) => {
    const existingRecord = getStudentPaymentForMonth(student.id, monthKey);
    const feeAmount = Number(student.monthly_fee) || 1500;
    setTogglingFeeStudentId(student.id);

    try {
      if (existingRecord) {
        const { error } = await supabase.from('fee_payments').delete().eq('id', existingRecord.id);
        if (error) throw error;
        setFeePayments((prev) => prev.filter((p) => p.id !== existingRecord.id));

        if (monthKey === currentMonthKey) {
          await supabase
            .from('profiles')
            .update({ fee_status: 'UNPAID' })
            .eq('id', student.id)
            .eq('institute_id', instituteId);
          setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, fee_status: 'UNPAID' } : s)));
        }
      } else {
        const todayStr = new Date().toISOString().split('T')[0];
        const { data, error } = await supabase
          .from('fee_payments')
          .upsert(
            {
              student_id: student.id,
              institute_id: instituteId,
              fee_month: monthKey,
              amount: feeAmount,
              status: 'PAID',
              payment_mode: 'CASH/UPI',
              paid_date: todayStr,
            },
            { onConflict: 'student_id,fee_month' }
          )
          .select()
          .single();

        if (error) throw error;
        if (data) {
          setFeePayments((prev) => [
            data as FeePaymentRecord,
            ...prev.filter((p) => !(p.student_id === student.id && p.fee_month === monthKey)),
          ]);
        }

        if (monthKey === currentMonthKey) {
          await supabase
            .from('profiles')
            .update({ fee_status: 'PAID' })
            .eq('id', student.id)
            .eq('institute_id', instituteId);
          setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, fee_status: 'PAID' } : s)));
        }
      }
    } catch (err: any) {
      Alert.alert('Fee Update Failed', err?.message || 'Could not update fee status.');
    } finally {
      setTogglingFeeStudentId(null);
    }
  };

  const handleSaveStudent = async () => {
    const cleanPhone = newStudentPhone.replace(/\D/g, '').slice(-10);
    if (!newStudentName.trim() || cleanPhone.length < 10) {
      setErrorMessage('Enter student full name and valid 10-digit mobile number.');
      return;
    }
    if (!editingStudentId && !/^\d{6}$/.test(newStudentPin.trim())) {
      setErrorMessage('Enter a 6-digit login PIN.');
      return;
    }
    if (editingStudentId && newStudentPin.trim() && !/^\d{6}$/.test(newStudentPin.trim())) {
      setErrorMessage('New PIN must be 6 digits.');
      return;
    }

    const assignedFee = Number(customMonthlyFee) || 1500;
    setIsSubmitting(true);
    setErrorMessage('');

    try {
      if (editingStudentId) {
        const { error: updErr } = await supabase
          .from('profiles')
          .update({
            name: newStudentName.trim(),
            phone: cleanPhone,
            class_name: selectedClass,
            enrolled_subjects: selectedSubjects,
            monthly_fee: assignedFee,
            fee_status: admissionFeeStatus,
          })
          .eq('id', editingStudentId)
          .eq('institute_id', instituteId);
        if (updErr) throw updErr;

        if (admissionFeeStatus === 'PAID') {
          await supabase.from('fee_payments').upsert(
            {
              student_id: editingStudentId,
              institute_id: instituteId,
              fee_month: currentMonthKey,
              amount: assignedFee,
              status: 'PAID',
              payment_mode: 'CASH/UPI',
              paid_date: new Date().toISOString().split('T')[0],
            },
            { onConflict: 'student_id,fee_month' }
          );
        } else {
          await supabase
            .from('fee_payments')
            .delete()
            .eq('student_id', editingStudentId)
            .eq('fee_month', currentMonthKey);
        }

        await supabase.rpc('update_user_credentials', {
          p_user_id: editingStudentId,
          p_new_phone: cleanPhone,
          p_new_pin: newStudentPin.trim() || null,
        });

        await loadDashboardData();
        handleCancelEditStudent();
        Alert.alert('Updated', 'Student details updated.');
      } else {
        const { data: createdId, error: rpcErr } = await supabase.rpc('onboard_student', {
          p_institute_id: instituteId,
          p_name: newStudentName.trim(),
          p_phone: cleanPhone,
          p_pin: newStudentPin.trim() || '123456',
          p_class_name: selectedClass,
          p_enrolled_subjects: selectedSubjects,
          p_monthly_fee: assignedFee,
          p_fee_status: admissionFeeStatus,
        });
        if (rpcErr) throw rpcErr;

        if (createdId && admissionFeeStatus === 'PAID') {
          await supabase.from('fee_payments').upsert(
            {
              student_id: createdId,
              institute_id: instituteId,
              fee_month: currentMonthKey,
              amount: assignedFee,
              status: 'PAID',
              payment_mode: 'CASH/UPI',
              paid_date: new Date().toISOString().split('T')[0],
            },
            { onConflict: 'student_id,fee_month' }
          );
        }

        await loadDashboardData();
        handleCancelEditStudent();
        Alert.alert('Admitted', 'Student admitted to institute.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to save student.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEditStudent = (student: StudentProfile) => {
    setEditingStudentId(student.id);
    setNewStudentName(student.name);
    setNewStudentPhone(student.phone);
    setSelectedClass(student.class_name || '10th');
    setCustomMonthlyFee(String(student.monthly_fee || 1500));
    setAdmissionFeeStatus(getStudentPaymentForMonth(student.id, currentMonthKey) ? 'PAID' : 'UNPAID');
    setSelectedSubjects(student.enrolled_subjects?.length ? student.enrolled_subjects : ['Mathematics']);
    setNewStudentPin('');
    setErrorMessage('');
  };

  const handleDeleteStudent = async (studentId: string, studentName: string) => {
    setDeletingStudentId(studentId);
    try {
      const { error } = await supabase.rpc('delete_student_account', {
        p_institute_id: instituteId,
        p_student_id: studentId,
      });
      if (error) {
        await supabase.from('profiles').delete().eq('id', studentId).eq('institute_id', instituteId);
      }
      setStudents((prev) => prev.filter((s) => s.id !== studentId));
      setFeePayments((prev) => prev.filter((p) => p.student_id !== studentId));
      if (editingStudentId === studentId) handleCancelEditStudent();
      if (selected360StudentId === studentId) setSelected360StudentId(null);
      Alert.alert('Deleted', `${studentName} removed.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not delete student.');
    } finally {
      setDeletingStudentId(null);
    }
  };

  const handleSaveTeacher = async () => {
    const cleanPhone = newTeacherPhone.replace(/\D/g, '').slice(-10);
    if (!newTeacherName.trim() || cleanPhone.length < 10) {
      Alert.alert('Validation Error', 'Enter teacher name and valid 10-digit mobile.');
      return;
    }
    if (!editingTeacherId && !/^\d{6}$/.test(newTeacherPin.trim())) {
      Alert.alert('Validation Error', 'Enter a 6-digit PIN.');
      return;
    }

    setIsSubmittingTeacher(true);
    try {
      if (editingTeacherId) {
        const { error } = await supabase
          .from('profiles')
          .update({
            name: newTeacherName.trim(),
            phone: cleanPhone,
            enrolled_subjects: [newTeacherSubject],
            assigned_classes: newTeacherClasses,
          })
          .eq('id', editingTeacherId)
          .eq('institute_id', instituteId);
        if (error) throw error;

        await supabase.rpc('update_user_credentials', {
          p_user_id: editingTeacherId,
          p_new_phone: cleanPhone,
          p_new_pin: newTeacherPin.trim() || null,
        });
      } else {
        const { error } = await supabase.rpc('onboard_teacher', {
          p_institute_id: instituteId,
          p_name: newTeacherName.trim(),
          p_phone: cleanPhone,
          p_pin: newTeacherPin.trim() || '123456',
          p_subject: newTeacherSubject,
          p_assigned_classes: newTeacherClasses,
        });
        if (error) throw error;
      }

      await loadDashboardData();
      handleResetTeacherForm();
      Alert.alert('Saved', 'Faculty details saved.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save faculty.');
    } finally {
      setIsSubmittingTeacher(false);
    }
  };

  const handleDeleteTeacher = async (teacherId: string, teacherName: string) => {
    setDeletingTeacherId(teacherId);
    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', teacherId)
        .eq('institute_id', instituteId);
      if (error) throw error;
      setTeachers((prev) => prev.filter((t) => t.id !== teacherId));
      Alert.alert('Removed', `${teacherName} removed from faculty.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not remove teacher.');
    } finally {
      setDeletingTeacherId(null);
    }
  };

  const handleBroadcastNotice = async () => {
    if (!noticeTitle.trim() || !broadcastMessage.trim()) {
      Alert.alert('Validation Error', 'Enter notice headline and details.');
      return;
    }
    const { error } = await supabase.from('notices').insert({
      institute_id: instituteId,
      title: noticeTitle.trim(),
      message: broadcastMessage.trim(),
      priority: noticePriority,
    });
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    setNoticeTitle('');
    setBroadcastMessage('');
    setNoticePriority('normal');
    closeActiveModal();
    Alert.alert('Published', 'Notice broadcast to institute.');
  };

  const handleSaveSettings = async () => {
    if (!ownerDisplayName.trim() || !instituteName.trim()) {
      Alert.alert('Validation Error', 'Enter both Owner Name and Institute Name.');
      return;
    }
    setIsSavingSettings(true);
    try {
      if (currentUser?.id) {
        const { error: pErr } = await supabase
          .from('profiles')
          .update({ name: ownerDisplayName.trim() })
          .eq('id', currentUser.id)
          .eq('institute_id', instituteId);
        if (pErr) throw pErr;
      }

      const { error: iErr } = await supabase
        .from('institutes')
        .update({ name: instituteName.trim() })
        .eq('id', instituteId);
      if (iErr) throw iErr;

      await refreshProfile();
      Alert.alert('Saved', 'Institute & Director profile updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleUpdateOwnerPin = async () => {
    if (!/^\d{6}$/.test(newPin.trim())) {
      Alert.alert('Invalid PIN', 'Enter a 6-digit numeric PIN.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      Alert.alert('Mismatch', 'New PIN and Confirm PIN do not match.');
      return;
    }
    if (!currentUser?.id) return;

    setIsUpdatingPin(true);
    try {
      const { error } = await supabase.rpc('update_user_credentials', {
        p_user_id: currentUser.id,
        p_new_phone: currentUser.phone,
        p_new_pin: newPin.trim(),
      });
      if (error) throw error;
      setNewPin('');
      setConfirmPin('');
      Alert.alert('Updated', 'Your 6-digit login PIN has been updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update PIN.');
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const filteredDirectoryStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const matchesSearch =
        !q || s.name.toLowerCase().includes(q) || (s.phone || '').toLowerCase().includes(q);
      const isPaidNow = Boolean(getStudentPaymentForMonth(s.id, currentMonthKey));
      const matchesFilter =
        directoryStatusFilter === 'ALL'
          ? true
          : directoryStatusFilter === 'PAID'
          ? isPaidNow
          : !isPaidNow;
      return matchesSearch && matchesFilter;
    });
  }, [students, searchQuery, directoryStatusFilter, feePayments, currentMonthKey]);

  const active360Student = useMemo(
    () => students.find((s) => s.id === selected360StudentId) || null,
    [students, selected360StudentId]
  );

  const quickCards = [
    {
      id: 'fees',
      title: 'Fee Ledger & History',
      subtitle: `₹${(currentMonthCollected / 1000).toFixed(1)}k this month (${currentMonthPercentage}%)`,
      icon: DollarSign,
      iconBg: '#dcfce7',
      iconColor: '#16a34a',
      cardBg: '#f0fdf4',
      borderColor: '#bbf7d0',
      action: () => {
        setLedgerDate(new Date());
        setActiveModal('fees');
      },
    },
    {
      id: 'teachers',
      title: 'Faculty Overview',
      subtitle: `${teachers.length} Active specialists`,
      icon: Users,
      iconBg: '#e0e7ff',
      iconColor: '#4f46e5',
      cardBg: '#eef2ff',
      borderColor: '#c7d2fe',
      action: () => {
        handleResetTeacherForm();
        setActiveModal('teachers');
      },
    },
    {
      id: 'students',
      title: 'Student Roster',
      subtitle: `${students.length} Enrolled students`,
      icon: GraduationCap,
      iconBg: '#dbeafe',
      iconColor: '#2563eb',
      cardBg: '#eff6ff',
      borderColor: '#bfdbfe',
      action: () => setActiveModal('students'),
    },
    {
      id: 'notices',
      title: 'Broadcast Notice',
      subtitle: 'Push alert to all portals',
      icon: Megaphone,
      iconBg: '#fef3c7',
      iconColor: '#d97706',
      cardBg: '#fffbeb',
      borderColor: '#fde68a',
      action: () => setActiveModal('notices'),
    },
    {
      id: 'directory',
      title: 'Student 360° Profile',
      subtitle: 'Search, Ledger & Tests',
      icon: Search,
      iconBg: '#cffafe',
      iconColor: '#0891b2',
      cardBg: '#ecfeff',
      borderColor: '#a5f3fc',
      action: () => {
        setSearchQuery('');
        setDirectoryStatusFilter('ALL');
        setSelected360StudentId(null);
        setActiveModal('directory');
      },
    },
    {
      id: 'chat-monitor',
      title: 'Chat Monitor & Cleanup',
      subtitle: 'Audit chats & delete old media',
      icon: MessageSquare,
      iconBg: '#ffe4e6',
      iconColor: '#e11d48',
      cardBg: '#fff1f2',
      borderColor: '#fecdd3',
      action: () => setShowChatMonitor(true),
    },
    {
      id: 'settings',
      title: 'Institute & PIN',
      subtitle: 'Name & Change Owner PIN',
      icon: Settings,
      iconBg: '#e2e8f0',
      iconColor: '#334155',
      cardBg: '#f8fafc',
      borderColor: '#cbd5e1',
      action: () => setActiveModal('settings'),
    },
  ];

  if (showChatMonitor) {
    return <OwnerChatMonitorScreen onBack={() => setShowChatMonitor(false)} />;
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadDashboardData} />}
      >
        {/* Director Desk Hero */}
        <View style={styles.heroBanner}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.deskTag}>
                <Text style={styles.deskTagText}>DIRECTOR DESK</Text>
              </View>
              <Text style={styles.directorName}>{ownerDisplayName} 🏛️</Text>
              <View style={styles.instituteRow}>
                <Building2 size={14} color="#e9d5ff" />
                <Text style={styles.instituteLabel}>{instituteName}</Text>
              </View>
            </View>

            <View style={styles.heroRightActions}>
              <TouchableOpacity onPress={logout} style={styles.roundBtn}>
                <LogOut size={16} color="#ffffff" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setActiveModal('settings')}
                style={styles.avatarBadge}
              >
                <Text style={styles.avatarBadgeText}>{getInitials(ownerDisplayName)}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.collectionCard}>
            <View style={styles.collectionHeaderRow}>
              <View style={styles.collectionLeft}>
                <TrendingUp size={14} color="#e9d5ff" />
                <Text style={styles.collectionMonthText}>
                  {formatMonthLabel(currentMonthKey)} Collection
                </Text>
              </View>
              <Text style={styles.collectionAmountText}>
                ₹{currentMonthCollected.toLocaleString('en-IN')} / ₹
                {currentMonthExpected.toLocaleString('en-IN')}
              </Text>
            </View>

            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${currentMonthPercentage}%` }]} />
            </View>

            <View style={styles.collectionFooterRow}>
              <Text style={styles.paidCountText}>{currentMonthPaidStudents.length} Paid</Text>
              <Text style={styles.dueCountText}>
                {currentMonthUnpaidStudents.length} Due (₹{currentMonthOverdue.toLocaleString('en-IN')})
              </Text>
            </View>
          </View>
        </View>

        {/* Executive Control Grid */}
        <View style={styles.gridContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeading}>Executive Control</Text>
            <Text style={styles.sectionInstitute}>{instituteName}</Text>
          </View>

          <View style={styles.gridWrap}>
            {quickCards.map((card) => {
              const IconComp = card.icon;
              return (
                <TouchableOpacity
                  key={card.id}
                  onPress={card.action}
                  style={[
                    styles.gridCard,
                    { backgroundColor: card.cardBg, borderColor: card.borderColor },
                  ]}
                >
                  <View style={styles.gridCardTop}>
                    <View style={[styles.gridIconBox, { backgroundColor: card.iconBg }]}>
                      <IconComp size={18} color={card.iconColor} />
                    </View>
                    <ChevronRight size={16} color="#94a3b8" />
                  </View>
                  <View>
                    <Text style={styles.gridCardTitle}>{card.title}</Text>
                    <Text style={styles.gridCardSub} numberOfLines={1}>
                      {card.subtitle}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Bottom 4-Tab Bar */}
      <View style={styles.bottomNav}>
        <TouchableOpacity onPress={closeActiveModal} style={styles.bottomTabBtn}>
          <Home size={20} color={!activeModal ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.bottomTabText, !activeModal && styles.bottomTabTextActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setLedgerDate(new Date());
            setActiveModal('fees');
          }}
          style={styles.bottomTabBtn}
        >
          <DollarSign size={20} color={activeModal === 'fees' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.bottomTabText, activeModal === 'fees' && styles.bottomTabTextActive]}>
            Ledger
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            handleResetTeacherForm();
            setActiveModal('teachers');
          }}
          style={styles.bottomTabBtn}
        >
          <Users size={20} color={activeModal === 'teachers' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.bottomTabText, activeModal === 'teachers' && styles.bottomTabTextActive]}>
            Faculty
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('settings')} style={styles.bottomTabBtn}>
          <Settings size={20} color={activeModal === 'settings' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.bottomTabText, activeModal === 'settings' && styles.bottomTabTextActive]}>
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Sheet Modal */}
      <Modal visible={Boolean(activeModal)} animationType="slide" transparent onRequestClose={closeActiveModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeModal === 'fees' && 'Monthly Fee Ledger'}
                {activeModal === 'teachers' && 'Faculty Roster & Batches'}
                {activeModal === 'students' && 'Student Admissions'}
                {activeModal === 'notices' && 'Institute Broadcast'}
                {activeModal === 'settings' && 'Institute Settings & PIN'}
                {activeModal === 'directory' && 'Student 360° Directory'}
              </Text>
              <TouchableOpacity onPress={closeActiveModal} style={styles.closeBtn}>
                <X size={16} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              {/* 1. FEES LEDGER */}
              {activeModal === 'fees' && (
                <View style={{ gap: 12 }}>
                  <View style={styles.monthSwitcher}>
                    <TouchableOpacity
                      onPress={() =>
                        setLedgerDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                      }
                      style={styles.monthArrowBtn}
                    >
                      <ChevronLeft size={16} color="#4338ca" />
                    </TouchableOpacity>
                    <View style={{ alignItems: 'center' }}>
                      <Text style={styles.monthTitle}>{formatMonthLabel(selectedLedgerMonthKey)}</Text>
                      <Text style={styles.monthSub}>
                        {selectedLedgerMonthKey === currentMonthKey
                          ? 'Current Billing Month'
                          : 'Historical Ledger'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() =>
                        setLedgerDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                      }
                      style={styles.monthArrowBtn}
                    >
                      <ChevronRight size={16} color="#4338ca" />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.ledgerSummaryBox}>
                    <Text style={styles.collectedText}>
                      Collected: ₹{ledgerCollected.toLocaleString('en-IN')} ({ledgerPaidStudents.length} Paid)
                    </Text>
                    <Text style={styles.pendingDueText}>
                      Pending Due: ₹{ledgerOverdue.toLocaleString('en-IN')} ({ledgerUnpaidStudents.length}{' '}
                      Unpaid)
                    </Text>
                  </View>

                  {students.map((s) => {
                    const paymentRec = getStudentPaymentForMonth(s.id, selectedLedgerMonthKey);
                    const isMonthPaid = Boolean(paymentRec);
                    const isToggling = togglingFeeStudentId === s.id;
                    return (
                      <View key={s.id} style={styles.listCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>
                            {s.name} • {s.class_name || '10th'}
                          </Text>
                          <Text style={styles.itemMeta}>
                            ₹{(paymentRec?.amount || s.monthly_fee || 1500).toLocaleString('en-IN')}/mo •{' '}
                            {s.phone}
                          </Text>
                        </View>
                        <TouchableOpacity
                          disabled={isToggling}
                          onPress={() => toggleMonthFeeStatus(s, selectedLedgerMonthKey)}
                          style={[
                            styles.feeToggleBtn,
                            isMonthPaid ? styles.paidPill : styles.unpaidPill,
                          ]}
                        >
                          {isToggling ? (
                            <ActivityIndicator size="small" color="#0f172a" />
                          ) : (
                            <Text
                              style={[
                                styles.feeToggleText,
                                isMonthPaid ? styles.paidPillText : styles.unpaidPillText,
                              ]}
                            >
                              {isMonthPaid ? 'PAID ✓' : 'UNPAID'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* 2. FACULTY DIRECTORY */}
              {activeModal === 'teachers' && (
                <View style={{ gap: 12 }}>
                  <View style={styles.subTopBar}>
                    <View>
                      <Text style={styles.itemName}>{teachers.length} Faculty Members</Text>
                      <Text style={styles.itemMeta}>Assign subjects & classes</Text>
                    </View>
                    {!showAddTeacherForm && (
                      <TouchableOpacity
                        onPress={() => {
                          handleResetTeacherForm();
                          setShowAddTeacherForm(true);
                        }}
                        style={styles.addGreenBtn}
                      >
                        <Plus size={14} color="#ffffff" />
                        <Text style={styles.addGreenBtnText}>Add Teacher</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {showAddTeacherForm && (
                    <View style={styles.formBox}>
                      <View style={styles.formHeaderRow}>
                        <Text style={styles.formTitle}>
                          {editingTeacherId ? 'Edit Faculty Details' : 'Add New Faculty Specialist'}
                        </Text>
                        <TouchableOpacity onPress={handleResetTeacherForm} style={styles.cancelRow}>
                          <XCircle size={14} color="#64748b" />
                          <Text style={styles.cancelText}>Cancel</Text>
                        </TouchableOpacity>
                      </View>

                      <TextInput
                        value={newTeacherName}
                        onChangeText={setNewTeacherName}
                        placeholder="Teacher Full Name (e.g. Rahul Sir)"
                        style={styles.input}
                      />
                      <TextInput
                        value={newTeacherPhone}
                        onChangeText={(v) => setNewTeacherPhone(v.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit Mobile Number"
                        keyboardType="phone-pad"
                        maxLength={10}
                        style={styles.input}
                      />
                      <TextInput
                        value={newTeacherPin}
                        onChangeText={(v) => setNewTeacherPin(v.replace(/\D/g, '').slice(0, 6))}
                        placeholder={editingTeacherId ? 'New 6-digit PIN (Optional)' : '6-digit PIN'}
                        keyboardType="number-pad"
                        maxLength={6}
                        style={styles.input}
                      />

                      <Text style={styles.miniLabel}>Assigned Subject</Text>
                      <View style={styles.chipRow}>
                        {AVAILABLE_STREAMS.map((sub) => {
                          const active = newTeacherSubject === sub;
                          return (
                            <TouchableOpacity
                              key={sub}
                              onPress={() => setNewTeacherSubject(sub)}
                              style={[styles.choiceChip, active && styles.choiceChipActive]}
                            >
                              <Text
                                style={[styles.choiceChipText, active && styles.choiceChipTextActive]}
                              >
                                {sub}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <Text style={styles.miniLabel}>Assigned Classes</Text>
                      <View style={styles.chipRow}>
                        {AVAILABLE_CLASSES.map((cls) => {
                          const active = newTeacherClasses.includes(cls);
                          return (
                            <TouchableOpacity
                              key={cls}
                              onPress={() =>
                                setNewTeacherClasses((prev) =>
                                  prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
                                )
                              }
                              style={[styles.choiceChip, active && styles.choiceChipActive]}
                            >
                              <Text
                                style={[styles.choiceChipText, active && styles.choiceChipTextActive]}
                              >
                                {cls}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <TouchableOpacity
                        onPress={handleSaveTeacher}
                        disabled={isSubmittingTeacher}
                        style={styles.primaryBtn}
                      >
                        <Text style={styles.primaryBtnText}>
                          {isSubmittingTeacher
                            ? 'Saving...'
                            : editingTeacherId
                            ? 'Update Faculty'
                            : 'Save & Create Faculty Login'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {teachers.map((t) => (
                    <View key={t.id} style={styles.listCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{t.name}</Text>
                        <Text style={styles.itemMeta}>
                          {(t.enrolled_subjects?.join(', ') || t.subject || 'Subject')} •{' '}
                          {(t.assigned_classes?.join(', ') || 'All Classes')} • {t.phone}
                        </Text>
                      </View>
                      <View style={styles.rowActionBtns}>
                        <TouchableOpacity
                          onPress={() => {
                            setEditingTeacherId(t.id);
                            setNewTeacherName(t.name);
                            setNewTeacherPhone(t.phone);
                            setNewTeacherSubject(t.enrolled_subjects?.[0] || t.subject || 'Mathematics');
                            setNewTeacherClasses(
                              t.assigned_classes?.length ? t.assigned_classes : ['9th', '10th']
                            );
                            setNewTeacherPin('');
                            setShowAddTeacherForm(true);
                          }}
                          style={styles.editIconBtn}
                        >
                          <Pencil size={14} color="#2563eb" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={deletingTeacherId === t.id}
                          onPress={() => handleDeleteTeacher(t.id, t.name)}
                          style={styles.delIconBtn}
                        >
                          <Trash2 size={14} color="#dc2626" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* 3. STUDENT ROSTER & ADMISSIONS */}
              {activeModal === 'students' && (
                <View style={{ gap: 14 }}>
                  <View style={styles.formBox}>
                    <View style={styles.formHeaderRow}>
                      <Text style={styles.formTitle}>
                        {editingStudentId ? 'Edit Student Details' : 'Admit New Student'}
                      </Text>
                      {editingStudentId && (
                        <TouchableOpacity onPress={handleCancelEditStudent} style={styles.cancelRow}>
                          <XCircle size={14} color="#64748b" />
                          <Text style={styles.cancelText}>Cancel</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

                    <TextInput
                      value={newStudentName}
                      onChangeText={setNewStudentName}
                      placeholder="Student Full Name"
                      style={styles.input}
                    />
                    <TextInput
                      value={newStudentPhone}
                      onChangeText={(v) => setNewStudentPhone(v.replace(/\D/g, '').slice(0, 10))}
                      placeholder="10-digit Mobile Number"
                      keyboardType="phone-pad"
                      maxLength={10}
                      style={styles.input}
                    />
                    <TextInput
                      value={newStudentPin}
                      onChangeText={(v) => setNewStudentPin(v.replace(/\D/g, '').slice(0, 6))}
                      placeholder={editingStudentId ? 'New 6-digit PIN (Optional)' : '6-digit PIN'}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={styles.input}
                    />

                    <Text style={styles.miniLabel}>Student Class / Grade</Text>
                    <View style={styles.chipRow}>
                      {AVAILABLE_CLASSES.map((cls) => {
                        const active = selectedClass === cls;
                        return (
                          <TouchableOpacity
                            key={cls}
                            onPress={() => setSelectedClass(cls)}
                            style={[styles.choiceChip, active && styles.choiceChipActive]}
                          >
                            <Text
                              style={[styles.choiceChipText, active && styles.choiceChipTextActive]}
                            >
                              {cls}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.miniLabel}>Enrolled Subjects</Text>
                    <View style={styles.chipRow}>
                      {AVAILABLE_STREAMS.map((subj) => {
                        const active = selectedSubjects.includes(subj);
                        return (
                          <TouchableOpacity
                            key={subj}
                            onPress={() =>
                              setSelectedSubjects((prev) =>
                                prev.includes(subj)
                                  ? prev.length === 1
                                    ? prev
                                    : prev.filter((s) => s !== subj)
                                  : [...prev, subj]
                              )
                            }
                            style={[styles.choiceChip, active && styles.choiceChipActive]}
                          >
                            <Text
                              style={[styles.choiceChipText, active && styles.choiceChipTextActive]}
                            >
                              {subj}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.miniLabel}>Monthly Fee (₹)</Text>
                    <TextInput
                      value={customMonthlyFee}
                      onChangeText={(v) => setCustomMonthlyFee(v.replace(/\D/g, ''))}
                      placeholder="1500"
                      keyboardType="number-pad"
                      style={styles.input}
                    />

                    <View style={styles.chipRow}>
                      {(['1200', '1500', '2500', '3500'] as const).map((preset) => (
                        <TouchableOpacity
                          key={preset}
                          onPress={() => setCustomMonthlyFee(preset)}
                          style={[
                            styles.presetChip,
                            customMonthlyFee === preset && styles.presetChipActive,
                          ]}
                        >
                          <Text style={styles.presetChipText}>₹{preset}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View style={styles.chipRow}>
                      {(['PAID', 'UNPAID'] as const).map((st) => (
                        <TouchableOpacity
                          key={st}
                          onPress={() => setAdmissionFeeStatus(st)}
                          style={[
                            styles.choiceChip,
                            admissionFeeStatus === st && styles.choiceChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              admissionFeeStatus === st && styles.choiceChipTextActive,
                            ]}
                          >
                            {st}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <TouchableOpacity
                      onPress={handleSaveStudent}
                      disabled={isSubmitting}
                      style={styles.primaryBtn}
                    >
                      <Text style={styles.primaryBtnText}>
                        {isSubmitting
                          ? 'Saving...'
                          : editingStudentId
                          ? 'Update Student Details'
                          : 'Admit to Institute'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.formTitle}>Enrolled Students ({students.length})</Text>
                  {students.map((s) => (
                    <View key={s.id} style={styles.listCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>
                          {s.name} • {s.class_name || '10th'}
                        </Text>
                        <Text style={styles.itemMeta}>
                          ₹{(s.monthly_fee || 1500).toLocaleString('en-IN')}/mo • {s.phone}
                        </Text>
                      </View>
                      <View style={styles.rowActionBtns}>
                        <TouchableOpacity
                          onPress={() => handleStartEditStudent(s)}
                          style={styles.editIconBtn}
                        >
                          <Pencil size={14} color="#2563eb" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          disabled={deletingStudentId === s.id}
                          onPress={() => handleDeleteStudent(s.id, s.name)}
                          style={styles.delIconBtn}
                        >
                          <Trash2 size={14} color="#dc2626" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* 4. BROADCAST NOTICE */}
              {activeModal === 'notices' && (
                <View style={{ gap: 10 }}>
                  <Text style={styles.miniLabel}>Notice Headline</Text>
                  <TextInput
                    value={noticeTitle}
                    onChangeText={setNoticeTitle}
                    placeholder="e.g. Holiday Notice"
                    style={styles.input}
                  />
                  <Text style={styles.miniLabel}>Notice Details</Text>
                  <TextInput
                    value={broadcastMessage}
                    onChangeText={setBroadcastMessage}
                    placeholder="Write notice message..."
                    multiline
                    style={[styles.input, { height: 80 }]}
                  />
                  <View style={styles.chipRow}>
                    <TouchableOpacity
                      onPress={() => setNoticePriority('normal')}
                      style={[
                        styles.choiceChip,
                        noticePriority === 'normal' && styles.choiceChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          noticePriority === 'normal' && styles.choiceChipTextActive,
                        ]}
                      >
                        Standard Notice
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setNoticePriority('urgent')}
                      style={[
                        styles.choiceChip,
                        noticePriority === 'urgent' && styles.choiceChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          noticePriority === 'urgent' && styles.choiceChipTextActive,
                        ]}
                      >
                        Urgent Alert ⚠️
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity onPress={handleBroadcastNotice} style={styles.primaryBtn}>
                    <Text style={styles.primaryBtnText}>Broadcast Immediately</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* 5. INSTITUTE SETTINGS & OWNER PIN */}
              {activeModal === 'settings' && (
                <View style={{ gap: 14 }}>
                  <View style={styles.formBox}>
                    <Text style={styles.formTitle}>Institute & Director Profile</Text>
                    <Text style={styles.miniLabel}>Owner / Director Name</Text>
                    <TextInput
                      value={ownerDisplayName}
                      onChangeText={setOwnerDisplayName}
                      style={styles.input}
                    />
                    <Text style={styles.miniLabel}>Institute Name</Text>
                    <TextInput
                      value={instituteName}
                      onChangeText={setInstituteName}
                      style={styles.input}
                    />
                    <TouchableOpacity
                      onPress={handleSaveSettings}
                      disabled={isSavingSettings}
                      style={styles.primaryBtn}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Check size={15} color="#ffffff" />
                        <Text style={styles.primaryBtnText}>
                          {isSavingSettings ? 'Saving...' : 'Save Settings'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.formBox}>
                    <View style={styles.formHeaderRow}>
                      <Text style={styles.formTitle}>Change Login PIN (6 Digits)</Text>
                      <KeyRound size={15} color="#7e22ce" />
                    </View>
                    <TextInput
                      value={newPin}
                      onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter New 6-Digit PIN"
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={6}
                      style={styles.input}
                    />
                    <TextInput
                      value={confirmPin}
                      onChangeText={(v) => setConfirmPin(v.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Confirm New 6-Digit PIN"
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={6}
                      style={styles.input}
                    />
                    <TouchableOpacity
                      onPress={handleUpdateOwnerPin}
                      disabled={isUpdatingPin}
                      style={styles.primaryBtn}
                    >
                      <Text style={styles.primaryBtnText}>
                        {isUpdatingPin ? 'Updating PIN...' : 'Update Login PIN'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* 6. STUDENT 360 DIRECTORY */}
              {activeModal === 'directory' && (
                <View style={{ gap: 12 }}>
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search student by name or mobile..."
                    style={styles.input}
                  />
                  <View style={styles.chipRow}>
                    {(['ALL', 'PAID', 'UNPAID'] as const).map((filter) => (
                      <TouchableOpacity
                        key={filter}
                        onPress={() => setDirectoryStatusFilter(filter)}
                        style={[
                          styles.choiceChip,
                          directoryStatusFilter === filter && styles.choiceChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            directoryStatusFilter === filter && styles.choiceChipTextActive,
                          ]}
                        >
                          {filter === 'ALL' ? 'All Students' : filter}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {filteredDirectoryStudents.map((s) => {
                    const isPaidNow = Boolean(getStudentPaymentForMonth(s.id, currentMonthKey));
                    const isSelected = selected360StudentId === s.id;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        onPress={() => setSelected360StudentId(isSelected ? null : s.id)}
                        style={[styles.listCard, isSelected && { borderColor: '#0891b2' }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>
                            {s.name} • {s.class_name || '10th'}
                          </Text>
                          <Text style={styles.itemMeta}>
                            {s.phone} • Attendance: {s.attendance_rate ?? 100}% •{' '}
                            {isPaidNow ? 'PAID' : 'DUE'}
                          </Text>
                        </View>
                        <Text style={styles.itemName}>
                          ₹{(s.monthly_fee || 1500).toLocaleString('en-IN')}/mo
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  {active360Student && (
                    <View style={styles.formBox}>
                      <Text style={styles.formTitle}>360° Details: {active360Student.name}</Text>
                      <Text style={styles.itemMeta}>
                        Subjects: {active360Student.enrolled_subjects?.join(', ') || 'General'}
                      </Text>
                      <Text style={[styles.miniLabel, { marginTop: 8 }]}>Recent Tests</Text>
                      {selected360Tests.length === 0 ? (
                        <Text style={styles.itemMeta}>No test records found.</Text>
                      ) : (
                        selected360Tests.map((t) => (
                          <Text key={t.id} style={styles.itemName}>
                            {t.test_name} ({t.subject}): {t.marks_obtained}/{t.total_marks} ({t.grade})
                          </Text>
                        ))
                      )}
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  scrollContent: { paddingBottom: 88 },
  heroBanner: {
    backgroundColor: '#3b0764',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  deskTag: {
    backgroundColor: 'rgba(168, 85, 247, 0.35)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  deskTagText: { color: '#f3e8ff', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  directorName: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  instituteRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  instituteLabel: { color: '#e9d5ff', fontSize: 12, fontWeight: '600' },
  heroRightActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roundBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderWidth: 2,
    borderColor: '#d8b4fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadgeText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  collectionCard: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  collectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  collectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  collectionMonthText: { color: '#f3e8ff', fontSize: 12, fontWeight: '700' },
  collectionAmountText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
  progressBarBg: {
    height: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(0,0,0,0.3)',
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: { height: '100%', borderRadius: 99, backgroundColor: '#34d399' },
  collectionFooterRow: { flexDirection: 'row', justifyContent: 'space-between' },
  paidCountText: { color: '#e9d5ff', fontSize: 11, fontWeight: '600' },
  dueCountText: { color: '#fda4af', fontSize: 11, fontWeight: '700' },
  gridContainer: { padding: 18 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeading: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  sectionInstitute: { fontSize: 12, fontWeight: '700', color: '#7e22ce' },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  gridCard: {
    width: '48%',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    minHeight: 112,
    justifyContent: 'space-between',
  },
  gridCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gridIconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  gridCardTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginTop: 8 },
  gridCardSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    flexDirection: 'row',
    paddingVertical: 10,
  },
  bottomTabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  bottomTabText: { fontSize: 10, fontWeight: '600', color: '#94a3b8' },
  bottomTabTextActive: { color: '#7e22ce', fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthSwitcher: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#eef2ff',
    padding: 10,
    borderRadius: 16,
  },
  monthArrowBtn: { backgroundColor: '#ffffff', padding: 6, borderRadius: 10 },
  monthTitle: { fontSize: 13, fontWeight: '800', color: '#1e1b4b' },
  monthSub: { fontSize: 10, fontWeight: '700', color: '#4f46e5' },
  ledgerSummaryBox: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 14, gap: 4 },
  collectedText: { fontSize: 12, fontWeight: '800', color: '#15803d' },
  pendingDueText: { fontSize: 11, fontWeight: '700', color: '#be123c' },
  listCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  itemName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  feeToggleBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  paidPill: { backgroundColor: '#dcfce7' },
  unpaidPill: { backgroundColor: '#fee2e2' },
  feeToggleText: { fontSize: 10, fontWeight: '800' },
  paidPillText: { color: '#15803d' },
  unpaidPillText: { color: '#b91c1c' },
  subTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 14,
  },
  addGreenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  addGreenBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  formBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  formHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  formTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  cancelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cancelText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  miniLabel: { fontSize: 11, fontWeight: '700', color: '#334155' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 4 },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  choiceChipActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  choiceChipText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  choiceChipTextActive: { color: '#ffffff' },
  presetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  presetChipActive: { backgroundColor: '#eef2ff', borderColor: '#4f46e5' },
  presetChipText: { fontSize: 10, fontWeight: '700', color: '#334155' },
  primaryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  rowActionBtns: { flexDirection: 'row', gap: 6 },
  editIconBtn: { padding: 7, backgroundColor: '#eff6ff', borderRadius: 8 },
  delIconBtn: { padding: 7, backgroundColor: '#fef2f2', borderRadius: 8 },
  errorText: { color: '#b91c1c', fontSize: 11, fontWeight: '700' },
});