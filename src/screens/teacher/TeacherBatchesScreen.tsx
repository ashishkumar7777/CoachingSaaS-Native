import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronRight, Layers, Users } from 'lucide-react-native';

export interface TeacherBatchItem {
  id: string;
  name: string;
  fee_amount?: number;
  billing_cycle?: string;
  student_ids: string[];
}

export interface TeacherBatchStudent {
  id: string;
  name: string;
  phone: string;
  class_name?: string;
  attendance_rate?: number;
}

export interface TeacherBatchesScreenProps {
  batches: TeacherBatchItem[];
  students: TeacherBatchStudent[];
  fallbackClasses: string[];
  fallbackSubject: string;
  onBack: () => void;
  onSelectStudent?: (student: TeacherBatchStudent) => void;
  onOpenAttendanceForBatch: (batchId: string) => void;
  onOpenMarksForBatch: (batchId: string) => void;
}

export const TeacherBatchesScreen: React.FC<TeacherBatchesScreenProps> = ({
  batches,
  students,
  fallbackClasses,
  fallbackSubject,
  onBack,
  onSelectStudent,
  onOpenAttendanceForBatch,
  onOpenMarksForBatch,
}) => {
  const insets = useSafeAreaInsets();
  const [openedBatchId, setOpenedBatchId] = useState<string | null>(null);

  const openedBatch = useMemo(
    () => batches.find((b) => b.id === openedBatchId) ?? null,
    [batches, openedBatchId]
  );

  const batchStudents = useMemo(() => {
    if (!openedBatch) return [];
    const ids = new Set(openedBatch.student_ids);
    return students.filter((s) => ids.has(s.id));
  }, [openedBatch, students]);

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity
          onPress={() => {
            if (openedBatch) {
              setOpenedBatchId(null);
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
            {openedBatch ? openedBatch.name : `My Batches (${batches.length})`}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {openedBatch
              ? `${batchStudents.length} enrolled students`
              : batches.length > 0
              ? 'Tap any batch to view students'
              : `${fallbackSubject} • ${fallbackClasses.join(', ')}`}
          </Text>
        </View>

        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        {openedBatch ? (
          <>
            <View style={styles.actionRow}>
              <TouchableOpacity
                onPress={() => onOpenAttendanceForBatch(openedBatch.id)}
                style={[styles.actionBtn, styles.attendanceBtn]}
                activeOpacity={0.85}
              >
                <Text style={styles.actionBtnText}>Mark Attendance</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onOpenMarksForBatch(openedBatch.id)}
                style={[styles.actionBtn, styles.marksBtn]}
                activeOpacity={0.85}
              >
                <Text style={styles.actionBtnText}>Enter Marks</Text>
              </TouchableOpacity>
            </View>

            {batchStudents.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No students in this batch</Text>
                <Text style={styles.emptySub}>
                  Students assigned to this batch by the institute director will appear here.
                </Text>
              </View>
            ) : (
              batchStudents.map((st) => (
                <TouchableOpacity
                  key={st.id}
                  style={styles.studentCard}
                  onPress={() => onSelectStudent?.(st)}
                  disabled={!onSelectStudent}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.studentName}>
                      {st.name} • {st.class_name || '10th'}
                    </Text>
                    <Text style={styles.studentMeta}>
                      {st.phone} • Attendance: {st.attendance_rate ?? 100}%
                    </Text>
                  </View>
                  {onSelectStudent && <ChevronRight size={16} color="#94a3b8" />}
                </TouchableOpacity>
              ))
            )}
          </>
        ) : batches.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconBox}>
              <Layers size={20} color="#059669" />
            </View>
            <Text style={styles.emptyTitle}>No custom batches assigned yet</Text>
            <Text style={styles.emptySub}>
              Currently using {fallbackSubject} ({fallbackClasses.join(', ')}). Ask the director to
              assign batches in Class Groups.
            </Text>
          </View>
        ) : (
          batches.map((batch) => (
            <TouchableOpacity
              key={batch.id}
              style={styles.batchCard}
              onPress={() => setOpenedBatchId(batch.id)}
              activeOpacity={0.8}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.batchTitle}>{batch.name}</Text>
                <Text style={styles.batchMeta}>
                  {batch.billing_cycle ? batch.billing_cycle.replace('_', ' ') : 'Batch'}
                  {typeof batch.fee_amount === 'number' && batch.fee_amount > 0
                    ? ` · ₹${Number(batch.fee_amount).toLocaleString('en-IN')}`
                    : ''}
                </Text>
              </View>

              <View style={styles.batchRight}>
                <View style={styles.countPill}>
                  <Users size={12} color="#059669" />
                  <Text style={styles.countText}>{batch.student_ids.length}</Text>
                </View>
                <ChevronRight size={18} color="#94a3b8" />
              </View>
            </TouchableOpacity>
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
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  actionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  attendanceBtn: { backgroundColor: '#059669' },
  marksBtn: { backgroundColor: '#7e22ce' },
  actionBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  batchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  batchTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  batchMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    textTransform: 'capitalize',
  },
  batchRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  studentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  studentName: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  studentMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  emptyIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  emptySub: { fontSize: 12, color: '#64748b', textAlign: 'center' },
});