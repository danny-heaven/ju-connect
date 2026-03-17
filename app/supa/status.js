
import { useEffect } from 'react';
import { supabase } from './supabase-client';
import { AppState } from 'react-native';

export const usePresence = (userId) => {
  useEffect(() => {
    if (!userId) return;

    let presenceChannel;
    let appStateSubscription;

    const updatePresence = async (isOnline) => {
      try {
        await supabase
          .from('profiles')
          .update({
            online_status: isOnline,
            last_active_at: isOnline ? new Date().toISOString() : null
          })
          .eq('id', userId);
      } catch (error) {
        console.error('Error updating presence:', error);
      }
    };

    const setupPresence = async () => {
      // Join presence channel
      presenceChannel = supabase.channel(`presence:${userId}`, {
        config: {
          presence: {
            key: userId,
          },
        },
      });

      presenceChannel
        .on('presence', { event: 'sync' }, () => {
          console.log('Online users:', presenceChannel.presenceState());
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await presenceChannel.track({ online_at: new Date().toISOString() });
            await updatePresence(true);
          }
        });

      // Handle app state changes
      appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
        if (nextAppState === 'active') {
          updatePresence(true);
          presenceChannel?.track({ online_at: new Date().toISOString() });
        } else {
          updatePresence(false);
        }
      });
    };

    setupPresence();

    return () => {
      // Cleanup on unmount
      presenceChannel?.untrack();
      presenceChannel?.unsubscribe();
      appStateSubscription?.remove();
      updatePresence(false);
    };
  }, [userId]);
};