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
  Linking,
} from 'react-native';
import {
  User as UserIcon,
  CalendarCheck,
  BookOpen,
  DollarSign,
  Award,
  ChevronRight,
  LogOut,
  X,
  CheckCircle2,
  AlertCircle,
  Home,
  Calendar,
  Clock,
  Lock,
  Eye,
  FileText,
  Receipt,
  KeyRound,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';

type ActiveModal = 'profile' | 'attendance' | 'assignment' | 'fees' | 'results' | 'library' | null;

interface MaterialItem {
  id: string;
  subject: string;
  chapter_title: string;
  page_count?: string;
  pdf_url?: string;
  target_class?: string;
  is_unlocked?: boolean;
}

interface TestResultItem {
  id: string;
  test_name: string;
  subject: string;
  total_marks: number;
  marks_obtained: number;
  grade: string;
  rank_in_batch?: number;
  test_date: string;
}

interface FeePaymentItem {
  id: string;
  student_id: string;
  institute_id?: string;
  fee_month: string;
  amount: number;
  status: string;
  paid_date?: string;
  created_at?: string;
}

interface AttendanceLogItem {
  id: string;
  subject: string;
  attendance_date: string;
  status: 'PRESENT' | 'ABSENT';
}

interface NoticeItem {
  id: string;
  title: string;
  message: string;
  priority?: string;
  created_at?: string;
}

const getPerformanceBadge = (obtained: number, total: number) => {
  if (total <= 0) return null;
  const pct = Math.round((obtained / total) * 100);
  if (pct >= 90) return { tier: '1st Tier', medal: '🥇', bg: '#fef3c7', color: '#92400e' };
  if (pct >= 80) return { tier: '2nd Tier', medal: '🥈', bg: '#e2e8f0', color: '#1e293b' };
  if (pct >= 70) return { tier: '3rd Tier', medal: '🥉', bg: '#ffedd5', color: '#9a3412' };
  return null;
};

const computeScoreTrend = (
  currentIndex: number,
  allResults: TestResultItem[]
): { label: string; type: 'up' | 'down' | 'same' | 'first' } => {
  const current = allResults[currentIndex];
  if (!current || current.total_marks <= 0) return { label: 'Baseline', type: 'first' };

  const currentPct = (current.marks_obtained / current.total_marks) * 100;
  const previous = allResults.slice(currentIndex + 1).find((r) => r.subject === current.subject);

  if (!previous || previous.total_marks <= 0) {
    return { label: 'Baseline', type: 'first' };
  }

  const prevPct = (previous.marks_obtained / previous.total_marks) * 100;
  const diff = Math.round(currentPct - prevPct);

  if (diff > 0) return { label: `▲ +${diff}%`, type: 'up' };
  if (diff < 0) return { label: `▼ ${diff}%`, type: 'down' };
  return { label: '▬ Stable', type: 'same' };
};

export const StudentDashboardScreen: React.FC = () => {
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Change PIN States
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [isUpdatingPin, setIsUpdatingPin] = useState<boolean>(false);

  const enrolledSubjects: string[] = useMemo(
    () =>
      currentUser?.enrolled_subjects && currentUser.enrolled_subjects.length > 0
        ? currentUser.enrolled_subjects
        : ['Mathematics'],
    [currentUser?.enrolled_subjects]
  );

  const studentClass = (currentUser?.class_name || '').toString().trim();
  const [selectedSubject, setSelectedSubject] = useState<string>(enrolledSubjects[0] || 'Mathematics');

  const [dbMaterials, setDbMaterials] = useState<MaterialItem[]>([]);
  const [isLoadingMaterials, setIsLoadingMaterials] = useState<boolean>(false);

  const [liveTestResults, setLiveTestResults] = useState<TestResultItem[]>([]);
  const [isLoadingResults, setIsLoadingResults] = useState<boolean>(false);

  const [feeHistory, setFeeHistory] = useState<FeePaymentItem[]>([]);
  const [isLoadingFees, setIsLoadingFees] = useState<boolean>(true);

  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLogItem[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthDisplay = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  const studentName = currentUser?.name || 'Student';
  const studentPhone = currentUser?.phone || '';
  const monthlyFeeAmount = Number(currentUser?.monthly_fee) || 1500;
  const attendanceRate = currentUser?.attendance_rate ?? 100;

  const fallbackFeeStatus = currentUser?.fee_status || 'UNPAID';
  const isPaid = isLoadingFees
    ? fallbackFeeStatus === 'PAID'
    : feeHistory.some((f) => f.fee_month === currentMonthKey && f.status === 'PAID') ||
      fallbackFeeStatus === 'PAID';

  useEffect(() => {
    if (enrolledSubjects.length > 0 && !enrolledSubjects.includes(selectedSubject)) {
      setSelectedSubject(enrolledSubjects[0]);
    }
  }, [enrolledSubjects, selectedSubject]);

  const closeActiveModal = () => {
    setActiveModal(null);
    setNewPin('');
    setConfirmPin('');
  };

  const fetchMyFeeHistory = useCallback(async () => {
    if (!currentUser?.id || !instituteId) return;
    setIsLoadingFees(true);
    try {
      const { data, error } = await supabase
        .from('fee_payments')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('student_id', currentUser.id)
        .order('fee_month', { ascending: false });

      if (!error && data) {
        setFeeHistory(data as FeePaymentItem[]);
      }
    } catch (err: any) {
      console.error('Error fetching student fee history:', err?.message);
    } finally {
      setIsLoadingFees(false);
    }
  }, [currentUser?.id, instituteId]);

  const fetchSubjectMaterials = useCallback(async () => {
    if (!selectedSubject || !instituteId) return;
    setIsLoadingMaterials(true);
    try {
      const { data, error } = await supabase
        .from('syllabus_materials')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('subject', selectedSubject)
        .order('created_at', { ascending: true });

      if (!error && data) {
        const filtered = studentClass
          ? (data as MaterialItem[]).filter((m) => {
              const matClass = (m.target_class || 'All').trim().toLowerCase();
              return matClass === 'all' || matClass === studentClass.toLowerCase();
            })
          : (data as MaterialItem[]);
        setDbMaterials(filtered);
      } else {
        setDbMaterials([]);
      }
    } catch (err: any) {
      console.error('Error fetching materials:', err?.message);
    } finally {
      setIsLoadingMaterials(false);
    }
  }, [selectedSubject, studentClass, instituteId]);

  const fetchStudentTestResults = useCallback(async () => {
    if (!currentUser?.id || !instituteId) return;
    setIsLoadingResults(true);
    try {
      const { data, error } = await supabase
        .from('test_results')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('student_id', currentUser.id)
        .order('test_date', { ascending: false });

      if (!error && data) {
        setLiveTestResults(data as TestResultItem[]);
      }
    } catch (err: any) {
      console.error('Error fetching student test results:', err?.message);
    } finally {
      setIsLoadingResults(false);
    }
  }, [currentUser?.id, instituteId]);

  const fetchAttendanceAndNotices = useCallback(async () => {
    if (!currentUser?.id || !instituteId) return;
    const [{ data: attData }, { data: noticeData }] = await Promise.all([
      supabase
        .from('attendance_records')
        .select('id, subject, attendance_date, status')
        .eq('institute_id', instituteId)
        .eq('student_id', currentUser.id)
        .order('attendance_date', { ascending: false })
        .limit(20),
      supabase
        .from('notices')
        .select('id, title, message, priority, created_at')
        .eq('institute_id', instituteId)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    if (attData) setAttendanceLogs(attData as AttendanceLogItem[]);
    if (noticeData) setNotices(noticeData as NoticeItem[]);
  }, [currentUser?.id, instituteId]);

  const loadAllStudentData = useCallback(async () => {
    if (!currentUser?.id || !instituteId) return;
    setRefreshing(true);
    await refreshProfile();
    await Promise.all([
      fetchMyFeeHistory(),
      fetchSubjectMaterials(),
      fetchStudentTestResults(),
      fetchAttendanceAndNotices(),
    ]);
    setRefreshing(false);
  }, [
    currentUser?.id,
    instituteId,
    refreshProfile,
    fetchMyFeeHistory,
    fetchSubjectMaterials,
    fetchStudentTestResults,
    fetchAttendanceAndNotices,
  ]);

  useEffect(() => {
    loadAllStudentData();
  }, [currentUser?.id, instituteId]);

  useEffect(() => {
    fetchSubjectMaterials();
  }, [fetchSubjectMaterials]);

  const handleUpdateStudentPin = async () => {
    if (!/^\d{6}$/.test(newPin.trim())) {
      Alert.alert('Invalid PIN', 'Please enter a valid 6-digit numeric PIN.');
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
        p_new_phone: studentPhone,
        p_new_pin: newPin.trim(),
      });
      if (error) throw error;
      setNewPin('');
      setConfirmPin('');
      Alert.alert('Updated', 'Login PIN updated successfully!');
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update PIN.');
    } finally {
      setIsUpdatingPin(false);
    }
  };

  const handleOpenMaterial = async (item: MaterialItem) => {
    if (!item.pdf_url) {
      Alert.alert('Study Material', `${item.chapter_title} (${item.subject}) — No external link attached.`);
      return;
    }
    const supported = await Linking.canOpenURL(item.pdf_url);
    if (supported) {
      await Linking.openURL(item.pdf_url);
    } else {
      Alert.alert('Link', item.pdf_url);
    }
  };

  const unlockedByTeacher = dbMaterials.filter((m) => m.is_unlocked !== false);
  const unlockedChaptersCount = isPaid ? unlockedByTeacher.length : 0;

  const assignments = [
    {
      id: 1,
      title: 'Calculus Problem Set 4',
      subject: 'Mathematics',
      dueDate: 'Tomorrow, 5:00 PM',
      status: 'Pending',
    },
    {
      id: 2,
      title: 'Optics Lab Report',
      subject: 'Physics',
      dueDate: '22 Sep 2026',
      status: 'Submitted',
    },
    {
      id: 3,
      title: 'Organic Reaction Mechanism',
      subject: 'Chemistry',
      dueDate: '24 Sep 2026',
      status: 'Pending',
    },
  ];

  const quickCards = [
    {
      id: 'library',
      title: 'E-Library',
      subtitle: `${unlockedChaptersCount}/${dbMaterials.length} Chapters Available`,
      icon: BookOpen,
      iconBg: '#dbeafe',
      iconColor: '#2563eb',
      cardBg: '#eff6ff',
      borderColor: '#bfdbfe',
      action: () => setActiveModal('library'),
    },
    {
      id: 'attendance',
      title: 'Attendance',
      subtitle: `${attendanceRate}% Current Rate`,
      icon: CalendarCheck,
      iconBg: '#dcfce7',
      iconColor: '#16a34a',
      cardBg: '#f0fdf4',
      borderColor: '#bbf7d0',
      action: () => setActiveModal('attendance'),
    },
    {
      id: 'fees',
      title: 'Fees Details',
      subtitle: isPaid ? 'Current Month Paid' : 'Payment Overdue',
      icon: DollarSign,
      iconBg: '#ccfbf1',
      iconColor: '#0d9488',
      cardBg: '#f0fdfa',
      borderColor: '#99f6e4',
      action: () => setActiveModal('fees'),
    },
    {
      id: 'assignment',
      title: 'Assignments',
      subtitle: 'Homework & Tasks',
      icon: FileText,
      iconBg: '#fef3c7',
      iconColor: '#d97706',
      cardBg: '#fffbeb',
      borderColor: '#fde68a',
      action: () => setActiveModal('assignment'),
    },
    {
      id: 'results',
      title: 'Test Results',
      subtitle:
        liveTestResults.length > 0
          ? `${liveTestResults.length} Reports Published`
          : 'Scores & Rankings',
      icon: Award,
      iconBg: '#f3e8ff',
      iconColor: '#9333ea',
      cardBg: '#faf5ff',
      borderColor: '#e9d5ff',
      action: () => setActiveModal('results'),
    },
    {
      id: 'profile',
      title: 'Profile & PIN',
      subtitle: studentClass ? `${studentClass} Class • Security` : 'Profile & Change PIN',
      icon: UserIcon,
      iconBg: '#e0e7ff',
      iconColor: '#4f46e5',
      cardBg: '#eef2ff',
      borderColor: '#c7d2fe',
      action: () => setActiveModal('profile'),
    },
  ];

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadAllStudentData} />}
      >
        {/* Top Hero Header */}
        <View style={styles.heroHeader}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.portalBadgeRow}>
                <Text style={styles.portalLabel}>STUDENT PORTAL</Text>
                {studentClass ? (
                  <View style={styles.classPill}>
                    <Text style={styles.classPillText}>{studentClass} Class</Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.greetingText}>Hello, {studentName.split(' ')[0]} 👋</Text>

              <View style={styles.subjectPillsRow}>
                {enrolledSubjects.map((sub) => (
                  <View key={sub} style={styles.subjectPill}>
                    <Text style={styles.subjectPillText}>{sub}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.heroActions}>
              <TouchableOpacity onPress={logout} style={styles.roundIconBtn}>
                <LogOut size={16} color="#ffffff" />
              </TouchableOpacity>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{studentName.charAt(0).toUpperCase()}</Text>
              </View>
            </View>
          </View>

          {/* Enrolled Summary & Fee Status Strip */}
          <View style={styles.summaryStrip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryStripLabel}>
                {studentClass ? `${studentClass} • Enrolled Subject(s)` : 'Enrolled Subject(s)'}
              </Text>
              <Text style={styles.summaryStripValue}>{enrolledSubjects.join(' • ')}</Text>
            </View>
            <View
              style={[
                styles.feeStatusPill,
                isPaid ? styles.feeClearedPill : styles.feeDuePill,
              ]}
            >
              <Text
                style={[
                  styles.feeStatusPillText,
                  isPaid ? styles.feeClearedText : styles.feeDueText,
                ]}
              >
                {isPaid ? 'FEES CLEARED' : 'FEE DUE'}
              </Text>
            </View>
          </View>
        </View>

        {/* Latest Notice Strip if any */}
        {notices.length > 0 && (
          <View style={styles.noticeStrip}>
            <Text style={styles.noticeStripTitle}>📢 {notices[0].title}</Text>
            <Text style={styles.noticeStripBody} numberOfLines={2}>
              {notices[0].message}
            </Text>
          </View>
        )}

        {/* Quick Access Grid */}
        <View style={styles.quickSection}>
          <View style={styles.quickHeaderRow}>
            <Text style={styles.quickHeading}>Quick Access</Text>
            <Text style={styles.courseCountText}>{enrolledSubjects.length} Subject Course</Text>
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
        </View>
      </ScrollView>

      {/* Bottom 4-Tab Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity onPress={closeActiveModal} style={styles.bottomTab}>
          <Home size={20} color={!activeModal ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, !activeModal && styles.bottomLabelActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('library')} style={styles.bottomTab}>
          <BookOpen size={20} color={activeModal === 'library' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, activeModal === 'library' && styles.bottomLabelActive]}>
            Library
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('attendance')} style={styles.bottomTab}>
          <Calendar size={20} color={activeModal === 'attendance' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, activeModal === 'attendance' && styles.bottomLabelActive]}>
            Schedule
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveModal('profile')} style={styles.bottomTab}>
          <UserIcon size={20} color={activeModal === 'profile' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, activeModal === 'profile' && styles.bottomLabelActive]}>
            Profile
          </Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Sheet Modal */}
      <Modal visible={Boolean(activeModal)} animationType="slide" transparent onRequestClose={closeActiveModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeModal === 'library' && 'Syllabus & E-Library'}
                {activeModal === 'fees' && 'Fees Status & History'}
                {activeModal === 'profile' && 'Student Profile & PIN'}
                {activeModal === 'attendance' && 'Daily Attendance'}
                {activeModal === 'assignment' && 'Assigned Homework'}
                {activeModal === 'results' && 'Academic Performance & Rankings'}
              </Text>
              <TouchableOpacity onPress={closeActiveModal} style={styles.closeBtn}>
                <X size={16} color="#475569" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
              {/* 1. E-LIBRARY */}
              {activeModal === 'library' && (
                <View style={{ gap: 12 }}>
                  <View style={styles.subjectSwitchRow}>
                    {enrolledSubjects.map((sub) => (
                      <TouchableOpacity
                        key={sub}
                        onPress={() => setSelectedSubject(sub)}
                        style={[
                          styles.subjectSwitchBtn,
                          selectedSubject === sub && styles.subjectSwitchBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.subjectSwitchText,
                            selectedSubject === sub && styles.subjectSwitchTextActive,
                          ]}
                        >
                          {sub}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {isLoadingMaterials ? (
                    <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 20 }} />
                  ) : dbMaterials.length === 0 ? (
                    <Text style={styles.emptyMsg}>
                      No chapters or notes published for {selectedSubject} yet.
                    </Text>
                  ) : (
                    dbMaterials.map((chap, idx) => {
                      const isTeacherUnlocked = chap.is_unlocked !== false;
                      const canRead = isPaid && isTeacherUnlocked;
                      return (
                        <View key={chap.id} style={styles.listCard}>
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={styles.itemTitle}>
                              Ch {idx + 1}: {chap.chapter_title}
                            </Text>
                            <Text style={styles.itemSub}>
                              {chap.page_count || 'Study Notes'} •{' '}
                              {!isTeacherUnlocked
                                ? 'Locked by Teacher'
                                : !isPaid
                                ? 'Locked (Payment pending)'
                                : 'Ready for study'}
                            </Text>
                          </View>

                          {canRead ? (
                            <TouchableOpacity
                              onPress={() => handleOpenMaterial(chap)}
                              style={styles.readBtn}
                            >
                              <Eye size={13} color="#ffffff" />
                              <Text style={styles.readBtnText}>Read</Text>
                            </TouchableOpacity>
                          ) : (
                            <View style={styles.lockedBadge}>
                              <Lock size={12} color="#64748b" />
                              <Text style={styles.lockedText}>Locked</Text>
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* 2. PROFILE & CHANGE PIN */}
              {activeModal === 'profile' && (
                <View style={{ gap: 14 }}>
                  <View style={styles.profileCard}>
                    <View style={styles.profileAvatar}>
                      <Text style={styles.profileAvatarText}>
                        {studentName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle}>
                        {studentName} {studentClass ? `(${studentClass})` : ''}
                      </Text>
                      <Text style={styles.itemSub}>Phone: {studentPhone}</Text>
                      <Text style={styles.itemSub}>
                        Subjects: {enrolledSubjects.join(', ')} • ₹
                        {monthlyFeeAmount.toLocaleString('en-IN')}/mo
                      </Text>
                    </View>
                  </View>

                  <View style={styles.formBox}>
                    <View style={styles.formHeader}>
                      <Text style={styles.formTitle}>Change Login PIN (6 Digits)</Text>
                      <KeyRound size={15} color="#4f46e5" />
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
                      onPress={handleUpdateStudentPin}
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

              {/* 3. ATTENDANCE */}
              {activeModal === 'attendance' && (
                <View style={{ gap: 12 }}>
                  <View style={styles.attBanner}>
                    <View>
                      <Text style={styles.attBannerLabel}>OVERALL RECORD</Text>
                      <Text style={styles.attBannerPct}>{attendanceRate}%</Text>
                    </View>
                    <CheckCircle2 size={32} color="#16a34a" />
                  </View>

                  {attendanceLogs.length === 0 ? (
                    <Text style={styles.emptyMsg}>No daily attendance entries recorded yet.</Text>
                  ) : (
                    attendanceLogs.map((log) => (
                      <View key={log.id} style={styles.listCard}>
                        <View>
                          <Text style={styles.itemTitle}>{log.subject}</Text>
                          <Text style={styles.itemSub}>{log.attendance_date}</Text>
                        </View>
                        <Text
                          style={[
                            styles.attStatusTag,
                            log.status === 'PRESENT' ? styles.presentTag : styles.absentTag,
                          ]}
                        >
                          {log.status}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* 4. ASSIGNMENTS */}
              {activeModal === 'assignment' && (
                <View style={{ gap: 10 }}>
                  {assignments
                    .filter((item) => enrolledSubjects.includes(item.subject))
                    .map((item) => (
                      <View key={item.id} style={styles.listCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemSub}>{item.subject}</Text>
                          <Text style={styles.itemTitle}>{item.title}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                            <Clock size={12} color="#94a3b8" />
                            <Text style={styles.itemSub}>Due: {item.dueDate}</Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.attStatusTag,
                            item.status === 'Submitted' ? styles.presentTag : styles.pendingTag,
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>
                    ))}
                </View>
              )}

              {/* 5. FEES STATUS & RECEIPT HISTORY */}
              {activeModal === 'fees' && (
                <View style={{ gap: 12 }}>
                  <View style={[styles.feeCardBanner, isPaid ? styles.feeCardPaid : styles.feeCardDue]}>
                    <View>
                      <Text style={styles.itemSub}>{currentMonthDisplay} Status</Text>
                      <Text style={[styles.feeCardTitle, isPaid ? styles.paidColor : styles.dueColor]}>
                        {isPaid ? 'PAID ✓' : 'UNPAID (Pending Due)'}
                      </Text>
                    </View>
                    {isPaid ? (
                      <CheckCircle2 size={28} color="#16a34a" />
                    ) : (
                      <AlertCircle size={28} color="#e11d48" />
                    )}
                  </View>

                  <View style={styles.formHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Receipt size={14} color="#059669" />
                      <Text style={styles.formTitle}>Payment Receipt History</Text>
                    </View>
                    <Text style={styles.itemSub}>{feeHistory.length} Receipt(s)</Text>
                  </View>

                  {isLoadingFees ? (
                    <ActivityIndicator size="small" color="#2563eb" />
                  ) : feeHistory.length === 0 ? (
                    <Text style={styles.emptyMsg}>No fee receipts recorded yet.</Text>
                  ) : (
                    feeHistory.map((item) => (
                      <View key={item.id} style={styles.listCard}>
                        <View>
                          <Text style={styles.itemTitle}>{item.fee_month}</Text>
                          <Text style={styles.itemSub}>
                            {item.paid_date ? `Paid on ${item.paid_date}` : 'Fee Receipt'}
                          </Text>
                        </View>
                        <Text style={styles.receiptPill}>
                          ₹{Number(item.amount).toLocaleString('en-IN')} PAID
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* 6. RESULTS */}
              {activeModal === 'results' && (
                <View style={{ gap: 10 }}>
                  {isLoadingResults ? (
                    <ActivityIndicator size="small" color="#9333ea" />
                  ) : liveTestResults.length === 0 ? (
                    <Text style={styles.emptyMsg}>No test reports published yet.</Text>
                  ) : (
                    liveTestResults.map((res, index) => {
                      const badge = getPerformanceBadge(res.marks_obtained, res.total_marks);
                      const trend = computeScoreTrend(index, liveTestResults);
                      const pct =
                        res.total_marks > 0
                          ? Math.round((res.marks_obtained / res.total_marks) * 100)
                          : 0;

                      return (
                        <View key={res.id} style={styles.resultCard}>
                          <View style={styles.resultTopRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.itemTitle}>
                                {res.test_name} • {res.subject}
                              </Text>
                              <Text style={styles.itemSub}>
                                {res.test_date} • {trend.label}
                              </Text>
                            </View>
                            {badge && (
                              <View style={[styles.medalBadge, { backgroundColor: badge.bg }]}>
                                <Text style={[styles.medalText, { color: badge.color }]}>
                                  {badge.medal} {badge.tier}
                                </Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.resultBottomRow}>
                            <Text style={styles.itemSub}>
                              {res.rank_in_batch ? `Batch Rank #${res.rank_in_batch}` : `${pct}%`}
                            </Text>
                            <Text style={styles.scoreBold}>
                              {res.marks_obtained}/{res.total_marks} ({res.grade})
                            </Text>
                          </View>
                        </View>
                      );
                    })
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
  heroHeader: {
    backgroundColor: '#1d4ed8',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  portalBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  portalLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#bfdbfe',
  },
  classPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  classPillText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },
  greetingText: { color: '#ffffff', fontSize: 22, fontWeight: '800', marginTop: 4 },
  subjectPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  subjectPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  subjectPillText: { color: '#ffffff', fontSize: 10, fontWeight: '600' },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roundIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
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
  summaryStrip: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryStripLabel: { color: '#dbeafe', fontSize: 10, fontWeight: '700' },
  summaryStripValue: { color: '#ffffff', fontSize: 12, fontWeight: '700', marginTop: 2 },
  feeStatusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  feeClearedPill: { backgroundColor: 'rgba(16, 185, 129, 0.35)' },
  feeDuePill: { backgroundColor: 'rgba(244, 63, 94, 0.35)' },
  feeStatusPillText: { fontSize: 10, fontWeight: '800' },
  feeClearedText: { color: '#d1fae5' },
  feeDueText: { color: '#ffe4e6' },
  noticeStrip: {
    marginHorizontal: 18,
    marginTop: 12,
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
  },
  noticeStripTitle: { fontSize: 12, fontWeight: '800', color: '#92400e' },
  noticeStripBody: { fontSize: 11, color: '#78350f', marginTop: 2 },
  quickSection: { padding: 18 },
  quickHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  quickHeading: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  courseCountText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },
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
  bottomLabelActive: { color: '#2563eb', fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '85%',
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
  subjectSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  subjectSwitchBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  subjectSwitchBtnActive: { backgroundColor: '#ffffff' },
  subjectSwitchText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  subjectSwitchTextActive: { color: '#2563eb' },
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
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  readBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  readBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  lockedText: { color: '#475569', fontSize: 10, fontWeight: '700' },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 14,
  },
  profileAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: { color: '#ffffff', fontSize: 16, fontWeight: '800' },
  formBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  formTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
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
  primaryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  attBanner: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  attBannerLabel: { fontSize: 10, fontWeight: '800', color: '#15803d' },
  attBannerPct: { fontSize: 24, fontWeight: '800', color: '#166534', marginTop: 2 },
  attStatusTag: { fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  presentTag: { backgroundColor: '#dcfce7', color: '#15803d' },
  absentTag: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  pendingTag: { backgroundColor: '#fef3c7', color: '#b45309' },
  feeCardBanner: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  feeCardPaid: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  feeCardDue: { backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  feeCardTitle: { fontSize: 18, fontWeight: '800', marginTop: 2 },
  paidColor: { color: '#15803d' },
  dueColor: { color: '#e11d48' },
  receiptPill: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  resultCard: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  resultTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  medalBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99 },
  medalText: { fontSize: 10, fontWeight: '800' },
  resultBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
  },
  scoreBold: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  emptyMsg: { fontSize: 12, color: '#64748b', textAlign: 'center', paddingVertical: 16 },
});