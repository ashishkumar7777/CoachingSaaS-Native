import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  Layers,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';
import { getClassGroups } from '../../services/classGroupsService';
import {
  OwnerFeeLedgerScreen,
  OwnerFeePaymentItem,
  OwnerStudentItem,
} from './OwnerFeeLedgerScreen';
import { OwnerFacultyScreen, OwnerTeacherItem } from './OwnerFacultyScreen';
import { OwnerStudentRosterScreen } from './OwnerStudentRosterScreen';
import { OwnerStudent360Screen } from './OwnerStudent360Screen';
import { OwnerSettingsScreen } from './OwnerSettingsScreen';
import { OwnerClassGroupsScreen } from './OwnerClassGroupsScreen';
import { BroadcastNoticeModal } from '../../components/owner/BroadcastNoticeModal';

type OwnerRoute =
  | 'home'
  | 'fees'
  | 'teachers'
  | 'students'
  | 'directory'
  | 'groups'
  | 'settings';

const getMonthKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const formatMonthLabel = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
};

const getInitials = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return ((parts[0]?.[0] || '') + (parts[parts.length - 1]?.[0] || '')).toUpperCase();
};

export const OwnerDashboardScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { currentUser, logout, refreshProfile } = useAuth();
  const instituteId = currentUser?.institute_id || 'inst_demo_01';

  const [route, setRoute] = useState<OwnerRoute>('home');
  const [noticeModalVisible, setNoticeModalVisible] = useState(false);
  const [groupsCount, setGroupsCount] = useState<number>(0);

  const [students, setStudents] = useState<OwnerStudentItem[]>([]);
  const [teachers, setTeachers] = useState<OwnerTeacherItem[]>([]);
  const [feePayments, setFeePayments] = useState<OwnerFeePaymentItem[]>([]);
  const [instituteName, setInstituteName] = useState<string>(
    currentUser?.institute_name || 'Institute'
  );
  const [refreshing, setRefreshing] = useState(false);

  const currentMonthKey = getMonthKey(new Date());
  const ownerName = currentUser?.name || 'Director';

  useEffect(() => {
    if (currentUser?.institute_name) {
      setInstituteName(currentUser.institute_name);
    }
  }, [currentUser?.institute_name]);

  const loadOwnerData = useCallback(async () => {
    if (!instituteId) return;
    setRefreshing(true);
    try {
      const [studentsRes, teachersRes, paymentsRes, instRes, groupsList] = await Promise.all([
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
        getClassGroups(instituteId).catch(() => []),
      ]);

      if (!studentsRes.error && studentsRes.data) {
        setStudents(studentsRes.data as OwnerStudentItem[]);
      }
      if (!teachersRes.error && teachersRes.data) {
        setTeachers(teachersRes.data as OwnerTeacherItem[]);
      }
      if (!paymentsRes.error && paymentsRes.data) {
        setFeePayments(paymentsRes.data as OwnerFeePaymentItem[]);
      }
      if (!instRes.error && instRes.data?.name) {
        setInstituteName(instRes.data.name);
      }
      setGroupsCount(groupsList.length);
    } finally {
      setRefreshing(false);
    }
  }, [instituteId]);

  useEffect(() => {
    loadOwnerData();
  }, [loadOwnerData]);

  const getMonthPayment = useCallback(
    (studentId: string) =>
      feePayments.find(
        (p) => p.student_id === studentId && p.fee_month === currentMonthKey && p.status === 'PAID'
      ),
    [feePayments, currentMonthKey]
  );

  const paidStudents = useMemo(
    () => students.filter((s) => Boolean(getMonthPayment(s.id))),
    [students, getMonthPayment]
  );

  const unpaidStudents = useMemo(
    () => students.filter((s) => !getMonthPayment(s.id)),
    [students, getMonthPayment]
  );

  const collectedAmount = useMemo(
    () =>
      paidStudents.reduce((sum, s) => {
        const rec = getMonthPayment(s.id);
        return sum + (Number(rec?.amount) || Number(s.monthly_fee) || 1500);
      }, 0),
    [paidStudents, getMonthPayment]
  );

  const overdueAmount = useMemo(
    () => unpaidStudents.reduce((sum, s) => sum + (Number(s.monthly_fee) || 1500), 0),
    [unpaidStudents]
  );

  const expectedAmount = collectedAmount + overdueAmount;
  const collectionPct =
    expectedAmount > 0 ? Math.min(100, Math.round((collectedAmount / expectedAmount) * 100)) : 0;

  if (route === 'fees') {
    return (
      <OwnerFeeLedgerScreen
        instituteId={instituteId}
        students={students}
        feePayments={feePayments}
        onBack={() => setRoute('home')}
        onDataChanged={loadOwnerData}
      />
    );
  }

  if (route === 'teachers') {
    return (
      <OwnerFacultyScreen
        instituteId={instituteId}
        teachers={teachers}
        onBack={() => setRoute('home')}
        onDataChanged={loadOwnerData}
      />
    );
  }

  if (route === 'students') {
    return (
      <OwnerStudentRosterScreen
        instituteId={instituteId}
        students={students}
        onBack={() => setRoute('home')}
        onDataChanged={loadOwnerData}
      />
    );
  }

  if (route === 'directory') {
    return (
      <OwnerStudent360Screen
        instituteId={instituteId}
        students={students}
        feePayments={feePayments}
        onBack={() => setRoute('home')}
      />
    );
  }

  if (route === 'groups') {
    return (
      <OwnerClassGroupsScreen
        instituteId={instituteId}
        onBack={() => setRoute('home')}
        onDataChanged={loadOwnerData}
      />
    );
  }

  if (route === 'settings') {
    return (
      <OwnerSettingsScreen
        instituteId={instituteId}
        initialOwnerName={ownerName}
        initialInstituteName={instituteName}
        onBack={() => setRoute('home')}
        onSaved={async () => {
          await refreshProfile();
          await loadOwnerData();
        }}
      />
    );
  }

  const quickCards = [
    {
      id: 'fees',
      title: 'Fee Ledger & History',
      subtitle: `₹${(collectedAmount / 1000).toFixed(1)}k this month (${collectionPct}%)`,
      icon: DollarSign,
      iconBg: '#dcfce7',
      iconColor: '#16a34a',
      cardBg: '#f0fdf4',
      borderColor: '#bbf7d0',
      onPress: () => setRoute('fees'),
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
      onPress: () => setRoute('teachers'),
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
      onPress: () => setRoute('students'),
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
      onPress: () => setNoticeModalVisible(true),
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
      onPress: () => setRoute('directory'),
    },
    {
      id: 'groups',
      title: 'Class Groups & Batches',
      subtitle: `${groupsCount} ${groupsCount === 1 ? 'batch' : 'batches'} · Create & assign`,
      icon: Layers,
      iconBg: '#f3e8ff',
      iconColor: '#7e22ce',
      cardBg: '#faf5ff',
      borderColor: '#e9d5ff',
      onPress: () => setRoute('groups'),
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
      onPress: () => setRoute('settings'),
    },
  ];

  const bottomPadding = Math.max(insets.bottom, 12);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 88 + bottomPadding },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadOwnerData} />}
      >
        <View
          style={[
            styles.heroBanner,
            { paddingTop: Math.max(insets.top, 16) + 12 },
          ]}
        >
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.deskPill}>
                <Text style={styles.deskPillText}>DIRECTOR DESK</Text>
              </View>
              <Text style={styles.ownerTitle}>{ownerName} 🏛️</Text>
              <View style={styles.instRow}>
                <Building2 size={14} color="#e9d5ff" />
                <Text style={styles.instText}>{instituteName}</Text>
              </View>
            </View>

            <View style={styles.heroRight}>
              <TouchableOpacity onPress={logout} style={styles.iconRound}>
                <LogOut size={16} color="#ffffff" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setRoute('settings')} style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(ownerName)}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.collectionCard}>
            <View style={styles.collectionTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={14} color="#e9d5ff" />
                <Text style={styles.collectionMonth}>
                  {formatMonthLabel(currentMonthKey)} Collection
                </Text>
              </View>
              <Text style={styles.collectionVal}>
                ₹{collectedAmount.toLocaleString('en-IN')} / ₹{expectedAmount.toLocaleString('en-IN')}
              </Text>
            </View>

            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: `${collectionPct}%` }]} />
            </View>

            <View style={styles.collectionBottom}>
              <Text style={styles.paidLabel}>{paidStudents.length} Paid</Text>
              <Text style={styles.dueLabel}>
                {unpaidStudents.length} Due (₹{overdueAmount.toLocaleString('en-IN')})
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.gridSection}>
          <View style={styles.gridHeader}>
            <Text style={styles.gridHeading}>Executive Control</Text>
            <Text style={styles.gridSubInst}>{instituteName}</Text>
          </View>

          <View style={styles.gridWrap}>
            {quickCards.map((card) => {
              const IconComp = card.icon;
              return (
                <TouchableOpacity
                  key={card.id}
                  onPress={card.onPress}
                  style={[
                    styles.card,
                    { backgroundColor: card.cardBg, borderColor: card.borderColor },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.iconBox, { backgroundColor: card.iconBg }]}>
                      <IconComp size={18} color={card.iconColor} />
                    </View>
                    <ChevronRight size={16} color="#94a3b8" />
                  </View>
                  <View>
                    <Text style={styles.cardTitle}>{card.title}</Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {card.subtitle}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.bottomNav, { paddingBottom: bottomPadding }]}>
        <TouchableOpacity onPress={() => setRoute('home')} style={styles.tabBtn}>
          <Home size={20} color={route === 'home' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.tabText, route === 'home' && styles.tabTextActive]}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('fees')} style={styles.tabBtn}>
          <DollarSign size={20} color={route === 'fees' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.tabText, route === 'fees' && styles.tabTextActive]}>Ledger</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('teachers')} style={styles.tabBtn}>
          <Users size={20} color={route === 'teachers' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.tabText, route === 'teachers' && styles.tabTextActive]}>Faculty</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setRoute('settings')} style={styles.tabBtn}>
          <Settings size={20} color={route === 'settings' ? '#7e22ce' : '#94a3b8'} />
          <Text style={[styles.tabText, route === 'settings' && styles.tabTextActive]}>Settings</Text>
        </TouchableOpacity>
      </View>

      <BroadcastNoticeModal
        visible={noticeModalVisible}
        instituteId={instituteId}
        onClose={() => setNoticeModalVisible(false)}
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
  deskPill: {
    backgroundColor: 'rgba(168, 85, 247, 0.35)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  deskPillText: { color: '#f3e8ff', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  ownerTitle: { color: '#ffffff', fontSize: 22, fontWeight: '800' },
  instRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  instText: { color: '#e9d5ff', fontSize: 12, fontWeight: '600' },
  heroRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconRound: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderWidth: 2,
    borderColor: '#d8b4fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  collectionCard: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  collectionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  collectionMonth: { color: '#f3e8ff', fontSize: 12, fontWeight: '700' },
  collectionVal: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
  barBg: {
    height: 8,
    borderRadius: 99,
    backgroundColor: 'rgba(0,0,0,0.3)',
    overflow: 'hidden',
    marginBottom: 8,
  },
  barFill: { height: '100%', borderRadius: 99, backgroundColor: '#34d399' },
  collectionBottom: { flexDirection: 'row', justifyContent: 'space-between' },
  paidLabel: { color: '#e9d5ff', fontSize: 11, fontWeight: '600' },
  dueLabel: { color: '#fda4af', fontSize: 11, fontWeight: '700' },
  gridSection: { padding: 18 },
  gridHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  gridHeading: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  gridSubInst: { fontSize: 12, fontWeight: '700', color: '#7e22ce' },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  card: {
    width: '48%',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    minHeight: 112,
    justifyContent: 'space-between',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginTop: 8 },
  cardSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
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
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabText: { fontSize: 10, fontWeight: '600', color: '#94a3b8' },
  tabTextActive: { color: '#7e22ce', fontWeight: '800' },
});