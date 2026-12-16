import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Plus } from 'lucide-react-native';
import { ClassGroup, assignStudentToClassGroup } from '../../services/classGroupsService';

export interface BatchStudentProfile {
  id: string;
  name: string | null;
  phone: string | null;
}

export interface BatchEnrollmentRow {
  student_id: string;
  class_group_id: string;
  is_active: boolean;
}

interface BatchStudentsScreenProps {
  instituteId: string;
  group: ClassGroup;
  students: BatchStudentProfile[];
  enrollments: BatchEnrollmentRow[];
  onBack: () => void;
  onAssigned: (studentId: string, classGroupId: string) => void;
}

export const BatchStudentsScreen: React.FC<BatchStudentsScreenProps> = ({
  instituteId,
  group,
  students,
  enrollments,
  onBack,
  onAssigned,
}) => {
  const insets = useSafeAreaInsets();
  const [showAssignList, setShowAssignList] = useState<boolean>(false);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const enrolledIds = useMemo(
    () =>
      new Set(
        enrollments
          .filter((e) => e.class_group_id === group.id && e.is_active)
          .map((e) => e.student_id)
      ),
    [enrollments, group.id]
  );

  const studentsInBatch = useMemo(
    () => students.filter((s) => enrolledIds.has(s.id)),
    [students, enrolledIds]
  );

  const unassignedStudents = useMemo(
    () => students.filter((s) => !enrolledIds.has(s.id)),
    [students, enrolledIds]
  );

  const handleAssign = async (studentId: string) => {
    setAssigningId(studentId);
    try {
      await assignStudentToClassGroup({
        instituteId,
        studentId,
        classGroupId: group.id,
      });
      onAssigned(studentId, group.id);
      setShowAssignList(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not assign student');
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) + 8 },
        ]}
      >
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {group.name}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {studentsInBatch.length} students · ₹{Number(group.fee_amount ?? 0)} (
            {group.billing_cycle.replace('_', ' ')})
          </Text>
        </View>

        <TouchableOpacity
          style={styles.assignTopBtn}
          onPress={() => setShowAssignList((prev) => !prev)}
          activeOpacity={0.85}
        >
          <Plus size={15} color="#ffffff" />
          <Text style={styles.assignTopBtnText}>
            {showAssignList ? 'Done' : 'Assign'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.body,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {showAssignList && (
          <View style={styles.assignCard}>
            <Text style={styles.assignHeading}>Select Student to Assign</Text>
            {unassignedStudents.length === 0 ? (
              <Text style={styles.mutedText}>
                All students are already enrolled in this batch.
              </Text>
            ) : (
              unassignedStudents.map((st) => (
                <TouchableOpacity
                  key={st.id}
                  style={styles.assignRow}
                  onPress={() => handleAssign(st.id)}
                  disabled={assigningId === st.id}
                >
                  <View>
                    <Text style={styles.studentName}>
                      {st.name || 'Unnamed Student'}
                    </Text>
                    <Text style={styles.studentPhone}>
                      {st.phone || 'No phone'}
                    </Text>
                  </View>
                  <Check size={16} color="#4f46e5" />
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        <View style={styles.listCard}>
          {studentsInBatch.length === 0 ? (
            <Text style={styles.mutedText}>
              No students in this batch yet. Tap "Assign" above to add.
            </Text>
          ) : (
            studentsInBatch.map((student) => (
              <View key={student.id} style={styles.studentRow}>
                <Text style={styles.studentName}>
                  {student.name || 'Unnamed Student'}
                </Text>
                <Text style={styles.studentPhone}>
                  {student.phone || 'No phone'}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '800',
  },
  headerSub: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 1,
  },
  assignTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#4f46e5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  assignTopBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    padding: 16,
    paddingBottom: 36,
    gap: 12,
  },
  assignCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  assignHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
  },
  assignRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  listCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  studentRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  studentName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  studentPhone: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  mutedText: {
    fontSize: 12,
    color: '#64748b',
    paddingVertical: 6,
  },
});