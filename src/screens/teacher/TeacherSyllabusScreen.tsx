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
import { ArrowLeft, Lock, Pencil, Trash2, Unlock } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

export interface TeacherMaterialItem {
  id: string;
  subject: string;
  chapter_title: string;
  page_count?: string;
  pdf_url?: string;
  target_class?: string;
  is_unlocked?: boolean;
}

export interface TeacherSyllabusScreenProps {
  instituteId: string;
  subject: string;
  materials: TeacherMaterialItem[];
  filterOptions: string[];
  batchSummaryLabel: string;
  onBack: () => void;
  onAddNewNotes: () => void;
  onEditMaterial: (material: TeacherMaterialItem) => void;
  onMaterialsChanged: (nextMaterials: TeacherMaterialItem[]) => void;
}

export const TeacherSyllabusScreen: React.FC<TeacherSyllabusScreenProps> = ({
  instituteId,
  subject,
  materials,
  filterOptions,
  batchSummaryLabel,
  onBack,
  onAddNewNotes,
  onEditMaterial,
  onMaterialsChanged,
}) => {
  const insets = useSafeAreaInsets();
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const unlockedCount = useMemo(
    () => materials.filter((m) => m.is_unlocked !== false).length,
    [materials]
  );

  const filteredMaterials = useMemo(
    () =>
      materials.filter((chap) =>
        classFilter === 'ALL'
          ? true
          : (chap.target_class || 'All').toLowerCase() === classFilter.toLowerCase()
      ),
    [materials, classFilter]
  );

  const handleToggleLock = async (chap: TeacherMaterialItem) => {
    const nextUnlocked = !(chap.is_unlocked !== false);
    const optimistic = materials.map((item) =>
      item.id === chap.id ? { ...item, is_unlocked: nextUnlocked } : item
    );
    onMaterialsChanged(optimistic);
    setTogglingId(chap.id);

    try {
      const { error } = await supabase
        .from('syllabus_materials')
        .update({ is_unlocked: nextUnlocked })
        .eq('id', chap.id)
        .eq('institute_id', instituteId);
      if (error) throw error;
    } catch (err: any) {
      onMaterialsChanged(materials);
      Alert.alert('Error', err?.message || 'Could not update chapter lock.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (materialId: string, title: string) => {
    setDeletingId(materialId);
    try {
      const { error } = await supabase
        .from('syllabus_materials')
        .delete()
        .eq('id', materialId)
        .eq('institute_id', instituteId);
      if (error) throw error;

      onMaterialsChanged(materials.filter((m) => m.id !== materialId));
      Alert.alert('Deleted', `"${title}" removed.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not delete material.');
    } finally {
      setDeletingId(null);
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
            {subject} Chapter Unlocker
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {unlockedCount}/{materials.length} Unlocked
          </Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.bannerCard}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.bannerTitle}>
              {subject} ({materials.length} Chapters)
            </Text>
            <Text style={styles.bannerSub} numberOfLines={1}>
              {batchSummaryLabel}
            </Text>
          </View>
          <TouchableOpacity onPress={onAddNewNotes} style={styles.addBtn} activeOpacity={0.85}>
            <Text style={styles.addBtnText}>+ Add PDF</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.chipRow}>
          {['ALL', ...filterOptions].map((cls) => {
            const active = classFilter === cls;
            return (
              <TouchableOpacity
                key={cls}
                onPress={() => setClassFilter(cls)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {cls === 'ALL' ? 'All Tabs' : cls === 'All' ? 'General' : cls}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {filteredMaterials.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No notes found for this filter.</Text>
          </View>
        ) : (
          filteredMaterials.map((chap, idx) => {
            const unlocked = chap.is_unlocked !== false;
            return (
              <View key={chap.id} style={styles.itemCard}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.itemTitle}>
                    Ch {idx + 1}: {chap.chapter_title}
                  </Text>
                  <Text style={styles.itemSub}>
                    {chap.page_count || 'Study Notes'} • {chap.target_class || 'All'}
                  </Text>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    disabled={togglingId === chap.id}
                    onPress={() => handleToggleLock(chap)}
                    style={[
                      styles.lockPill,
                      unlocked ? styles.unlockedPill : styles.lockedPill,
                    ]}
                  >
                    {unlocked ? (
                      <Unlock size={12} color="#15803d" />
                    ) : (
                      <Lock size={12} color="#b91c1c" />
                    )}
                    <Text
                      style={[
                        styles.lockText,
                        unlocked ? styles.unlockedText : styles.lockedText,
                      ]}
                    >
                      {unlocked ? 'Unlocked' : 'Locked'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => onEditMaterial(chap)}
                    style={styles.editBtn}
                  >
                    <Pencil size={13} color="#2563eb" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={deletingId === chap.id}
                    onPress={() => handleDelete(chap.id, chap.chapter_title)}
                    style={styles.deleteBtn}
                  >
                    <Trash2 size={13} color="#dc2626" />
                  </TouchableOpacity>
                </View>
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
  bannerCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    padding: 12,
    borderRadius: 14,
  },
  bannerTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  bannerSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  addBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  itemCard: {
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
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  unlockedPill: { backgroundColor: '#dcfce7' },
  lockedPill: { backgroundColor: '#fee2e2' },
  lockText: { fontSize: 10, fontWeight: '800' },
  unlockedText: { color: '#15803d' },
  lockedText: { color: '#b91c1c' },
  editBtn: { padding: 6, backgroundColor: '#eff6ff', borderRadius: 8 },
  deleteBtn: { padding: 6, backgroundColor: '#fef2f2', borderRadius: 8 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748b' },
});