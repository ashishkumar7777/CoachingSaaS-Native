import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, UploadCloud, XCircle } from 'lucide-react-native';
import { supabase } from '../../services/supabase';
import { TeacherMaterialItem } from './TeacherSyllabusScreen';

export interface TeacherUploadNotesScreenProps {
  instituteId: string;
  subject: string;
  targetOptions: string[];
  editingMaterial?: TeacherMaterialItem | null;
  onBack: () => void;
  onSaved: () => Promise<void> | void;
}

const formatGoogleDrivePreviewUrl = (url: string): string => {
  const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return url.trim();
};

export const TeacherUploadNotesScreen: React.FC<TeacherUploadNotesScreenProps> = ({
  instituteId,
  subject,
  targetOptions,
  editingMaterial = null,
  onBack,
  onSaved,
}) => {
  const insets = useSafeAreaInsets();

  const defaultTarget =
    editingMaterial?.target_class ||
    targetOptions.find((o) => o !== 'All') ||
    '10th';

  const [targetClass, setTargetClass] = useState<string>(defaultTarget);
  const [chapterTitle, setChapterTitle] = useState<string>(editingMaterial?.chapter_title || '');
  const [rawDriveUrl, setRawDriveUrl] = useState<string>(editingMaterial?.pdf_url || '');
  const [pageCount, setPageCount] = useState<string>(editingMaterial?.page_count || '12 Pages');
  const [publishing, setPublishing] = useState<boolean>(false);

  const handlePublish = async () => {
    if (!chapterTitle.trim() || !rawDriveUrl.trim()) {
      Alert.alert('Validation Error', 'Enter both chapter title and PDF link.');
      return;
    }

    setPublishing(true);
    try {
      const embedUrl = formatGoogleDrivePreviewUrl(rawDriveUrl);

      if (editingMaterial?.id) {
        const { error } = await supabase
          .from('syllabus_materials')
          .update({
            chapter_title: chapterTitle.trim(),
            page_count: pageCount.trim() || 'Study Notes',
            pdf_url: embedUrl,
            target_class: targetClass,
          })
          .eq('id', editingMaterial.id)
          .eq('institute_id', instituteId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('syllabus_materials').insert({
          institute_id: instituteId,
          subject,
          chapter_title: chapterTitle.trim(),
          page_count: pageCount.trim() || 'Study Notes',
          pdf_url: embedUrl,
          target_class: targetClass,
          is_unlocked: true,
        });
        if (error) throw error;
      }

      await onSaved();
      Alert.alert(
        editingMaterial ? 'Updated' : 'Published',
        'Class notes saved to E-Library.',
        [{ text: 'OK', onPress: onBack }]
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save material.');
    } finally {
      setPublishing(false);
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
            {editingMaterial ? 'Edit Class Notes' : `Upload ${subject} Notes`}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            Subject: {subject}
          </Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          {editingMaterial && (
            <TouchableOpacity onPress={onBack} style={styles.cancelRow}>
              <XCircle size={14} color="#4f46e5" />
              <Text style={styles.cancelText}>Cancel Editing</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.label}>Target Batch / Class</Text>
          <View style={styles.chipRow}>
            {targetOptions.map((cls) => {
              const active = targetClass === cls;
              return (
                <TouchableOpacity
                  key={cls}
                  onPress={() => setTargetClass(cls)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cls === 'All' ? 'All Classes' : cls}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Chapter Title</Text>
          <TextInput
            value={chapterTitle}
            onChangeText={setChapterTitle}
            placeholder="e.g. Ch 3: Trigonometry"
            placeholderTextColor="#94a3b8"
            style={styles.input}
          />

          <Text style={styles.label}>Google Drive PDF Share Link</Text>
          <TextInput
            value={rawDriveUrl}
            onChangeText={setRawDriveUrl}
            placeholder="Paste Google Drive link"
            placeholderTextColor="#94a3b8"
            autoCapitalize="none"
            style={styles.input}
          />

          <Text style={styles.label}>Page Count / Note Tag</Text>
          <TextInput
            value={pageCount}
            onChangeText={setPageCount}
            placeholder="e.g. 14 Pages"
            placeholderTextColor="#94a3b8"
            style={styles.input}
          />

          <TouchableOpacity
            disabled={publishing}
            onPress={handlePublish}
            style={styles.submitBtn}
            activeOpacity={0.85}
          >
            <UploadCloud size={16} color="#ffffff" />
            <Text style={styles.submitBtnText}>
              {publishing
                ? 'Saving...'
                : editingMaterial
                ? 'Update Notes'
                : 'Publish Notes'}
            </Text>
          </TouchableOpacity>
        </View>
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
  content: { padding: 16 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  cancelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  cancelText: { fontSize: 12, fontWeight: '700', color: '#4f46e5' },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: { backgroundColor: '#4f46e5', borderColor: '#4f46e5' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#ffffff' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  submitBtn: {
    marginTop: 10,
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
});