import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ActivityIndicator, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/context/ThemeContext';
import { ColorScheme } from '@/lib/colors';
import { useContacts } from '@/hooks/useContacts';
import { ContactAvatar } from '@/components/ContactAvatar';
import { InteractionType } from '@/lib/types';

type Choice = InteractionType | 'none';
type HistoryEntry = { contactId: string; choice: Choice; interactionId: string | null };

function lastContactLabel(days: number | null) {
  if (days === null) return 'No contact logged yet';
  if (days === 0) return 'Last contact: today';
  if (days === 1) return 'Last contact: 1 day ago';
  return `Last contact: ${days} days ago`;
}

export default function ReviewLogScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { contacts, loading } = useContacts();

  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [saving, setSaving] = useState(false);

  // useContacts already sorts by longest since contact first
  const queue = contacts;
  const current = queue[index];
  const done = !loading && index >= queue.length;

  const counts = useMemo(() => ({
    hung_out: history.filter((h) => h.choice === 'hung_out').length,
    kept_in_touch: history.filter((h) => h.choice === 'kept_in_touch').length,
  }), [history]);

  function close() {
    router.canGoBack() ? router.back() : router.replace('/(tabs)');
  }

  async function choose(choice: Choice) {
    if (!current || saving) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    let interactionId: string | null = null;

    if (choice !== 'none') {
      setSaving(true);
      const { data, error } = await supabase
        .from('interactions')
        .insert({ contact_id: current.id, date: format(new Date(), 'yyyy-MM-dd'), type: choice })
        .select('id')
        .single();
      setSaving(false);
      if (error) { Alert.alert('Error', error.message); return; }
      interactionId = data.id;
    }

    setHistory((h) => [...h, { contactId: current.id, choice, interactionId }]);
    setIndex((i) => i + 1);
  }

  async function undo() {
    const last = history[history.length - 1];
    if (!last || saving) return;
    if (last.interactionId) {
      setSaving(true);
      const { error } = await supabase.from('interactions').delete().eq('id', last.interactionId);
      setSaving(false);
      if (error) { Alert.alert('Error', error.message); return; }
    }
    setHistory((h) => h.slice(0, -1));
    setIndex((i) => Math.max(0, i - 1));
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={close} style={styles.headerBtn}>
          <Text style={styles.headerBtnText}>‹ Done</Text>
        </TouchableOpacity>
        {!loading && queue.length > 0 && (
          <Text style={styles.progressText}>
            {Math.min(index + 1, queue.length)} / {queue.length}
          </Text>
        )}
        <TouchableOpacity onPress={undo} style={styles.headerBtn} disabled={history.length === 0 || saving}>
          <Text style={[styles.headerBtnText, history.length === 0 && styles.dim]}>Undo</Text>
        </TouchableOpacity>
      </View>

      {!loading && queue.length > 0 && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${(index / queue.length) * 100}%` }]} />
        </View>
      )}

      <View style={styles.body}>
        {loading && <ActivityIndicator color={colors.textTertiary} />}

        {!loading && queue.length === 0 && (
          <Text style={styles.sub}>No one to review yet. Add some people first.</Text>
        )}

        {done && queue.length > 0 && (
          <View style={styles.center}>
            <Text style={styles.name}>All caught up</Text>
            <Text style={styles.sub}>
              {counts.hung_out} hung out · {counts.kept_in_touch} kept in touch
            </Text>
            <TouchableOpacity style={[styles.btn, styles.btnDark, styles.finishBtn]} onPress={close}>
              <Text style={[styles.btnText, styles.btnTextLight]}>Finish</Text>
            </TouchableOpacity>
          </View>
        )}

        {current && (
          <>
            <View style={styles.card}>
              <ContactAvatar
                contactId={current.id} userId={current.user_id}
                name={current.name} avatarUrl={current.avatar_url}
                size={88} editable={false}
              />
              <Text style={styles.name}>{current.name}</Text>
              <Text style={[styles.sub, current.is_overdue && styles.overdue]}>
                {lastContactLabel(current.days_since_contact)}
              </Text>
            </View>

            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btn, styles.btnGhost]} onPress={() => choose('none')} disabled={saving}>
                <Text style={styles.btnText}>No contact today</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.btnDark]} onPress={() => choose('kept_in_touch')} disabled={saving}>
                <Text style={[styles.btnText, styles.btnTextLight]}>Kept in touch</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.btnGreen]} onPress={() => choose('hung_out')} disabled={saving}>
                <Text style={[styles.btnText, styles.btnTextWhite]}>Hung out</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function makeStyles(colors: ColorScheme) {
  return StyleSheet.create({
    safe:          { flex: 1, backgroundColor: colors.background },
    header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
    headerBtn:     { padding: 4, minWidth: 60 },
    headerBtnText: { fontSize: 17, color: colors.text },
    dim:           { color: colors.textTertiary, textAlign: 'right' },
    progressText:  { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
    progressTrack: { height: 4, backgroundColor: colors.surfaceAlt, marginHorizontal: 16, borderRadius: 2, overflow: 'hidden' },
    progressFill:  { height: 4, backgroundColor: colors.ok },

    body:   { flex: 1, paddingHorizontal: 20, paddingBottom: 24, justifyContent: 'space-between', maxWidth: 560, width: '100%', alignSelf: 'center' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
    card:   { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
    name:   { fontSize: 28, fontWeight: '700', color: colors.text, textAlign: 'center' },
    sub:    { fontSize: 15, color: colors.textSecondary, textAlign: 'center' },
    overdue: { color: colors.text, fontWeight: '600' },

    actions:      { gap: 10 },
    btn:          { borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
    btnGhost:     { backgroundColor: colors.surfaceAlt },
    btnDark:      { backgroundColor: colors.text },
    btnGreen:     { backgroundColor: colors.ok },
    btnText:      { fontSize: 16, fontWeight: '600', color: colors.text },
    btnTextLight: { color: colors.background },
    btnTextWhite: { color: '#FFFFFF' },
    finishBtn:    { alignSelf: 'stretch', marginTop: 24 },
  });
}
