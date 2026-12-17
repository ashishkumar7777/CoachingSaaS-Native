import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2 } from 'lucide-react-native';

export interface StudentAttendanceLogItem {
  id: string;
  subject: string;
  attendance_date: string;
  status: 'PRESENT' | 'ABSENT';
}

export interface StudentAttendanceScreenProps {
  attendanceRate: number;
  logs: StudentAttendanceLogItem[];
  onBack: () => void;
}

export const StudentAttendanceScreen: React.FC<StudentAttendanceScreenProps> = ({
  attendanceRate,
  logs,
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
          <Text style={styles.topTitle}>Daily Attendance</Text>
          <Text style={styles.topSub}>Overall Record: {attendanceRate}%</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.banner}>
          <View>
            <Text style={styles.bannerLabel}>OVERALL RECORD</Text>
            <Text style={styles.bannerPct}>{attendanceRate}%</Text>
          </View>
          <CheckCircle2 size={32} color="#16a34a" />
        </View>

        {logs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No daily attendance entries recorded yet.</Text>
          </View>
        ) : (
          logs.map((log) => {
            const isPresent = log.status === 'PRESENT';
            return (
              <View key={log.id} style={styles.rowCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{log.subject}</Text>
                  <Text style={styles.itemSub}>{log.attendance_date}</Text>
                </View>
                <Text
                  style={[
                    styles.statusTag,
                    isPresent ? styles.presentTag : styles.absentTag,
                  ]}
                >
                  {log.status}
                </Text>
              </View>
            );
          })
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
  banner: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bannerLabel: { fontSize: 10, fontWeight: '800', color: '#15803d' },
  bannerPct: { fontSize: 24, fontWeight: '800', color: '#166534', marginTop: 2 },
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
  statusTag: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  presentTag: { backgroundColor: '#dcfce7', color: '#15803d' },
  absentTag: { backgroundColor: '#fee2e2', color: '#b91c1c' },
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