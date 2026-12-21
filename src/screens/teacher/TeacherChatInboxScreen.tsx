import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MessageSquare, Plus, Search, X } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabase';
import { ChatRoomScreen, ChatUserSummary } from '../chat/ChatRoomScreen';

interface TeacherThreadItem {
  id: string;
  student_id: string;
  teacher_id: string;
  last_message?: string | null;
  last_message_at?: string | null;
  student?: ChatUserSummary;
}

export interface TeacherChatInboxScreenProps {
  onBack: () => void;
  initialThreadId?: string;
  initialTapKey?: string;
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

function hasRealMessage(thread?: { last_message?: string | null }): boolean {
  return Boolean(thread?.last_message && thread.last_message.trim().length > 0);
}

export const TeacherChatInboxScreen: React.FC<TeacherChatInboxScreenProps> = ({
  onBack,
  initialThreadId,
  initialTapKey,
}) => {
  const insets = useSafeAreaInsets();
  const { currentUser } = useAuth();
  const instituteId = (currentUser?.institute_id || 'inst_demo_01').trim();

  const [threads, setThreads] = useState<TeacherThreadItem[]>([]);
  const [unreadByThread, setUnreadByThread] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread'>('all');

  const [activeStudent, setActiveStudent] = useState<{
    threadId?: string;
    student: ChatUserSummary;
  } | null>(null);

  const handledTapKeyRef = useRef<string | null>(null);

  // New Chat Modal state
  const [newChatVisible, setNewChatVisible] = useState<boolean>(false);
  const [rosterStudents, setRosterStudents] = useState<ChatUserSummary[]>([]);
  const [rosterLoading, setRosterLoading] = useState<boolean>(false);
  const [studentQuery, setStudentQuery] = useState<string>('');
  const [selectedClass, setSelectedClass] = useState<string>('All');

  const loadTeacherThreads = useCallback(
    async (showRefresh = false) => {
      if (!currentUser?.id || !instituteId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (showRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const { data: threadRows, error } = await supabase
          .from('chat_threads')
          .select('id, student_id, teacher_id, last_message, last_message_at')
          .eq('institute_id', instituteId)
          .eq('teacher_id', currentUser.id)
          .order('last_message_at', { ascending: false });

        if (error || !threadRows || threadRows.length === 0) {
          setThreads([]);
          setUnreadByThread({});
          return;
        }

        const activeThreadRows = threadRows.filter((t) => hasRealMessage(t));
        if (activeThreadRows.length === 0) {
          setThreads([]);
          setUnreadByThread({});
          return;
        }

        const studentIds = Array.from(new Set(activeThreadRows.map((t) => t.student_id)));
        const threadIds = activeThreadRows.map((t) => t.id);

        const [{ data: studentRows }, { data: unreadRows, error: unreadErr }] =
          await Promise.all([
            supabase
              .from('profiles')
              .select('id, name, role, class_name')
              .eq('institute_id', instituteId)
              .in('id', studentIds),
            supabase
              .from('chat_messages')
              .select('thread_id')
              .eq('institute_id', instituteId)
              .in('thread_id', threadIds)
              .neq('sender_id', currentUser.id)
              .eq('is_read', false),
          ]);

        const studentMap: Record<string, ChatUserSummary> = {};
        (studentRows as ChatUserSummary[] | null)?.forEach((s) => {
          studentMap[s.id] = s;
        });

        const merged: TeacherThreadItem[] = activeThreadRows
          .map((t) => ({
            ...t,
            student: studentMap[t.student_id] || {
              id: t.student_id,
              name: 'Student',
              role: 'student',
            },
          }))
          .sort(
            (a, b) =>
              parseTimestamp(b.last_message_at) - parseTimestamp(a.last_message_at)
          );

        setThreads(merged);

        if (!unreadErr && unreadRows) {
          const counts: Record<string, number> = {};
          unreadRows.forEach((row: { thread_id: string }) => {
            counts[row.thread_id] = (counts[row.thread_id] || 0) + 1;
          });
          setUnreadByThread(counts);
        } else {
          setUnreadByThread({});
        }
      } catch (err: any) {
        console.error('Error loading teacher chat inbox:', err?.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentUser?.id, instituteId]
  );

  useEffect(() => {
    if (!initialThreadId || !currentUser?.id || loading) return;

    const tapKey = initialTapKey || String(initialThreadId);
    if (handledTapKeyRef.current === tapKey) return;

    const matchedThread = threads.find(
      (t) => String(t.id) === String(initialThreadId)
    );

    if (matchedThread) {
      handledTapKeyRef.current = tapKey;
      setActiveStudent({
        threadId: matchedThread.id,
        student: matchedThread.student || {
          id: matchedThread.student_id,
          name: 'Student',
          role: 'student',
        },
      });
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const { data: threadRow } = await supabase
          .from('chat_threads')
          .select('id, student_id, teacher_id')
          .eq('id', initialThreadId)
          .maybeSingle();

        if (!threadRow || cancelled) return;

        const { data: studentRow } = await supabase
          .from('profiles')
          .select('id, name, role, class_name')
          .eq('id', threadRow.student_id)
          .maybeSingle();

        if (cancelled) return;
        handledTapKeyRef.current = tapKey;
        setActiveStudent({
          threadId: String(threadRow.id),
          student: (studentRow as ChatUserSummary) || {
            id: String(threadRow.student_id),
            name: 'Student',
            role: 'student',
          },
        });
      } catch (err: any) {
        console.error('Deep-link thread lookup failed:', err?.message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialThreadId, initialTapKey, currentUser?.id, loading, threads]);

  const loadRosterStudents = useCallback(async () => {
    if (!instituteId) return;
    setRosterLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, role, class_name')
        .eq('institute_id', instituteId)
        .ilike('role', 'student')
        .order('name', { ascending: true });

      if (error) throw error;

      const normalized = ((data as any[]) || [])
        .filter((row) => String(row.role || '').trim().toLowerCase() === 'student')
        .map((row) => ({
          id: row.id,
          name: row.name || 'Student',
          role: row.role,
          class_name: row.class_name,
        }));

      setRosterStudents(normalized);
    } catch (err: any) {
      console.error('Error loading student roster:', err?.message);
      setRosterStudents([]);
    } finally {
      setRosterLoading(false);
    }
  }, [instituteId]);

  const handleOpenNewChatModal = () => {
    setNewChatVisible(true);
    setStudentQuery('');
    setSelectedClass('All');
    void loadRosterStudents();
  };

  useEffect(() => {
    loadTeacherThreads(false);
  }, [loadTeacherThreads]);

  useEffect(() => {
    if (!currentUser?.id || !instituteId) return;
    const channel = supabase
      .channel(`teacher_inbox_${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_threads',
          filter: `teacher_id=eq.${currentUser.id}`,
        },
        () => {
          void loadTeacherThreads(false);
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
          void loadTeacherThreads(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, instituteId, loadTeacherThreads]);

  const totalUnreadThreads = useMemo(
    () => threads.filter((t) => (unreadByThread[t.id] || 0) > 0).length,
    [threads, unreadByThread]
  );

  const visibleThreads = useMemo(() => {
    if (inboxFilter === 'unread') {
      return threads.filter((t) => (unreadByThread[t.id] || 0) > 0);
    }
    return threads;
  }, [threads, unreadByThread, inboxFilter]);

  const availableClasses = useMemo(() => {
    const unique = new Set<string>();
    rosterStudents.forEach((s) => {
      if (s.class_name && s.class_name.trim()) {
        unique.add(s.class_name.trim());
      }
    });
    return ['All', ...Array.from(unique).sort((a, b) => a.localeCompare(b))];
  }, [rosterStudents]);

  const filteredRosterStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return rosterStudents.filter((s) => {
      const matchesClass =
        selectedClass === 'All' || (s.class_name || '').trim() === selectedClass;
      if (!matchesClass) return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.class_name || '').toLowerCase().includes(q)
      );
    });
  }, [rosterStudents, selectedClass, studentQuery]);

  if (activeStudent && currentUser?.id) {
    return (
      <ChatRoomScreen
        instituteId={instituteId}
        currentUserId={currentUser.id}
        currentUserRole="teacher"
        peerUser={activeStudent.student}
        initialThreadId={activeStudent.threadId}
        onBack={() => {
          setActiveStudent(null);
          void loadTeacherThreads(false);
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
          <Text style={styles.topTitle}>Student Messages</Text>
          <Text style={styles.topSub}>{threads.length} Conversation(s)</Text>
        </View>
        <TouchableOpacity
          onPress={handleOpenNewChatModal}
          style={styles.newChatBtn}
          activeOpacity={0.85}
        >
          <Plus size={18} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          onPress={() => setInboxFilter('all')}
          style={[styles.filterPill, inboxFilter === 'all' && styles.filterPillActive]}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.filterPillText,
              inboxFilter === 'all' && styles.filterPillTextActive,
            ]}
          >
            All ({threads.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setInboxFilter('unread')}
          style={[styles.filterPill, inboxFilter === 'unread' && styles.filterPillActive]}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.filterPillText,
              inboxFilter === 'unread' && styles.filterPillTextActive,
            ]}
          >
            Unread ({totalUnreadThreads})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTeacherThreads(true)}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 24 }} />
        ) : visibleThreads.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {inboxFilter === 'unread'
                ? 'No unread messages right now.'
                : 'No student chats yet. Tap + to message a student.'}
            </Text>
          </View>
        ) : (
          visibleThreads.map((item) => {
            const st = item.student;
            const unreadCount = unreadByThread[item.id] || 0;
            const timeLabel = formatInboxTime(item.last_message_at);

            return (
              <TouchableOpacity
                key={item.id}
                onPress={() =>
                  setActiveStudent({
                    threadId: item.id,
                    student: st || { id: item.student_id, name: 'Student', role: 'student' },
                  })
                }
                style={styles.threadCard}
                activeOpacity={0.85}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(st?.name || 'S').charAt(0).toUpperCase()}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.nameText} numberOfLines={1}>
                      {st?.name || 'Student'} {st?.class_name ? `(${st.class_name})` : ''}
                    </Text>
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
                    {item.last_message || 'Tap to view chat'}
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

      <Modal
        visible={newChatVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setNewChatVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Start New Chat</Text>
              <TouchableOpacity
                onPress={() => setNewChatVisible(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Search size={16} color="#64748b" />
              <TextInput
                value={studentQuery}
                onChangeText={setStudentQuery}
                placeholder="Search student by name or class..."
                placeholderTextColor="#94a3b8"
                style={styles.searchInput}
              />
            </View>

            {availableClasses.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {availableClasses.map((cls) => {
                  const active = selectedClass === cls;
                  return (
                    <TouchableOpacity
                      key={cls}
                      onPress={() => setSelectedClass(cls)}
                      style={[styles.chip, active && styles.chipActive]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cls}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            <ScrollView
              style={styles.rosterScroll}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
              showsVerticalScrollIndicator={false}
            >
              {rosterLoading ? (
                <ActivityIndicator
                  size="small"
                  color="#2563eb"
                  style={{ marginVertical: 20 }}
                />
              ) : filteredRosterStudents.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No matching students found.</Text>
                </View>
              ) : (
                filteredRosterStudents.map((student) => {
                  const existingThread = threads.find((t) => t.student_id === student.id);
                  return (
                    <TouchableOpacity
                      key={student.id}
                      onPress={() => {
                        setNewChatVisible(false);
                        setActiveStudent({
                          threadId: existingThread?.id,
                          student,
                        });
                      }}
                      style={styles.rosterItem}
                      activeOpacity={0.85}
                    >
                      <View style={styles.rosterAvatar}>
                        <Text style={styles.rosterAvatarText}>
                          {(student.name || 'S').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.nameText} numberOfLines={1}>
                          {student.name || 'Student'}
                        </Text>
                        <Text style={styles.previewText} numberOfLines={1}>
                          {student.class_name ? `Class: ${student.class_name}` : 'Student'}
                        </Text>
                      </View>
                      <MessageSquare size={15} color="#2563eb" />
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    paddingBottom: 12,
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
  newChatBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  topSub: { fontSize: 11, color: '#64748b', marginTop: 1 },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  filterPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  filterPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  filterPillTextActive: { color: '#ffffff' },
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
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#15803d', fontWeight: '800', fontSize: 15 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameText: { fontSize: 14, fontWeight: '700', color: '#0f172a', flexShrink: 1 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: '#16a34a',
    alignItems: 'center',
    justifyContent: 'center',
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    maxHeight: '78%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    height: 40,
    fontSize: 13,
    color: '#0f172a',
  },
  chipsRow: {
    gap: 8,
    paddingBottom: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  chipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#ffffff' },
  rosterScroll: {
    marginTop: 4,
  },
  rosterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  rosterAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rosterAvatarText: { color: '#1d4ed8', fontWeight: '800', fontSize: 14 },
});