import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { TeacherStudentProfile } from './TeacherStudentsScreen';

export interface TeacherFeesScreenProps {
  instituteId: string;
  currentMonthKey: string;
  currentMonthLabel: string;
  todayIso: string;
  unpaidStudents: TeacherStudentProfile[];
  onBack: () => void;
  onFeeUpdated: () => Promise<void> | void;
}

export const TeacherFeesScreen: React.FC<TeacherFeesScreenProps> = ({
  instituteId,
  currentMonthKey,
  currentMonthLabel,
  todayIso,
  unpaidStudents,
  onBack,
  onFeeUpdated,
}) => {
  const insets = useSafeAreaInsets();
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleMarkPaid = async (student: TeacherStudentProfile) => {
    setUpdatingId(student.id);
    try {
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

      await supabase
        .from('profiles')
        .update({ fee_status: 'PAID' })
        .eq('id', student.id)
        .eq('institute_id', instituteId);

      await onFeeUpdated();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update fee status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            Pending Dues ({currentMonthLabel})
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {unpaidStudents.length} student(s) pending
          </Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.hintText}>
          Students with pending dues for {currentMonthLabel}:
        </Text>

        {unpaidStudents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>All Clear!</Text>
            <Text style={styles.emptySub}>
              All students have cleared their {currentMonthLabel} fees.
            </Text>
          </View>
        ) : (
          unpaidStudents.map((s) => (
            <View key={s.id} style={styles.rowCard}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.studentName}>
                  {s.name} ({s.class_name || '10th'})
                </Text>
                <Text style={styles.overdueText}>
                  Fee Overdue: ₹{(Number(s.monthly_fee) || 1500).toLocaleString('en-IN')}
                </Text>
              </View>

              <TouchableOpacity
                disabled={updatingId === s.id}
                onPress={() => handleMarkPaid(s)}
                style={styles.paidBtn}
                activeOpacity={0.85}
              >
                <Text style={styles.paidBtnText}>
                  {updatingId === s.id ? 'Saving...' : 'Mark Paid'}
                </Text>
              </TouchableOpacity>
            </View>
          ))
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
  content: { padding: 16, gap: 10 },
  hintText: { fontSize: 12, color: '#64748b' },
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
  studentName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  overdueText: { fontSize: 11, color: '#e11d48', fontWeight: '700', marginTop: 2 },
  paidBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  paidBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  emptySub: { fontSize: 12, color: '#64748b', textAlign: 'center' },
});