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
  AlertCircle,
  Award,
  BookOpen,
  CalendarCheck,
  Camera,
  ChevronRight,
  Home,
  Layers,
  LogOut,
  MessageSquare,
  User as UserIcon,
  UserCheck,
  Users,
} from 'lucide-react-native';
import type { NotificationTapPayload } from '../../App';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import {
  TeacherBatchItem,
  TeacherBatchesScreen,
} from './teacher/TeacherBatchesScreen';
import { TeacherAttendanceScreen } from './teacher/TeacherAttendanceScreen';
import {
  TeacherMaterialItem,
  TeacherSyllabusScreen,
} from './teacher/TeacherSyllabusScreen';
import { TeacherUploadNotesScreen } from './teacher/TeacherUploadNotesScreen';
import {
  TeacherStudentProfile,
  TeacherStudentTestRow,
  TeacherStudentsScreen,
} from './teacher/TeacherStudentsScreen';
import { TeacherMarksScreen } from './teacher/TeacherMarksScreen';
import { TeacherFeesScreen } from './teacher/TeacherFeesScreen';
import { TeacherProfileScreen } from './teacher/TeacherProfileScreen';
import { TeacherChatInboxScreen } from './teacher/TeacherChatInboxScreen';

type TeacherRoute =
  | 'home'
  | 'batches'
  | 'attendance'
  | 'syllabus'
  | 'notes'
  | 'students'
  | 'marks'
  | 'fees'
  | 'profile'
  | 'chat';

export interface TeacherDashboardProps {
  pendingNotification?: NotificationTapPayload | null;
  onNotificationHandled?: () => void;
}

export const TeacherDashboardScreen: React.FC<TeacherDashboardProps> = ({
  pendingNotification,
  onNotificationHandled,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [route, setRoute] = useState<TeacherRoute>('home');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL');
  const [editingMaterial, setEditingMaterial] = useState<TeacherMaterialItem | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<TeacherStudentProfile | null>(null);
  const [pendingChatThreadId, setPendingChatThreadId] = useState<string | null>(null);
  const [pendingChatTapKey, setPendingChatTapKey] = useState<string | null>(null);

  const [assignedBatches, setAssignedBatches] = useState<TeacherBatchItem[]>([]);
  const [assignedStudents, setAssignedStudents] = useState<TeacherStudentProfile[]>([]);
  const [paidStudentIdsThisMonth, setPaidStudentIdsThisMonth] = useState<Set<string>>(new Set());
  const [dbMaterials, setDbMaterials] = useState<TeacherMaterialItem[]>([]);
  const [studentsTrendMap, setStudentsTrendMap] = useState<
    Record<string, { label: string; type: 'up' | 'down' | 'same' | 'first' }>
  >({});
  const [refreshing, setRefreshing] = useState<boolean>(false);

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

  const batchSummaryLabel = useMemo(
    () =>
      assignedBatches.length > 0
        ? assignedBatches.map((b) => `${b.name} (${b.student_ids.length})`).join(' • ')
        : `${teacherSubject} (${assignedClasses.join(' • ')})`,
    [assignedBatches, teacherSubject, assignedClasses]
  );

  const targetOptions = useMemo(() => {
    const names = assignedBatches.map((b) => b.name);
    return Array.from(new Set([...names, ...assignedClasses, 'All']));
  }, [assignedBatches, assignedClasses]);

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
      const filtered = (data as TeacherMaterialItem[]).filter((m) => {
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

      const builtBatches: TeacherBatchItem[] = rawBatches.map((b) => ({
        id: b.id,
        name: b.name,
        fee_amount: b.fee_amount,
        billing_cycle: b.billing_cycle,
        student_ids: enrollmentRows
          .filter((e) => e.class_group_id === b.id)
          .map((e) => e.student_id),
      }));
      setAssignedBatches(builtBatches);

      const batchEnrolledIds = new Set<string>(
        builtBatches.flatMap((b) => b.student_ids)
      );

      const allProfiles = (profilesRes.data as TeacherStudentProfile[]) || [];
      const students = allProfiles
        .filter((s) => {
          if (builtBatches.length > 0) {
            return batchEnrolledIds.has(s.id);
          }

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

      if (testsRes.data) {
        const testRows = testsRes.data as TeacherStudentTestRow[];
        const trendMap: Record<
          string,
          { label: string; type: 'up' | 'down' | 'same' | 'first' }
        > = {};

        students.forEach((s) => {
          const studentTests = testRows.filter((r) => r.student_id === s.id);
          if (studentTests.length === 0) {
            trendMap[s.id] = { label: 'New', type: 'first' };
          } else if (studentTests.length === 1) {
            trendMap[s.id] = { label: 'Baseline', type: 'first' };
          } else {
            const latestPct =
              (studentTests[0].marks_obtained / studentTests[0].total_marks) * 100;
            const prevPct =
              (studentTests[1].marks_obtained / studentTests[1].total_marks) * 100;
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
  }, [instituteId, currentUser?.id, teacherSubject, assignedClasses, currentMonthKey]);

  useEffect(() => {
    fetchStudentsAndStats();
  }, [fetchStudentsAndStats]);

  useEffect(() => {
    fetchLiveMaterials();
  }, [fetchLiveMaterials]);

  useEffect(() => {
    if (!pendingNotification) return;

    setEditingMaterial(null);
    setSelectedStudent(null);

    if (pendingNotification.screen === 'chat') {
      const threadId = pendingNotification.threadId ?? null;
      setPendingChatThreadId(threadId);
      setPendingChatTapKey(
        pendingNotification.tappedAt
          ? `${pendingNotification.tappedAt}:${threadId ?? ''}`
          : String(Date.now())
      );
      setRoute('chat');
    } else if (pendingNotification.screen === 'notices') {
      setPendingChatThreadId(null);
      setPendingChatTapKey(null);
      setRoute('syllabus');
    }

    onNotificationHandled?.();
  }, [pendingNotification?.tappedAt, onNotificationHandled]);

  const cleanFirstName = (name: string) =>
    name.replace(/^(Prof\.|Dr\.|Mr\.|Mrs\.)\s+/i, '').split(' ')[0];

  const unlockedCount = dbMaterials.filter((c) => c.is_unlocked !== false).length;
  const unpaidStudents = assignedStudents.filter((s) => !paidStudentIdsThisMonth.has(s.id));
  const paidCount = assignedStudents.length - unpaidStudents.length;

  const goHome = () => {
    setEditingMaterial(null);
    setSelectedStudent(null);
    setPendingChatThreadId(null);
    setPendingChatTapKey(null);
    setRoute('home');
  };

  if (route === 'batches') {
    return (
      <TeacherBatchesScreen
        batches={assignedBatches}
        students={assignedStudents}
        fallbackClasses={assignedClasses}
        fallbackSubject={teacherSubject}
        onBack={goHome}
        onSelectStudent={(st) => {
          const fullStudent =
            assignedStudents.find((item) => item.id === st.id) || (st as TeacherStudentProfile);
          setSelectedStudent(fullStudent);
          setRoute('students');
        }}
        onOpenAttendanceForBatch={(batchId) => {
          setSelectedBatchId(batchId);
          setRoute('attendance');
        }}
        onOpenMarksForBatch={(batchId) => {
          setSelectedBatchId(batchId);
          setRoute('marks');
        }}
      />
    );
  }

  if (route === 'attendance') {
    return (
      <TeacherAttendanceScreen
        instituteId={instituteId}
        teacherId={currentUser?.id}
        subject={teacherSubject}
        todayIso={todayIso}
        batches={assignedBatches}
        students={assignedStudents}
        initialBatchId={selectedBatchId}
        onBack={goHome}
        onSaved={fetchStudentsAndStats}
      />
    );
  }

  if (route === 'syllabus') {
    return (
      <TeacherSyllabusScreen
        instituteId={instituteId}
        subject={teacherSubject}
        materials={dbMaterials}
        filterOptions={targetOptions}
        batchSummaryLabel={batchSummaryLabel}
        onBack={goHome}
        onAddNewNotes={() => {
          setEditingMaterial(null);
          setRoute('notes');
        }}
        onEditMaterial={(mat) => {
          setEditingMaterial(mat);
          setRoute('notes');
        }}
        onMaterialsChanged={setDbMaterials}
      />
    );
  }

  if (route === 'notes') {
    return (
      <TeacherUploadNotesScreen
        instituteId={instituteId}
        subject={teacherSubject}
        targetOptions={targetOptions}
        editingMaterial={editingMaterial}
        onBack={() => {
          setEditingMaterial(null);
          setRoute('syllabus');
        }}
        onSaved={fetchLiveMaterials}
      />
    );
  }

  if (route === 'students') {
    return (
      <TeacherStudentsScreen
        instituteId={instituteId}
        subject={teacherSubject}
        currentMonthKey={currentMonthKey}
        currentMonthLabel={currentMonthLabel}
        todayIso={todayIso}
        batches={assignedBatches}
        students={assignedStudents}
        paidStudentIds={paidStudentIdsThisMonth}
        trendMap={studentsTrendMap}
        initialSelectedStudent={selectedStudent}
        onBack={goHome}
        onFeeToggled={fetchStudentsAndStats}
      />
    );
  }

  if (route === 'marks') {
    return (
      <TeacherMarksScreen
        instituteId={instituteId}
        teacherId={currentUser?.id}
        subject={teacherSubject}
        todayIso={todayIso}
        batches={assignedBatches}
        students={assignedStudents}
        initialBatchId={selectedBatchId}
        onBack={goHome}
        onPublished={fetchStudentsAndStats}
      />
    );
  }

  if (route === 'fees') {
    return (
      <TeacherFeesScreen
        instituteId={instituteId}
        currentMonthKey={currentMonthKey}
        currentMonthLabel={currentMonthLabel}
        todayIso={todayIso}
        unpaidStudents={unpaidStudents}
        onBack={goHome}
        onFeeUpdated={fetchStudentsAndStats}
      />
    );
  }

  if (route === 'profile') {
    return (
      <TeacherProfileScreen
        userId={currentUser?.id}
        teacherName={teacherName}
        teacherPhone={teacherPhone}
        teacherSubject={teacherSubject}
        batchSummaryLabel={batchSummaryLabel}
        onBack={goHome}
        onPinUpdated={refreshProfile}
      />
    );
  }

  if (route === 'chat') {
    return (
      <TeacherChatInboxScreen
        onBack={goHome}
        initialThreadId={pendingChatThreadId ?? undefined}
        initialTapKey={pendingChatTapKey ?? undefined}
      />
    );
  }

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
      action: () => setRoute('batches'),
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
      action: () => setRoute('syllabus'),
    },
    {
      id: 'attendance',
      title: 'Mark Attendance',
      subtitle: `${assignedStudents.length} Students ready`,
      icon: CalendarCheck,
      iconBg: '#dcfce7',
      iconColor: '#16a34a',
      cardBg: '#f0fdf4',
      borderColor: '#bbf7d0',
      action: () => {
        setSelectedBatchId('ALL');
        setRoute('attendance');
      },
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
        setSelectedStudent(null);
        setRoute('students');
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
        setEditingMaterial(null);
        setRoute('notes');
      },
    },
    {
      id: 'marks',
      title: 'Enter Test Marks',
      subtitle: 'Auto-grade & batch rank',
      icon: Award,
      iconBg: '#fef3c7',
      iconColor: '#d97706',
      cardBg: '#fffbeb',
      borderColor: '#fde68a',
      action: () => {
        setSelectedBatchId('ALL');
        setRoute('marks');
      },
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
      action: () => setRoute('fees'),
    },
    {
      id: 'chat',
      title: 'Student Chat',
      subtitle: 'Doubts & Photo Notes',
      icon: MessageSquare,
      iconBg: '#e0f2fe',
      iconColor: '#0284c7',
      cardBg: '#f0f9ff',
      borderColor: '#bae6fd',
      action: () => {
        setPendingChatThreadId(null);
        setPendingChatTapKey(null);
        setRoute('chat');
      },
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
            onRefresh={() => {
              fetchStudentsAndStats();
              fetchLiveMaterials();
            }}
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
                onPress={() => setRoute('profile')}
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
            onPress={() => setRoute('batches')}
            style={styles.batchBanner}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.batchBannerLabel}>ASSIGNED BATCHES</Text>
              <Text style={styles.batchBannerValue} numberOfLines={1}>
                {batchSummaryLabel}
              </Text>
            </View>
            <View style={styles.studentCountPill}>
              <Text style={styles.studentCountText}>{assignedStudents.length} Students</Text>
            </View>
          </TouchableOpacity>
        </View>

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
                  setSelectedStudent(null);
                  setRoute('students');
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
                  onPress={() => {
                    setSelectedStudent(student);
                    setRoute('students');
                  }}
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

      <View style={[styles.bottomBar, { paddingBottom: bottomPadding }]}>
        <TouchableOpacity onPress={goHome} style={styles.bottomTab}>
          <Home size={19} color="#059669" />
          <Text style={[styles.bottomLabel, styles.bottomLabelActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setSelectedBatchId('ALL');
            setRoute('attendance');
          }}
          style={styles.bottomTab}
        >
          <CalendarCheck size={19} color="#94a3b8" />
          <Text style={styles.bottomLabel}>Attendance</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('syllabus')} style={styles.bottomTab}>
          <BookOpen size={19} color="#94a3b8" />
          <Text style={styles.bottomLabel}>Syllabus</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setSelectedStudent(null);
            setRoute('students');
          }}
          style={styles.bottomTab}
        >
          <Users size={19} color="#94a3b8" />
          <Text style={styles.bottomLabel}>Students</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('profile')} style={styles.bottomTab}>
          <UserIcon size={19} color="#94a3b8" />
          <Text style={styles.bottomLabel}>Profile</Text>
        </TouchableOpacity>
      </View>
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
});