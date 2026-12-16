import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronRight, Plus, UserCheck, Users } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import {
  BillingCycle,
  ClassGroup,
  createClassGroup,
  getClassGroups,
} from '../../services/classGroupsService';
import {
  BatchEnrollmentRow,
  BatchStudentProfile,
  BatchStudentsScreen,
} from './BatchStudentsScreen';

interface TeacherProfile {
  id: string;
  name: string | null;
  phone: string | null;
}

type BatchGroupWithTeacher = ClassGroup & {
  teacher_id?: string | null;
};

export interface OwnerClassGroupsScreenProps {
  instituteId: string;
  onBack: () => void;
  onDataChanged?: () => void;
}

const BILLING_CYCLES: BillingCycle[] = ['monthly', 'quarterly', 'yearly', 'one_time'];

export const OwnerClassGroupsScreen: React.FC<OwnerClassGroupsScreenProps> = ({
  instituteId,
  onBack,
  onDataChanged,
}) => {
  const insets = useSafeAreaInsets();

  const [groups, setGroups] = useState<BatchGroupWithTeacher[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [students, setStudents] = useState<BatchStudentProfile[]>([]);
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [enrollments, setEnrollments] = useState<BatchEnrollmentRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Teacher assignment picker state for a specific batch
  const [teacherPickerGroupId, setTeacherPickerGroupId] = useState<string | null>(null);
  const [assigningTeacherId, setAssigningTeacherId] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [newFeeAmount, setNewFeeAmount] = useState<string>('');
  const [newBillingCycle, setNewBillingCycle] = useState<BillingCycle>('monthly');

  const loadScreenData = useCallback(async () => {
    if (!instituteId) return;
    setLoading(true);
    try {
      const [groupList, studentRes, teacherRes, enrollmentRes] = await Promise.all([
        getClassGroups(instituteId),
        supabase
          .from('profiles')
          .select('id, name, phone')
          .eq('institute_id', instituteId)
          .eq('role', 'student')
          .order('name', { ascending: true }),
        supabase
          .from('profiles')
          .select('id, name, phone')
          .eq('institute_id', instituteId)
          .eq('role', 'teacher')
          .order('name', { ascending: true }),
        supabase
          .from('student_class_groups')
          .select('student_id, class_group_id, is_active')
          .eq('institute_id', instituteId)
          .eq('is_active', true),
      ]);

      if (studentRes.error) throw studentRes.error;
      if (teacherRes.error) throw teacherRes.error;
      if (enrollmentRes.error) throw enrollmentRes.error;

      setGroups(groupList as BatchGroupWithTeacher[]);
      setStudents((studentRes.data ?? []) as BatchStudentProfile[]);
      setTeachers((teacherRes.data ?? []) as TeacherProfile[]);
      setEnrollments((enrollmentRes.data ?? []) as BatchEnrollmentRow[]);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load class groups');
    } finally {
      setLoading(false);
    }
  }, [instituteId]);

  useEffect(() => {
    loadScreenData();
  }, [loadScreenData]);

  const teacherMap = useMemo(() => {
    const map: Record<string, TeacherProfile> = {};
    for (const t of teachers) {
      map[t.id] = t;
    }
    return map;
  }, [teachers]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? null,
    [groups, activeGroupId]
  );

  const groupStudentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const row of enrollments) {
      if (row.is_active) {
        counts[row.class_group_id] = (counts[row.class_group_id] ?? 0) + 1;
      }
    }
    return counts;
  }, [enrollments]);

  const handleCreateGroup = async () => {
    const trimmedName = newGroupName.trim();
    if (!trimmedName) {
      Alert.alert('Validation', 'Please enter a batch or class group name.');
      return;
    }

    const parsedFee = newFeeAmount.trim() ? Number(newFeeAmount.trim()) : 0;
    if (Number.isNaN(parsedFee) || parsedFee < 0) {
      Alert.alert('Validation', 'Please enter a valid fee amount.');
      return;
    }

    setSaving(true);
    try {
      const created = await createClassGroup({
        instituteId,
        name: trimmedName,
        feeAmount: parsedFee,
        billingCycle: newBillingCycle,
      });

      setGroups((prev) => [...prev, created as BatchGroupWithTeacher]);
      setNewGroupName('');
      setNewFeeAmount('');
      setNewBillingCycle('monthly');
      setShowCreateForm(false);
      onDataChanged?.();
    } catch (err: any) {
      Alert.alert('Could not create batch', err?.message || 'Try a different name.');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTeacherToBatch = async (groupId: string, teacherId: string | null) => {
    setAssigningTeacherId(teacherId ?? 'NONE');
    try {
      const { error } = await supabase
        .from('class_groups')
        .update({ teacher_id: teacherId })
        .eq('id', groupId)
        .eq('institute_id', instituteId);

      if (error) throw error;

      setGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, teacher_id: teacherId } : g))
      );
      setTeacherPickerGroupId(null);
      onDataChanged?.();
    } catch (err: any) {
      Alert.alert(
        'Could not assign teacher',
        err?.message || 'Ensure class_groups has a teacher_id column.'
      );
    } finally {
      setAssigningTeacherId(null);
    }
  };

  const handleStudentAssigned = (studentId: string, classGroupId: string) => {
    setEnrollments((prev) => {
      const exists = prev.some(
        (e) => e.student_id === studentId && e.class_group_id === classGroupId
      );
      if (exists) {
        return prev.map((e) =>
          e.student_id === studentId && e.class_group_id === classGroupId
            ? { ...e, is_active: true }
            : e
        );
      }
      return [
        ...prev,
        { student_id: studentId, class_group_id: classGroupId, is_active: true },
      ];
    });
    onDataChanged?.();
  };

  if (activeGroup) {
    return (
      <BatchStudentsScreen
        instituteId={instituteId}
        group={activeGroup}
        students={students}
        enrollments={enrollments}
        onBack={() => setActiveGroupId(null)}
        onAssigned={handleStudentAssigned}
      />
    );
  }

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
            Class Groups ({groups.length})
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Tap batch for students · Assign teacher below
          </Text>
        </View>

        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => setShowCreateForm((prev) => !prev)}
          activeOpacity={0.85}
        >
          <Plus size={15} color="#ffffff" />
          <Text style={styles.createBtnText}>
            {showCreateForm ? 'Close' : 'Add'}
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
        {showCreateForm && (
          <View style={styles.formCard}>
            <Text style={styles.formHeading}>New Class Group / Batch</Text>

            <Text style={styles.label}>Batch / Class Group Name</Text>
            <TextInput
              style={styles.input}
              placeholder='e.g. "CBSE Class 10 Maths" or "NEET 2027 Repeaters"'
              placeholderTextColor="#94a3b8"
              value={newGroupName}
              onChangeText={setNewGroupName}
            />

            <Text style={styles.label}>Fee Amount (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={newFeeAmount}
              onChangeText={setNewFeeAmount}
            />

            <Text style={styles.label}>Billing Cycle</Text>
            <View style={styles.cycleRow}>
              {BILLING_CYCLES.map((cycle) => {
                const active = newBillingCycle === cycle;
                return (
                  <TouchableOpacity
                    key={cycle}
                    style={[styles.cycleChip, active && styles.cycleChipActive]}
                    onPress={() => setNewBillingCycle(cycle)}
                  >
                    <Text style={[styles.cycleText, active && styles.cycleTextActive]}>
                      {cycle.replace('_', ' ')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleCreateGroup}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Saving...' : 'Save Batch'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color="#4f46e5" />
          </View>
        ) : groups.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No batches created yet</Text>
            <Text style={styles.emptySub}>
              Tap "+ Add" above to add your first batch.
            </Text>
          </View>
        ) : (
          <View style={styles.batchList}>
            {groups.map((group) => {
              const count = groupStudentCounts[group.id] ?? 0;
              const assignedTeacher = group.teacher_id ? teacherMap[group.teacher_id] : null;
              const isPickerOpen = teacherPickerGroupId === group.id;

              return (
                <View key={group.id} style={styles.batchRowCard}>
                  <TouchableOpacity
                    style={styles.batchMainTap}
                    onPress={() => setActiveGroupId(group.id)}
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.batchTitle}>{group.name}</Text>
                      <Text style={styles.batchMeta}>
                        ₹{Number(group.fee_amount ?? 0)} · {group.billing_cycle.replace('_', ' ')}
                      </Text>
                    </View>

                    <View style={styles.batchRight}>
                      <View style={styles.countBadge}>
                        <Users size={12} color="#4f46e5" />
                        <Text style={styles.countText}>{count}</Text>
                      </View>
                      <ChevronRight size={18} color="#94a3b8" />
                    </View>
                  </TouchableOpacity>

                  <View style={styles.teacherBar}>
                    <View style={styles.teacherInfo}>
                      <UserCheck size={13} color={assignedTeacher ? '#059669' : '#64748b'} />
                      <Text style={styles.teacherLabel}>
                        {assignedTeacher
                          ? `Teacher: ${assignedTeacher.name || 'Assigned'}`
                          : 'No teacher assigned'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.assignTeacherBtn}
                      onPress={() =>
                        setTeacherPickerGroupId((prev) => (prev === group.id ? null : group.id))
                      }
                      activeOpacity={0.8}
                    >
                      <Text style={styles.assignTeacherBtnText}>
                        {isPickerOpen ? 'Close' : assignedTeacher ? 'Change' : 'Assign Teacher'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {isPickerOpen && (
                    <View style={styles.teacherPickerBox}>
                      {teachers.length === 0 ? (
                        <Text style={styles.mutedText}>
                          No teachers found in this institute.
                        </Text>
                      ) : (
                        <>
                          {teachers.map((t) => {
                            const isSelected = group.teacher_id === t.id;
                            return (
                              <TouchableOpacity
                                key={t.id}
                                style={styles.teacherOptionRow}
                                onPress={() => handleAssignTeacherToBatch(group.id, t.id)}
                                disabled={Boolean(assigningTeacherId)}
                              >
                                <View>
                                  <Text style={styles.teacherOptionName}>
                                    {t.name || 'Unnamed Teacher'}
                                  </Text>
                                  <Text style={styles.teacherOptionPhone}>
                                    {t.phone || 'No phone'}
                                  </Text>
                                </View>
                                {isSelected && <Check size={16} color="#4f46e5" />}
                              </TouchableOpacity>
                            );
                          })}

                          {group.teacher_id && (
                            <TouchableOpacity
                              style={styles.unassignBtn}
                              onPress={() => handleAssignTeacherToBatch(group.id, null)}
                              disabled={Boolean(assigningTeacherId)}
                            >
                              <Text style={styles.unassignBtnText}>Unassign Teacher</Text>
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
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
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#4f46e5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    padding: 16,
    paddingBottom: 36,
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  formHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0f172a',
  },
  cycleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  cycleChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  cycleChipActive: {
    backgroundColor: '#4f46e5',
  },
  cycleText: {
    fontSize: 12,
    color: '#334155',
    textTransform: 'capitalize',
  },
  cycleTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  saveBtn: {
    marginTop: 14,
    backgroundColor: '#4f46e5',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  batchList: {
    gap: 10,
  },
  batchRowCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  batchMainTap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  batchTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  batchMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    textTransform: 'capitalize',
  },
  batchRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4f46e5',
  },
  teacherBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  teacherInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  teacherLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  assignTeacherBtn: {
    backgroundColor: '#eef2ff',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  assignTeacherBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4f46e5',
  },
  teacherPickerBox: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  teacherOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  teacherOptionName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  teacherOptionPhone: {
    fontSize: 11,
    color: '#64748b',
  },
  unassignBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  unassignBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  mutedText: {
    fontSize: 12,
    color: '#64748b',
    paddingVertical: 4,
  },
  centerBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  emptySub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    textAlign: 'center',
  },
});