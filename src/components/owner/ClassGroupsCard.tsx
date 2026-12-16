import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  BillingCycle,
  ClassGroup,
  createClassGroup,
  getClassGroups,
} from '../../services/classGroupsService';

interface ClassGroupsCardProps {
  instituteId: string;
  onSelectGroup?: (group: ClassGroup) => void;
}

const BILLING_CYCLES: BillingCycle[] = ['monthly', 'quarterly', 'yearly', 'one_time'];

export const ClassGroupsCard: React.FC<ClassGroupsCardProps> = ({
  instituteId,
  onSelectGroup,
}) => {
  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  // Create new group form state
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [newFeeAmount, setNewFeeAmount] = useState<string>('');
  const [newBillingCycle, setNewBillingCycle] = useState<BillingCycle>('monthly');

  const loadGroups = useCallback(async () => {
    if (!instituteId) return;
    setLoading(true);
    try {
      const list = await getClassGroups(instituteId);
      setGroups(list);
      setSelectedGroupId((prev) => {
        if (prev && list.some((g) => g.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load class groups');
    } finally {
      setLoading(false);
    }
  }, [instituteId]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const handleCreateGroup = async () => {
    const trimmedName = newGroupName.trim();
    if (!trimmedName) {
      Alert.alert('Validation', 'Please enter a class group or batch name.');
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
      onSelectGroup?.(created);
      setNewGroupName('');
      setNewFeeAmount('');
      setNewBillingCycle('monthly');
      setShowCreateForm(false);
    } catch (err: any) {
      Alert.alert('Could not create group', err?.message || 'Try a different batch name.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      {/* Header + Create New */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Class Groups & Batches</Text>
          <Text style={styles.subtitle}>
            {groups.length} {groups.length === 1 ? 'group' : 'groups'}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => setShowCreateForm((prev) => !prev)}
          activeOpacity={0.8}
        >
          <Text style={styles.createBtnText}>
            {showCreateForm ? 'Close' : '+ Create New'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Create New Form */}
      {showCreateForm && (
        <View style={styles.formBox}>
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
              {saving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Groups List Inside Card */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color="#7e22ce" />
        </View>
      ) : groups.length === 0 ? (
        <Text style={styles.emptyText}>No class groups yet. Tap "+ Create New" to add one.</Text>
      ) : (
        <View style={styles.groupList}>
          {groups.map((group) => {
            const isSelected = group.id === selectedGroupId;
            return (
              <TouchableOpacity
                key={group.id}
                style={[styles.groupItem, isSelected && styles.groupItemSelected]}
                onPress={() => {
                  setSelectedGroupId(group.id);
                  onSelectGroup?.(group);
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.groupName, isSelected && styles.groupNameSelected]}>
                  {group.name}
                </Text>
                <Text style={[styles.groupMeta, isSelected && styles.groupMetaSelected]}>
                  ₹{Number(group.fee_amount ?? 0)} · {group.billing_cycle.replace('_', ' ')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  createBtn: {
    backgroundColor: '#7e22ce',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  formBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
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
    borderRadius: 8,
    paddingHorizontal: 10,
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
    fontWeight: '600',
  },
  saveBtn: {
    marginTop: 12,
    backgroundColor: '#0f172a',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  centerBox: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748b',
  },
  groupList: {
    marginTop: 12,
    gap: 8,
  },
  groupItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  groupItemSelected: {
    backgroundColor: '#f3e8ff',
    borderColor: '#7e22ce',
  },
  groupName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  groupNameSelected: {
    color: '#581c87',
  },
  groupMeta: {
    fontSize: 12,
    color: '#64748b',
    textTransform: 'capitalize',
  },
  groupMetaSelected: {
    color: '#7e22ce',
    fontWeight: '600',
  },
});