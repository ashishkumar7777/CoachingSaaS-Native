import React, { useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Clock } from 'lucide-react-native';

export interface StudentAssignmentItem {
  id: string | number;
  title: string;
  subject: string;
  dueDate: string;
  status: 'Pending' | 'Submitted' | string;
}

export interface StudentAssignmentsScreenProps {
  enrolledSubjects: string[];
  assignments?: StudentAssignmentItem[];
  onBack: () => void;
}

const DEFAULT_ASSIGNMENTS: StudentAssignmentItem[] = [
  {
    id: 1,
    title: 'Calculus Problem Set 4',
    subject: 'Mathematics',
    dueDate: 'Tomorrow, 5:00 PM',
    status: 'Pending',
  },
  {
    id: 2,
    title: 'Optics Lab Report',
    subject: 'Physics',
    dueDate: '22 Sep 2026',
    status: 'Submitted',
  },
  {
    id: 3,
    title: 'Organic Reaction Mechanism',
    subject: 'Chemistry',
    dueDate: '24 Sep 2026',
    status: 'Pending',
  },
];

export const StudentAssignmentsScreen: React.FC<StudentAssignmentsScreenProps> = ({
  enrolledSubjects,
  assignments = DEFAULT_ASSIGNMENTS,
  onBack,
}) => {
  const insets = useSafeAreaInsets();

  const filteredAssignments = useMemo(
    () =>
      assignments.filter((item) =>
        enrolledSubjects.some((sub) => sub.toLowerCase() === item.subject.toLowerCase())
      ),
    [assignments, enrolledSubjects]
  );

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Assigned Homework</Text>
          <Text style={styles.topSub}>{filteredAssignments.length} Task(s)</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        {filteredAssignments.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No homework tasks for your enrolled subjects.</Text>
          </View>
        ) : (
          filteredAssignments.map((item) => {
            const isSubmitted = item.status === 'Submitted';
            return (
              <View key={item.id} style={styles.rowCard}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.subjectTag}>{item.subject}</Text>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <View style={styles.dueRow}>
                    <Clock size={12} color="#94a3b8" />
                    <Text style={styles.itemSub}>Due: {item.dueDate}</Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.statusBadge,
                    isSubmitted ? styles.submittedBadge : styles.pendingBadge,
                  ]}
                >
                  {item.status}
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
  subjectTag: { fontSize: 11, fontWeight: '700', color: '#2563eb' },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a', marginTop: 1 },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  itemSub: { fontSize: 11, color: '#64748b' },
  statusBadge: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  submittedBadge: { backgroundColor: '#dcfce7', color: '#15803d' },
  pendingBadge: { backgroundColor: '#fef3c7', color: '#b45309' },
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