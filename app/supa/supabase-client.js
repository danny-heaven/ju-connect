import { AppState } from 'react-native'
import 'react-native-url-polyfill/auto'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'


export const supabase = createClient(  
  'https://vleiigevwbqmjddukcwd.supabase.co',
   'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZsZWlpZ2V2d2JxbWpkZHVrY3dkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0MDM0MjQsImV4cCI6MjA4ODk3OTQyNH0.H3AoxVhw1yUEUSyvSVFf6RjZPBh4CebPEGcOns-Fkeo',
 
  {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})


AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh()
  } else {
    supabase.auth.stopAutoRefresh()
  }
})