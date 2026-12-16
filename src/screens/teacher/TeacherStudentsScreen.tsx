import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Phone } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { TeacherBatchItem, TeacherBatchStudent } from './TeacherBatchesScreen';

export interface TeacherStudentProfile extends TeacherBatchStudent {
  fee_status?: string;
  monthly_fee?: number;
  enrolled_subjects?: string[];
}

export interface TeacherStudentTestRow {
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

export interface TeacherStudentsScreenProps {
  instituteId: string;
  subject: string;
  currentMonthKey: string;
  currentMonthLabel: string;
  todayIso: string;
  batches: TeacherBatchItem[];
  students: TeacherStudentProfile[];
  paidStudentIds: Set<string>;
  trendMap: Record<string, { label: string; type: 'up' | 'down' | 'same' | 'first' }>;
  initialSelectedStudent?: TeacherStudentProfile | null;
  onBack: () => void;
  onFeeToggled: () => Promise<void> | void;
}

export const TeacherStudentsScreen: React.FC<TeacherStudentsScreenProps> = ({
  instituteId,
  subject,
  currentMonthKey,
  currentMonthLabel,
  todayIso,
  batches,
  students,
  paidStudentIds,
  trendMap,
  initialSelectedStudent = null,
  onBack,
  onFeeToggled,
}) => {
  const insets = useSafeAreaInsets();

  const [selectedBatchId, setSelectedBatchId] = useState<string>('ALL');
  const [feeFilter, setFeeFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStudent, setSelectedStudent] = useState<TeacherStudentProfile | null>(
    initialSelectedStudent
  );
  const [attendanceHistory, setAttendanceHistory] = useState<Record<string, string>>({});
  const [examHistory, setExamHistory] = useState<TeacherStudentTestRow[]>([]);
  const [togglingFee, setTogglingFee] = useState<boolean>(false);

  const loadStudentDetails = async (student: TeacherStudentProfile) => {
    setSelectedStudent(student);
    const [attRes, examRes] = await Promise.all([
      supabase
        .from('attendance_records')
        .select('attendance_date, status')
        .eq('institute_id', instituteId)
        .eq('student_id', student.id)
        .eq('subject', subject)
        .order('attendance_date', { ascending: false })
        .limit(15),
      supabase
        .from('test_results')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('student_id', student.id)
        .eq('subject', subject)
        .order('test_date', { ascending: false }),
    ]);

    if (!attRes.error && attRes.data) {
      const map: Record<string, string> = {};
      attRes.data.forEach((r: any) => {
        map[r.attendance_date] = r.status;
      });
      setAttendanceHistory(map);
    } else {
      setAttendanceHistory({});
    }

    if (!examRes.error && examRes.data) {
      setExamHistory(examRes.data as TeacherStudentTestRow[]);
    } else {
      setExamHistory([]);
    }
  };

  useEffect(() => {
    if (initialSelectedStudent) {
      loadStudentDetails(initialSelectedStudent);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSelectedStudent?.id]);

  const batchFilteredStudents = useMemo(() => {
    if (selectedBatchId === 'ALL') return students;
    const found = batches.find((b) => b.id === selectedBatchId);
    if (!found) return students;
    const allowed = new Set(found.student_ids);
    return students.filter((s) => allowed.has(s.id));
  }, [students, batches, selectedBatchId]);

  const paidCount = useMemo(
    () => batchFilteredStudents.filter((s) => paidStudentIds.has(s.id)).length,
    [batchFilteredStudents, paidStudentIds]
  );

  const unpaidCount = batchFilteredStudents.length - paidCount;

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return batchFilteredStudents.filter((s) => {
      const isPaid = paidStudentIds.has(s.id);
      const matchesFee =
        feeFilter === 'ALL' ||
        (feeFilter === 'PAID' && isPaid) ||
        (feeFilter === 'UNPAID' && !isPaid);
      const matchesQuery =
        !q || s.name.toLowerCase().includes(q) || (s.phone && s.phone.includes(q));
      return matchesFee && matchesQuery;
    });
  }, [batchFilteredStudents, paidStudentIds, feeFilter, searchQuery]);

  const handleToggleFee = async (student: TeacherStudentProfile) => {
    const currentlyPaid = paidStudentIds.has(student.id);
    const nextStatus = currentlyPaid ? 'UNPAID' : 'PAID';
    setTogglingFee(true);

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

      await onFeeToggled();
      setSelectedStudent((prev) =>
        prev && prev.id === student.id ? { ...prev, fee_status: nextStatus } : prev
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update fee status.');
    } finally {
      setTogglingFee(false);
    }
  };

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity
          onPress={() => {
            if (selectedStudent) {
              setSelectedStudent(null);
            } else {
              onBack();
            }
          }}
          style={styles.backBtn}
          activeOpacity={0.8}
        >
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {selectedStudent ? selectedStudent.name : 'Student Profiles'}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {selectedStudent
              ? `${selectedStudent.class_name || '10th'} • ${subject}`
              : `${batchFilteredStudents.length} Students • ${currentMonthLabel}`}
          </Text>
        </View>

        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        {selectedStudent ? (
          <View style={{ gap: 12 }}>
            <View style={styles.heroCard}>
              <Text style={styles.heroName}>
                {selectedStudent.name} ({selectedStudent.class_name || '10th'})
              </Text>
              <View style={styles.phoneRow}>
                <Phone size={12} color="#ccfbf1" />
                <Text style={styles.heroPhone}>{selectedStudent.phone || 'No phone'}</Text>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>ATTENDANCE</Text>
                  <Text style={styles.statValue}>{selectedStudent.attendance_rate ?? 100}%</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>MONTHLY FEE</Text>
                  <Text style={styles.statValue}>
                    ₹{(Number(selectedStudent.monthly_fee) || 1500).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>STATUS</Text>
                  <Text style={styles.statValue}>
                    {paidStudentIds.has(selectedStudent.id) ? 'PAID' : 'UNPAID'}
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              disabled={togglingFee}
              onPress={() => handleToggleFee(selectedStudent)}
              style={styles.feeBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.feeBtnText}>
                {togglingFee
                  ? 'Updating...'
                  : paidStudentIds.has(selectedStudent.id)
                  ? `✓ Paid for ${currentMonthLabel} (Tap to Revert)`
                  : `Mark ${currentMonthLabel} Fee Paid`}
              </Text>
            </TouchableOpacity>

            <Text style={styles.sectionHeading}>Test History ({subject})</Text>
            {examHistory.length === 0 ? (
              <Text style={styles.emptyText}>No test scores recorded yet.</Text>
            ) : (
              examHistory.map((t) => (
                <View key={t.id} style={styles.rowCard}>
                  <View>
                    <Text style={styles.itemTitle}>{t.test_name}</Text>
                    <Text style={styles.itemSub}>
                      {t.test_date} • Rank #{t.rank_in_batch}
                    </Text>
                  </View>
                  <Text style={styles.itemTitle}>
                    {t.marks_obtained}/{t.total_marks} ({t.grade})
                  </Text>
                </View>
              ))
            )}

            <Text style={styles.sectionHeading}>Recent Attendance Log</Text>
            {Object.keys(attendanceHistory).length === 0 ? (
              <Text style={styles.emptyText}>No attendance records yet.</Text>
            ) : (
              Object.entries(attendanceHistory).map(([dateStr, st]) => (
                <View key={dateStr} style={styles.rowCard}>
                  <Text style={styles.itemTitle}>{dateStr}</Text>
                  <Text
                    style={[
                      styles.badge,
                      st === 'PRESENT' ? styles.paidBadge : styles.unpaidBadge,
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
            {batches.length > 0 && (
              <View style={styles.chipRow}>
                <TouchableOpacity
                  onPress={() => setSelectedBatchId('ALL')}
                  style={[styles.chip, selectedBatchId === 'ALL' && styles.chipActive]}
                >
                  <Text style={[styles.chipText, selectedBatchId === 'ALL' && styles.chipTextActive]}>
                    All Batches
                  </Text>
                </TouchableOpacity>
                {batches.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    onPress={() => setSelectedBatchId(b.id)}
                    style={[styles.chip, selectedBatchId === b.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, selectedBatchId === b.id && styles.chipTextActive]}>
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
                  onPress={() => setFeeFilter(f)}
                  style={[styles.chip, feeFilter === f && styles.chipActive]}
                >
                  <Text style={[styles.chipText, feeFilter === f && styles.chipTextActive]}>
                    {f === 'ALL'
                      ? `All (${batchFilteredStudents.length})`
                      : f === 'PAID'
                      ? `Paid (${paidCount})`
                      : `Unpaid (${unpaidCount})`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search student name or phone..."
              placeholderTextColor="#94a3b8"
              style={styles.searchInput}
            />

            {filteredStudents.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No matching students found.</Text>
              </View>
            ) : (
              filteredStudents.map((s) => {
                const trend = trendMap[s.id];
                const isPaid = paidStudentIds.has(s.id);
                return (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => loadStudentDetails(s)}
                    style={styles.rowCard}
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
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
                        styles.badge,
                        isPaid ? styles.paidBadge : styles.unpaidBadge,
                      ]}
                    >
                      {isPaid ? 'PAID' : 'UNPAID'}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  topSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  content: { padding: 16 },
  heroCard: {
    backgroundColor: '#0f766e',
    borderRadius: 18,
    padding: 14,
  },
  heroName: { fontSize: 16, fontWeight: '800', color: '#ffffff' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  heroPhone: { fontSize: 12, color: '#ccfbf1' },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
  },
  statLabel: { fontSize: 9, fontWeight: '800', color: '#ccfbf1' },
  statValue: { fontSize: 13, fontWeight: '800', color: '#ffffff', marginTop: 2 },
  feeBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  feeBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  sectionHeading: { fontSize: 13, fontWeight: '800', color: '#0f172a', marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#0d9488', borderColor: '#0d9488' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  searchInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  rowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  itemSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  badge: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  paidBadge: { backgroundColor: '#dcfce7', color: '#15803d' },
  unpaidBadge: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center', paddingVertical: 8 },
});