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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CalendarCheck,
  Camera,
  Award,
  BookOpen,
  AlertCircle,
  ChevronRight,
  LogOut,
  X,
  Users,
  UploadCloud,
  Home,
  Unlock,
  Lock,
  Pencil,
  Trash2,
  XCircle,
  UserCheck,
  Phone,
  User as UserIcon,
  KeyRound,
  Layers,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';

interface StudentProfile {
  id: string;
  name: string;
  phone: string;
  class_name?: string;
  fee_status?: string;
  monthly_fee?: number;
  attendance_rate?: number;
  enrolled_subjects?: string[];
}

interface AssignedBatchItem {
  id: string;
  name: string;
  fee_amount?: number;
  billing_cycle?: string;
  student_ids: string[];
}

interface TestResultRow {
  id: string;
  test_name: string;
  subject: string;
  total_marks: number;
  marks_obtained: number;
  grade: string;
  rank_in_batch: number;
  test_date: string;
  student_id: string;
}

interface MaterialRow {
  id: string;
  subject: string;
  chapter_title: string;
  page_count?: string;
  pdf_url?: string;
  target_class?: string;
  is_unlocked?: boolean;
}

type TeacherModal =
  | 'batches'
  | 'attendance'
  | 'notes'
  | 'marks'
  | 'fees'
  | 'syllabus'
  | 'students'
  | 'profile'
  | null;

const formatGoogleDrivePreviewUrl = (url: string): string => {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return url.trim();
};

const computeGrade = (obtained: number, total: number): string => {
  if (total <= 0) return 'F';
  const pct = (obtained / total) * 100;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
};

export const TeacherDashboardScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [activeModal, setActiveModal] = useState<TeacherModal>(null);
  const [assignedBatches, setAssignedBatches] = useState<AssignedBatchItem[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL');
  const [drilldownBatchId, setDrilldownBatchId] = useState<string | null>(null);

  const [assignedStudents, setAssignedStudents] = useState<StudentProfile[]>([]);
  const [paidStudentIdsThisMonth, setPaidStudentIdsThisMonth] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isSavingAttendance, setIsSavingAttendance] = useState<boolean>(false);

  // Self PIN Update States
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [isUpdatingPin, setIsUpdatingPin] = useState<boolean>(false);

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthLabel = now.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
  const todayIso = now.toISOString().split('T')[0];

  const teacherName = currentUser?.name || 'Faculty';
  const teacherPhone = currentUser?.phone || '';
  const teacherSubject =
    (currentUser?.enrolled_subjects && currentUser.enrolled_subjects[0]) || 'Mathematics';

  const assignedClasses: string[] = useMemo(
    () =>
      Array.isArray(currentUser?.assigned_classes) && currentUser.assigned_classes.length > 0
        ? currentUser.assigned_classes
        : ['9th', '10th', '11th', '12th'],
    [currentUser?.assigned_classes]
  );

  // Syllabus & Notes state
  const [dbMaterials, setDbMaterials] = useState<MaterialRow[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null);
  const [targetClass, setTargetClass] = useState<string>(assignedClasses[0] || '10th');
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const [chapterTitle, setChapterTitle] = useState<string>('');
  const [rawDriveUrl, setRawDriveUrl] = useState<string>('');
  const [pageCount, setPageCount] = useState<string>('12 Pages');
  const [isPublishingNote, setIsPublishingNote] = useState<boolean>(false);

  // Student Directory & 360 Drilldown
  const [studentFeeFilter, setStudentFeeFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [studentSearchQuery, setStudentSearchQuery] = useState<string>('');
  const [selectedStudentProfile, setSelectedStudentProfile] = useState<StudentProfile | null>(null);
  const [studentAttendanceHistory, setStudentAttendanceHistory] = useState<Record<string, string>>({});
  const [studentExamHistory, setStudentExamHistory] = useState<TestResultRow[]>([]);
  const [studentsTrendMap, setStudentsTrendMap] = useState<
    Record<string, { label: string; type: 'up' | 'down' | 'same' | 'first' }>
  >({});

  // Attendance & Marks state
  const [attendanceState, setAttendanceState] = useState<Record<string, 'PRESENT' | 'ABSENT'>>({});
  const [examName, setExamName] = useState<string>('Unit Test 1');
  const [examTotalMarks, setExamTotalMarks] = useState<string>('100');
  const [examDate, setExamDate] = useState<string>(todayIso);
  const [marksInputState, setMarksInputState] = useState<Record<string, string>>({});
  const [isPublishingMarks, setIsPublishingMarks] = useState<boolean>(false);

  const handleCancelEditMaterial = () => {
    setEditingMaterialId(null);
    setChapterTitle('');
    setRawDriveUrl('');
    setPageCount('12 Pages');
    setTargetClass(assignedBatches[0]?.name || assignedClasses[0] || '10th');
  };

  const closeActiveModal = () => {
    handleCancelEditMaterial();
    setSelectedStudentProfile(null);
    setDrilldownBatchId(null);
    setNewPin('');
    setConfirmPin('');
    setActiveModal(null);
  };

  const fetchLiveMaterials = useCallback(async () => {
    if (!instituteId) return;
    const { data, error } = await supabase
      .from('syllabus_materials')
      .select('*')
      .eq('institute_id', instituteId)
      .eq('subject', teacherSubject)
      .order('created_at', { ascending: true });

    if (!error && data) {
      const batchNames = assignedBatches.map((b) => b.name.toLowerCase());
      const filtered = (data as MaterialRow[]).filter((m) => {
        const matClass = (m.target_class || 'All').trim().toLowerCase();
        if (matClass === 'all') return true;
        if (batchNames.includes(matClass)) return true;
        return assignedClasses.some((ac) => ac.toLowerCase() === matClass);
      });
      setDbMaterials(filtered);
    }
  }, [instituteId, teacherSubject, assignedClasses, assignedBatches]);

  const fetchStudentsAndStats = useCallback(async () => {
    if (!instituteId) return;
    setRefreshing(true);
    try {
      const [profilesRes, feePaymentsRes, testsRes, batchesRes, enrollmentsRes] =
        await Promise.all([
          supabase
            .from('profiles')
            .select('*')
            .eq('institute_id', instituteId)
            .eq('role', 'student')
            .order('name', { ascending: true }),
          supabase
            .from('fee_payments')
            .select('student_id')
            .eq('institute_id', instituteId)
            .eq('fee_month', currentMonthKey)
            .eq('status', 'PAID'),
          supabase
            .from('test_results')
            .select('*')
            .eq('institute_id', instituteId)
            .eq('subject', teacherSubject)
            .order('test_date', { ascending: false }),
          currentUser?.id
            ? supabase
                .from('class_groups')
                .select('id, name, fee_amount, billing_cycle')
                .eq('institute_id', instituteId)
                .eq('teacher_id', currentUser.id)
                .eq('is_active', true)
                .order('created_at', { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          supabase
            .from('student_class_groups')
            .select('student_id, class_group_id')
            .eq('institute_id', instituteId)
            .eq('is_active', true),
        ]);

      const paidSet = new Set<string>(
        ((feePaymentsRes.data as any[]) || []).map((row) => row.student_id)
      );
      setPaidStudentIdsThisMonth(paidSet);

      const rawBatches = ((batchesRes as any)?.data as any[]) || [];
      const enrollmentRows = ((enrollmentsRes as any)?.data as any[]) || [];

      const builtBatches: AssignedBatchItem[] = rawBatches.map((b) => ({
        id: b.id,
        name: b.name,
        fee_amount: b.fee_amount,
        billing_cycle: b.billing_cycle,
        student_ids: enrollmentRows
          .filter((e) => e.class_group_id === b.id)
          .map((e) => e.student_id),
      }));
      setAssignedBatches(builtBatches);

      const batchEnrolledStudentIds = new Set<string>(
        builtBatches.flatMap((b) => b.student_ids)
      );

      const allProfiles = (profilesRes.data as StudentProfile[]) || [];
      const students = allProfiles
        .filter((s) => {
          // If teacher has explicit assigned class_groups, include students in those batches
          if (builtBatches.length > 0) {
            return batchEnrolledStudentIds.has(s.id);
          }

          // Fallback to legacy subject + assigned_classes filter
          const matchesSubject = !s.enrolled_subjects
            ? true
            : Array.isArray(s.enrolled_subjects)
            ? s.enrolled_subjects.includes(teacherSubject)
            : String(s.enrolled_subjects).includes(teacherSubject);
          if (!matchesSubject) return false;

          const studentClass = (s.class_name || '10th').trim();
          return assignedClasses.some((ac) => ac.toLowerCase() === studentClass.toLowerCase());
        })
        .map((s) => ({
          ...s,
          fee_status: paidSet.has(s.id) ? 'PAID' : 'UNPAID',
        }));

      setAssignedStudents(students);

      const totalNum = Number(examTotalMarks) || 100;
      setAttendanceState((prev) => {
        const next: Record<string, 'PRESENT' | 'ABSENT'> = {};
        students.forEach((s) => {
          next[s.id] = prev[s.id] || 'PRESENT';
        });
        return next;
      });

      setMarksInputState((prev) => {
        const next: Record<string, string> = {};
        students.forEach((s) => {
          next[s.id] = prev[s.id] ?? String(Math.round(totalNum * 0.75));
        });
        return next;
      });

      if (testsRes.data) {
        const testRows = testsRes.data as TestResultRow[];
        const trendMap: Record<string, { label: string; type: 'up' | 'down' | 'same' | 'first' }> =
          {};
        students.forEach((s) => {
          const studentTests = testRows.filter((r) => r.student_id === s.id);
          if (studentTests.length === 0) {
            trendMap[s.id] = { label: 'New', type: 'first' };
          } else if (studentTests.length === 1) {
            trendMap[s.id] = { label: 'Baseline', type: 'first' };
          } else {
            const latestPct =
              (studentTests[0].marks_obtained / studentTests[0].total_marks) * 100;
            const prevPct = (studentTests[1].marks_obtained / studentTests[1].total_marks) * 100;
            const diff = Math.round(latestPct - prevPct);
            if (diff > 0) trendMap[s.id] = { label: `+${diff}%`, type: 'up' };
            else if (diff < 0) trendMap[s.id] = { label: `${diff}%`, type: 'down' };
            else trendMap[s.id] = { label: '0%', type: 'same' };
          }
        });
        setStudentsTrendMap(trendMap);
      }
    } catch (err: any) {
      console.error('Teacher load error:', err?.message);
    } finally {
      setRefreshing(false);
    }
  }, [instituteId, currentUser?.id, teacherSubject, assignedClasses, currentMonthKey, examTotalMarks]);

  useEffect(() => {
    fetchStudentsAndStats();
  }, [fetchStudentsAndStats]);

  useEffect(() => {
    fetchLiveMaterials();
  }, [fetchLiveMaterials]);

  const handleToggleChapterLock = async (chap: MaterialRow) => {
    const newStatus = !(chap.is_unlocked ?? true);
    setDbMaterials((prev) =>
      prev.map((item) => (item.id === chap.id ? { ...item, is_unlocked: newStatus } : item))
    );
    setTogglingId(chap.id);
    try {
      const { error } = await supabase
        .from('syllabus_materials')
        .update({ is_unlocked: newStatus })
        .eq('id', chap.id)
        .eq('institute_id', instituteId);
      if (error) throw error;
    } catch (err: any) {
      setDbMaterials((prev) =>
        prev.map((item) => (item.id === chap.id ? { ...item, is_unlocked: !newStatus } : item))
      );
      Alert.alert('Error', err?.message || 'Could not update chapter lock.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleStartEditMaterial = (chap: MaterialRow) => {
    setEditingMaterialId(chap.id);
    setChapterTitle(chap.chapter_title);
    setRawDriveUrl(chap.pdf_url || '');
    setPageCount(chap.page_count || '12 Pages');
    setTargetClass(chap.target_class || assignedBatches[0]?.name || assignedClasses[0] || '10th');
    setActiveModal('notes');
  };

  const handleDeleteMaterial = async (materialId: string, title: string) => {
    setDeletingMaterialId(materialId);
    try {
      const { error } = await supabase
        .from('syllabus_materials')
        .delete()
        .eq('id', materialId)
        .eq('institute_id', instituteId);
      if (error) throw error;
      setDbMaterials((prev) => prev.filter((m) => m.id !== materialId));
      Alert.alert('Deleted', `"${title}" removed.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not delete material.');
    } finally {
      setDeletingMaterialId(null);
    }
  };

  const handlePublishDrivePdf = async () => {
    if (!chapterTitle.trim() || !rawDriveUrl.trim()) {
      Alert.alert('Validation Error', 'Enter both chapter title and PDF link.');
      return;
    }

    setIsPublishingNote(true);
    try {
      const embedUrl = formatGoogleDrivePreviewUrl(rawDriveUrl);

      if (editingMaterialId) {
        const { error } = await supabase
          .from('syllabus_materials')
          .update({
            chapter_title: chapterTitle.trim(),
            page_count: pageCount.trim() || 'Study Notes',
            pdf_url: embedUrl,
            target_class: targetClass,
          })
          .eq('id', editingMaterialId)
          .eq('institute_id', instituteId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('syllabus_materials').insert({
          institute_id: instituteId,
          subject: teacherSubject,
          chapter_title: chapterTitle.trim(),
          page_count: pageCount.trim() || 'Study Notes',
          pdf_url: embedUrl,
          target_class: targetClass,
          is_unlocked: true,
        });
        if (error) throw error;
      }

      await fetchLiveMaterials();
      handleCancelEditMaterial();
      setActiveModal('syllabus');
      Alert.alert('Published', 'Class notes saved to E-Library.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save material.');
    } finally {
      setIsPublishingNote(false);
    }
  };

  const visibleStudents = useMemo(() => {
    if (selectedBatchId === 'ALL') return assignedStudents;
    const batch = assignedBatches.find((b) => b.id === selectedBatchId);
    if (!batch) return assignedStudents;
    const allowedIds = new Set(batch.student_ids);
    return assignedStudents.filter((s) => allowedIds.has(s.id));
  }, [assignedStudents, assignedBatches, selectedBatchId]);

  const toggleAttendance = (id: string) => {
    setAttendanceState((prev) => ({
      ...prev,
      [id]: prev[id] === 'PRESENT' ? 'ABSENT' : 'PRESENT',
    }));
  };

  const markAllPresent = () => {
    const updated: Record<string, 'PRESENT' | 'ABSENT'> = { ...attendanceState };
    visibleStudents.forEach((s) => {
      updated[s.id] = 'PRESENT';
    });
    setAttendanceState(updated);
  };

  const handleSaveAttendance = async () => {
    if (visibleStudents.length === 0) return;
    setIsSavingAttendance(true);
    try {
      const records = visibleStudents.map((s) => ({
        institute_id: instituteId,
        student_id: s.id,
        teacher_id: currentUser?.id || null,
        subject: teacherSubject,
        attendance_date: todayIso,
        status: attendanceState[s.id] || 'PRESENT',
      }));

      const { error } = await supabase
        .from('attendance_records')
        .upsert(records, { onConflict: 'student_id,attendance_date,subject' });

      if (error) throw error;

      for (const st of visibleStudents) {
        const { data: allRecs } = await supabase
          .from('attendance_records')
          .select('status')
          .eq('institute_id', instituteId)
          .eq('student_id', st.id);

        if (allRecs && allRecs.length > 0) {
          const present = allRecs.filter((r) => r.status === 'PRESENT').length;
          const pct = Math.round((present / allRecs.length) * 100);
          await supabase
            .from('profiles')
            .update({ attendance_rate: pct })
            .eq('id', st.id)
            .eq('institute_id', instituteId);
        }
      }

      await fetchStudentsAndStats();
      setActiveModal(null);
      Alert.alert('Saved', `Attendance recorded for ${visibleStudents.length} student(s).`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not save attendance.');
    } finally {
      setIsSavingAttendance(false);
    }
  };

  const handlePublishExamMarks = async () => {
    const totalMax = Number(examTotalMarks) || 100;
    if (visibleStudents.length === 0) {
      Alert.alert('No Students', 'No students in selected batch.');
      return;
    }
    if (!examName.trim() || totalMax <= 0) {
      Alert.alert('Validation Error', 'Enter valid test title and max marks.');
      return;
    }

    setIsPublishingMarks(true);
    try {
      const sortedStudents = [...visibleStudents].sort((a, b) => {
        const scoreA = Number(marksInputState[a.id]) || 0;
        const scoreB = Number(marksInputState[b.id]) || 0;
        return scoreB - scoreA;
      });

      const payload = sortedStudents.map((student, index) => {
        const obtained = Math.min(totalMax, Math.max(0, Number(marksInputState[student.id]) || 0));
        return {
          institute_id: instituteId,
          test_name: examName.trim(),
          subject: teacherSubject,
          total_marks: totalMax,
          marks_obtained: obtained,
          grade: computeGrade(obtained, totalMax),
          rank_in_batch: index + 1,
          test_date: examDate || todayIso,
          student_id: student.id,
          teacher_id: currentUser?.id || null,
        };
      });

      const { error } = await supabase.from('test_results').insert(payload);
      if (error) throw error;

      await fetchStudentsAndStats();
      setActiveModal(null);
      Alert.alert('Published', `Marks for "${examName}" published with auto-ranks!`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not publish marks.');
    } finally {
      setIsPublishingMarks(false);
    }
  };

  const handleToggleStudentFee = async (student: StudentProfile) => {
    const currentlyPaid = paidStudentIdsThisMonth.has(student.id);
    const nextStatus = currentlyPaid ? 'UNPAID' : 'PAID';

    try {
      if (currentlyPaid) {
        const { error } = await supabase
          .from('fee_payments')
          .delete()
          .eq('institute_id', instituteId)
          .eq('student_id', student.id)
          .eq('fee_month', currentMonthKey);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('fee_payments').upsert(
          {
            student_id: student.id,
            institute_id: instituteId,
            fee_month: currentMonthKey,
            amount: Number(student.monthly_fee) || 1500,
            status: 'PAID',
            payment_mode: 'CASH/UPI',
            paid_date: todayIso,
          },
          { onConflict: 'student_id,fee_month' }
        );
        if (error) throw error;
      }

      await supabase
        .from('profiles')
        .update({ fee_status: nextStatus })
        .eq('id', student.id)
        .eq('institute_id', instituteId);

      await fetchStudentsAndStats();
      if (selectedStudentProfile?.id === student.id) {
        setSelectedStudentProfile({ ...selectedStudentProfile, fee_status: nextStatus });
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not toggle fee status.');
    }
  };

  const openFullStudentProfile = async (student: StudentProfile) => {
    setSelectedStudentProfile(student);
    setActiveModal('students');

    const [attRes, examRes] = await Promise.all([
      supabase
        .from('attendance_records')
        .select('attendance_date, status')
        .eq('institute_id', instituteId)
        .eq('student_id', student.id)
        .eq('subject', teacherSubject)
        .order('attendance_date', { ascending: false })
        .limit(15),
      supabase
        .from('test_results')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('student_id', student.id)
        .eq('subject', teacherSubject)
        .order('test_date', { ascending: false }),
    ]);

    if (!attRes.error && attRes.data) {
      const map: Record<string, string> = {};
      attRes.data.forEach((r: any) => {
        map[r.attendance_date] = r.status;
      });
      setStudentAttendanceHistory(map);
    }
    if (!examRes.error && examRes.data) {
      setStudentExamHistory(examRes.data as TestResultRow[]);
    }
  };

  const handleUpdateTeacherPin = async () => {
    if (!/^\d{6}$/.test(newPin.trim())) {
      Alert.alert('Invalid PIN', 'Enter a valid 6-digit numeric PIN.');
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
        p_new_phone: teacherPhone,
        p_new_pin: newPin.trim(),
      });
      if (error) throw error;
      setNewPin('');
      setConfirmPin('');
      await refreshProfile();
      Alert.alert('Updated', 'Login PIN updated successfully!');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update PIN.');
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const cleanFirstName = (name: string) =>
    name.replace(/^(Prof\.|Dr\.|Mr\.|Mrs\.)\s+/i, '').split(' ')[0];

  const unlockedCount = dbMaterials.filter((c) => c.is_unlocked !== false).length;
  const presentCount = visibleStudents.filter((s) => attendanceState[s.id] === 'PRESENT').length;
  const unpaidStudents = assignedStudents.filter((s) => !paidStudentIdsThisMonth.has(s.id));
  const paidCount = assignedStudents.length - unpaidStudents.length;

  const filteredMaterials = dbMaterials.filter((chap) =>
    classFilter === 'ALL'
      ? true
      : (chap.target_class || 'All').toLowerCase() === classFilter.toLowerCase()
  );

  const directoryStudents = visibleStudents.filter((s) => {
    const isPaid = paidStudentIdsThisMonth.has(s.id);
    const matchesFee =
      studentFeeFilter === 'ALL' ||
      (studentFeeFilter === 'PAID' && isPaid) ||
      (studentFeeFilter === 'UNPAID' && !isPaid);
    const q = studentSearchQuery.trim().toLowerCase();
    const matchesSearch =
      !q || s.name.toLowerCase().includes(q) || (s.phone && s.phone.includes(q));
    return matchesFee && matchesSearch;
  });

  const drilldownBatch = useMemo(
    () => assignedBatches.find((b) => b.id === drilldownBatchId) || null,
    [assignedBatches, drilldownBatchId]
  );

  const drilldownBatchStudents = useMemo(() => {
    if (!drilldownBatch) return [];
    const ids = new Set(drilldownBatch.student_ids);
    return assignedStudents.filter((s) => ids.has(s.id));
  }, [drilldownBatch, assignedStudents]);

  const targetOptions = useMemo(() => {
    const names = assignedBatches.map((b) => b.name);
    return Array.from(new Set([...names, ...assignedClasses, 'All']));
  }, [assignedBatches, assignedClasses]);

  const quickCards = [
    {
      id: 'batches',
      title: 'My Assigned Batches',
      subtitle:
        assignedBatches.length > 0
          ? `${assignedBatches.length} ${assignedBatches.length === 1 ? 'batch' : 'batches'} assigned`
          : `${assignedClasses.join(', ')} classes`,
      icon: Layers,
      iconBg: '#f3e8ff',
      iconColor: '#7e22ce',
      cardBg: '#faf5ff',
      borderColor: '#e9d5ff',
      action: () => {
        setDrilldownBatchId(null);
        setActiveModal('batches');
      },
    },
    {
      id: 'syllabus',
      title: 'Chapter Unlocker',
      subtitle: `${unlockedCount}/${dbMaterials.length} Unlocked`,
      icon: BookOpen,
      iconBg: '#dbeafe',
      iconColor: '#2563eb',
      cardBg: '#eff6ff',
      borderColor: '#bfdbfe',
      action: () => setActiveModal('syllabus'),
    },
    {
      id: 'attendance',
      title: 'Mark Attendance',
      subtitle: `${presentCount}/${visibleStudents.length} Present today`,
      icon: CalendarCheck,
      iconBg: '#dcfce7',
      iconColor: '#16a34a',
      cardBg: '#f0fdf4',
      borderColor: '#bbf7d0',
      action: () => setActiveModal('attendance'),
    },
    {
      id: 'students',
      title: 'Student Profiles',
      subtitle: `${assignedStudents.length} Roster • Paid/Unpaid`,
      icon: UserCheck,
      iconBg: '#ccfbf1',
      iconColor: '#0d9488',
      cardBg: '#f0fdfa',
      borderColor: '#99f6e4',
      action: () => {
        setSelectedStudentProfile(null);
        setStudentFeeFilter('ALL');
        setStudentSearchQuery('');
        setActiveModal('students');
      },
    },
    {
      id: 'notes',
      title: 'Upload Class Notes',
      subtitle: `${dbMaterials.length} sheets pushed`,
      icon: Camera,
      iconBg: '#e0e7ff',
      iconColor: '#4f46e5',
      cardBg: '#eef2ff',
      borderColor: '#c7d2fe',
      action: () => {
        handleCancelEditMaterial();
        setActiveModal('notes');
      },
    },
    {
      id: 'marks',
      title: 'Enter Test Marks',
      subtitle: `${examName} (Out of ${examTotalMarks})`,
      icon: Award,
      iconBg: '#fef3c7',
      iconColor: '#d97706',
      cardBg: '#fffbeb',
      borderColor: '#fde68a',
      action: () => setActiveModal('marks'),
    },
    {
      id: 'fees',
      title: `Fee Status (${currentMonthLabel.split(' ')[0]})`,
      subtitle: `${unpaidStudents.length} student(s) pending`,
      icon: AlertCircle,
      iconBg: '#ffe4e6',
      iconColor: '#e11d48',
      cardBg: '#fff1f2',
      borderColor: '#fecdd3',
      action: () => setActiveModal('fees'),
    },
    {
      id: 'profile',
      title: 'Profile & PIN',
      subtitle: 'Account & Change PIN',
      icon: UserIcon,
      iconBg: '#cffafe',
      iconColor: '#0891b2',
      cardBg: '#ecfeff',
      borderColor: '#a5f3fc',
      action: () => setActiveModal('profile'),
    },
  ];

  const bottomPadding = Math.max(insets.bottom, 12);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 88 + bottomPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              fetchStudentsAndStats();
              fetchLiveMaterials();
            }}
          />
        }
      >
        {/* Top Hero Header */}
        <View
          style={[
            styles.heroHeader,
            { paddingTop: Math.max(insets.top, 16) + 12 },
          ]}
        >
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.facultyBadge}>
                <Text style={styles.facultyBadgeText}>FACULTY PORTAL</Text>
              </View>
              <Text style={styles.teacherTitle}>{cleanFirstName(teacherName)} Sir 👨‍🏫</Text>
              <Text style={styles.teacherSub}>
                {teacherSubject} • {currentUser?.institute_name}
              </Text>
            </View>

            <View style={styles.heroActions}>
              <TouchableOpacity onPress={logout} style={styles.roundBtn}>
                <LogOut size={16} color="#ffffff" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setActiveModal('profile')}
                style={styles.avatarBadge}
              >
                <Text style={styles.avatarText}>
                  {cleanFirstName(teacherName).charAt(0).toUpperCase()}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              setDrilldownBatchId(null);
              setActiveModal('batches');
            }}
            style={styles.batchBanner}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.batchBannerLabel}>ASSIGNED BATCHES</Text>
              <Text style={styles.batchBannerValue} numberOfLines={1}>
                {assignedBatches.length > 0
                  ? assignedBatches.map((b) => `${b.name} (${b.student_ids.length})`).join(' • ')
                  : `${teacherSubject} (${assignedClasses.join(' • ')})`}
              </Text>
            </View>
            <View style={styles.studentCountPill}>
              <Text style={styles.studentCountText}>{assignedStudents.length} Students</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Classroom Controls Grid */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeading}>Classroom Controls</Text>
            <Text style={styles.sectionCount}>{assignedStudents.length} Students</Text>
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
                    <Text style={styles.gridTitle}>{card.title}</Text>
                    <Text style={styles.gridSub} numberOfLines={1}>
                      {card.subtitle}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Compact Roster Shortcut Card */}
          <View style={styles.rosterShortcutCard}>
            <View style={styles.rosterShortcutTop}>
              <View>
                <Text style={styles.rosterShortcutTitle}>
                  {assignedBatches.length > 0
                    ? `MY BATCHES (${assignedBatches.length})`
                    : `${teacherSubject.toUpperCase()} BATCH ROSTER`}
                </Text>
                <Text style={styles.rosterShortcutSub}>
                  {paidCount} Paid • {unpaidStudents.length} Unpaid ({currentMonthLabel})
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setSelectedStudentProfile(null);
                  setStudentFeeFilter('ALL');
                  setStudentSearchQuery('');
                  setActiveModal('students');
                }}
                style={styles.viewAllBtn}
              >
                <Text style={styles.viewAllBtnText}>View All ({assignedStudents.length})</Text>
              </TouchableOpacity>
            </View>

            {assignedStudents.slice(0, 3).map((student) => {
              const isPaidThisMonth = paidStudentIdsThisMonth.has(student.id);
              return (
                <TouchableOpacity
                  key={student.id}
                  onPress={() => openFullStudentProfile(student)}
                  style={styles.miniRosterRow}
                >
                  <Text style={styles.miniRosterName}>
                    {student.name} ({student.class_name || '10th'})
                  </Text>
                  <Text
                    style={[
                      styles.miniRosterStatus,
                      isPaidThisMonth ? styles.paidTag : styles.unpaidTag,
                    ]}
                  >
                    {isPaidThisMonth ? 'PAID' : 'UNPAID'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Bottom 5-Tab Bar */}
      <View style={[styles.bottomBar, { paddingBottom: bottomPadding }]}>
        <TouchableOpacity onPress={closeActiveModal} style={styles.bottomTab}>
          <Home size={19} color={!activeModal ? '#059669' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, !activeModal && styles.bottomLabelActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('attendance')} style={styles.bottomTab}>
          <CalendarCheck size={19} color={activeModal === 'attendance' ? '#059669' : '#94a3b8'} />
          <Text
            style={[styles.bottomLabel, activeModal === 'attendance' && styles.bottomLabelActive]}
          >
            Attendance
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('syllabus')} style={styles.bottomTab}>
          <BookOpen size={19} color={activeModal === 'syllabus' ? '#059669' : '#94a3b8'} />
          <Text
            style={[styles.bottomLabel, activeModal === 'syllabus' && styles.bottomLabelActive]}
          >
            Syllabus
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setSelectedStudentProfile(null);
            setActiveModal('students');
          }}
          style={styles.bottomTab}
        >
          <Users size={19} color={activeModal === 'students' ? '#059669' : '#94a3b8'} />
          <Text
            style={[styles.bottomLabel, activeModal === 'students' && styles.bottomLabelActive]}
          >
            Students
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('profile')} style={styles.bottomTab}>
          <UserIcon size={19} color={activeModal === 'profile' ? '#059669' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, activeModal === 'profile' && styles.bottomLabelActive]}>
            Profile
          </Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Sheet Modal */}
      <Modal
        visible={Boolean(activeModal)}
        animationType="slide"
        transparent
        onRequestClose={closeActiveModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: bottomPadding + 10 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeModal === 'batches' &&
                  (drilldownBatch ? drilldownBatch.name : `My Assigned Batches (${assignedBatches.length})`)}
                {activeModal === 'syllabus' && `${teacherSubject} Chapter Unlocker`}
                {activeModal === 'attendance' && "Today's Attendance"}
                {activeModal === 'students' &&
                  (selectedStudentProfile ? 'Student Profile' : 'Student Profiles')}
                {activeModal === 'notes' &&
                  (editingMaterialId ? 'Edit Class Notes' : `Upload ${teacherSubject} Notes`)}
                {activeModal === 'marks' && `Grade & Rank: ${teacherSubject}`}
                {activeModal === 'fees' && `Pending Dues (${currentMonthLabel})`}
                {activeModal === 'profile' && 'Faculty Profile & PIN'}
              </Text>
              <TouchableOpacity onPress={closeActiveModal} style={styles.closeBtn}>
                <X size={16} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              {/* 0. MY ASSIGNED BATCHES */}
              {activeModal === 'batches' && (
                <View style={{ gap: 10 }}>
                  {drilldownBatch ? (
                    <>
                      <View style={styles.infoBanner}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>{drilldownBatch.name}</Text>
                          <Text style={styles.itemSub}>
                            {drilldownBatchStudents.length} Students enrolled
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => setDrilldownBatchId(null)}
                          style={styles.blueSmallBtn}
                        >
                          <Text style={styles.blueSmallBtnText}>← All Batches</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedBatchId(drilldownBatch.id);
                            setActiveModal('attendance');
                          }}
                          style={[styles.emeraldBtn, { flex: 1 }]}
                        >
                          <Text style={styles.primaryBtnText}>Mark Attendance</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            setSelectedBatchId(drilldownBatch.id);
                            setActiveModal('marks');
                          }}
                          style={[styles.purpleBtn, { flex: 1 }]}
                        >
                          <Text style={styles.primaryBtnText}>Enter Marks</Text>
                        </TouchableOpacity>
                      </View>

                      {drilldownBatchStudents.length === 0 ? (
                        <Text style={styles.emptyText}>No students in this batch yet.</Text>
                      ) : (
                        drilldownBatchStudents.map((st) => (
                          <TouchableOpacity
                            key={st.id}
                            onPress={() => openFullStudentProfile(st)}
                            style={styles.listCard}
                          >
                            <View>
                              <Text style={styles.itemTitle}>{st.name}</Text>
                              <Text style={styles.itemSub}>
                                {st.phone} • Attendance: {st.attendance_rate ?? 100}%
                              </Text>
                            </View>
                            <ChevronRight size={16} color="#94a3b8" />
                          </TouchableOpacity>
                        ))
                      )}
                    </>
                  ) : assignedBatches.length === 0 ? (
                    <Text style={styles.emptyText}>
                      No custom batches assigned to you yet. Ask the institute director to assign a batch.
                    </Text>
                  ) : (
                    assignedBatches.map((batch) => (
                      <TouchableOpacity
                        key={batch.id}
                        onPress={() => setDrilldownBatchId(batch.id)}
                        style={styles.listCard}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>{batch.name}</Text>
                          <Text style={styles.itemSub}>
                            {batch.student_ids.length} Students • Tap to open batch
                          </Text>
                        </View>
                        <ChevronRight size={18} color="#7e22ce" />
                      </TouchableOpacity>
                    ))
                  )}
                </View>
              )}

              {/* 1. SYLLABUS UNLOCKER */}
              {activeModal === 'syllabus' && (
                <View style={{ gap: 10 }}>
                  <View style={styles.infoBanner}>
                    <View>
                      <Text style={styles.itemTitle}>
                        {teacherSubject} ({dbMaterials.length} Chapters)
                      </Text>
                      <Text style={styles.itemSub}>
                        Batches:{' '}
                        {assignedBatches.length > 0
                          ? assignedBatches.map((b) => b.name).join(', ')
                          : assignedClasses.join(', ')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        handleCancelEditMaterial();
                        setActiveModal('notes');
                      }}
                      style={styles.blueSmallBtn}
                    >
                      <Text style={styles.blueSmallBtnText}>+ Add PDF</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.chipRow}>
                    {['ALL', ...targetOptions].map((cls) => (
                      <TouchableOpacity
                        key={cls}
                        onPress={() => setClassFilter(cls)}
                        style={[styles.chip, classFilter === cls && styles.chipActive]}
                      >
                        <Text
                          style={[styles.chipText, classFilter === cls && styles.chipTextActive]}
                        >
                          {cls === 'ALL' ? 'All Tabs' : cls === 'All' ? 'General' : cls}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {filteredMaterials.length === 0 ? (
                    <Text style={styles.emptyText}>No notes found for this filter.</Text>
                  ) : (
                    filteredMaterials.map((chap, idx) => {
                      const unlocked = chap.is_unlocked !== false;
                      return (
                        <View key={chap.id} style={styles.listCard}>
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={styles.itemTitle}>
                              Ch {idx + 1}: {chap.chapter_title}
                            </Text>
                            <Text style={styles.itemSub}>
                              {chap.page_count || 'Study Notes'} • {chap.target_class || 'All'}
                            </Text>
                          </View>

                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <TouchableOpacity
                              disabled={togglingId === chap.id}
                              onPress={() => handleToggleChapterLock(chap)}
                              style={[
                                styles.lockPill,
                                unlocked ? styles.unlockedPill : styles.lockedPill,
                              ]}
                            >
                              {unlocked ? (
                                <Unlock size={12} color="#15803d" />
                              ) : (
                                <Lock size={12} color="#b91c1c" />
                              )}
                              <Text
                                style={[
                                  styles.lockPillText,
                                  unlocked ? styles.unlockedText : styles.lockedText,
                                ]}
                              >
                                {unlocked ? 'Unlocked' : 'Locked'}
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              onPress={() => handleStartEditMaterial(chap)}
                              style={styles.iconActionBtn}
                            >
                              <Pencil size={13} color="#2563eb" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              disabled={deletingMaterialId === chap.id}
                              onPress={() => handleDeleteMaterial(chap.id, chap.chapter_title)}
                              style={styles.delActionBtn}
                            >
                              <Trash2 size={13} color="#dc2626" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* 2. ATTENDANCE */}
              {activeModal === 'attendance' && (
                <View style={{ gap: 10 }}>
                  {assignedBatches.length > 0 && (
                    <View style={styles.chipRow}>
                      <TouchableOpacity
                        onPress={() => setSelectedBatchId('ALL')}
                        style={[styles.chip, selectedBatchId === 'ALL' && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selectedBatchId === 'ALL' && styles.chipTextActive,
                          ]}
                        >
                          All Assigned ({assignedStudents.length})
                        </Text>
                      </TouchableOpacity>
                      {assignedBatches.map((b) => (
                        <TouchableOpacity
                          key={b.id}
                          onPress={() => setSelectedBatchId(b.id)}
                          style={[styles.chip, selectedBatchId === b.id && styles.chipActive]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              selectedBatchId === b.id && styles.chipTextActive,
                            ]}
                          >
                            {b.name} ({b.student_ids.length})
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <View style={styles.attSummaryBar}>
                    <View>
                      <Text style={styles.itemTitle}>{todayIso}</Text>
                      <Text style={styles.itemSub}>
                        {presentCount} of {visibleStudents.length} present
                      </Text>
                    </View>
                    <TouchableOpacity onPress={markAllPresent} style={styles.greenSmallBtn}>
                      <Text style={styles.greenSmallBtnText}>All Present</Text>
                    </TouchableOpacity>
                  </View>

                  {visibleStudents.map((s) => {
                    const isPresent = attendanceState[s.id] === 'PRESENT';
                    return (
                      <TouchableOpacity
                        key={s.id}
                        onPress={() => toggleAttendance(s.id)}
                        style={styles.listCard}
                      >
                        <View>
                          <Text style={styles.itemTitle}>
                            {s.name} • {s.class_name || '10th'}
                          </Text>
                          <Text style={styles.itemSub}>Current: {s.attendance_rate ?? 100}%</Text>
                        </View>
                        <View
                          style={[
                            styles.attCircle,
                            { backgroundColor: isPresent ? '#10b981' : '#f43f5e' },
                          ]}
                        >
                          <Text style={styles.attCircleText}>{isPresent ? 'P' : 'A'}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity
                    disabled={isSavingAttendance || visibleStudents.length === 0}
                    onPress={handleSaveAttendance}
                    style={styles.emeraldBtn}
                  >
                    <Text style={styles.primaryBtnText}>
                      {isSavingAttendance ? 'Saving...' : 'Save & Submit Attendance'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* 3. STUDENT PROFILES & 360 VIEW */}
              {activeModal === 'students' && (
                <View style={{ gap: 12 }}>
                  {selectedStudentProfile ? (
                    <View style={{ gap: 12 }}>
                      <View style={styles.studentHeroCard}>
                        <View style={styles.studentHeroTop}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.studentHeroName}>
                              {selectedStudentProfile.name} ({selectedStudentProfile.class_name || '10th'})
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                              <Phone size={12} color="#ccfbf1" />
                              <Text style={styles.studentHeroPhone}>{selectedStudentProfile.phone}</Text>
                            </View>
                          </View>
                          <TouchableOpacity
                            onPress={() => setSelectedStudentProfile(null)}
                            style={styles.backPillBtn}
                          >
                            <Text style={styles.backPillText}>← All Students</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.statGrid3}>
                          <View style={styles.statBox}>
                            <Text style={styles.statBoxLabel}>ATTENDANCE</Text>
                            <Text style={styles.statBoxVal}>
                              {selectedStudentProfile.attendance_rate ?? 100}%
                            </Text>
                          </View>
                          <View style={styles.statBox}>
                            <Text style={styles.statBoxLabel}>MONTHLY FEE</Text>
                            <Text style={styles.statBoxVal}>
                              ₹{(Number(selectedStudentProfile.monthly_fee) || 1500).toLocaleString('en-IN')}
                            </Text>
                          </View>
                          <View style={styles.statBox}>
                            <Text style={styles.statBoxLabel}>STATUS</Text>
                            <Text style={styles.statBoxVal}>
                              {paidStudentIdsThisMonth.has(selectedStudentProfile.id)
                                ? 'PAID'
                                : 'UNPAID'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <TouchableOpacity
                        onPress={() => handleToggleStudentFee(selectedStudentProfile)}
                        style={styles.emeraldBtn}
                      >
                        <Text style={styles.primaryBtnText}>
                          {paidStudentIdsThisMonth.has(selectedStudentProfile.id)
                            ? `✓ Paid for ${currentMonthLabel} (Tap to Revert)`
                            : `Mark ${currentMonthLabel} Fee Paid`}
                        </Text>
                      </TouchableOpacity>

                      <Text style={styles.sectionSubTitle}>Test History ({teacherSubject})</Text>
                      {studentExamHistory.length === 0 ? (
                        <Text style={styles.emptyText}>No test scores recorded yet.</Text>
                      ) : (
                        studentExamHistory.map((t) => (
                          <View key={t.id} style={styles.listCard}>
                            <View>
                              <Text style={styles.itemTitle}>{t.test_name}</Text>
                              <Text style={styles.itemSub}>{t.test_date}</Text>
                            </View>
                            <Text style={styles.itemTitle}>
                              {t.marks_obtained}/{t.total_marks} ({t.grade})
                            </Text>
                          </View>
                        ))
                      )}

                      <Text style={styles.sectionSubTitle}>Recent Attendance Log</Text>
                      {Object.keys(studentAttendanceHistory).length === 0 ? (
                        <Text style={styles.emptyText}>No attendance records yet.</Text>
                      ) : (
                        Object.entries(studentAttendanceHistory).map(([dateStr, st]) => (
                          <View key={dateStr} style={styles.listCard}>
                            <Text style={styles.itemTitle}>{dateStr}</Text>
                            <Text
                              style={[
                                styles.miniRosterStatus,
                                st === 'PRESENT' ? styles.paidTag : styles.unpaidTag,
                              ]}
                            >
                              {st}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  ) : (
                    <View style={{ gap: 10 }}>
                      {assignedBatches.length > 0 && (
                        <View style={styles.chipRow}>
                          <TouchableOpacity
                            onPress={() => setSelectedBatchId('ALL')}
                            style={[styles.chip, selectedBatchId === 'ALL' && styles.chipActive]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                selectedBatchId === 'ALL' && styles.chipTextActive,
                              ]}
                            >
                              All Batches
                            </Text>
                          </TouchableOpacity>
                          {assignedBatches.map((b) => (
                            <TouchableOpacity
                              key={b.id}
                              onPress={() => setSelectedBatchId(b.id)}
                              style={[styles.chip, selectedBatchId === b.id && styles.chipActive]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  selectedBatchId === b.id && styles.chipTextActive,
                                ]}
                              >
                                {b.name}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}

                      <View style={styles.chipRow}>
                        {(['ALL', 'PAID', 'UNPAID'] as const).map((f) => (
                          <TouchableOpacity
                            key={f}
                            onPress={() => setStudentFeeFilter(f)}
                            style={[styles.chip, studentFeeFilter === f && styles.chipActive]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                studentFeeFilter === f && styles.chipTextActive,
                              ]}
                            >
                              {f === 'ALL'
                                ? `All (${visibleStudents.length})`
                                : f === 'PAID'
                                ? `Paid (${paidCount})`
                                : `Unpaid (${unpaidStudents.length})`}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      <TextInput
                        value={studentSearchQuery}
                        onChangeText={setStudentSearchQuery}
                        placeholder="Search student name or phone..."
                        style={styles.input}
                      />

                      {directoryStudents.map((s) => {
                        const trend = studentsTrendMap[s.id];
                        const isPaid = paidStudentIdsThisMonth.has(s.id);
                        return (
                          <TouchableOpacity
                            key={s.id}
                            onPress={() => openFullStudentProfile(s)}
                            style={styles.listCard}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.itemTitle}>
                                {s.name} • {s.class_name || '10th'}{' '}
                                {trend ? `(${trend.label})` : ''}
                              </Text>
                              <Text style={styles.itemSub}>
                                {s.phone} • Attendance: {s.attendance_rate ?? 100}%
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.miniRosterStatus,
                                isPaid ? styles.paidTag : styles.unpaidTag,
                              ]}
                            >
                              {isPaid ? 'PAID' : 'UNPAID'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {/* 4. UPLOAD NOTES */}
              {activeModal === 'notes' && (
                <View style={{ gap: 10 }}>
                  {editingMaterialId && (
                    <TouchableOpacity
                      onPress={() => {
                        handleCancelEditMaterial();
                        setActiveModal('syllabus');
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <XCircle size={14} color="#4f46e5" />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#4f46e5' }}>
                        Cancel Edit
                      </Text>
                    </TouchableOpacity>
                  )}

                  <Text style={styles.miniLabel}>Target Batch / Class</Text>
                  <View style={styles.chipRow}>
                    {targetOptions.map((cls) => (
                      <TouchableOpacity
                        key={cls}
                        onPress={() => setTargetClass(cls)}
                        style={[styles.chip, targetClass === cls && styles.chipActive]}
                      >
                        <Text
                          style={[styles.chipText, targetClass === cls && styles.chipTextActive]}
                        >
                          {cls === 'All' ? 'All Classes' : cls}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TextInput
                    value={chapterTitle}
                    onChangeText={setChapterTitle}
                    placeholder="Chapter Title (e.g. Ch 3: Trigonometry)"
                    style={styles.input}
                  />
                  <TextInput
                    value={rawDriveUrl}
                    onChangeText={setRawDriveUrl}
                    placeholder="Google Drive PDF Share Link"
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <TextInput
                    value={pageCount}
                    onChangeText={setPageCount}
                    placeholder="Page Count (e.g. 14 Pages)"
                    style={styles.input}
                  />

                  <TouchableOpacity
                    disabled={isPublishingNote}
                    onPress={handlePublishDrivePdf}
                    style={styles.indigoBtn}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <UploadCloud size={16} color="#ffffff" />
                      <Text style={styles.primaryBtnText}>
                        {isPublishingNote
                          ? 'Saving...'
                          : editingMaterialId
                          ? 'Update Notes'
                          : 'Publish Notes'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              {/* 5. ENTER TEST MARKS */}
              {activeModal === 'marks' && (
                <View style={{ gap: 10 }}>
                  {assignedBatches.length > 0 && (
                    <View style={styles.chipRow}>
                      <TouchableOpacity
                        onPress={() => setSelectedBatchId('ALL')}
                        style={[styles.chip, selectedBatchId === 'ALL' && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selectedBatchId === 'ALL' && styles.chipTextActive,
                          ]}
                        >
                          All Assigned
                        </Text>
                      </TouchableOpacity>
                      {assignedBatches.map((b) => (
                        <TouchableOpacity
                          key={b.id}
                          onPress={() => setSelectedBatchId(b.id)}
                          style={[styles.chip, selectedBatchId === b.id && styles.chipActive]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              selectedBatchId === b.id && styles.chipTextActive,
                            ]}
                          >
                            {b.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <TextInput
                    value={examName}
                    onChangeText={setExamName}
                    placeholder="Test Name (e.g. Periodic Test 1)"
                    style={styles.input}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={examTotalMarks}
                      onChangeText={(v) => setExamTotalMarks(v.replace(/\D/g, ''))}
                      placeholder="Max Marks"
                      keyboardType="number-pad"
                      style={[styles.input, { flex: 1 }]}
                    />
                    <TextInput
                      value={examDate}
                      onChangeText={setExamDate}
                      placeholder="YYYY-MM-DD"
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>

                  {visibleStudents.map((s) => {
                    const score = Number(marksInputState[s.id]) || 0;
                    const max = Number(examTotalMarks) || 100;
                    const grade = computeGrade(score, max);
                    return (
                      <View key={s.id} style={styles.listCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>
                            {s.name} ({s.class_name || '10th'})
                          </Text>
                          <Text style={styles.itemSub}>Grade: {grade}</Text>
                        </View>
                        <TextInput
                          value={marksInputState[s.id] ?? ''}
                          onChangeText={(v) =>
                            setMarksInputState({
                              ...marksInputState,
                              [s.id]: v.replace(/\D/g, ''),
                            })
                          }
                          keyboardType="number-pad"
                          style={styles.marksBox}
                        />
                      </View>
                    );
                  })}

                  <TouchableOpacity
                    disabled={isPublishingMarks || visibleStudents.length === 0}
                    onPress={handlePublishExamMarks}
                    style={styles.purpleBtn}
                  >
                    <Text style={styles.primaryBtnText}>
                      {isPublishingMarks ? 'Publishing...' : 'Publish & Compute Ranks'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* 6. FEES PENDING */}
              {activeModal === 'fees' && (
                <View style={{ gap: 10 }}>
                  <Text style={styles.itemSub}>
                    Students with pending dues for {currentMonthLabel}:
                  </Text>
                  {unpaidStudents.length === 0 ? (
                    <Text style={styles.emptyText}>
                      All students have cleared their {currentMonthLabel} fees!
                    </Text>
                  ) : (
                    unpaidStudents.map((s) => (
                      <View key={s.id} style={styles.listCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>
                            {s.name} ({s.class_name || '10th'})
                          </Text>
                          <Text style={[styles.itemSub, { color: '#e11d48', fontWeight: '700' }]}>
                            Fee Overdue: ₹{(Number(s.monthly_fee) || 1500).toLocaleString('en-IN')}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => handleToggleStudentFee(s)}
                          style={styles.greenSmallBtn}
                        >
                          <Text style={styles.greenSmallBtnText}>Mark Paid</Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* 7. PROFILE & PIN */}
              {activeModal === 'profile' && (
                <View style={{ gap: 14 }}>
                  <View style={styles.profileCard}>
                    <Text style={styles.itemTitle}>{teacherName}</Text>
                    <Text style={styles.itemSub}>Phone: {teacherPhone}</Text>
                    <Text style={styles.itemSub}>
                      Subject: {teacherSubject} • Batches:{' '}
                      {assignedBatches.length > 0
                        ? assignedBatches.map((b) => b.name).join(', ')
                        : assignedClasses.join(', ')}
                    </Text>
                  </View>

                  <View style={styles.formBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={styles.sectionSubTitle}>Change Login PIN (6 Digits)</Text>
                      <KeyRound size={15} color="#0d9488" />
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
                      disabled={isUpdatingPin}
                      onPress={handleUpdateTeacherPin}
                      style={styles.emeraldBtn}
                    >
                      <Text style={styles.primaryBtnText}>
                        {isUpdatingPin ? 'Updating PIN...' : 'Update Login PIN'}
                      </Text>
                    </TouchableOpacity>
                  </View>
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
  heroHeader: {
    backgroundColor: '#047857',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  facultyBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  facultyBadgeText: { color: '#ffffff', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  teacherTitle: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  teacherSub: { color: '#ccfbf1', fontSize: 12, fontWeight: '600', marginTop: 3 },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  batchBanner: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  batchBannerLabel: { color: '#a7f3d0', fontSize: 10, fontWeight: '800' },
  batchBannerValue: { color: '#ffffff', fontSize: 12, fontWeight: '700', marginTop: 2 },
  studentCountPill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  studentCountText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },
  section: { padding: 18 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeading: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  sectionCount: { fontSize: 12, fontWeight: '700', color: '#059669' },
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
  gridTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginTop: 8 },
  gridSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  rosterShortcutCard: {
    marginTop: 16,
    backgroundColor: '#f1f5f9',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  rosterShortcutTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  rosterShortcutTitle: { fontSize: 11, fontWeight: '800', color: '#0f172a' },
  rosterShortcutSub: { fontSize: 10, color: '#64748b', marginTop: 2 },
  viewAllBtn: {
    backgroundColor: '#0d9488',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  viewAllBtnText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },
  miniRosterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 10,
    borderRadius: 12,
  },
  miniRosterName: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  miniRosterStatus: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  paidTag: { backgroundColor: '#dcfce7', color: '#15803d' },
  unpaidTag: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  bottomBar: {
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
  bottomTab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  bottomLabel: { fontSize: 10, fontWeight: '600', color: '#94a3b8' },
  bottomLabelActive: { color: '#059669', fontWeight: '800' },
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
  infoBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    padding: 12,
    borderRadius: 14,
  },
  blueSmallBtn: { backgroundColor: '#2563eb', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  blueSmallBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  greenSmallBtn: { backgroundColor: '#059669', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  greenSmallBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  listCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  unlockedPill: { backgroundColor: '#dcfce7' },
  lockedPill: { backgroundColor: '#fee2e2' },
  lockPillText: { fontSize: 10, fontWeight: '800' },
  unlockedText: { color: '#15803d' },
  lockedText: { color: '#b91c1c' },
  iconActionBtn: { padding: 6, backgroundColor: '#eff6ff', borderRadius: 8 },
  delActionBtn: { padding: 6, backgroundColor: '#fef2f2', borderRadius: 8 },
  attSummaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    padding: 12,
    borderRadius: 14,
  },
  attCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attCircleText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  emeraldBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  indigoBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  purpleBtn: {
    backgroundColor: '#7e22ce',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  studentHeroCard: {
    backgroundColor: '#0f766e',
    borderRadius: 18,
    padding: 14,
  },
  studentHeroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  studentHeroName: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  studentHeroPhone: { color: '#ccfbf1', fontSize: 12 },
  backPillBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  backPillText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },
  statGrid3: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
  },
  statBoxLabel: { color: '#ccfbf1', fontSize: 9, fontWeight: '800' },
  statBoxVal: { color: '#ffffff', fontSize: 13, fontWeight: '800', marginTop: 2 },
  sectionSubTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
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
  marksBox: {
    width: 64,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingVertical: 6,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  profileCard: { backgroundColor: '#f8fafc', padding: 14, borderRadius: 14, gap: 4 },
  formBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center', paddingVertical: 14 },
});