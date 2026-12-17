import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MessageSquare, Trash2, X } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';
import type { ChatMessageItem } from '../chat/ChatRoomScreen';

interface OwnerThreadRow {
  id: string;
  institute_id: string;
  student_id: string;
  teacher_id: string;
  last_message?: string | null;
  last_message_at?: string | null;
}

interface ProfileNameMap {
  [userId: string]: string;
}

export interface OwnerChatMonitorScreenProps {
  onBack: () => void;
}

const RETENTION_DAYS = 30;

export const OwnerChatMonitorScreen: React.FC<OwnerChatMonitorScreenProps> = ({
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser } = useAuth();
  const instituteId = (currentUser?.institute_id || 'inst_demo_01').trim();

  const [threads, setThreads] = useState<OwnerThreadRow[]>([]);
  const [selectedThread, setSelectedThread] = useState<OwnerThreadRow | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [namesMap, setNamesMap] = useState<ProfileNameMap>({});
  const [fullViewUrl, setFullViewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<boolean>(false);

  const loadThreadsAndNames = useCallback(
    async (showRefresh = false) => {
      if (!instituteId) return;
      if (showRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const [{ data: threadRows, error: threadErr }, { data: profileRows }] =
          await Promise.all([
            supabase
              .from('chat_threads')
              .select('id, institute_id, student_id, teacher_id, last_message, last_message_at')
              .eq('institute_id', instituteId)
              .order('last_message_at', { ascending: false }),
            supabase
              .from('profiles')
              .select('id, name')
              .eq('institute_id', instituteId),
          ]);

        if (threadErr) throw threadErr;

        const map: ProfileNameMap = {};
        (profileRows as any[] | null)?.forEach((p) => {
          if (p?.id) map[p.id] = p.name || 'User';
        });
        setNamesMap(map);
        setThreads((threadRows as OwnerThreadRow[]) || []);
      } catch (err: any) {
        console.error('Owner chat monitor load error:', err?.message || err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [instituteId]
  );

  const loadThreadMessages = useCallback(
    async (thread: OwnerThreadRow) => {
      setSelectedThread(thread);
      setMessagesLoading(true);
      try {
        const { data, error } = await supabase
          .from('chat_messages')
          .select('*')
          .eq('institute_id', instituteId)
          .eq('thread_id', thread.id)
          .order('created_at', { ascending: true })
          .limit(120);

        if (error) throw error;
        setMessages((data as ChatMessageItem[]) || []);
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Could not load messages.');
      } finally {
        setMessagesLoading(false);
      }
    },
    [instituteId]
  );

  useEffect(() => {
    loadThreadsAndNames(false);
  }, [loadThreadsAndNames]);

  const handleDeleteMessage = async (msg: ChatMessageItem) => {
    if (busyAction) return;
    Alert.alert(
      'Delete Message',
      msg.image_path
        ? 'This will remove the message and delete the photo from storage.'
        : 'This will permanently delete this message.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusyAction(true);
            try {
              if (msg.image_path) {
                const { error: storageErr } = await supabase.storage
                  .from('chat-attachments')
                  .remove([msg.image_path]);
                if (storageErr) {
                  console.warn('Storage remove warning:', storageErr.message);
                }
              }

              const { error: dbErr } = await supabase
                .from('chat_messages')
                .delete()
                .eq('id', msg.id)
                .eq('institute_id', instituteId);

              if (dbErr) throw dbErr;

              setMessages((prev) => prev.filter((item) => item.id !== msg.id));
              loadThreadsAndNames(false);
            } catch (err: any) {
              Alert.alert('Delete Failed', err?.message || 'Could not delete message.');
            } finally {
              setBusyAction(false);
            }
          },
        },
      ]
    );
  };

  const handleCleanupOldMedia = async () => {
    if (busyAction) return;
    const cutoffDate = new Date(
      Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();

    Alert.alert(
      `Cleanup Older Than ${RETENTION_DAYS} Days`,
      `Delete chat photos and messages older than ${RETENTION_DAYS} days for this institute to save storage?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clean Up',
          style: 'destructive',
          onPress: async () => {
            setBusyAction(true);
            try {
              const { data: oldRows, error: fetchErr } = await supabase
                .from('chat_messages')
                .select('id, image_path')
                .eq('institute_id', instituteId)
                .lt('created_at', cutoffDate);

              if (fetchErr) throw fetchErr;

              const rows = (oldRows as { id: string; image_path?: string | null }[]) || [];
              if (rows.length === 0) {
                Alert.alert('Nothing to Clean', `No messages older than ${RETENTION_DAYS} days found.`);
                return;
              }

              const pathsToDelete = rows
                .map((r) => r.image_path)
                .filter((p): p is string => Boolean(p));

              if (pathsToDelete.length > 0) {
                await supabase.storage.from('chat-attachments').remove(pathsToDelete);
              }

              const idsToDelete = rows.map((r) => r.id);
              const { error: delErr } = await supabase
                .from('chat_messages')
                .delete()
                .in('id', idsToDelete)
                .eq('institute_id', instituteId);

              if (delErr) throw delErr;

              Alert.alert(
                'Cleanup Complete',
                `Removed ${rows.length} old message(s) and ${pathsToDelete.length} photo(s).`
              );

              if (selectedThread) {
                loadThreadMessages(selectedThread);
              }
              loadThreadsAndNames(false);
            } catch (err: any) {
              Alert.alert('Cleanup Failed', err?.message || 'Could not clean old media.');
            } finally {
              setBusyAction(false);
            }
          },
        },
      ]
    );
  };

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 20;

  if (selectedThread) {
    const studentLabel = namesMap[selectedThread.student_id] || 'Student';
    const teacherLabel = namesMap[selectedThread.teacher_id] || 'Teacher';

    return (
      <View style={styles.screen}>
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <TouchableOpacity
            onPress={() => {
              setSelectedThread(null);
              setMessages([]);
            }}
            style={styles.backBtn}
            activeOpacity={0.8}
          >
            <ArrowLeft size={18} color="#0f172a" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {studentLabel} ↔ {teacherLabel}
            </Text>
            <Text style={styles.topSub}>Owner Moderation View</Text>
          </View>
          <View style={{ width: 34 }} />
        </View>

        {messagesLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color="#0f172a" />
          </View>
        ) : (
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}>
            {messages.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No messages in this thread.</Text>
              </View>
            ) : (
              messages.map((msg) => {
                const senderName = namesMap[msg.sender_id] || msg.sender_role;
                return (
                  <View key={msg.id} style={styles.modCard}>
                    <View style={styles.modTopRow}>
                      <Text style={styles.modSender}>
                        {senderName} ({msg.sender_role})
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleDeleteMessage(msg)}
                        disabled={busyAction}
                        style={styles.deleteBtn}
                        activeOpacity={0.8}
                      >
                        <Trash2 size={15} color="#dc2626" />
                      </TouchableOpacity>
                    </View>

                    {msg.image_url ? (
                      <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={() => setFullViewUrl(msg.image_url || null)}
                      >
                        <Image
                          source={{ uri: msg.image_url }}
                          style={styles.modImage}
                          resizeMode="cover"
                        />
                      </TouchableOpacity>
                    ) : null}

                    {msg.body ? <Text style={styles.modBody}>{msg.body}</Text> : null}
                  </View>
                );
              })
            )}
          </ScrollView>
        )}

        <Modal
          visible={!!fullViewUrl}
          transparent
          animationType="fade"
          onRequestClose={() => setFullViewUrl(null)}
        >
          <View style={styles.fullBackdrop}>
            <TouchableOpacity
              style={[styles.fullCloseBtn, { top: Math.max(insets.top, 16) + 8 }]}
              onPress={() => setFullViewUrl(null)}
            >
              <X size={22} color="#ffffff" />
            </TouchableOpacity>
            {fullViewUrl ? (
              <Image
                source={{ uri: fullViewUrl }}
                style={styles.fullImage}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Chat Monitor & Cleanup</Text>
          <Text style={styles.topSub}>Institute: {instituteId}</Text>
        </View>
        <TouchableOpacity
          onPress={handleCleanupOldMedia}
          disabled={busyAction}
          style={styles.cleanupTopBtn}
          activeOpacity={0.8}
        >
          <Trash2 size={16} color="#dc2626" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadThreadsAndNames(true)}
          />
        }
      >
        <TouchableOpacity
          onPress={handleCleanupOldMedia}
          disabled={busyAction}
          style={styles.cleanupBanner}
          activeOpacity={0.85}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.cleanupTitle}>
              Storage Cleanup ({RETENTION_DAYS}+ Days Old)
            </Text>
            <Text style={styles.cleanupSub}>
              Delete old chat photos & messages to keep storage lean
            </Text>
          </View>
          <Trash2 size={18} color="#dc2626" />
        </TouchableOpacity>

        {loading ? (
          <ActivityIndicator size="small" color="#0f172a" style={{ marginVertical: 20 }} />
        ) : threads.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No chat threads found for this institute.</Text>
          </View>
        ) : (
          threads.map((t) => {
            const studentName = namesMap[t.student_id] || 'Student';
            const teacherName = namesMap[t.teacher_id] || 'Teacher';
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => loadThreadMessages(t)}
                style={styles.threadCard}
                activeOpacity={0.85}
              >
                <View style={styles.iconPill}>
                  <MessageSquare size={16} color="#0f172a" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.threadPair}>
                    {studentName} ↔ {teacherName}
                  </Text>
                  <Text style={styles.threadPreview} numberOfLines={1}>
                    {t.last_message || 'No messages yet'}
                  </Text>
                </View>
              </TouchableOpacity>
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
  cleanupTopBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  topSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  content: { padding: 16, gap: 10 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cleanupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 16,
    padding: 14,
  },
  cleanupTitle: { fontSize: 13, fontWeight: '800', color: '#991b1b' },
  cleanupSub: { fontSize: 11, color: '#b91c1c', marginTop: 2 },
  threadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 12,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadPair: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  threadPreview: { fontSize: 12, color: '#64748b', marginTop: 2 },
  modCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  modTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modSender: { fontSize: 12, fontWeight: '700', color: '#334155' },
  deleteBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  modImage: {
    width: 220,
    height: 150,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
  },
  modBody: { fontSize: 13, color: '#0f172a', lineHeight: 18 },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  fullBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullCloseBtn: {
    position: 'absolute',
    right: 18,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImage: {
    width: 360,
    height: 540,
  },
});