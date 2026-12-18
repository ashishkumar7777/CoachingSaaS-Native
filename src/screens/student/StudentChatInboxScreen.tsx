import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MessageSquare, UserCheck } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';
import { ChatRoomScreen, ChatUserSummary } from '../chat/ChatRoomScreen';

interface ChatThreadRow {
  id: string;
  institute_id: string;
  student_id: string;
  teacher_id: string;
  last_message?: string | null;
  last_message_at?: string | null;
}

export interface StudentChatInboxScreenProps {
  onBack: () => void;
}

function formatInboxTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

function parseTimestamp(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function hasRealMessage(thread?: ChatThreadRow): boolean {
  return Boolean(thread?.last_message && thread.last_message.trim().length > 0);
}

function getThreadSortTime(thread?: ChatThreadRow): number {
  if (!hasRealMessage(thread)) return 0;
  return parseTimestamp(thread?.last_message_at);
}

export const StudentChatInboxScreen: React.FC<StudentChatInboxScreenProps> = ({
  onBack,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser } = useAuth();
  const instituteId = (currentUser?.institute_id || 'inst_demo_01').trim();

  const [teachers, setTeachers] = useState<ChatUserSummary[]>([]);
  const [threadsByTeacher, setThreadsByTeacher] = useState<Record<string, ChatThreadRow>>({});
  const [unreadByThread, setUnreadByThread] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [activeTeacher, setActiveTeacher] = useState<ChatUserSummary | null>(null);

  const loadInboxData = useCallback(
    async (showRefresh = false) => {
      if (!currentUser?.id || !instituteId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (showRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const [
          { data: teacherRows, error: teacherErr },
          { data: threadRows, error: threadErr },
        ] = await Promise.all([
          supabase
            .from('profiles')
            .select('*')
            .eq('institute_id', instituteId)
            .ilike('role', 'teacher')
            .order('name', { ascending: true }),
          supabase
            .from('chat_threads')
            .select('id, institute_id, student_id, teacher_id, last_message, last_message_at')
            .eq('institute_id', instituteId)
            .eq('student_id', currentUser.id)
            .order('last_message_at', { ascending: false }),
        ]);

        if (teacherErr) throw teacherErr;
        if (threadErr) throw threadErr;

        const normalizedTeachers: ChatUserSummary[] = ((teacherRows as any[]) || [])
          .filter((row) => String(row.role || '').trim().toLowerCase() === 'teacher')
          .map((row) => {
            const rawSubs = row.enrolled_subjects ?? row.subjects;
            const subjectsList = Array.isArray(rawSubs)
              ? rawSubs
              : typeof rawSubs === 'string' && rawSubs.trim()
              ? rawSubs.split(',').map((s: string) => s.trim())
              : [];
            return {
              id: row.id,
              name: row.name,
              role: row.role,
              class_name: row.class_name,
              subjects: subjectsList,
            };
          });

        const threadList = (threadRows as ChatThreadRow[] | null) || [];
        const map: Record<string, ChatThreadRow> = {};
        const threadIds: string[] = [];

        threadList.forEach((t) => {
          map[t.teacher_id] = t;
          threadIds.push(t.id);
        });
        setThreadsByTeacher(map);

        const sorted = [...normalizedTeachers].sort((a, b) => {
          const timeA = getThreadSortTime(map[a.id]);
          const timeB = getThreadSortTime(map[b.id]);

          if (timeA && timeB) return timeB - timeA;
          if (timeA) return -1;
          if (timeB) return 1;

          return (a.name || '').localeCompare(b.name || '', undefined, {
            sensitivity: 'base',
          });
        });

        setTeachers(sorted);

        if (threadIds.length > 0) {
          const { data: unreadRows, error: unreadErr } = await supabase
            .from('chat_messages')
            .select('thread_id')
            .eq('institute_id', instituteId)
            .in('thread_id', threadIds)
            .neq('sender_id', currentUser.id)
            .eq('is_read', false);

          if (!unreadErr && unreadRows) {
            const counts: Record<string, number> = {};
            unreadRows.forEach((row: { thread_id: string }) => {
              counts[row.thread_id] = (counts[row.thread_id] || 0) + 1;
            });
            setUnreadByThread(counts);
          }
        } else {
          setUnreadByThread({});
        }
      } catch (err: any) {
        console.error('Error loading student chat inbox:', err?.message || err);
        setTeachers([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentUser?.id, instituteId]
  );

  const sortedTeachers = useMemo(() => {
    return [...teachers].sort((a, b) => {
      const timeA = getThreadSortTime(threadsByTeacher[a.id]);
      const timeB = getThreadSortTime(threadsByTeacher[b.id]);

      if (timeA && timeB) return timeB - timeA;
      if (timeA) return -1;
      if (timeB) return 1;

      return (a.name || '').localeCompare(b.name || '', undefined, {
        sensitivity: 'base',
      });
    });
  }, [teachers, threadsByTeacher]);

  useEffect(() => {
    loadInboxData(false);
  }, [loadInboxData]);

  useEffect(() => {
    if (!currentUser?.id || !instituteId) return;
    const channel = supabase
      .channel(`student_inbox_${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_threads',
          filter: `student_id=eq.${currentUser.id}`,
        },
        () => {
          void loadInboxData(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
          filter: `institute_id=eq.${instituteId}`,
        },
        () => {
          void loadInboxData(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, instituteId, loadInboxData]);

  if (activeTeacher && currentUser?.id) {
    const existingThread = threadsByTeacher[activeTeacher.id];
    return (
      <ChatRoomScreen
        instituteId={instituteId}
        currentUserId={currentUser.id}
        currentUserRole="student"
        peerUser={activeTeacher}
        initialThreadId={existingThread?.id}
        onBack={() => {
          setActiveTeacher(null);
          void loadInboxData(false);
        }}
      />
    );
  }

  const topPad = Math.max(insets.top, 16) + 8;
  const bottomPad = Math.max(insets.bottom, 20) + 24;

  return (
    <View style={styles.screen}>
      <View style={[styles.topBar, { paddingTop: topPad }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.8}>
          <ArrowLeft size={18} color="#0f172a" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.topTitle}>Teacher Chats</Text>
          <Text style={styles.topSub}>Ask doubts & share photos</Text>
        </View>
        <View style={{ width: 34 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadInboxData(true)} />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 24 }} />
        ) : sortedTeachers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No teachers available in your institute yet.</Text>
          </View>
        ) : (
          sortedTeachers.map((teacher) => {
            const thread = threadsByTeacher[teacher.id];
            const showMeta = hasRealMessage(thread);
            const unreadCount = thread ? unreadByThread[thread.id] || 0 : 0;
            const timeLabel = showMeta ? formatInboxTime(thread?.last_message_at) : '';
            const subtitle = showMeta
              ? thread!.last_message!
              : Array.isArray(teacher.subjects) && teacher.subjects.length > 0
              ? `Teacher • ${teacher.subjects.join(', ')}`
              : 'Tap to start chat';

            return (
              <TouchableOpacity
                key={teacher.id}
                onPress={() => setActiveTeacher(teacher)}
                style={styles.threadCard}
                activeOpacity={0.85}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(teacher.name || 'T').charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.nameText} numberOfLines={1}>
                      {teacher.name || 'Teacher'}
                    </Text>
                    <UserCheck size={13} color="#2563eb" />
                    {unreadCount > 0 ? (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    style={[styles.previewText, unreadCount > 0 && styles.previewTextUnread]}
                    numberOfLines={1}
                  >
                    {subtitle}
                  </Text>
                </View>

                <View style={styles.rightCol}>
                  {timeLabel ? (
                    <Text style={[styles.timeText, unreadCount > 0 && styles.timeTextUnread]}>
                      {timeLabel}
                    </Text>
                  ) : null}
                  <MessageSquare size={15} color={unreadCount > 0 ? '#16a34a' : '#64748b'} />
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
  headerCenter: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  topSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  content: { padding: 16, gap: 10 },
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
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#1d4ed8', fontWeight: '800', fontSize: 15 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nameText: { fontSize: 14, fontWeight: '700', color: '#0f172a', flexShrink: 1 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  unreadText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },
  previewText: { fontSize: 12, color: '#64748b', marginTop: 2 },
  previewTextUnread: { color: '#0f172a', fontWeight: '600' },
  rightCol: { alignItems: 'flex-end', gap: 4 },
  timeText: { fontSize: 10, color: '#64748b', fontWeight: '500' },
  timeTextUnread: { color: '#16a34a', fontWeight: '700' },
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