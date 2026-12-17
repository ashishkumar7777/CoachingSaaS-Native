import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronRight,
  DollarSign,
  FileText,
  Home,
  LogOut,
  MessageSquare,
  User as UserIcon,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import {
  StudentLibraryScreen,
  StudentMaterialItem,
} from './student/StudentLibraryScreen';
import {
  StudentAttendanceLogItem,
  StudentAttendanceScreen,
} from './student/StudentAttendanceScreen';
import {
  StudentFeePaymentItem,
  StudentFeesScreen,
} from './student/StudentFeesScreen';
import { StudentAssignmentsScreen } from './student/StudentAssignmentsScreen';
import {
  StudentResultsScreen,
  StudentTestResultItem,
} from './student/StudentResultsScreen';
import { StudentProfileScreen } from './student/StudentProfileScreen';
import { StudentChatInboxScreen } from './student/StudentChatInboxScreen';

type StudentRoute =
  | 'home'
  | 'library'
  | 'attendance'
  | 'fees'
  | 'assignment'
  | 'results'
  | 'profile'
  | 'chat';

interface NoticeItem {
  id: string;
  title: string;
  message: string;
  priority?: string;
  created_at?: string;
}

export const StudentDashboardScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [route, setRoute] = useState<StudentRoute>('home');
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const enrolledSubjects: string[] = useMemo(
    () =>
      currentUser?.enrolled_subjects && currentUser.enrolled_subjects.length > 0
        ? currentUser.enrolled_subjects
        : ['Mathematics'],
    [currentUser?.enrolled_subjects]
  );

  const enrolledSubjectsKey = useMemo(
    () => enrolledSubjects.join('|'),
    [enrolledSubjects]
  );

  const studentClass = (currentUser?.class_name || '').toString().trim();

  const [dbMaterials, setDbMaterials] = useState<StudentMaterialItem[]>([]);
  const [liveTestResults, setLiveTestResults] = useState<StudentTestResultItem[]>([]);
  const [feeHistory, setFeeHistory] = useState<StudentFeePaymentItem[]>([]);
  const [isLoadingFees, setIsLoadingFees] = useState<boolean>(true);
  const [attendanceLogs, setAttendanceLogs] = useState<StudentAttendanceLogItem[]>([]);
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

  const fetchMyFeeHistory = useCallback(async () => {
    if (!currentUser?.id || !instituteId) return;
    try {
      const { data, error } = await supabase
        .from('fee_payments')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('student_id', currentUser.id)
        .order('fee_month', { ascending: false });

      if (!error && data) {
        setFeeHistory(data as StudentFeePaymentItem[]);
      }
    } catch (err: any) {
      console.error('Error fetching student fee history:', err?.message);
    } finally {
      setIsLoadingFees(false);
    }
  }, [currentUser?.id, instituteId]);

  const fetchMaterialsSummary = useCallback(async () => {
    if (!instituteId || enrolledSubjects.length === 0) return;
    try {
      const { data, error } = await supabase
        .from('syllabus_materials')
        .select('*')
        .eq('institute_id', instituteId)
        .in('subject', enrolledSubjects)
        .order('created_at', { ascending: true });

      if (!error && data) {
        const filtered = studentClass
          ? (data as StudentMaterialItem[]).filter((m) => {
              const matClass = (m.target_class || 'All').trim().toLowerCase();
              return matClass === 'all' || matClass === studentClass.toLowerCase();
            })
          : (data as StudentMaterialItem[]);
        setDbMaterials(filtered);
      } else {
        setDbMaterials([]);
      }
    } catch (err: any) {
      console.error('Error fetching materials summary:', err?.message);
    }
  }, [instituteId, enrolledSubjects, studentClass]);

  const fetchStudentTestResults = useCallback(async () => {
    if (!currentUser?.id || !instituteId) return;
    try {
      const { data, error } = await supabase
        .from('test_results')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('student_id', currentUser.id)
        .order('test_date', { ascending: false });

      if (!error && data) {
        setLiveTestResults(data as StudentTestResultItem[]);
      }
    } catch (err: any) {
      console.error('Error fetching student test results:', err?.message);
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

    if (attData) setAttendanceLogs(attData as StudentAttendanceLogItem[]);
    if (noticeData) setNotices(noticeData as NoticeItem[]);
  }, [currentUser?.id, instituteId]);

  const loadAllStudentData = useCallback(
    async (showSpinner = false, syncProfile = false) => {
      if (!currentUser?.id || !instituteId) return;
      if (showSpinner) {
        setRefreshing(true);
      }
      try {
        const tasks: Promise<unknown>[] = [
          fetchMyFeeHistory(),
          fetchMaterialsSummary(),
          fetchStudentTestResults(),
          fetchAttendanceAndNotices(),
        ];
        if (syncProfile) {
          tasks.unshift(refreshProfile());
        }
        await Promise.all(tasks);
      } finally {
        if (showSpinner) {
          setRefreshing(false);
        }
      }
    },
    [
      currentUser?.id,
      instituteId,
      refreshProfile,
      fetchMyFeeHistory,
      fetchMaterialsSummary,
      fetchStudentTestResults,
      fetchAttendanceAndNotices,
    ]
  );

  useEffect(() => {
    loadAllStudentData(false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, instituteId, studentClass, enrolledSubjectsKey]);

  const unlockedByTeacher = dbMaterials.filter((m) => m.is_unlocked !== false);
  const unlockedChaptersCount = isPaid ? unlockedByTeacher.length : 0;

  const goHome = () => setRoute('home');

  if (route === 'library') {
    return (
      <StudentLibraryScreen
        instituteId={instituteId}
        studentClass={studentClass}
        enrolledSubjects={enrolledSubjects}
        isPaid={isPaid}
        onBack={goHome}
      />
    );
  }

  if (route === 'attendance') {
    return (
      <StudentAttendanceScreen
        attendanceRate={attendanceRate}
        logs={attendanceLogs}
        onBack={goHome}
      />
    );
  }

  if (route === 'fees') {
    return (
      <StudentFeesScreen
        currentMonthDisplay={currentMonthDisplay}
        isPaid={isPaid}
        loading={isLoadingFees}
        feeHistory={feeHistory}
        onBack={goHome}
      />
    );
  }

  if (route === 'assignment') {
    return (
      <StudentAssignmentsScreen
        enrolledSubjects={enrolledSubjects}
        onBack={goHome}
      />
    );
  }

  if (route === 'results') {
    return (
      <StudentResultsScreen
        instituteId={instituteId}
        studentId={currentUser?.id}
        initialResults={liveTestResults}
        onBack={goHome}
      />
    );
  }

  if (route === 'profile') {
    return (
      <StudentProfileScreen
        userId={currentUser?.id}
        studentName={studentName}
        studentClass={studentClass}
        studentPhone={studentPhone}
        enrolledSubjects={enrolledSubjects}
        monthlyFeeAmount={monthlyFeeAmount}
        onBack={goHome}
        onPinUpdated={refreshProfile}
      />
    );
  }

  if (route === 'chat') {
    return <StudentChatInboxScreen onBack={goHome} />;
  }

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
      action: () => setRoute('library'),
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
      action: () => setRoute('attendance'),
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
      action: () => setRoute('fees'),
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
      action: () => setRoute('assignment'),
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
      action: () => setRoute('results'),
    },
    {
      id: 'chat',
      title: 'Teacher Chat',
      subtitle: 'Doubts & Photo Notes',
      icon: MessageSquare,
      iconBg: '#e0f2fe',
      iconColor: '#0284c7',
      cardBg: '#f0f9ff',
      borderColor: '#bae6fd',
      action: () => setRoute('chat'),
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
      action: () => setRoute('profile'),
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
            onRefresh={() => loadAllStudentData(true, true)}
          />
        }
      >
        <View
          style={[
            styles.heroHeader,
            { paddingTop: Math.max(insets.top, 16) + 12 },
          ]}
        >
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

        {notices.length > 0 && (
          <View style={styles.noticeStrip}>
            <Text style={styles.noticeStripTitle}>📢 {notices[0].title}</Text>
            <Text style={styles.noticeStripBody} numberOfLines={2}>
              {notices[0].message}
            </Text>
          </View>
        )}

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

      <View style={[styles.bottomBar, { paddingBottom: bottomPadding }]}>
        <TouchableOpacity onPress={goHome} style={styles.bottomTab}>
          <Home size={20} color={route === 'home' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, route === 'home' && styles.bottomLabelActive]}>
            Home
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('library')} style={styles.bottomTab}>
          <BookOpen size={20} color={route === 'library' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, route === 'library' && styles.bottomLabelActive]}>
            Library
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('attendance')} style={styles.bottomTab}>
          <Calendar size={20} color={route === 'attendance' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, route === 'attendance' && styles.bottomLabelActive]}>
            Schedule
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('profile')} style={styles.bottomTab}>
          <UserIcon size={20} color={route === 'profile' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.bottomLabel, route === 'profile' && styles.bottomLabelActive]}>
            Profile
          </Text>
        </TouchableOpacity>
      </View>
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
});