import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { OwnerFeePaymentItem, OwnerStudentItem } from './OwnerFeeLedgerScreen';

interface OwnerStudent360ScreenProps {
  instituteId: string;
  students: OwnerStudentItem[];
  feePayments: OwnerFeePaymentItem[];
  onBack: () => void;
}

interface TestRecord {
  id: string;
  test_name: string;
  subject: string;
  marks_obtained: number;
  total_marks: number;
  grade: string;
  test_date: string;
}

export const OwnerStudent360Screen: React.FC<OwnerStudent360ScreenProps> = ({
  instituteId,
  students,
  feePayments,
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const currentMonthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(
    2,
    '0'
  )}`;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tests, setTests] = useState<TestRecord[]>([]);

  useEffect(() => {
    const loadTests = async () => {
      if (!selectedId) {
        setTests([]);
        return;
      }
      const { data } = await supabase
        .from('test_results')
        .select('id, test_name, subject, marks_obtained, total_marks, grade, test_date')
        .eq('institute_id', instituteId)
        .eq('student_id', selectedId)
        .order('test_date', { ascending: false });
      if (data) setTests(data as TestRecord[]);
    };
    loadTests();
  }, [selectedId, instituteId]);

  const isPaidNow = (studentId: string) =>
    feePayments.some(
      (p) => p.student_id === studentId && p.fee_month === currentMonthKey && p.status === 'PAID'
    );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      const matchesSearch =
        !q || s.name.toLowerCase().includes(q) || (s.phone || '').toLowerCase().includes(q);
      const paid = isPaidNow(s.id);
      const matchesStatus =
        statusFilter === 'ALL' ? true : statusFilter === 'PAID' ? paid : !paid;
      return matchesSearch && matchesStatus;
    });
  }, [students, feePayments, query, statusFilter, currentMonthKey]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedId) || null,
    [students, selectedId]
  );

  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top, 16) + 8 },
        ]}
      >
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Student 360° Directory</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
      >
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search student name or mobile..."
          style={styles.input}
        />

        <View style={styles.chipRow}>
          {(['ALL', 'PAID', 'UNPAID'] as const).map((f) => (
            <TouchableOpacity
              key={f}
              onPress={() => setStatusFilter(f)}
              style={[styles.chip, statusFilter === f && styles.chipActive]}
            >
              <Text style={[styles.chipText, statusFilter === f && styles.chipTextActive]}>
                {f}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {filtered.map((s) => {
          const paid = isPaidNow(s.id);
          const active = selectedId === s.id;
          return (
            <TouchableOpacity
              key={s.id}
              onPress={() => setSelectedId(active ? null : s.id)}
              style={[styles.card, active && styles.cardActive]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  {s.name} • {s.class_name || '10th'}
                </Text>
                <Text style={styles.meta}>
                  {s.phone} • Attendance: {s.attendance_rate ?? 100}% • {paid ? 'PAID' : 'DUE'}
                </Text>
              </View>
              <Text style={styles.feeText}>
                ₹{(s.monthly_fee || 1500).toLocaleString('en-IN')}/mo
              </Text>
            </TouchableOpacity>
          );
        })}

        {selectedStudent && (
          <View style={styles.detailBox}>
            <Text style={styles.detailTitle}>{selectedStudent.name} — 360° Summary</Text>
            <Text style={styles.meta}>
              Subjects: {selectedStudent.enrolled_subjects?.join(', ') || 'General'}
            </Text>
            <Text style={[styles.detailTitle, { marginTop: 8 }]}>Recent Test Scores</Text>
            {tests.length === 0 ? (
              <Text style={styles.meta}>No test records found.</Text>
            ) : (
              tests.map((t) => (
                <Text key={t.id} style={styles.testLine}>
                  {t.test_name} ({t.subject}): {t.marks_obtained}/{t.total_marks} ({t.grade})
                </Text>
              ))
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
    paddingTop: 18,
    paddingBottom: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  content: { padding: 16, paddingBottom: 36, gap: 10 },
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
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  chipActive: { backgroundColor: '#0891b2', borderColor: '#0891b2' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#ffffff' },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardActive: { borderColor: '#0891b2' },
  name: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  feeText: { fontSize: 12, fontWeight: '800', color: '#0f172a' },
  detailBox: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    gap: 4,
  },
  detailTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  testLine: { fontSize: 12, color: '#334155', marginTop: 2 },
});