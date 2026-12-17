import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, ArrowLeft, CheckCircle2, Receipt } from 'lucide-react-native';

export interface StudentFeePaymentItem {
  id: string;
  student_id: string;
  institute_id?: string;
  fee_month: string;
  amount: number;
  status: string;
  paid_date?: string;
  created_at?: string;
}

export interface StudentFeesScreenProps {
  currentMonthDisplay: string;
  isPaid: boolean;
  loading: boolean;
  feeHistory: StudentFeePaymentItem[];
  onBack: () => void;
}

export const StudentFeesScreen: React.FC<StudentFeesScreenProps> = ({
  currentMonthDisplay,
  isPaid,
  loading,
  feeHistory,
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Fees Status & History</Text>
          <Text style={styles.topSub}>{currentMonthDisplay}</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.statusBanner, isPaid ? styles.statusPaid : styles.statusDue]}>
          <View>
            <Text style={styles.statusMonth}>{currentMonthDisplay} Status</Text>
            <Text style={[styles.statusTitle, isPaid ? styles.paidText : styles.dueText]}>
              {isPaid ? 'PAID ✓' : 'UNPAID (Pending Due)'}
            </Text>
          </View>
          {isPaid ? (
            <CheckCircle2 size={28} color="#16a34a" />
          ) : (
            <AlertCircle size={28} color="#e11d48" />
          )}
        </View>

        <View style={styles.historyHeader}>
          <View style={styles.historyTitleRow}>
            <Receipt size={15} color="#059669" />
            <Text style={styles.historyTitle}>Payment Receipt History</Text>
          </View>
          <Text style={styles.historyCount}>{feeHistory.length} Receipt(s)</Text>
        </View>

        {loading && feeHistory.length === 0 ? (
          <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 16 }} />
        ) : feeHistory.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No fee receipts recorded yet.</Text>
          </View>
        ) : (
          feeHistory.map((item) => (
            <View key={item.id} style={styles.rowCard}>
              <View style={{ flex: 1 }}>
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
  statusBanner: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusPaid: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  statusDue: { backgroundColor: '#fff1f2', borderColor: '#fecdd3' },
  statusMonth: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  statusTitle: { fontSize: 18, fontWeight: '800', marginTop: 2 },
  paidText: { color: '#15803d' },
  dueText: { color: '#e11d48' },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  historyTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyTitle: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  historyCount: { fontSize: 11, color: '#64748b', fontWeight: '600' },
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
  receiptPill: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
});