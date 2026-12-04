import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface OwnerStudentItem {
  id: string;
  name: string;
  phone: string;
  class_name?: string;
  enrolled_subjects?: string[];
  fee_status?: 'PAID' | 'UNPAID';
  monthly_fee?: number;
  attendance_rate?: number;
}

export interface OwnerFeePaymentItem {
  id: string;
  student_id: string;
  institute_id?: string;
  fee_month: string;
  amount: number;
  status: 'PAID';
  payment_mode?: string;
  paid_date?: string;
}

interface OwnerFeeLedgerScreenProps {
  instituteId: string;
  students: OwnerStudentItem[];
  feePayments: OwnerFeePaymentItem[];
  onBack: () => void;
  onDataChanged: () => Promise<void> | void;
}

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

export const OwnerFeeLedgerScreen: React.FC<OwnerFeeLedgerScreenProps> = ({
  instituteId,
  students,
  feePayments,
  onBack,
  onDataChanged,
}) => {
  const insets = useSafeAreaInsets();
  const currentMonthKey = getMonthKey(new Date());
  const [ledgerDate, setLedgerDate] = useState<Date>(new Date());
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const selectedMonthKey = getMonthKey(ledgerDate);

  const getPaymentForMonth = (studentId: string, monthKey: string) =>
    feePayments.find(
      (p) => p.student_id === studentId && p.fee_month === monthKey && p.status === 'PAID'
    );

  const paidStudents = useMemo(
    () => students.filter((s) => Boolean(getPaymentForMonth(s.id, selectedMonthKey))),
    [students, feePayments, selectedMonthKey]
  );

  const unpaidStudents = useMemo(
    () => students.filter((s) => !getPaymentForMonth(s.id, selectedMonthKey)),
    [students, feePayments, selectedMonthKey]
  );

  const collected = useMemo(
    () =>
      paidStudents.reduce((sum, s) => {
        const rec = getPaymentForMonth(s.id, selectedMonthKey);
        return sum + (Number(rec?.amount) || Number(s.monthly_fee) || 1500);
      }, 0),
    [paidStudents, feePayments, selectedMonthKey]
  );

  const pendingDue = useMemo(
    () =>
      unpaidStudents.reduce((sum, s) => sum + (Number(s.monthly_fee) || 1500), 0),
    [unpaidStudents]
  );

  const handleToggleFee = async (student: OwnerStudentItem) => {
    const existing = getPaymentForMonth(student.id, selectedMonthKey);
    const feeAmount = Number(student.monthly_fee) || 1500;
    setTogglingId(student.id);

    try {
      if (existing) {
        const { error } = await supabase.from('fee_payments').delete().eq('id', existing.id);
        if (error) throw error;

        if (selectedMonthKey === currentMonthKey) {
          await supabase
            .from('profiles')
            .update({ fee_status: 'UNPAID' })
            .eq('id', student.id)
            .eq('institute_id', instituteId);
        }
      } else {
        const todayStr = new Date().toISOString().split('T')[0];
        const { error } = await supabase.from('fee_payments').upsert(
          {
            student_id: student.id,
            institute_id: instituteId,
            fee_month: selectedMonthKey,
            amount: feeAmount,
            status: 'PAID',
            payment_mode: 'CASH/UPI',
            paid_date: todayStr,
          },
          { onConflict: 'student_id,fee_month' }
        );
        if (error) throw error;

        if (selectedMonthKey === currentMonthKey) {
          await supabase
            .from('profiles')
            .update({ fee_status: 'PAID' })
            .eq('id', student.id)
            .eq('institute_id', instituteId);
        }
      }

      await onDataChanged();
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update payment.');
    } finally {
      setTogglingId(null);
    }
  };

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
        <Text style={styles.topTitle}>Monthly Fee Ledger</Text>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
      >
        <View style={styles.monthBox}>
          <TouchableOpacity
            onPress={() =>
              setLedgerDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
            }
            style={styles.arrowBtn}
          >
            <ChevronLeft size={18} color="#4338ca" />
          </TouchableOpacity>

          <View style={{ alignItems: 'center' }}>
            <Text style={styles.monthText}>{formatMonthLabel(selectedMonthKey)}</Text>
            <Text style={styles.monthHint}>
              {selectedMonthKey === currentMonthKey ? 'Current Billing Month' : 'Historical Ledger'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() =>
              setLedgerDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
            }
            style={styles.arrowBtn}
          >
            <ChevronRight size={18} color="#4338ca" />
          </TouchableOpacity>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.collected}>
            Collected: ₹{collected.toLocaleString('en-IN')} ({paidStudents.length} Paid)
          </Text>
          <Text style={styles.due}>
            Pending Due: ₹{pendingDue.toLocaleString('en-IN')} ({unpaidStudents.length} Unpaid)
          </Text>
        </View>

        {students.map((s) => {
          const rec = getPaymentForMonth(s.id, selectedMonthKey);
          const isPaid = Boolean(rec);
          const isBusy = togglingId === s.id;

          return (
            <View key={s.id} style={styles.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  {s.name} • {s.class_name || '10th'}
                </Text>
                <Text style={styles.meta}>
                  ₹{(rec?.amount || s.monthly_fee || 1500).toLocaleString('en-IN')}/mo • {s.phone}
                </Text>
              </View>

              <TouchableOpacity
                disabled={isBusy}
                onPress={() => handleToggleFee(s)}
                style={[styles.pill, isPaid ? styles.paidPill : styles.unpaidPill]}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color="#0f172a" />
                ) : (
                  <Text style={[styles.pillText, isPaid ? styles.paidText : styles.unpaidText]}>
                    {isPaid ? 'PAID ✓' : 'UNPAID'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })}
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
  monthBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#eef2ff',
    padding: 12,
    borderRadius: 16,
  },
  arrowBtn: { backgroundColor: '#ffffff', padding: 8, borderRadius: 12 },
  monthText: { fontSize: 14, fontWeight: '800', color: '#1e1b4b' },
  monthHint: { fontSize: 11, fontWeight: '700', color: '#4f46e5', marginTop: 2 },
  summaryCard: {
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  collected: { fontSize: 13, fontWeight: '800', color: '#15803d' },
  due: { fontSize: 12, fontWeight: '700', color: '#be123c' },
  rowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  name: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  paidPill: { backgroundColor: '#dcfce7' },
  unpaidPill: { backgroundColor: '#fee2e2' },
  pillText: { fontSize: 10, fontWeight: '800' },
  paidText: { color: '#15803d' },
  unpaidText: { color: '#b91c1c' },
});