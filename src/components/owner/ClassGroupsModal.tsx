import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X, Plus, Users, Check } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import {
  BillingCycle,
  ClassGroup,
  assignStudentToClassGroup,
  createClassGroup,
  getClassGroups,
} from '../../services/classGroupsService';

interface StudentProfile {
  id: string;
  name: string | null;
  phone: string | null;
}

interface EnrollmentRow {
  student_id: string;
  class_group_id: string;
  is_active: boolean;
}

interface ClassGroupsModalProps {
  visible: boolean;
  instituteId: string;
  onClose: () => void;
  onUpdated?: () => void;
}

const BILLING_CYCLES: BillingCycle[] = ['monthly', 'quarterly', 'yearly', 'one_time'];

export const ClassGroupsModal: React.FC<ClassGroupsModalProps> = ({
  visible,
  instituteId,
  onClose,
  onUpdated,
}) => {
  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // Create new batch form
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [newFeeAmount, setNewFeeAmount] = useState<string>('');
  const [newBillingCycle, setNewBillingCycle] = useState<BillingCycle>('monthly');

  // Assign student drawer/section inside modal
  const [showAssignList, setShowAssignList] = useState<boolean>(false);

  const loadModalData = useCallback(async () => {
    if (!visible || !instituteId) return;
    setLoading(true);
    try {
      const [groupList, studentRes, enrollmentRes] = await Promise.all([
        getClassGroups(instituteId),
        supabase
          .from('profiles')
          .select('id, name, phone')
          .eq('institute_id', instituteId)
          .eq('role', 'student')
          .order('name', { ascending: true }),
        supabase
          .from('student_class_groups')
          .select('student_id, class_group_id, is_active')
          .eq('institute_id', instituteId)
          .eq('is_active', true),
      ]);

      if (studentRes.error) throw studentRes.error;
      if (enrollmentRes.error) throw enrollmentRes.error;

      setGroups(groupList);
      setStudents((studentRes.data ?? []) as StudentProfile[]);
      setEnrollments((enrollmentRes.data ?? []) as EnrollmentRow[]);

      setSelectedGroupId((prev) => {
        if (prev && groupList.some((g) => g.id === prev)) return prev;
        return groupList[0]?.id ?? null;
      });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load class groups');
    } finally {
      setLoading(false);
    }
  }, [visible, instituteId]);

  useEffect(() => {
    loadModalData();
  }, [loadModalData]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const groupStudentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const row of enrollments) {
      counts[row.class_group_id] = (counts[row.class_group_id] ?? 0) + 1;
    }
    return counts;
  }, [enrollments]);

  const enrolledIdsInGroup = useMemo(() => {
    if (!selectedGroupId) return new Set<string>();
    return new Set(
      enrollments
        .filter((e) => e.class_group_id === selectedGroupId)
        .map((e) => e.student_id)
    );
  }, [enrollments, selectedGroupId]);

  const studentsInGroup = useMemo(
    () => students.filter((s) => enrolledIdsInGroup.has(s.id)),
    [students, enrolledIdsInGroup]
  );

  const unassignedStudents = useMemo(
    () => students.filter((s) => !enrolledIdsInGroup.has(s.id)),
    [students, enrolledIdsInGroup]
  );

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

      setGroups((prev) => [...prev, created]);
      setSelectedGroupId(created.id);
      setNewGroupName('');
      setNewFeeAmount('');
      setNewBillingCycle('monthly');
      setShowCreateForm(false);
      onUpdated?.();
    } catch (err: any) {
      Alert.alert('Could not create group', err?.message || 'Try a different name.');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignStudent = async (studentId: string) => {
    if (!selectedGroupId) return;
    setSaving(true);
    try {
      await assignStudentToClassGroup({
        instituteId,
        studentId,
        classGroupId: selectedGroupId,
      });

      setEnrollments((prev) => {
        const exists = prev.some(
          (e) => e.student_id === studentId && e.class_group_id === selectedGroupId
        );
        if (exists) {
          return prev.map((e) =>
            e.student_id === studentId && e.class_group_id === selectedGroupId
              ? { ...e, is_active: true }
              : e
          );
        }
        return [
          ...prev,
          { student_id: studentId, class_group_id: selectedGroupId, is_active: true },
        ];
      });

      setShowAssignList(false);
      onUpdated?.();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not assign student');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Top Modal Header */}
          <View style={styles.topHeader}>
            <View>
              <Text style={styles.modalTitle}>Class Groups & Batches</Text>
              <Text style={styles.modalSubtitle}>
                {groups.length} {groups.length === 1 ? 'batch' : 'batches'} ·{' '}
                {students.length} total students
              </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.createBtn}
                onPress={() => setShowCreateForm((prev) => !prev)}
                activeOpacity={0.8}
              >
                <Plus size={14} color="#ffffff" />
                <Text style={styles.createBtnText}>
                  {showCreateForm ? 'Cancel' : 'Create New'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.closeIconBtn} onPress={onClose}>
                <X size={18} color="#334155" />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Create New Batch Form */}
            {showCreateForm && (
              <View style={styles.formCard}>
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
                <ActivityIndicator size="small" color="#7e22ce" />
              </View>
            ) : groups.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>No batches created yet</Text>
                <Text style={styles.emptySub}>
                  Tap "Create New" above to add your first class group or batch.
                </Text>
              </View>
            ) : (
              <>
                {/* Created Groups List */}
                <Text style={styles.sectionLabel}>Created Batches</Text>
                <View style={styles.groupsWrap}>
                  {groups.map((group) => {
                    const active = group.id === selectedGroupId;
                    const count = groupStudentCounts[group.id] ?? 0;
                    return (
                      <TouchableOpacity
                        key={group.id}
                        style={[styles.groupBox, active && styles.groupBoxActive]}
                        onPress={() => {
                          setSelectedGroupId(group.id);
                          setShowAssignList(false);
                        }}
                        activeOpacity={0.8}
                      >
                        <View style={styles.groupBoxTop}>
                          <Text style={[styles.groupName, active && styles.groupNameActive]}>
                            {group.name}
                          </Text>
                          <View style={[styles.countPill, active && styles.countPillActive]}>
                            <Users size={11} color={active ? '#ffffff' : '#475569'} />
                            <Text style={[styles.countText, active && styles.countTextActive]}>
                              {count}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.groupMeta, active && styles.groupMetaActive]}>
                          ₹{Number(group.fee_amount ?? 0)} · {group.billing_cycle.replace('_', ' ')}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Students Inside Selected Batch */}
                {selectedGroup && (
                  <View style={styles.studentsCard}>
                    <View style={styles.studentsHeader}>
                      <View>
                        <Text style={styles.studentsTitle}>
                          Students in {selectedGroup.name}
                        </Text>
                        <Text style={styles.studentsSub}>
                          {studentsInGroup.length} enrolled
                        </Text>
                      </View>

                      <TouchableOpacity
                        style={styles.assignBtn}
                        onPress={() => setShowAssignList((prev) => !prev)}
                      >
                        <Text style={styles.assignBtnText}>
                          {showAssignList ? 'Done' : '+ Assign Student'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {showAssignList && (
                      <View style={styles.assignBox}>
                        <Text style={styles.assignHeading}>Select Student to Add</Text>
                        {unassignedStudents.length === 0 ? (
                          <Text style={styles.mutedText}>
                            All students are already added to this batch.
                          </Text>
                        ) : (
                          unassignedStudents.map((st) => (
                            <TouchableOpacity
                              key={st.id}
                              style={styles.assignRow}
                              onPress={() => handleAssignStudent(st.id)}
                              disabled={saving}
                            >
                              <View>
                                <Text style={styles.studentName}>
                                  {st.name || 'Unnamed Student'}
                                </Text>
                                <Text style={styles.studentPhone}>
                                  {st.phone || 'No phone'}
                                </Text>
                              </View>
                              <Check size={16} color="#7e22ce" />
                            </TouchableOpacity>
                          ))
                        )}
                      </View>
                    )}

                    {studentsInGroup.length === 0 ? (
                      <Text style={styles.mutedText}>
                        No students in this batch yet. Tap "+ Assign Student" to add.
                      </Text>
                    ) : (
                      studentsInGroup.map((student) => (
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
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
    paddingHorizontal: 18,
    maxHeight: '88%',
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#7e22ce',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingTop: 14,
    paddingBottom: 28,
  },
  formCard: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
    backgroundColor: '#e2e8f0',
  },
  cycleChipActive: {
    backgroundColor: '#7e22ce',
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
    marginTop: 12,
    backgroundColor: '#0f172a',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
  },
  groupsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  groupBox: {
    width: '48%',
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  groupBoxActive: {
    backgroundColor: '#f3e8ff',
    borderColor: '#7e22ce',
  },
  groupBoxTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 6,
  },
  groupName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
  },
  groupNameActive: {
    color: '#581c87',
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countPillActive: {
    backgroundColor: '#7e22ce',
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  countTextActive: {
    color: '#ffffff',
  },
  groupMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 6,
    textTransform: 'capitalize',
  },
  groupMetaActive: {
    color: '#7e22ce',
    fontWeight: '600',
  },
  studentsCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  studentsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  studentsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  studentsSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  assignBtn: {
    backgroundColor: '#f3e8ff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  assignBtnText: {
    color: '#7e22ce',
    fontSize: 12,
    fontWeight: '700',
  },
  assignBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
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
  studentRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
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
  centerBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  emptySub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    textAlign: 'center',
  },
});