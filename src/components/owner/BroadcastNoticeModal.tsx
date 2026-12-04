import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { X, Megaphone } from 'lucide-react-native';
import { supabase } from '../../services/supabase';

interface BroadcastNoticeModalProps {
  visible: boolean;
  instituteId: string;
  onClose: () => void;
  onPublished?: () => void;
}

export const BroadcastNoticeModal: React.FC<BroadcastNoticeModalProps> = ({
  visible,
  instituteId,
  onClose,
  onPublished,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [submitting, setSubmitting] = useState(false);

  const handlePublish = async () => {
    if (!title.trim() || !message.trim()) {
      Alert.alert('Validation Error', 'Please enter both notice headline and details.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.from('notices').insert({
        institute_id: instituteId,
        title: title.trim(),
        message: message.trim(),
        priority,
      });

      if (error) throw error;

      setTitle('');
      setMessage('');
      setPriority('normal');
      onPublished?.();
      onClose();
      Alert.alert('Published', 'Notice broadcast to all institute portals.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not publish notice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Megaphone size={18} color="#d97706" />
              <Text style={styles.title}>Institute Broadcast</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={16} color="#475569" />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Notice Headline</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Holiday Notice"
            style={styles.input}
          />

          <Text style={styles.label}>Notice Details</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder="Write announcement details..."
            multiline
            style={[styles.input, { height: 86, textAlignVertical: 'top' }]}
          />

          <View style={styles.priorityRow}>
            <TouchableOpacity
              onPress={() => setPriority('normal')}
              style={[styles.priorityBtn, priority === 'normal' && styles.priorityBtnActive]}
            >
              <Text
                style={[styles.priorityText, priority === 'normal' && styles.priorityTextActive]}
              >
                Standard Notice
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setPriority('urgent')}
              style={[styles.priorityBtn, priority === 'urgent' && styles.priorityUrgentActive]}
            >
              <Text
                style={[styles.priorityText, priority === 'urgent' && styles.priorityUrgentText]}
              >
                Urgent Alert ⚠️
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity disabled={submitting} onPress={handlePublish} style={styles.submitBtn}>
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.submitBtnText}>Broadcast Immediately</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  title: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, fontWeight: '700', color: '#334155', marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  priorityRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  priorityBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  priorityBtnActive: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  priorityUrgentActive: { backgroundColor: '#fffbeb', borderColor: '#d97706' },
  priorityText: { fontSize: 11, fontWeight: '700', color: '#64748b' },
  priorityTextActive: { color: '#1d4ed8' },
  priorityUrgentText: { color: '#b45309' },
  submitBtn: {
    backgroundColor: '#d97706',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  submitBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
});