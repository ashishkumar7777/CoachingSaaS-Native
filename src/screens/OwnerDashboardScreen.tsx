import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import {
  DollarSign,
  Users,
  GraduationCap,
  Megaphone,
  Settings,
  ChevronRight,
  LogOut,
  Building2,
  TrendingUp,
  Home,
  Search,
  MessageSquare,
  Layers,
} from 'lucide-react-native';
import type { NotificationTapPayload } from '../../App';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { OwnerChatMonitorScreen } from './owner/OwnerChatMonitorScreen';
import { OwnerFacultyScreen } from './owner/OwnerFacultyScreen';
import { OwnerClassGroupsScreen } from './owner/OwnerClassGroupsScreen';
import { OwnerFeeLedgerScreen } from './owner/OwnerFeeLedgerScreen';
import { OwnerStudentRosterScreen } from './owner/OwnerStudentRosterScreen';
import { OwnerStudent360Screen } from './owner/OwnerStudent360Screen';
import { OwnerSettingsScreen } from './owner/OwnerSettingsScreen';
import { BroadcastNoticeModal } from '../components/owner/BroadcastNoticeModal';

type OwnerScreen =
  | 'dashboard'
  | 'fees'
  | 'teachers'
  | 'batches'
  | 'students'
  | 'directory'
  | 'settings'
  | 'chat-monitor';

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

interface OwnerDashboardScreenProps {
  pendingNotification?: NotificationTapPayload | null;
}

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

export const OwnerDashboardScreen: React.FC<OwnerDashboardScreenProps> = ({
  pendingNotification,
}) => {
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [activeScreen, setActiveScreen] = useState<OwnerScreen>('dashboard');
  const [showNoticeModal, setShowNoticeModal] = useState<boolean>(false);

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [feePayments, setFeePayments] = useState<FeePaymentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [ownerDisplayName, setOwnerDisplayName] = useState<string>(currentUser?.name || 'Director');
  const [instituteName, setInstituteName] = useState<string>(currentUser?.institute_name || 'Institute');

  const currentMonthKey = getMonthKey(new Date());

  useEffect(() => {
    if (currentUser?.name) setOwnerDisplayName(currentUser.name);
    if (currentUser?.institute_name) setInstituteName(currentUser.institute_name);
  }, [currentUser?.name, currentUser?.institute_name]);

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
    if (!pendingNotification?.screen) return;

    if (pendingNotification.screen === 'chat') {
      setActiveScreen('chat-monitor');
    } else if (pendingNotification.screen === 'notices') {
      setActiveScreen('dashboard');
      void loadDashboardData();
    }
  }, [pendingNotification?.tappedAt, pendingNotification?.screen, loadDashboardData]);

  const getStudentPaymentForMonth = useCallback(
    (studentId: string, monthKey: string): FeePaymentRecord | undefined => {
      return feePayments.find(
        (p) => p.student_id === studentId && p.fee_month === monthKey && p.status === 'PAID'
      );
    },
    [feePayments]
  );

  const currentMonthPaidStudents = useMemo(
    () => students.filter((s) => Boolean(getStudentPaymentForMonth(s.id, currentMonthKey))),
    [students, getStudentPaymentForMonth, currentMonthKey]
  );

  const currentMonthUnpaidStudents = useMemo(
    () => students.filter((s) => !getStudentPaymentForMonth(s.id, currentMonthKey)),
    [students, getStudentPaymentForMonth, currentMonthKey]
  );

  const currentMonthCollected = useMemo(
    () =>
      currentMonthPaidStudents.reduce((acc, curr) => {
        const rec = getStudentPaymentForMonth(curr.id, currentMonthKey);
        return acc + (Number(rec?.amount) || Number(curr.monthly_fee) || 1500);
      }, 0),
    [currentMonthPaidStudents, getStudentPaymentForMonth, currentMonthKey]
  );

  const currentMonthOverdue = useMemo(
    () => currentMonthUnpaidStudents.reduce((acc, curr) => acc + (Number(curr.monthly_fee) || 1500), 0),
    [currentMonthUnpaidStudents]
  );

  const currentMonthExpected = currentMonthCollected + currentMonthOverdue;
  const currentMonthPercentage =
    currentMonthExpected > 0 ? Math.min(100, Math.round((currentMonthCollected / currentMonthExpected) * 100)) : 0;

  // Dedicated full-screen routes
  if (activeScreen === 'chat-monitor') {
    return <OwnerChatMonitorScreen onBack={() => setActiveScreen('dashboard')} />;
  }

  if (activeScreen === 'teachers') {
    return (
      <OwnerFacultyScreen
        instituteId={instituteId}
        teachers={teachers}
        onBack={() => setActiveScreen('dashboard')}
        onDataChanged={loadDashboardData}
      />
    );
  }

  if (activeScreen === 'batches') {
    return (
      <OwnerClassGroupsScreen
        instituteId={instituteId}
        onBack={() => setActiveScreen('dashboard')}
        onDataChanged={loadDashboardData}
      />
    );
  }

  if (activeScreen === 'fees') {
    return (
      <OwnerFeeLedgerScreen
        instituteId={instituteId}
        students={students}
        feePayments={feePayments}
        onBack={() => setActiveScreen('dashboard')}
        onDataChanged={loadDashboardData}
      />
    );
  }

  if (activeScreen === 'students') {
    return (
      <OwnerStudentRosterScreen
        instituteId={instituteId}
        students={students}
        feePayments={feePayments}
        onBack={() => setActiveScreen('dashboard')}
        onDataChanged={loadDashboardData}
      />
    );
  }

  if (activeScreen === 'directory') {
    return (
      <OwnerStudent360Screen
        instituteId={instituteId}
        students={students}
        feePayments={feePayments}
        onBack={() => setActiveScreen('dashboard')}
      />
    );
  }

  if (activeScreen === 'settings') {
    return (
      <OwnerSettingsScreen
        instituteId={instituteId}
        onBack={() => setActiveScreen('dashboard')}
        onSaved={async () => {
          await refreshProfile();
          await loadDashboardData();
        }}
      />
    );
  }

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
      action: () => setActiveScreen('fees'),
    },
    {
      id: 'teachers',
      title: 'Faculty Overview',
      subtitle: `${teachers.length} Active faculty`,
      icon: Users,
      iconBg: '#e0e7ff',
      iconColor: '#4f46e5',
      cardBg: '#eef2ff',
      borderColor: '#c7d2fe',
      action: () => setActiveScreen('teachers'),
    },
    {
      id: 'batches',
      title: 'Batches & Groups',
      subtitle: 'Assign teachers & students',
      icon: Layers,
      iconBg: '#f3e8ff',
      iconColor: '#7e22ce',
      cardBg: '#faf5ff',
      borderColor: '#e9d5ff',
      action: () => setActiveScreen('batches'),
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
      action: () => setActiveScreen('students'),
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
      action: () => setShowNoticeModal(true),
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
      action: () => setActiveScreen('directory'),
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
      action: () => setActiveScreen('chat-monitor'),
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
      action: () => setActiveScreen('settings'),
    },
  ];

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadDashboardData} />}
      >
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
                onPress={() => setActiveScreen('settings')}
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

      <View style={styles.bottomNav}>
        <TouchableOpacity onPress={() => setActiveScreen('dashboard')} style={styles.bottomTabBtn}>
          <Home size={20} color="#7e22ce" />
          <Text style={[styles.bottomTabText, styles.bottomTabTextActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveScreen('fees')} style={styles.bottomTabBtn}>
          <DollarSign size={20} color="#94a3b8" />
          <Text style={styles.bottomTabText}>Ledger</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveScreen('teachers')} style={styles.bottomTabBtn}>
          <Users size={20} color="#94a3b8" />
          <Text style={styles.bottomTabText}>Faculty</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setActiveScreen('settings')} style={styles.bottomTabBtn}>
          <Settings size={20} color="#94a3b8" />
          <Text style={styles.bottomTabText}>Settings</Text>
        </TouchableOpacity>
      </View>

      <BroadcastNoticeModal
        visible={showNoticeModal}
        instituteId={instituteId}
        onClose={() => setShowNoticeModal(false)}
      />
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
});