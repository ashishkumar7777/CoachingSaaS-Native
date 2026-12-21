import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function registerForPushNotificationsAsync(
  userId: string,
  instituteId: string,
  role: string
): Promise<string | null> {
  if (!userId || !instituteId || Platform.OS === 'web') return null;

  const allowEmulatorInDev = __DEV__ && Platform.OS === 'android';
  if (!Device.isDevice && !allowEmulatorInDev) {
    console.log('[push] Skipped: not a physical device');
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('[push] Permission not granted:', finalStatus);
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#7e22ce',
      });
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any)?.easConfig?.projectId ??
      '027f0d32-63fb-416e-986a-d22e9a25b19a';

    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = tokenResponse.data;
    console.log('[push] Got token:', expoPushToken);

    if (!expoPushToken) return null;

    const { error } = await supabase.from('push_tokens').upsert(
      {
        institute_id: instituteId,
        user_id: userId,
        role,
        expo_push_token: expoPushToken,
        platform: Platform.OS,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,expo_push_token' }
    );

    if (error) {
      console.log('[push] Upsert failed:', error.message, error.code);
      return null;
    }

    console.log('[push] Upsert succeeded for user:', userId);
    return expoPushToken;
  } catch (err: any) {
    console.log('[push] Registration error:', err?.message || err);
    return null;
  }
}